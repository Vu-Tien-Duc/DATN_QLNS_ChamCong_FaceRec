// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Tính lương, Thuế TNCN 5 bậc & Khóa/Mở sổ lương
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const {
  validatePayrollScopeParams,
  calculatePersonalIncomeTax5Brackets,
  getPayrollConfigParams,
  calculateUserPayroll,
} = require('../services/phieuLuong/tinhThueVaLuong.helper');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Validation tham số kỳ lương & Thuế TNCN 5 bậc', () => {
  it('kiểm tra tháng/năm và UUID đơn vị hợp lệ', () => {
    assert.deepEqual(validatePayrollScopeParams({ thang: 11, nam: 2026 }), {
      month: 11,
      year: 2026,
      departmentId: null,
    });
    assert.throws(() => validatePayrollScopeParams({ thang: 13, nam: 2026 }), { statusCode: 400 });
    assert.throws(
      () => validatePayrollScopeParams({ thang: 11, nam: 2026, don_vi_id: 'not-a-uuid' }),
      { statusCode: 400 }
    );
  });

  it('tính chính xác thuế TNCN lũy tiến 5 bậc trên các mức thu nhập', () => {
    assert.equal(calculatePersonalIncomeTax5Brackets(0).taxAmount, 0);
    assert.equal(calculatePersonalIncomeTax5Brackets(5000000).taxAmount, 250000);
    assert.equal(calculatePersonalIncomeTax5Brackets(12000000).taxAmount, 700000);
    assert.equal(calculatePersonalIncomeTax5Brackets(40000000).taxAmount, 4500000);
  });
});

describe('2. Tính lương chi tiết Giảng viên cơ hữu & Thỉnh giảng từ cấu hình SQL Server', () => {
  it('tính đúng lương giảng viên cơ hữu và thỉnh giảng theo cấu hình thật', async () => {
    const configParams = await getPayrollConfigParams();
    const { user: gvRegular } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      he_so_luong: 3.0,
      loai_hop_dong: 'toan_thoi_gian',
    });

    const regular = await calculateUserPayroll({
      user: gvRegular,
      month: 11,
      year: 2026,
      configParams,
      createdBy: gvRegular.id,
    });
    assert.equal(regular.payrollFields.luong_co_ban, configParams.luong_co_so);
    assert.equal(regular.payrollFields.he_so_luong, 3.0);
    assert.equal(regular.payrollFields.thuc_linh, 0);

    const { user: gvVisiting } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      loai_nhan_su: 'giang_vien',
      loai_hop_dong: 'thinh_giang',
    });
    const visiting = await calculateUserPayroll({
      user: gvVisiting,
      month: 11,
      year: 2026,
      configParams,
      createdBy: gvVisiting.id,
    });
    assert.equal(visiting.payrollFields.dong_bao_hiem, 0);
  });
});

describe('3. Luồng HTTP thật Khởi tạo / Khóa / Mở khóa Phiếu lương trên SQL Server', () => {
  it('Kế toán khởi tạo phiếu lương cho nhân sự test, khóa/mở khóa phiếu lương và chặn Giảng viên (403)', async () => {
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const { token: keToanToken } = await ctx.createRealUser({ vai_tro_chinh: 'ke_toan' });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { user: gv, token: gvToken } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
    });

    // Giảng viên bị chặn 403 khi gọi khởi tạo lương
    const gvInit = await ctx.requestJson('POST', '/api/phieu-luong/khoi-tao', {
      token: gvToken,
      body: { thang: 2, nam: 2098, nguoi_dung_id: gv.id },
    });
    assert.equal(gvInit.status, 403);

    // Kế toán khởi tạo phiếu lương thật trong SQL Server cho riêng gv.id
    const initRes = await ctx.requestJson('POST', '/api/phieu-luong/khoi-tao', {
      token: keToanToken,
      body: { thang: 2, nam: 2098, nguoi_dung_id: gv.id },
    });
    assert.equal(initRes.status, 201);

    // Giảng viên xem phiếu lương cá nhân tháng 2/2098 -> 200
    const myPayroll = await ctx.requestJson('GET', '/api/phieu-luong/cua-toi?thang=2&nam=2098', {
      token: gvToken,
    });
    assert.equal(myPayroll.status, 200);
    assert.ok(myPayroll.body.data && myPayroll.body.data.id);
    const payrollId = myPayroll.body.data.id;
    ctx.trackId('payrollIds', payrollId);

    // Giảng viên bị chặn khóa phiếu lương (403)
    const gvLock = await ctx.requestJson('PUT', `/api/phieu-luong/${payrollId}/khoa`, {
      token: gvToken,
      body: { thang: 2, nam: 2098 },
    });
    assert.equal(gvLock.status, 403);

    // Admin khóa phiếu lương -> 200 (da_khoa)
    const lockRes = await ctx.requestJson('PUT', `/api/phieu-luong/${payrollId}/khoa`, {
      token: adminToken,
      body: { thang: 2, nam: 2098 },
    });
    assert.equal(lockRes.status, 200);

    // Admin mở khóa phiếu lương -> 200
    const unlockRes = await ctx.requestJson('PUT', `/api/phieu-luong/${payrollId}/mo-khoa`, {
      token: adminToken,
      body: { thang: 2, nam: 2098, ly_do: 'Kiểm thử mở khóa phiếu lương' },
    });
    assert.equal(unlockRes.status, 200);
  });
});
