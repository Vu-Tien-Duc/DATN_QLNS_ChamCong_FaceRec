// Kiểm thử Luồng 4: Ca làm việc, Ngày nghỉ lễ, Lịch trình giảng dạy & Gom khối ca dạy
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

const { CaLamViec, NgayNghiLe, LichTrinh, NgoaiLeLichTrinh, DonNghiPhep } = require('../models');
const { gomKhoiCaDay, LOAI_GIANG_DAY, LOAI_HANH_CHINH } = require('../utils/gomKhoiCaDay.utils');
const {
  assertNotSelfModifyingSchedule,
  isSameRoom,
  checkPeriodOrTimeOverlap,
  detectScheduleConflicts,
} = require('../services/nhanSu/lichTrinhXungDot.helper');
const caLamViecRoutes = require('../routes/caLamViec.routes');
const ngayNghiLeRoutes = require('../routes/ngayNghiLe.routes');
const lichTrinhRoutes = require('../routes/lichTrinh.routes');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

describe('1. Gom khối ca dạy liên tiếp (gomKhoiCaDay)', () => {
  it('gộp hai ca giảng dạy liên tiếp cùng cơ sở cách <= 15 phút và tách khi khác cơ sở', () => {
    const blocksSameCampus = gomKhoiCaDay([
      {
        id: 'lt-1',
        loai: LOAI_GIANG_DAY,
        ca_id: UUIDS.SHIFT_1,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        co_so: 'Cơ sở 1',
        phong_hoc: 'A101',
        so_tiet: 3,
      },
      {
        id: 'lt-2',
        loai: LOAI_GIANG_DAY,
        ca_id: UUIDS.SHIFT_2,
        gio_bat_dau: '09:40',
        gio_ket_thuc: '11:20',
        co_so: 'cơ sở 1',
        phong_hoc: 'A102',
        so_tiet: 2,
      },
    ]);
    assert.equal(blocksSameCampus.length, 1);
    assert.equal(blocksSameCampus[0].so_tiet, 5);
    assert.equal(blocksSameCampus[0].so_ca, 2);
    assert.deepEqual(blocksSameCampus[0].ds_lich_trinh_id, ['lt-1', 'lt-2']);
    assert.equal(blocksSameCampus[0].gio_bat_dau, '07:00');
    assert.equal(blocksSameCampus[0].gio_ket_thuc, '11:20');

    const blocksDiffCampus = gomKhoiCaDay([
      { id: 'lt-1', loai: LOAI_GIANG_DAY, gio_bat_dau: '07:00', gio_ket_thuc: '09:30', co_so: 'Cơ sở 1', so_tiet: 3 },
      { id: 'lt-2', loai: LOAI_GIANG_DAY, gio_bat_dau: '09:35', gio_ket_thuc: '11:20', co_so: 'Cơ sở 2', so_tiet: 2 },
    ]);
    assert.equal(blocksDiffCampus.length, 2);
  });

  it('không gộp ca hành chính với ca giảng dạy dù liền kề nhau', () => {
    const blocks = gomKhoiCaDay([
      { id: 'hc-1', loai: LOAI_HANH_CHINH, gio_bat_dau: '08:00', gio_ket_thuc: '12:00', co_so: 'CS1', so_tiet: 0 },
      { id: 'lt-1', loai: LOAI_GIANG_DAY, gio_bat_dau: '12:05', gio_ket_thuc: '14:30', co_so: 'CS1', so_tiet: 3 },
    ]);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].loai, LOAI_HANH_CHINH);
    assert.equal(blocks[1].loai, LOAI_GIANG_DAY);
  });
});

describe('2. Kiểm tra xung đột lịch trình & Phân quyền tự sửa lịch', () => {
  it('so sánh trùng phòng học vật lý và trùng khung giờ / tiết học', () => {
    assert.equal(isSameRoom('Phòng A101', 'a101'), true);
    assert.equal(isSameRoom('Giảng đường B2', 'Phòng B2'), true);
    assert.equal(isSameRoom('A101', 'A102'), false);

    assert.equal(
      checkPeriodOrTimeOverlap(
        { gio_bat_dau: '07:30', gio_ket_thuc: '09:30' },
        { gio_bat_dau: '09:00', gio_ket_thuc: '11:00' }
      ),
      true
    );
    assert.equal(
      checkPeriodOrTimeOverlap(
        { gio_bat_dau: '07:30', gio_ket_thuc: '09:30' },
        { gio_bat_dau: '09:30', gio_ket_thuc: '11:30' }
      ),
      false
    );
  });

  it('chặn dao_tao hoặc truong_khoa tự tạo/sửa lịch của chính mình (403) và phát hiện trùng giảng viên/phòng', async () => {
    const daoTao = makeUser({ id: UUIDS.DAO_TAO, vai_tro_chinh: 'dao_tao' });
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });

    assert.throws(
      () => assertNotSelfModifyingSchedule([UUIDS.DAO_TAO], daoTao, 'tạo mới'),
      (err) => err.statusCode === 403 && err.errorCode === 'SCHEDULE_SELF_MODIFY_FORBIDDEN'
    );
    assert.doesNotThrow(() => assertNotSelfModifyingSchedule([UUIDS.ADMIN], admin, 'tạo mới'));

    stub(LichTrinh, 'findAll', async () => [
      {
        id: UUIDS.SCHEDULE_1,
        nguoi_dung_id: UUIDS.GIANG_VIEN,
        phong_hoc: 'Phòng A101',
        la_truc_tuyen: false,
        thu_trong_tuan: 1,
        tiet_bat_dau: 1,
        so_tiet: 3,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        ngay_bat_dau: '2026-09-01',
        ngay_ket_thuc: '2026-12-31',
        lap_lai_hang_tuan: true,
        ngoai_le: [],
        giang_vien: { ho_ten: 'GV A' },
        mon_hoc: { ten_mon: 'Toán' },
      },
    ]);
    stub(NgoaiLeLichTrinh, 'findAll', async () => []);
    stub(DonNghiPhep, 'findAll', async () => []);

    await assert.rejects(
      () =>
        detectScheduleConflicts({
          nguoi_dung_id: UUIDS.GIANG_VIEN,
          phong_hoc: 'A202',
          thu_trong_tuan: 1,
          tiet_bat_dau: 2,
          so_tiet: 2,
          gio_bat_dau: '07:50',
          gio_ket_thuc: '09:30',
          ngay_bat_dau: '2026-09-07',
          ngay_ket_thuc: '2026-10-05',
          lap_lai_hang_tuan: true,
        }),
      (err) => err.statusCode === 409
    );
  });
});

describe('3. Routes /api/ca-lam-viec, /api/ngay-nghi-le & /api/lich-trinh', () => {
  it('chặn giảng viên thao tác CRUD ca làm việc & ngày nghỉ lễ (403), cho phép GET (200)', async () => {
    const appShift = createMountedApp('/api/ca-lam-viec', caLamViecRoutes);
    const appHoliday = createMountedApp('/api/ngay-nghi-le', ngayNghiLeRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(CaLamViec, 'findAll', async () => []);
    stub(NgayNghiLe, 'findAll', async () => []);

    const getShiftRes = await dispatchRequest(appShift, {
      method: 'GET',
      url: '/api/ca-lam-viec',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(getShiftRes.status, 200);

    const postShiftBlocked = await dispatchRequest(appShift, {
      method: 'POST',
      url: '/api/ca-lam-viec',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { ten_ca: 'Ca thử', gio_bat_dau: '08:00', gio_ket_thuc: '10:00' },
    });
    assert.equal(postShiftBlocked.status, 403);

    const postHolidayBlocked = await dispatchRequest(appHoliday, {
      method: 'POST',
      url: '/api/ngay-nghi-le',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { ten_ngay_le: 'Nghỉ lễ', ngay_bat_dau: '2026-09-02', ngay_ket_thuc: '2026-09-02' },
    });
    assert.equal(postHolidayBlocked.status, 403);
  });

  it('chặn giảng viên tạo lịch trình (403) và cho phép xem lịch hôm nay (/hom-nay)', async () => {
    const app = createMountedApp('/api/lich-trinh', lichTrinhRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(LichTrinh, 'findAll', async () => []);
    stub(NgoaiLeLichTrinh, 'findAll', async () => []);
    stub(DonNghiPhep, 'findAll', async () => []);
    stub(NgayNghiLe, 'findOne', async () => null);

    const postBlocked = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/lich-trinh',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { nguoi_dung_id: gv.id },
    });
    assert.equal(postBlocked.status, 403);

    const todayRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/lich-trinh/hom-nay',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(todayRes.status, 200);
    assert.equal(todayRes.body.success, true);
  });
});
