// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Tính lương, Thuế TNCN 5 bậc & Khóa/Mở sổ lương
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');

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
      thang: 11,
      nam: 2026,
      don_vi_id: null,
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
      thang: 11,
      nam: 2026,
      configParams,
      nguoi_lap_id: gvRegular.id,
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
      thang: 11,
      nam: 2026,
      configParams,
      nguoi_lap_id: gvVisiting.id,
    });
    assert.equal(visiting.payrollFields.dong_bao_hiem, 0);
  });
});

describe('3. Luồng HTTP thật Khởi tạo / Khóa / Mở khóa / Xuất Excel Phiếu lương trên SQL Server', () => {
  it('Kế toán khởi tạo phiếu lương cho nhân sự test, xuất Excel đúng dữ liệu, khóa/mở khóa phiếu lương và chặn trái quyền (403/400)', async () => {
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const khoaKhac = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const { token: keToanToken } = await ctx.createRealUser({ vai_tro_chinh: 'ke_toan' });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { token: deanKhoaToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: khoa.id,
    });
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

    // Kiểm tra endpoint GET /api/phieu-luong/xuat-excel: validation, phân quyền và nội dung Excel thực tế
    assert.equal(
      (await ctx.requestJson('GET', '/api/phieu-luong/xuat-excel?nam=2098', { token: keToanToken })).status,
      400
    );
    assert.equal(
      (await ctx.requestJson('GET', '/api/phieu-luong/xuat-excel?thang=13&nam=2098', { token: keToanToken })).status,
      400
    );
    assert.equal(
      (await ctx.requestJson('GET', '/api/phieu-luong/xuat-excel?thang=2&nam=1999', { token: keToanToken })).status,
      400
    );
    assert.equal(
      (await ctx.requestJson('GET', '/api/phieu-luong/xuat-excel?thang=2&nam=2098&don_vi_id=invalid', { token: keToanToken })).status,
      400
    );
    assert.equal(
      (await ctx.requestJson('GET', '/api/phieu-luong/xuat-excel?thang=2&nam=2098', { token: gvToken })).status,
      403
    );
    assert.equal(
      (await ctx.requestJson('GET', `/api/phieu-luong/xuat-excel?thang=2&nam=2098&don_vi_id=${khoaKhac.id}`, {
        token: deanKhoaToken,
      })).status,
      403
    );

    const exportRes = await ctx.requestJson(
      'GET',
      `/api/phieu-luong/xuat-excel?thang=2&nam=2098&don_vi_id=${khoa.id}`,
      { token: keToanToken }
    );
    assert.equal(exportRes.status, 200, JSON.stringify(exportRes.body));
    assert.ok(String(exportRes.headers.get('content-type') || '').includes('application/json'));
    const exportData = exportRes.body.data;
    assert.equal(exportData.thang, 2);
    assert.equal(exportData.nam, 2098);
    assert.equal(exportData.tieu_de, 'BẢNG THANH TOÁN TIỀN LƯƠNG THÁNG 2/2098');
    assert.ok(Array.isArray(exportData.headers) && exportData.headers.length >= 10);
    assert.ok(Array.isArray(exportData.rows) && exportData.rows.length >= 1);
    const matchedRow = exportData.rows.find((r) => r.ma_can_bo === gv.ma_can_bo);
    assert.ok(matchedRow, 'Phải có dòng phiếu lương của giảng viên vừa khởi tạo trong dữ liệu xuất Excel');
    assert.equal(matchedRow.ho_ten, gv.ho_ten);

    // Đóng gói thực tế thành tệp .xlsx qua SheetJS (giống Frontend useTrangPhieuLuong) và đọc ngược để xác minh bảng tính
    const sheetRows = exportData.rows.map((row) => {
      const out = {};
      for (const h of exportData.headers) out[h.label] = row[h.key] ?? '';
      return out;
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), 'BangLuong_T2_2098');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    assert.ok(Buffer.isBuffer(xlsxBuf) && xlsxBuf.length > 0);
    const parsedWb = XLSX.read(xlsxBuf, { type: 'buffer' });
    const parsedRows = XLSX.utils.sheet_to_json(parsedWb.Sheets.BangLuong_T2_2098);
    assert.ok(parsedRows.some((r) => r['Mã Cán Bộ'] === gv.ma_can_bo && r['Họ Và Tên'] === gv.ho_ten));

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
