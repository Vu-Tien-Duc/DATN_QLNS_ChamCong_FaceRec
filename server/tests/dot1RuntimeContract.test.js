// Kiểm thử runtime contract trên Express app thật + SQL Server test DB (DATN_QLNS_ChamCong_FaceRec_test)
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

describe('Đợt 1 — Runtime API Contract trên Express app thật và Test SQL Server', () => {
  it('1. Health endpoints trả 200 OK, database CONNECTED và header chống cache trên /api/*', async () => {
    for (const path of ['/suc-khoe', '/api/suc-khoe', '/api/health']) {
      const res = await ctx.requestJson('GET', path);
      assert.equal(res.status, 200, `${path} phải trả 200`);
      assert.equal(res.body.status, 'OK');
      assert.equal(res.body.backend, 'RUNNING');
      assert.equal(res.body.database, 'CONNECTED');
      assert.equal(res.body.databaseConnected, true);
      if (path.startsWith('/api')) {
        assert.ok(String(res.headers.get('cache-control') || '').includes('no-store'));
        assert.equal(res.headers.get('etag'), null);
      }
    }
  });

  it('2. Chuẩn hóa lỗi tập trung: 404 RESOURCE_NOT_FOUND, 400 INVALID_JSON_BODY, 401 AUTH_TOKEN_INVALID & 403 RBAC', async () => {
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien' });

    // 404 trên đường dẫn API không tồn tại
    const notFoundRes = await ctx.requestJson('GET', '/api/duong-dan-khong-ton-tai-dot1');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.success, false);
    assert.equal(notFoundRes.body.data, null);
    assert.equal(notFoundRes.body.errorCode, 'RESOURCE_NOT_FOUND');

    // Malformed JSON -> 400 INVALID_JSON_BODY từ normalizeHttpError
    const badJsonRes = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": "broken',
    });
    assert.equal(badJsonRes.status, 400);
    assert.equal(badJsonRes.body.success, false);
    assert.equal(badJsonRes.body.errorCode, 'INVALID_JSON_BODY');

    // Thiếu token -> 401
    const noAuthRes = await ctx.requestJson('GET', '/api/nguoi-dung');
    assert.equal(noAuthRes.status, 401);
    assert.equal(noAuthRes.body.success, false);

    // Token giả mạo -> 401
    const badJwtRes = await ctx.requestJson('GET', '/api/nguoi-dung', {
      token: 'invalid.jwt.token',
    });
    assert.equal(badJwtRes.status, 401);
    assert.equal(badJwtRes.body.success, false);

    // Giảng viên gọi endpoint chỉ dành cho Admin -> 403
    const forbiddenRes = await ctx.requestJson('GET', '/api/he-thong/cau-hinh', {
      token: gvToken,
    });
    assert.equal(forbiddenRes.status, 403);
    assert.equal(forbiddenRes.body.success, false);
  });

  it('3. Contract thật Auth, Danh mục, ServiceError (400/404/409), Liveness & File download', async () => {
    const tag = ctx.uniqueTag();
    const dept = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const { user: adminUser, token: adminToken } = await ctx.createRealUser({
      vai_tro_chinh: 'admin',
      don_vi_chinh_id: dept.id,
    });
    const { user: gvUser, token: gvToken, passwordPlain } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: dept.id,
    });

    // Đăng nhập thật qua HTTP
    const loginRes = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: gvUser.email, mat_khau: passwordPlain },
    });
    assert.equal(loginRes.status, 200, JSON.stringify(loginRes.body));
    assert.equal(loginRes.body.success, true);
    assert.equal(loginRes.body.errorCode, null);
    assert.ok(loginRes.body.data.token);
    assert.ok(loginRes.body.data.ma_lam_moi);
    assert.equal(loginRes.body.data.nguoi_dung.id, gvUser.id);

    const activeGvToken = loginRes.body.data.token;

    // Token cũ trước phiên login bị vô hiệu hóa do phien_ban_token tăng -> 401
    const staleTokenRes = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', { token: gvToken });
    assert.equal(staleTokenRes.status, 401);

    // Lấy hồ sơ bản thân với token mới
    const profileRes = await ctx.requestJson('GET', '/api/xac-thuc/ho-so', {
      token: activeGvToken,
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.success, true);
    assert.equal(profileRes.body.data.email, gvUser.email);

    // Lấy danh sách người dùng, phòng ban, ca làm việc & danh bạ công khai
    const [usersRes, deptsRes, shiftsRes, publicFacultyRes] = await Promise.all([
      ctx.requestJson('GET', '/api/nguoi-dung?gioi_han=5', { token: adminToken }),
      ctx.requestJson('GET', '/api/phong-ban?cay=false', { token: adminToken }),
      ctx.requestJson('GET', '/api/ca-lam-viec', { token: adminToken }),
      ctx.requestJson('GET', '/api/cong-khai/giang-vien'),
    ]);
    for (const r of [usersRes, deptsRes, shiftsRes]) {
      assert.equal(r.status, 200);
      assert.equal(r.body.success, true);
      assert.equal(r.body.errorCode, null);
    }
    assert.equal(publicFacultyRes.status, 200);
    assert.equal(publicFacultyRes.body.success, true);
    assert.ok(publicFacultyRes.body.data !== undefined);

    // ServiceError 400 (UUID không hợp lệ) & 404 (không tìm thấy)
    const badUuidRes = await ctx.requestJson('GET', '/api/nguoi-dung/not-a-uuid', { token: adminToken });
    assert.equal(badUuidRes.status, 400);
    assert.equal(badUuidRes.body.success, false);

    const notFoundUserRes = await ctx.requestJson('GET', '/api/nguoi-dung/00000000-0000-4000-8000-000000000000', {
      token: adminToken,
    });
    assert.equal(notFoundUserRes.status, 404);
    assert.equal(notFoundUserRes.body.success, false);

    // Tạo ca làm việc thật và kiểm tra 409 khi trùng tên ca
    const shiftPayload = {
      ten_ca: `Ca Contract ${tag}`,
      gio_bat_dau: '07:15',
      gio_ket_thuc: '11:15',
      nguong_di_muon_phut: 15,
    };
    const createShiftRes = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: adminToken,
      body: shiftPayload,
    });
    assert.equal(createShiftRes.status, 201);
    assert.equal(createShiftRes.body.success, true);
    ctx.trackId('shiftIds', createShiftRes.body.data.id);

    const dupShiftRes = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: adminToken,
      body: shiftPayload,
    });
    assert.equal(dupShiftRes.status, 409);
    assert.equal(dupShiftRes.body.success, false);
    assert.equal(dupShiftRes.body.errorCode, 'SHIFT_004');

    // Liveness status + file 404 + face health
    const regStatusRes = await ctx.requestJson('GET', '/api/khuon-mat/trang-thai-dang-ky', { token: activeGvToken });
    assert.equal(regStatusRes.status, 200);
    assert.equal(regStatusRes.body.success, true);

    const missingFileRes = await ctx.requestJson('GET', '/api/tai-tep/tep/khong-ton-tai-dot1.pdf', {
      token: adminToken,
    });
    assert.equal(missingFileRes.status, 404);
    assert.equal(missingFileRes.body.success, false);

    const faceHealthRes = await ctx.requestJson('GET', '/api/khuon-mat/suc-khoe');
    assert.ok([200, 503].includes(faceHealthRes.status), `Unexpected face health status ${faceHealthRes.status}`);
    assert.ok(adminUser.id);
  });
});
