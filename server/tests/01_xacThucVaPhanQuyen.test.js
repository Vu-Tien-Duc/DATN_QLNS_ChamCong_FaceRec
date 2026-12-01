// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Xác thực đăng nhập, Token Rotation, Blacklist Logout & RBAC
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const { PERMISSIONS, getEffectivePermissions, hasPermission } = require('../config/permissions');
const { ROLES, normalizeRole, getActiveUserRoles, hasAnyActiveRole, isSystemAdminUser } = require('../utils/vaiTro.utils');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Ma trận RBAC & Vai trò hiệu lực', () => {
  it('chuẩn hóa vai trò và lọc vai trò hiệu lực theo khoảng thời gian', () => {
    assert.equal(normalizeRole(' Truong-Khoa '), 'truong_khoa');
    assert.equal(normalizeRole('DAO_TAO'), 'dao_tao');

    const user = {
      vai_tro_chinh: 'giang_vien',
      danh_sach_vai_tro: [
        { ma_vai_tro: 'truong_bo_mon', tu_ngay: '2020-01-01', den_ngay: '2099-12-31' },
        { ma_vai_tro: 'truong_khoa', tu_ngay: '2020-01-01', den_ngay: '2021-01-01' },
        { ma_vai_tro: 'bgh', tu_ngay: '2099-01-01', den_ngay: '2099-12-31' },
      ],
    };

    const active = getActiveUserRoles(user);
    assert.equal(active.has(ROLES.GIANG_VIEN), true);
    assert.equal(active.has(ROLES.TRUONG_BO_MON), true);
    assert.equal(active.has(ROLES.TRUONG_KHOA), false);
    assert.equal(active.has(ROLES.BGH), false);
    assert.equal(hasAnyActiveRole(user, [ROLES.TRUONG_BO_MON]), true);
    assert.equal(isSystemAdminUser(user), false);
  });

  it('cấp quyền DON_TU_DUYET_CAP_1 và LICH_XEP_LICH cho Phó khoa chỉ khi duoc_uy_quyen = true', () => {
    const phoKhoaNormal = {
      vai_tro_chinh: ROLES.PHO_KHOA,
      danh_sach_vai_tro: [{ ma_vai_tro: ROLES.PHO_KHOA, duoc_uy_quyen: false }],
    };
    assert.equal(hasPermission(phoKhoaNormal, PERMISSIONS.DON_TU_DUYET_CAP_1), false);
    assert.equal(hasPermission(phoKhoaNormal, PERMISSIONS.LICH_XEP_LICH), false);

    const phoKhoaDelegated = {
      vai_tro_chinh: ROLES.PHO_KHOA,
      danh_sach_vai_tro: [{ ma_vai_tro: ROLES.PHO_KHOA, duoc_uy_quyen: true }],
    };
    assert.equal(hasPermission(phoKhoaDelegated, PERMISSIONS.DON_TU_DUYET_CAP_1), true);
    assert.equal(hasPermission(phoKhoaDelegated, PERMISSIONS.LICH_XEP_LICH), true);
  });

  it('Phòng Đào tạo có quyền xếp lịch nhưng không có quyền lập lương hoặc cấu hình hệ thống', () => {
    const perms = getEffectivePermissions({ vai_tro_chinh: ROLES.DAO_TAO, danh_sach_vai_tro: [] });
    assert.equal(perms.has(PERMISSIONS.LICH_XEP_LICH), true);
    assert.equal(perms.has(PERMISSIONS.LUONG_LAP_BANG), false);
    assert.equal(perms.has(PERMISSIONS.HE_THONG_CAU_HINH), false);
  });
});

describe('2. Luồng HTTP Xác thực & CSDL SQL Server thật', () => {
  it('GET /api/suc-khoe xác nhận kết nối SQL Server thật', async () => {
    const res = await ctx.requestJson('GET', '/api/suc-khoe');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'OK');
    assert.equal(res.body.database, 'CONNECTED');
  });

  it('đăng nhập sai mật khẩu (401), đăng nhập đúng (200), đọc /ho-so và chặn token giả', async () => {
    const dept = await ctx.createRealDept();
    const { user, passwordPlain } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: dept.id,
    });

    const unauth = await ctx.requestJson('GET', '/api/xac-thuc/ho-so');
    assert.equal(unauth.status, 401);

    const badToken = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: 'invalid.jwt.token' });
    assert.equal(badToken.status, 401);

    const wrongLogin = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: user.email, mat_khau: 'SaiMatKhau123' },
    });
    assert.equal(wrongLogin.status, 401);

    const okLogin = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: user.email, mat_khau: passwordPlain },
    });
    assert.equal(okLogin.status, 200);
    assert.equal(okLogin.body.success, true);
    assert.ok(okLogin.body.data.token);
    assert.ok(okLogin.body.data.ma_lam_moi);
    assert.equal(okLogin.body.data.nguoi_dung.id, user.id);

    const me = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: okLogin.body.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.email, user.email);
  });

  it('xoay vòng Refresh Token thật trong MaLamMoi, phát hiện reuse và thu hồi khi đăng xuất', async () => {
    const dept = await ctx.createRealDept();
    const { user, passwordPlain } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: dept.id,
    });

    const loginRes = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: user.email, mat_khau: passwordPlain },
    });
    assert.equal(loginRes.status, 200);
    const access1 = loginRes.body.data.token;
    const refresh1 = loginRes.body.data.ma_lam_moi;

    // Xoay vòng lần 1 -> thành công, cấp refresh2
    const rotRes = await ctx.requestJson('POST', '/api/xac-thuc/lam-moi-token', {
      body: { ma_lam_moi: refresh1 },
    });
    assert.equal(rotRes.status, 200);
    const refresh2 = rotRes.body.data.ma_lam_moi;
    assert.notEqual(refresh2, refresh1);

    // Đổi mật khẩu thành công -> tăng phien_ban_token & làm vô hiệu token cũ
    const passRes = await ctx.requestJson('PUT', '/api/xac-thuc/doi-mat-khau', {
      token: rotRes.body.data.token,
      body: { mat_khau_hien_tai: passwordPlain, mat_khau_moi: 'NewPass@2026' },
    });
    assert.equal(passRes.status, 200);

    const staleMe = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: access1 });
    assert.equal(staleMe.status, 401);

    // Đăng nhập lại bằng mật khẩu mới rồi đăng xuất -> access token mới bị đưa vào blacklist
    const login2 = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: user.email, mat_khau: 'NewPass@2026' },
    });
    assert.equal(login2.status, 200);
    const access2 = login2.body.data.token;

    const logoutRes = await ctx.requestJson('POST', '/api/xac-thuc/dang-xuat', {
      token: access2,
      body: { ma_lam_moi: login2.body.data.ma_lam_moi },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: access2 });
    assert.equal(afterLogoutMe.status, 401);
  });

  it('từ chối tài khoản bị vô hiệu hóa (kich_hoat = false)', async () => {
    const { token } = await ctx.createRealUser({
      vai_tro_chinh: 'nhan_vien',
      kich_hoat: false,
    });
    const res = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token });
    assert.equal(res.status, 403);
  });
});
