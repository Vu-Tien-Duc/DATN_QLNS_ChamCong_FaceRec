// Kiểm thử Luồng 1: Xác thực (Đăng nhập, Token Rotation, Blacklist Logout), RBAC & Phân quyền chi tiết
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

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
  NguoiDung,
  MauKhuonMat,
  MaLamMoi,
  NhatKyKiemToan,
} = require('../models');
const { PERMISSIONS, getEffectivePermissions, hasPermission } = require('../config/permissions');
const { ROLES, normalizeRole, getActiveUserRoles, hasAnyActiveRole, isSystemAdminUser } = require('../utils/vaiTro.utils');
const { revokeToken } = require('../utils/thuHoiToken');
const { deleteGraceToken } = require('../config/redis');
const xacThucRoutes = require('../routes/xacThuc.routes');
const authService = require('../services/heThong/xacThuc.service');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
  authService.rotationGraceCache.clear();
  authService.loginFailureMap.clear();
  authService.otpCooldownMap.clear();
});

describe('1. RBAC Matrix & Effective Permissions', () => {
  it('chuẩn hóa vai trò và tách vai trò hiệu lực theo khoảng thời gian', () => {
    assert.equal(normalizeRole(' Truong-Khoa '), 'truong_khoa');
    assert.equal(normalizeRole('DAO_TAO'), 'dao_tao');

    const user = makeUser({
      vai_tro_chinh: 'giang_vien',
      danh_sach_vai_tro: [
        { ma_vai_tro: 'truong_bo_mon', tu_ngay: '2020-01-01', den_ngay: '2099-12-31' },
        { ma_vai_tro: 'truong_khoa', tu_ngay: '2020-01-01', den_ngay: '2021-01-01' }, // Đã hết hạn
        { ma_vai_tro: 'bgh', tu_ngay: '2099-01-01', den_ngay: '2099-12-31' }, // Chưa đến hạn
      ],
    });

    const active = getActiveUserRoles(user);
    assert.equal(active.has(ROLES.GIANG_VIEN), true);
    assert.equal(active.has(ROLES.TRUONG_BO_MON), true);
    assert.equal(active.has(ROLES.TRUONG_KHOA), false);
    assert.equal(active.has(ROLES.BGH), false);
    assert.equal(hasAnyActiveRole(user, [ROLES.TRUONG_BO_MON]), true);
    assert.equal(isSystemAdminUser(user), false);
  });

  it('cấp quyền DON_TU_DUYET_CAP_1 và LICH_XEP_LICH cho Phó khoa khi được ủy quyền', () => {
    const phoKhoaNormal = makeUser({
      vai_tro_chinh: ROLES.PHO_KHOA,
      danh_sach_vai_tro: [{ ma_vai_tro: ROLES.PHO_KHOA, duoc_uy_quyen: false }],
    });
    assert.equal(hasPermission(phoKhoaNormal, PERMISSIONS.DON_TU_DUYET_CAP_1), false);
    assert.equal(hasPermission(phoKhoaNormal, PERMISSIONS.LICH_XEP_LICH), false);

    const phoKhoaDelegated = makeUser({
      vai_tro_chinh: ROLES.PHO_KHOA,
      danh_sach_vai_tro: [{ ma_vai_tro: ROLES.PHO_KHOA, duoc_uy_quyen: true }],
    });
    assert.equal(hasPermission(phoKhoaDelegated, PERMISSIONS.DON_TU_DUYET_CAP_1), true);
    assert.equal(hasPermission(phoKhoaDelegated, PERMISSIONS.LICH_XEP_LICH), true);
  });

  it('Phòng Đào tạo (dao_tao) có quyền xếp lịch nhưng không có quyền lập lương hoặc cấu hình hệ thống', () => {
    const daoTao = makeUser({ vai_tro_chinh: ROLES.DAO_TAO });
    const perms = getEffectivePermissions(daoTao);
    assert.equal(perms.has(PERMISSIONS.LICH_XEP_LICH), true);
    assert.equal(perms.has(PERMISSIONS.LICH_XEM_DON_VI), true);
    assert.equal(perms.has(PERMISSIONS.LICH_DAY_BU), true);
    assert.equal(perms.has(PERMISSIONS.LUONG_LAP_BANG), false);
    assert.equal(perms.has(PERMISSIONS.HE_THONG_CAU_HINH), false);
  });
});

describe('2. Auth Routes & Token Security', () => {
  it('từ chối truy cập GET /ho-so khi thiếu token, token giả mạo, hoặc token đã thu hồi', async () => {
    const app = createMountedApp('/api/xac-thuc', xacThucRoutes);

    const rNoTok = await dispatchRequest(app, { method: 'GET', url: '/api/xac-thuc/ho-so' });
    assert.equal(rNoTok.status, 401);

    const rBadTok = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/xac-thuc/ho-so',
      headers: { authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(rBadTok.status, 401);

    const user = makeUser();
    stubAuthAndTx(stub, user);
    const token = signAccessToken(user);
    revokeToken(token, Math.floor(Date.now() / 1000) + 300);

    const rRevoked = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/xac-thuc/ho-so',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(rRevoked.status, 401);
  });

  it('từ chối tài khoản bị vô hiệu hóa (403) và phiên token cũ hơn phien_ban_token (401)', async () => {
    const app = createMountedApp('/api/xac-thuc', xacThucRoutes);
    const disabledUser = makeUser({ kich_hoat: false });
    stubAuthAndTx(stub, disabledUser);
    const resDisabled = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/xac-thuc/ho-so',
      headers: { authorization: `Bearer ${signAccessToken(disabledUser)}` },
    });
    assert.equal(resDisabled.status, 403);
    assert.equal(resDisabled.body.errorCode, 'ACCOUNT_DISABLED');

    const bumpedUser = makeUser({ phien_ban_token: 3 });
    stubAuthAndTx(stub, bumpedUser);
    const staleToken = jwt.sign(
      { id: bumpedUser.id, vai_tro_chinh: 'giang_vien', phien_ban_token: 1 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const resStale = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/xac-thuc/ho-so',
      headers: { authorization: `Bearer ${staleToken}` },
    });
    assert.equal(resStale.status, 401);
    assert.equal(resStale.body.errorCode, 'SESSION_REVOKED');
  });

  it('đăng nhập thành công với email & mật khẩu đúng, từ chối mật khẩu sai và trả về 200 ở /ho-so', async () => {
    const app = createMountedApp('/api/xac-thuc', xacThucRoutes);
    const passHash = await bcrypt.hash('MatKhau@123', 4);
    const user = makeUser({
      email: 'gv@ntu-edu.vn',
      mat_khau_ma_hoa: passHash,
      ho_so: { tham_nien_nam: 5 },
      don_vi_chinh: { id: UUIDS.DEPT_CNTT, ten_phong_ban: 'Khoa CNTT', ma_phong_ban: 'CNTT' },
    });

    stubAuthAndTx(stub, user);
    stub(NguoiDung, 'scope', () => NguoiDung);
    stub(NguoiDung, 'findOne', async () => user);
    stub(NguoiDung, 'update', async () => [1]);
    stub(MauKhuonMat, 'findOne', async () => null);
    stub(MaLamMoi, 'destroy', async () => 1);
    stub(MaLamMoi, 'create', async (data) => ({ id: 'rf-1', ...data }));
    stub(NhatKyKiemToan, 'create', async (data) => data);

    const badLogin = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/xac-thuc/dang-nhap',
      body: { email: 'gv@ntu-edu.vn', mat_khau: 'SaiMatKhau' },
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/xac-thuc/dang-nhap',
      body: { email: 'gv@ntu-edu.vn', mat_khau: 'MatKhau@123' },
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.body.success, true);
    assert.ok(goodLogin.body.data?.token);
    assert.ok(goodLogin.body.data?.ma_lam_moi);
    assert.equal(goodLogin.body.data?.nguoi_dung?.mat_khau_ma_hoa, undefined);

    const profileRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/xac-thuc/ho-so',
      headers: { authorization: `Bearer ${goodLogin.body.data.token}` },
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.email, 'gv@ntu-edu.vn');
  });

  it('xoay vòng Refresh Token hợp lệ và phát hiện tái sử dụng bất hợp pháp', async () => {
    const app = createMountedApp('/api/xac-thuc', xacThucRoutes);
    const user = makeUser();
    stubAuthAndTx(stub, user);
    stub(NguoiDung, 'increment', async () => [[], 1]);
    stub(MauKhuonMat, 'findOne', async () => null);
    stub(NhatKyKiemToan, 'create', async (d) => d);

    let storedRecord = null;
    stub(MaLamMoi, 'create', async (d) => {
      storedRecord = {
        ...d,
        da_su_dung: false,
        het_han_luc: new Date(Date.now() + 86400000),
        save: async function saveMock() { return this; },
      };
      return storedRecord;
    });
    stub(MaLamMoi, 'findOne', async ({ where }) => {
      if (storedRecord && storedRecord.chuoi_token === where.chuoi_token) {
        return {
          ...storedRecord,
          save: async function saveMock() {
            storedRecord.da_su_dung = this.da_su_dung;
            storedRecord.thoi_diem_su_dung = this.thoi_diem_su_dung;
            return this;
          },
        };
      }
      return null;
    });
    let destroyed = false;
    stub(MaLamMoi, 'destroy', async () => {
      destroyed = true;
      return 1;
    });

    const rfSecret = process.env.REFRESH_TOKEN_SECRET;
    const oldRefreshToken = jwt.sign(
      { id: user.id, tokenFamily: 'fam-1', type: 'refresh' },
      rfSecret,
      { expiresIn: '7d' }
    );
    const oldHash = require('node:crypto').createHash('sha256').update(oldRefreshToken).digest('hex');
    await MaLamMoi.create({
      chuoi_token: oldHash,
      nguoi_dung_id: user.id,
      ma_nhom_token: 'fam-1',
    });
    const originalRecord = storedRecord;

    const refreshRes = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/xac-thuc/lam-moi-token',
      body: { ma_lam_moi: oldRefreshToken },
    });
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data?.token);
    assert.ok(refreshRes.body.data?.ma_lam_moi);
    assert.equal(originalRecord.da_su_dung, true);

    // Giả lập hết grace window 15s và kẻ tấn công dùng lại oldRefreshToken -> REPLAY_ATTACK_DETECTED (403)
    authService.rotationGraceCache.clear();
    await deleteGraceToken(oldHash);
    originalRecord.thoi_diem_su_dung = new Date(Date.now() - 20000);
    storedRecord = originalRecord;
    const replayRes = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/xac-thuc/lam-moi-token',
      body: { ma_lam_moi: oldRefreshToken },
    });
    assert.equal(replayRes.status, 403);
    assert.equal(destroyed, true);
  });
});
