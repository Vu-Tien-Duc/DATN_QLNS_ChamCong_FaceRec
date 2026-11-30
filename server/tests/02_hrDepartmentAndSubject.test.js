// Kiểm thử Luồng 2: Nhân sự, Cơ cấu Khoa/Phòng ban & Môn học (Validation, Scope & RBAC)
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

const { NguoiDung, PhongBan, MonHoc, LichTrinh, VaiTroNguoiDung, NhatKyKiemToan, MauKhuonMat } = require('../models');
const nguoiDungRoutes = require('../routes/nguoiDung.routes');
const phongBanRoutes = require('../routes/phongBan.routes');
const monHocRoutes = require('../routes/monHoc.routes');
const {
  validateProfileDatesAndContacts,
  validateProfileNumericFields,
  formatDateOnlyOutput,
} = require('../services/nhanSu/nguoiDungValidation.helper');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

describe('1. Validation hồ sơ nhân sự (nguoiDungValidation.helper)', () => {
  it('kiểm tra định dạng SĐT, CCCD, mã số thuế và ngày chuẩn hóa YYYY-MM-DD', () => {
    assert.equal(formatDateOnlyOutput('2025-11-20T00:00:00.000Z'), '2025-11-20');

    // Hợp lệ không ném lỗi
    assert.doesNotThrow(() =>
      validateProfileDatesAndContacts({
        so_dien_thoai: '0912345678',
        so_cccd: '001099012345',
        ma_so_thue: '8012345678',
        so_tai_khoan_ngan_hang: '1012345678',
        ten_ngan_hang: 'Vietcombank',
        todayVn: '2026-11-30',
      })
    );

    // SĐT sai định dạng
    assert.throws(
      () => validateProfileDatesAndContacts({ so_dien_thoai: '12345', todayVn: '2026-11-30' }),
      /Số điện thoại không hợp lệ/
    );

    // CCCD không đủ 9 hoặc 12 số
    assert.throws(
      () => validateProfileDatesAndContacts({ so_cccd: '12345', todayVn: '2026-11-30' }),
      /CCCD/
    );

    // Mã số thuế sai
    assert.throws(
      () => validateProfileDatesAndContacts({ ma_so_thue: '999', todayVn: '2026-11-30' }),
      /Mã số thuế/
    );

    // Hệ số lương hoặc phụ cấp âm
    assert.throws(
      () => validateProfileNumericFields({ he_so_luong: -1 }),
      /Hệ số lương|lương|âm/i
    );
  });
});

describe('2. Routes Nhân sự (/api/nguoi-dung) & RBAC', () => {
  it('chặn giảng viên xem toàn bộ danh sách nhân sự (403) và cho phép TCCB xem (200)', async () => {
    const app = createMountedApp('/api/nguoi-dung', nguoiDungRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    const tccb = makeUser({ id: UUIDS.TCCB, vai_tro_chinh: 'tccb' });

    stubAuthAndTx(stub, (id) => (id === gv.id ? gv : tccb));
    stub(NguoiDung, 'findAndCountAll', async () => ({
      count: 1,
      rows: [{ ...gv, toJSON: () => ({ ...gv }) }],
    }));
    stub(MauKhuonMat, 'findAll', async () => []);

    const gvRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/nguoi-dung',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(gvRes.status, 403);

    const tccbRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/nguoi-dung',
      headers: { authorization: `Bearer ${signAccessToken(tccb)}` },
    });
    assert.equal(tccbRes.status, 200);
    assert.equal(tccbRes.body.success, true);
  });

  it('chặn giảng viên vô hiệu hóa tài khoản (403)', async () => {
    const app = createMountedApp('/api/nguoi-dung', nguoiDungRoutes);
    const gv = makeUser({ vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);

    const res = await dispatchRequest(app, {
      method: 'DELETE',
      url: `/api/nguoi-dung/${UUIDS.NHAN_VIEN}`,
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(res.status, 403);
  });
});

describe('3. Routes Phòng ban (/api/phong-ban)', () => {
  it('cho phép mọi cán bộ xem cây đơn vị, chặn nhân viên tạo mới và chặn xóa đơn vị đang có người', async () => {
    const app = createMountedApp('/api/phong-ban', phongBanRoutes);
    const nv = makeUser({ id: UUIDS.NHAN_VIEN, vai_tro_chinh: 'nhan_vien' });
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });

    stubAuthAndTx(stub, (id) => (id === nv.id ? nv : admin));
    stub(PhongBan, 'findAll', async () => [
      {
        id: UUIDS.DEPT_CNTT,
        ten_phong_ban: 'Khoa Công nghệ Thông tin',
        loai_don_vi: 'khoa',
        don_vi_cha_id: null,
        toJSON() { return { ...this }; },
      },
    ]);
    stub(NguoiDung, 'count', async () => 5);
    stub(PhongBan, 'findByPk', async () => ({
      id: UUIDS.DEPT_CNTT,
      ten_phong_ban: 'Khoa CNTT',
      destroy: async () => {},
      toJSON() { return { ...this }; },
    }));

    const treeRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/phong-ban/cay',
      headers: { authorization: `Bearer ${signAccessToken(nv)}` },
    });
    assert.equal(treeRes.status, 200);

    const createBlocked = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/phong-ban',
      headers: { authorization: `Bearer ${signAccessToken(nv)}` },
      body: { ten_phong_ban: 'Khoa Mới', loai_don_vi: 'khoa' },
    });
    assert.equal(createBlocked.status, 403);

    const deleteHasUsers = await dispatchRequest(app, {
      method: 'DELETE',
      url: `/api/phong-ban/${UUIDS.DEPT_CNTT}`,
      headers: { authorization: `Bearer ${signAccessToken(admin)}` },
    });
    assert.equal(deleteHasUsers.status, 400);
  });
});

describe('4. Routes Môn học (/api/mon-hoc)', () => {
  it('validate số tín chỉ 1..30, chặn giảng viên tạo môn học và kiểm tra phạm vi Trưởng khoa', async () => {
    const app = createMountedApp('/api/mon-hoc', monHocRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    const tk = makeUser({ id: UUIDS.TRUONG_KHOA, vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: UUIDS.DEPT_CNTT });
    const daoTao = makeUser({ id: UUIDS.DAO_TAO, vai_tro_chinh: 'dao_tao' });

    stubAuthAndTx(stub, (id) => {
      if (id === gv.id) return gv;
      if (id === tk.id) return tk;
      return daoTao;
    });
    stub(PhongBan, 'findAll', async () => []);
    stub(VaiTroNguoiDung, 'findAll', async () => []);
    stub(MonHoc, 'findOne', async () => null);
    stub(MonHoc, 'create', async (d) => ({
      id: UUIDS.SUBJECT_1,
      ...d,
      toJSON() { return { id: UUIDS.SUBJECT_1, ...d }; },
    }));
    stub(MonHoc, 'findByPk', async (id) => ({
      id,
      ma_mon: 'IT101',
      ten_mon: 'Nhập môn Lập trình',
      so_tin_chi: 3,
      phong_ban_id: UUIDS.DEPT_CNTT,
      toJSON() { return { ...this }; },
    }));
    stub(NhatKyKiemToan, 'create', async (d) => d);
    stub(LichTrinh, 'count', async () => 0);

    // Giảng viên không có quyền tạo môn
    const gvCreate = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/mon-hoc',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { ma_mon: 'IT101', ten_mon: 'Lập trình', so_tin_chi: 3, phong_ban_id: UUIDS.DEPT_CNTT },
    });
    assert.equal(gvCreate.status, 403);

    // Trưởng khoa CNTT không được tạo môn cho Khoa khác
    const tkOther = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/mon-hoc',
      headers: { authorization: `Bearer ${signAccessToken(tk)}` },
      body: { ma_mon: 'KT101', ten_mon: 'Kế toán', so_tin_chi: 3, phong_ban_id: UUIDS.DEPT_KHAC },
    });
    assert.equal(tkOther.status, 403);

    // Đào tạo tạo môn với tín chỉ sai (0) -> 400
    const badCredits = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/mon-hoc',
      headers: { authorization: `Bearer ${signAccessToken(daoTao)}` },
      body: { ma_mon: 'IT101', ten_mon: 'Nhập môn Lập trình', so_tin_chi: 0, phong_ban_id: UUIDS.DEPT_CNTT },
    });
    assert.equal(badCredits.status, 400);

    // Đào tạo tạo môn hợp lệ -> 201
    const okCreate = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/mon-hoc',
      headers: { authorization: `Bearer ${signAccessToken(daoTao)}` },
      body: { ma_mon: 'IT101', ten_mon: 'Nhập môn Lập trình', so_tin_chi: 3, phong_ban_id: UUIDS.DEPT_CNTT },
    });
    assert.equal(okCreate.status, 201);
    assert.equal(okCreate.body.success, true);
  });
});
