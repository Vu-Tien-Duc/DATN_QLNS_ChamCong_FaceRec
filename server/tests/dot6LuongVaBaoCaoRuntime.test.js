// Kiểm thử tích hợp HTTP + SQL Server thật cho Đợt 6 — Retry tính lương idempotent, khóa/mở khóa/chi trả kỳ lương, quyền phạm vi và báo cáo.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const {
  PhieuLuong,
  PhuCapLuong,
  GiamTruLuong,
  NhatKyChamCong,
} = require('../models');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  if (ctx) {
    await ctx.teardown();
  }
});

describe('Đợt 6 — Runtime Lương (Idempotent Retry, Khóa/Mở/Chi trả, RBAC) & Báo cáo theo Phạm vi', () => {
  it('1. Tính lương idempotent khi retry 2 lần, vòng đời Khóa -> Mở khóa -> Khóa -> Chi trả, chốt công và RBAC', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa Luong ${tag}`,
    });
    const khoaKhac = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa Khac ${tag}`,
    });

    const { token: keToanToken } = await ctx.createRealUser({ vai_tro_chinh: 'ke_toan', don_vi_chinh_id: khoa.id });
    const { user: dean, token: deanToken } = await ctx.createRealUser({ vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: khoa.id });
    await khoa.update({ truong_don_vi_id: dean.id });
    const { user: gv, token: gvToken } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
      he_so_luong: 3.66,
    });

    const shift = await ctx.models.CaLamViec.create({
      ten_ca: `Ca Luong ${tag}`,
      gio_bat_dau: '07:30',
      gio_ket_thuc: '11:30',
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift.id);

    // Dùng kỳ tháng độc lập (tháng 11/2026) có 2 ngày công thật của giảng viên
    const targetMonth = 11;
    const targetYear = 2026;
    const log1 = await NhatKyChamCong.create({
      nguoi_dung_id: gv.id,
      ca_id: shift.id,
      ngay_cong: '2026-11-10',
      thoi_gian_vao: new Date('2026-11-10T07:30:00+07:00'),
      thoi_gian_ra: new Date('2026-11-10T11:30:00+07:00'),
      trang_thai: 'on_time',
      thoi_luong_lam_viec_phut: 240,
      da_chot: false,
    });
    const log2 = await NhatKyChamCong.create({
      nguoi_dung_id: gv.id,
      ca_id: shift.id,
      ngay_cong: '2026-11-11',
      thoi_gian_vao: new Date('2026-11-11T07:45:00+07:00'),
      thoi_gian_ra: new Date('2026-11-11T11:30:00+07:00'),
      trang_thai: 'late',
      di_muon_phut: 15,
      thoi_luong_lam_viec_phut: 225,
      da_chot: false,
    });

    // 1a. Giảng viên bị chặn tính lương (403)
    const gvGenRes = await ctx.requestJson('POST', '/api/phieu-luong/khoi-tao', {
      token: gvToken,
      body: { thang: targetMonth, nam: targetYear, don_vi_id: khoa.id },
    });
    assert.equal(gvGenRes.status, 403);

    // 1b. Kế toán khởi tạo bảng lương lần 1 cho khoa -> 201
    const gen1 = await ctx.requestJson('POST', '/api/phieu-luong/khoi-tao', {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear, don_vi_id: khoa.id },
    });
    assert.equal(gen1.status, 201);
    const gvSlip1 = await PhieuLuong.findOne({
      where: { nguoi_dung_id: gv.id, thang: targetMonth, nam: targetYear },
    });
    assert.ok(gvSlip1, 'Phải tạo được phiếu lương cho giảng viên');
    assert.equal(gvSlip1.trang_thai, 'nhap');
    const allowancesCount1 = await PhuCapLuong.count({ where: { phieu_luong_id: gvSlip1.id } });
    const deductionsCount1 = await GiamTruLuong.count({ where: { phieu_luong_id: gvSlip1.id } });

    // 1c. Retry tính lương lần 2 cùng kỳ & đơn vị -> KHÔNG nhân đôi PhieuLuong / PhuCapLuong / GiamTruLuong và khớp thuc_linh
    const gen2 = await ctx.requestJson('POST', '/api/phieu-luong/khoi-tao', {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear, don_vi_id: khoa.id },
    });
    assert.equal(gen2.status, 201);
    const allGvSlips = await PhieuLuong.findAll({
      where: { nguoi_dung_id: gv.id, thang: targetMonth, nam: targetYear },
    });
    assert.equal(allGvSlips.length, 1, 'Retry tính lương không được tạo bản ghi PhieuLuong trùng lặp');
    assert.equal(Number(allGvSlips[0].thuc_linh), Number(gvSlip1.thuc_linh));
    assert.equal(await PhuCapLuong.count({ where: { phieu_luong_id: gvSlip1.id } }), allowancesCount1);
    assert.equal(await GiamTruLuong.count({ where: { phieu_luong_id: gvSlip1.id } }), deductionsCount1);

    // 1d. Giảng viên xem phiếu lương của chính mình & Kế toán xuất Excel + PDF
    const mySlipRes = await ctx.requestJson('GET', `/api/phieu-luong/cua-toi?thang=${targetMonth}&nam=${targetYear}`, {
      token: gvToken,
    });
    assert.equal(mySlipRes.status, 200);
    assert.equal(String(mySlipRes.body?.data?.id), String(gvSlip1.id));

    const excelRes = await ctx.requestJson(
      'GET',
      `/api/phieu-luong/xuat-excel?thang=${targetMonth}&nam=${targetYear}&don_vi_id=${khoa.id}`,
      { token: keToanToken }
    );
    assert.equal(excelRes.status, 200);
    assert.ok(Array.isArray(excelRes.body?.data?.rows) && excelRes.body.data.rows.length >= 1);

    const pdfRes = await ctx.requestJson('GET', `/api/phieu-luong/${gvSlip1.id}/xuat-pdf`, {
      token: gvToken,
    });
    assert.equal(pdfRes.status, 200);

    // 1e. Khóa sổ kỳ lương cho khoa -> trạng thái da_duyet + chốt NhatKyChamCong.da_chot = true
    const lockRes = await ctx.requestJson('POST', '/api/phieu-luong/khoa', {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear, don_vi_id: khoa.id },
    });
    assert.equal(lockRes.status, 200);
    await gvSlip1.reload();
    await log1.reload();
    await log2.reload();
    assert.equal(gvSlip1.trang_thai, 'da_duyet');
    assert.equal(log1.da_chot, true);
    assert.equal(log2.da_chot, true);

    // 1f. Chặn tính lại bảng lương khi đã khóa sổ -> 403 PAYROLL_LOCKED
    const regenLocked = await ctx.requestJson('POST', '/api/phieu-luong/khoi-tao', {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear, don_vi_id: khoa.id },
    });
    assert.equal(regenLocked.status, 403);

    // 1g. Mở khóa sổ (có lý do hợp lệ) -> trạng thái nhap + mở chốt NhatKyChamCong.da_chot = false
    const unlockRes = await ctx.requestJson('POST', '/api/phieu-luong/mo-khoa', {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear, don_vi_id: khoa.id, ly_do: 'Điều chỉnh sai sót phụ cấp tháng 11' },
    });
    assert.equal(unlockRes.status, 200);
    await gvSlip1.reload();
    await log1.reload();
    assert.equal(gvSlip1.trang_thai, 'nhap');
    assert.equal(log1.da_chot, false);

    // 1h. Chặn đánh dấu chi trả khi phiếu chưa khóa (409) -> Khóa lại -> Chi trả -> Chặn mở khóa phiếu đã chi trả (403)
    const payBeforeLock = await ctx.requestJson('PUT', `/api/phieu-luong/${gvSlip1.id}/chi-tra`, {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear },
    });
    assert.equal(payBeforeLock.status, 409);

    const relockRes = await ctx.requestJson('PUT', `/api/phieu-luong/${gvSlip1.id}/khoa`, {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear },
    });
    assert.equal(relockRes.status, 200);

    const payRes = await ctx.requestJson('PUT', `/api/phieu-luong/${gvSlip1.id}/chi-tra`, {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear },
    });
    assert.equal(payRes.status, 200);
    await gvSlip1.reload();
    assert.equal(gvSlip1.trang_thai, 'da_chi_tra');

    const unlockPaid = await ctx.requestJson('PUT', `/api/phieu-luong/${gvSlip1.id}/mo-khoa`, {
      token: keToanToken,
      body: { thang: targetMonth, nam: targetYear, ly_do: 'Thử mở khóa phiếu đã thanh toán' },
    });
    assert.equal(unlockPaid.status, 403);

    // 2. Kiểm tra Báo cáo chấm công, hàng tháng & dữ liệu xuất Excel + quyền phạm vi Trưởng khoa
    const reportAttRes = await ctx.requestJson(
      'GET',
      `/api/bao-cao/cham-cong?tu_ngay=2026-11-01&den_ngay=2026-11-30&don_vi_id=${khoa.id}`,
      { token: deanToken }
    );
    assert.equal(reportAttRes.status, 200);
    assert.ok(Number(reportAttRes.body?.data?.thong_ke?.dung_gio ?? reportAttRes.body?.data?.dung_gio ?? 1) >= 1);

    // Trưởng khoa bị chặn xem báo cáo của khoa khác -> 403
    const outScopeReport = await ctx.requestJson(
      'GET',
      `/api/bao-cao/cham-cong?tu_ngay=2026-11-01&den_ngay=2026-11-30&don_vi_id=${khoaKhac.id}`,
      { token: deanToken }
    );
    assert.equal(outScopeReport.status, 403);

    const monthlyRes = await ctx.requestJson(
      'GET',
      `/api/bao-cao/hang-thang?thang=${targetMonth}&nam=${targetYear}&don_vi_id=${khoa.id}`,
      { token: deanToken }
    );
    assert.equal(monthlyRes.status, 200);

    const exportReportRes = await ctx.requestJson(
      'GET',
      `/api/bao-cao/du-lieu-xuat?thang=${targetMonth}&nam=${targetYear}&don_vi_id=${khoa.id}`,
      { token: deanToken }
    );
    assert.equal(exportReportRes.status, 200);
    assert.ok(exportReportRes.body?.data?.tong_quan);
  });
});
