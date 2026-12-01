// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Báo cáo chấm công, Nhật ký kiểm toán, Cấu hình & Thông báo
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Báo cáo chấm công (/api/bao-cao)', () => {
  it('chặn Giảng viên xem /hang-thang (403), validate UUID và cho phép Admin/TCCB xem báo cáo', async () => {
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien' });
    const { token: tccbToken } = await ctx.createRealUser({ vai_tro_chinh: 'tccb' });

    const gvMonthly = await ctx.requestJson('GET', '/api/bao-cao/hang-thang', { token: gvToken });
    assert.equal(gvMonthly.status, 403);

    const badUuid = await ctx.requestJson('GET', '/api/bao-cao/cham-cong?don_vi_id=invalid-uuid', {
      token: tccbToken,
    });
    assert.equal(badUuid.status, 400);

    const okReport = await ctx.requestJson('GET', '/api/bao-cao/cham-cong?tu_ngay=2026-11-01&den_ngay=2026-11-30', {
      token: tccbToken,
    });
    assert.equal(okReport.status, 200);
  });
});

describe('2. Nhật ký kiểm toán (/api/nhat-ky-kiem-toan)', () => {
  it('chỉ Admin & BGH được xem nhật ký và kiểm tra toàn vẹn chuỗi băm SHA-256; từ chối tham số sai', async () => {
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { token: tccbToken } = await ctx.createRealUser({ vai_tro_chinh: 'tccb' });
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien' });

    assert.equal((await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan', { token: tccbToken })).status, 403);
    assert.equal((await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan', { token: gvToken })).status, 403);

    const badRange = await ctx.requestJson(
      'GET',
      '/api/nhat-ky-kiem-toan?tu_ngay=2026-12-10&den_ngay=2026-12-01',
      { token: adminToken }
    );
    assert.equal(badRange.status, 400);

    const badActor = await ctx.requestJson(
      'GET',
      '/api/nhat-ky-kiem-toan?nguoi_thuc_hien_id=not-uuid',
      { token: adminToken }
    );
    assert.equal(badActor.status, 400);

    const okLogs = await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan?gioi_han=5', { token: adminToken });
    assert.equal(okLogs.status, 200);

    const integrity = await ctx.requestJson('GET', '/api/nhat-ky-kiem-toan/xac-minh-toan-ven', {
      token: adminToken,
    });
    assert.equal(integrity.status, 200);
  });
});

describe('3. Cấu hình hệ thống, Thông báo & Danh bạ công khai', () => {
  it('chặn BGH & Giảng viên truy cập /api/he-thong/cau-hinh (403) và cho phép Admin đọc', async () => {
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { token: bghToken } = await ctx.createRealUser({ vai_tro_chinh: 'bgh' });
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien' });

    assert.equal((await ctx.requestJson('GET', '/api/he-thong/cau-hinh', { token: bghToken })).status, 403);
    assert.equal((await ctx.requestJson('GET', '/api/he-thong/cau-hinh', { token: gvToken })).status, 403);

    const adminCfg = await ctx.requestJson('GET', '/api/he-thong/cau-hinh', { token: adminToken });
    assert.equal(adminCfg.status, 200);
    assert.ok(Array.isArray(adminCfg.body.data));

    const notiRes = await ctx.requestJson('GET', '/api/thong-bao', { token: gvToken });
    assert.equal(notiRes.status, 200);

    const publicRes = await ctx.requestJson('GET', '/api/cong-khai/giang-vien');
    assert.equal(publicRes.status, 200);
  });
});
