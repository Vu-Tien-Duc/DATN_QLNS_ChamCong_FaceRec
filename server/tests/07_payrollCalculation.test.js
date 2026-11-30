// Kiểm thử Luồng 7: Tính lương, Phụ cấp, Bảo hiểm, Thuế TNCN 5 bậc & Routes /api/phieu-luong
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const {
  UUIDS,
  createStubManager,
  makeUser,
  signAccessToken,
  stubAuthAndTx,
  createMountedApp,
  dispatchRequest,
} = require('./_helpers');

const {
  PhieuLuong,
  NhatKyChamCong,
  DonNghiPhep,
  NgayNghiLe,
  CauHinhHeThong,
} = require('../models');
const {
  validatePayrollScopeParams,
  calculatePersonalIncomeTax5Brackets,
  getPayrollConfigParams,
  calculateUserPayroll,
} = require('../services/phieuLuong/tinhThueVaLuong.helper');
const phieuLuongRoutes = require('../routes/phieuLuong.routes');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

const DEFAULT_CONFIG_PARAMS = {
  luong_co_so: 2530000,
  luong_toi_thieu_vung: 4960000,
  giam_tru_ban_than: 15500000,
  giam_tru_phu_thuoc: 6200000,
  ty_le_bhxh: 0.08,
  ty_le_bhyt: 0.015,
  ty_le_bhtn: 0.01,
  tong_ty_le_bao_hiem: 0.105,
  bieu_thue_5_bac: [
    { bac: 1, tu: 0, den: 10000000, thue_suat: 0.05 },
    { bac: 2, tu: 10000000, den: 30000000, thue_suat: 0.1 },
    { bac: 3, tu: 30000000, den: 60000000, thue_suat: 0.2 },
    { bac: 4, tu: 60000000, den: 100000000, thue_suat: 0.3 },
    { bac: 5, tu: 100000000, den: Infinity, thue_suat: 0.35 },
  ],
  don_gia_gio_chuan: 120000,
  dinh_muc_thang: 45,
  ty_le_uu_dai_map: { giang_vien: 0.3, hanh_chinh: 0.0 },
  chuc_vu_list: [
    { ma_chuc_vu: 'truong_khoa', he_so_phu_cap: 0.7, ty_le_giam_dinh_muc: 0.3 },
  ],
  so_ngay_cong_chuan: 22,
  phu_cap_chuc_vu_map: { truong_khoa: 0.7 },
};

describe('1. Validation tham số kỳ lương & Thuế TNCN lũy tiến 5 bậc', () => {
  it('kiểm tra tháng/năm và UUID đơn vị hợp lệ', () => {
    const valid = validatePayrollScopeParams({ thang: 11, nam: 2026, don_vi_id: UUIDS.DEPT_CNTT });
    assert.deepEqual(valid, { month: 11, year: 2026, departmentId: UUIDS.DEPT_CNTT });

    assert.throws(() => validatePayrollScopeParams({ thang: 13, nam: 2026 }), /Tháng tính lương/);
    assert.throws(() => validatePayrollScopeParams({ thang: 11, nam: 1999 }), /Năm tính lương/);
    assert.throws(
      () => validatePayrollScopeParams({ thang: 11, nam: 2026, don_vi_id: 'bad-uuid' }),
      /UUID/
    );
  });

  it('tính chính xác thuế TNCN lũy tiến 5 bậc trên các ngưỡng thu nhập', () => {
    assert.equal(calculatePersonalIncomeTax5Brackets(0).taxAmount, 0);
    assert.equal(calculatePersonalIncomeTax5Brackets(-500000).taxAmount, 0);

    // Bậc 1: 8.000.000 * 5% = 400.000
    const b1 = calculatePersonalIncomeTax5Brackets(8000000);
    assert.equal(b1.bracket, 1);
    assert.equal(b1.taxAmount, 400000);

    // Bậc 2: 20.000.000 -> 10tr*5% + 10tr*10% = 1.500.000
    const b2 = calculatePersonalIncomeTax5Brackets(20000000);
    assert.equal(b2.bracket, 2);
    assert.equal(b2.taxAmount, 1500000);

    // Bậc 5 (vượt 100tr): 120.000.000 -> 10tr*5% + 20tr*10% + 30tr*20% + 40tr*30% + 20tr*35% = 27.500.000
    const b5 = calculatePersonalIncomeTax5Brackets(120000000);
    assert.equal(b5.bracket, 5);
    assert.equal(b5.taxAmount, 27500000);
  });
});

describe('2. Tính lương chi tiết cho Giảng viên cơ hữu & Thỉnh giảng', () => {
  it('tính đúng lương giảng viên cơ hữu có vượt giờ, phụ cấp ưu đãi và khấu trừ bảo hiểm', async () => {
    stub(NhatKyChamCong, 'findAll', async () => [
      { lich_trinh_id: UUIDS.SCHEDULE_1, ngay_cong: '2026-11-02', trang_thai: 'on_time', so_tiet_thuc_day: 40 },
      { lich_trinh_id: UUIDS.SCHEDULE_1, ngay_cong: '2026-11-09', trang_thai: 'on_time', so_tiet_thuc_day: 40 },
    ]);
    stub(DonNghiPhep, 'findAll', async () => []);
    stub(NgayNghiLe, 'findAll', async () => []);

    const gvUser = makeUser({
      id: UUIDS.GIANG_VIEN,
      vai_tro_chinh: 'giang_vien',
      ho_so: {
        loai_nhan_su: 'giang_vien',
        loai_hop_dong: 'toan_thoi_gian',
        he_so_luong: 4.0,
        tham_nien_nam: 0,
        so_nguoi_phu_thuoc: 0,
      },
    });

    const result = await calculateUserPayroll({
      user: gvUser,
      month: 11,
      year: 2026,
      configParams: DEFAULT_CONFIG_PARAMS,
      createdBy: UUIDS.KE_TOAN,
    });

    // Lương chính = 4.0 * 2.530.000 = 10.120.000
    assert.equal(result.payrollFields.luong_co_ban, 2530000);
    assert.equal(result.payrollFields.he_so_luong, 4.0);
    // 80 tiết * 0.75 = 60 giờ chuẩn - 45 định mức = 15 giờ vượt * 120.000 = 1.800.000
    assert.equal(result.payrollFields.so_tiet_thuc_day, 60);
    assert.equal(result.payrollFields.so_tiet_vuot_gio, 15);
    assert.equal(result.payrollFields.tien_vuot_gio, 1800000);
    assert.ok(result.payrollFields.dong_bao_hiem > 0);
    assert.ok(result.payrollFields.thuc_linh > 0);
  });

  it('tính đúng thù lao & thuế vãng lai 10% cho Giảng viên thỉnh giảng (không đóng BH)', async () => {
    stub(NhatKyChamCong, 'findAll', async () => [
      { lich_trinh_id: UUIDS.SCHEDULE_1, ngay_cong: '2026-11-05', trang_thai: 'on_time', so_tiet_thuc_day: 40 },
    ]);
    stub(DonNghiPhep, 'findAll', async () => []);
    stub(NgayNghiLe, 'findAll', async () => []);

    const tgUser = makeUser({
      id: UUIDS.GIANG_VIEN,
      vai_tro_chinh: 'giang_vien',
      ho_so: {
        loai_nhan_su: 'thinh_giang',
        loai_hop_dong: 'thinh_giang',
        he_so_luong: 0,
      },
    });

    const result = await calculateUserPayroll({
      user: tgUser,
      month: 11,
      year: 2026,
      configParams: DEFAULT_CONFIG_PARAMS,
      createdBy: UUIDS.KE_TOAN,
    });

    // 40 tiết * 0.75 = 30 giờ chuẩn * 120.000 = 3.600.000 >= 2.000.000 -> thuế vãng lai 10% = 360.000, thực lĩnh = 3.240.000, bảo hiểm = 0
    assert.equal(result.payrollFields.he_so_luong, 0);
    assert.equal(result.payrollFields.dong_bao_hiem, 0);
    assert.equal(result.payrollFields.tien_vuot_gio, 3600000);
    assert.equal(result.payrollFields.thue_thu_nhap_ca_nhan, 360000);
    assert.equal(result.payrollFields.thuc_linh, 3240000);
  });

  it('nạp cấu hình lương mặc định an toàn khi DB CauHinhHeThong trống', async () => {
    stub(CauHinhHeThong, 'findAll', async () => []);
    const cfg = await getPayrollConfigParams();
    assert.equal(cfg.luong_co_so, 2530000);
    assert.equal(cfg.tong_ty_le_bao_hiem, 0.105);
  });
});

describe('3. Routes /api/phieu-luong & Phân quyền', () => {
  it('chặn giảng viên khởi tạo/khóa bảng lương (403) và cho phép xem phiếu lương cá nhân (/cua-toi)', async () => {
    const app = createMountedApp('/api/phieu-luong', phieuLuongRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(PhieuLuong, 'findAll', async () => []);
    stub(PhieuLuong, 'findOne', async () => null);
    stub(CauHinhHeThong, 'findAll', async () => []);

    const genBlocked = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/phieu-luong/khoi-tao',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { thang: 11, nam: 2026 },
    });
    assert.equal(genBlocked.status, 403);

    const lockBlocked = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/phieu-luong/khoa',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { thang: 11, nam: 2026 },
    });
    assert.equal(lockBlocked.status, 403);

    const myRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/phieu-luong/cua-toi?thang=11&nam=2026',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(myRes.status, 200);
    assert.equal(myRes.body.success, true);
  });
});
