// Kiểm thử tích hợp HTTP + SQL Server thật cho Đợt 7 — Auth rotation/logout, không có đường tải tệp bỏ qua quyền, Audit RBAC & Thông báo.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  if (ctx) {
    await ctx.teardown();
  }
});

describe('Đợt 7 — Runtime Auth Rotation/Logout, File Download Guards, Audit RBAC & Notifications', () => {
  it('1. Auth login, refresh token rotation, thu hồi token sau logout và bảo vệ thông báo/audit theo vai trò', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa Dot7 ${tag}`,
    });

    const { token: adminToken } = await ctx.createRealUser({
      vai_tro_chinh: 'admin',
      don_vi_chinh_id: khoa.id,
    });
    const gvPassword = 'Dot7Password@123';
    const { user: gv } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
      passwordPlain: gvPassword,
    });

    // 1a. Đăng nhập lấy accessToken + refreshToken (ma_lam_moi)
    const loginRes = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: gv.email, mat_khau: gvPassword },
    });
    assert.equal(loginRes.status, 200);
    const accessToken = loginRes.body?.data?.token || loginRes.body?.token;
    const refreshToken = loginRes.body?.data?.ma_lam_moi || loginRes.body?.ma_lam_moi;
    assert.ok(accessToken);
    assert.ok(refreshToken);

    // 1b. Gọi /api/xac-thuc/ho-so và /api/thong-bao hợp lệ
    const meRes = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: accessToken });
    assert.equal(meRes.status, 200);
    assert.equal(String(meRes.body?.data?.id), String(gv.id));

    const notifNoAuth = await ctx.requestJson('GET', '/api/thong-bao');
    assert.equal(notifNoAuth.status, 401);

    const notifRes = await ctx.requestJson('GET', '/api/thong-bao', { token: accessToken });
    assert.equal(notifRes.status, 200);
    assert.ok(Array.isArray(notifRes.body?.data?.danh_sach_thong_bao));

    // 1c. Refresh token rotation cấp cặp mới
    const refreshRes = await ctx.requestJson('POST', '/api/xac-thuc/lam-moi-token', {
      body: { ma_lam_moi: refreshToken },
    });
    assert.equal(refreshRes.status, 200);
    const rotatedAccess = refreshRes.body?.data?.token || refreshRes.body?.token;
    const rotatedRefresh = refreshRes.body?.data?.ma_lam_moi || refreshRes.body?.ma_lam_moi;
    assert.ok(rotatedAccess);
    assert.ok(rotatedRefresh);
    assert.notEqual(rotatedRefresh, refreshToken);

    // 1d. Audit RBAC: Giảng viên bị chặn 403 trên cả GET /api/nhat-ky-kiem-toan & /xac-minh-toan-ven; Admin truy cập 200
    const gvAudit = await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan', { token: rotatedAccess });
    assert.equal(gvAudit.status, 403);
    const gvAuditVerify = await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan/xac-minh-toan-ven', { token: rotatedAccess });
    assert.equal(gvAuditVerify.status, 403);

    const adminAudit = await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan?limit=5', { token: adminToken });
    assert.equal(adminAudit.status, 200);
    assert.ok(Array.isArray(adminAudit.body?.data?.logs));

    const adminAuditVerify = await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan/xac-minh-toan-ven?limit=20', {
      token: adminToken,
    });
    assert.equal(adminAuditVerify.status, 200);

    // 1e. Logout thu hồi access token ngay lập tức -> gọi lại /api/xac-thuc/ho-so bằng token cũ bị 401
    const logoutRes = await ctx.requestJson('POST', '/api/xac-thuc/dang-xuat', {
      token: rotatedAccess,
      body: { ma_lam_moi: rotatedRefresh },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: rotatedAccess });
    assert.equal(afterLogoutMe.status, 401);
  });

  it('2. Không có đường tải tệp bỏ qua quyền: chặn 401/403 trên mọi tuyến tải tệp nhạy cảm và chặn tên file độc hại', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa File ${tag}`,
    });
    const { token: gvToken } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
    });

    // Mọi tuyến tải tệp nhạy cảm không có token -> bắt buộc 401
    const sensitiveRoutes = [
      '/uploads/face-secret-123.jpg',
      '/uploads/faces/face-secret-123.jpg',
      '/api/uploads/attendance-secret-123.jpg',
      '/api/uploads/faces/face-secret-123.jpg',
      '/api/tai-tep/tep/face-secret-123.jpg',
      '/api/tai-tep/tep/secret-unlinked-doc.pdf',
    ];
    for (const routePath of sensitiveRoutes) {
      const res = await ctx.requestJson('GET', routePath);
      assert.equal(res.status, 401, `Tuyến ${routePath} không được bỏ qua xác thực`);
    }

    // Giảng viên thường gọi tệp nội bộ chưa liên kết (restricted_admin) hoặc face của người khác -> 403
    const gvRestricted = await ctx.requestJson('GET', '/api/tai-tep/tep/secret-unlinked-doc.pdf', {
      token: gvToken,
    });
    assert.equal(gvRestricted.status, 403);

    const gvOtherFace = await ctx.requestJson('GET', '/api/tai-tep/tep/face-other-user.jpg', {
      token: gvToken,
    });
    assert.equal(gvOtherFace.status, 403);

    // Chặn tên file sai định dạng / đuôi thực thi -> 400
    const badExt = await ctx.requestJson('GET', '/api/tai-tep/tep/evil-script.js', {
      token: gvToken,
    });
    assert.equal(badExt.status, 400);
  });
});
