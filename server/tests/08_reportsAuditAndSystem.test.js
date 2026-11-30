// Kiểm thử Luồng 8: Báo cáo thống kê, Nhật ký kiểm toán, Cấu hình hệ thống & Thông báo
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
  NhatKyChamCong,
  DonNghiPhep,
  NhatKyKiemToan,
  CauHinhHeThong,
  NgayNghiLe,
  NgoaiLeLichTrinh,
  VaiTroNguoiDung,
  LichTrinh,
} = require('../models');
const { getAttendanceReportData } = require('../services/baoCao/baoCao.service');
const { getAuditLogs } = require('../services/heThong/nhatKyKiemToan.service');
const baoCaoRoutes = require('../routes/baoCao.routes');
const auditRoutes = require('../routes/nhatKyKiemToan.routes');
const configRoutes = require('../routes/cauHinhHeThong.routes');
const thongBaoRoutes = require('../routes/thongBao.routes');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

describe('1. Báo cáo chấm công (/api/bao-cao)', () => {
  it('chặn giảng viên xem /hang-thang (403) và validate UUID trên getAttendanceReportData', async () => {
    const app = createMountedApp('/api/bao-cao', baoCaoRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);

    const monthlyBlocked = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/bao-cao/hang-thang?thang=11&nam=2026',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(monthlyBlocked.status, 403);

    await assert.rejects(
      () => getAttendanceReportData({ nguoi_dung_id: 'invalid-uuid', currentUser: gv }),
      (err) => err.statusCode === 400 && err.errorCode === 'INVALID_USER_ID'
    );

    stub(NhatKyChamCong, 'findAll', async () => []);
    stub(DonNghiPhep, 'findAll', async () => []);
    stub(NgayNghiLe, 'findAll', async () => []);
    const reportRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/bao-cao/cham-cong?tu_ngay=2026-11-01&den_ngay=2026-11-30',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.body.success, true);
  });
});

describe('2. Nhật ký kiểm toán (/api/nhat-ky-kiem-toan)', () => {
  it('chỉ cho phép Admin & BGH xem nhật ký kiểm toán; chặn TCCB & Giảng viên (403)', async () => {
    const app = createMountedApp('/api/nhat-ky-kiem-toan', auditRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    const tccb = makeUser({ id: UUIDS.TCCB, vai_tro_chinh: 'tccb' });
    const bgh = makeUser({ id: UUIDS.BGH, vai_tro_chinh: 'bgh' });

    stubAuthAndTx(stub, (id) => {
      if (id === gv.id) return gv;
      if (id === tccb.id) return tccb;
      return bgh;
    });
    stub(NhatKyKiemToan, 'findAndCountAll', async () => ({ count: 0, rows: [] }));
    stub(NhatKyKiemToan, 'count', async () => 0);

    assert.equal(
      (await dispatchRequest(app, {
        method: 'GET',
        url: '/api/nhat-ky-kiem-toan',
        headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      })).status,
      403
    );

    assert.equal(
      (await dispatchRequest(app, {
        method: 'GET',
        url: '/api/nhat-ky-kiem-toan',
        headers: { authorization: `Bearer ${signAccessToken(tccb)}` },
      })).status,
      403
    );

    assert.equal(
      (await dispatchRequest(app, {
        method: 'GET',
        url: '/api/nhat-ky-kiem-toan',
        headers: { authorization: `Bearer ${signAccessToken(bgh)}` },
      })).status,
      200
    );
  });

  it('từ chối khoảng thời gian ngược (tu_ngay > den_ngay) và UUID người thực hiện sai', async () => {
    await assert.rejects(
      () => getAuditLogs({ tu_ngay: '2026-12-10', den_ngay: '2026-11-01' }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => getAuditLogs({ nguoi_thuc_hien_id: 'not-a-uuid' }),
      (err) => err.statusCode === 400
    );
  });
});

describe('3. Cấu hình hệ thống (/api/he-thong/cau-hinh) & Thông báo (/api/thong-bao)', () => {
  it('chặn BGH & Giảng viên truy cập cấu hình hệ thống (403) và mask API key khi Admin xem', async () => {
    const app = createMountedApp('/api/he-thong', configRoutes);
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });
    const bgh = makeUser({ id: UUIDS.BGH, vai_tro_chinh: 'bgh' });

    stubAuthAndTx(stub, (id) => (id === admin.id ? admin : bgh));
    stub(CauHinhHeThong, 'findAll', async () => [
      {
        khoa_cau_hinh: 'GEMINI_API_KEY',
        gia_tri: 'AIzaSySecretKeyValue123456',
        nhom: 'AI',
        mo_ta: 'Gemini Key',
        toJSON() { return { ...this }; },
      },
    ]);

    const bghRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/he-thong/cau-hinh',
      headers: { authorization: `Bearer ${signAccessToken(bgh)}` },
    });
    assert.equal(bghRes.status, 403);

    const adminRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/he-thong/cau-hinh',
      headers: { authorization: `Bearer ${signAccessToken(admin)}` },
    });
    assert.equal(adminRes.status, 200);
    const geminiItem = adminRes.body.data.find((x) => x.khoa_cau_hinh === 'GEMINI_API_KEY');
    assert.ok(geminiItem);
    assert.ok(String(geminiItem.gia_tri).includes('****'));
    assert.equal(String(geminiItem.gia_tri).includes('AIzaSySecretKeyValue'), false);
  });

  it('endpoint /api/thong-bao yêu cầu đăng nhập và trả dữ liệu hợp lệ', async () => {
    const app = createMountedApp('/api/thong-bao', thongBaoRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(DonNghiPhep, 'findAll', async () => []);
    stub(NhatKyChamCong, 'findAll', async () => []);
    stub(LichTrinh, 'findAll', async () => []);
    stub(VaiTroNguoiDung, 'findAll', async () => []);
    stub(NgayNghiLe, 'findOne', async () => null);
    stub(NgoaiLeLichTrinh, 'findAll', async () => []);

    const unauth = await dispatchRequest(app, { method: 'GET', url: '/api/thong-bao' });
    assert.equal(unauth.status, 401);

    const okRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/thong-bao',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
  });
});
