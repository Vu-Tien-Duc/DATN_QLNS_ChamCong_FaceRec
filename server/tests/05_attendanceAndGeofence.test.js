// Kiểm thử Luồng 5: Điểm danh, Múi giờ VN, QR TOTP động, GPS Geofence & Quản trị chấm công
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

const { NhatKyChamCong } = require('../models');
const {
  getVietnamTime,
  getVietnamDayRange,
  calculateAttendanceStatus,
  calculateCheckOutStatus,
} = require('../utils/thoiGianChamCong.utils');
const {
  assertReliableGpsAccuracy,
  calculateDistanceMeters,
  verifyCampusNetwork,
  generateDynamicQRCode,
  verifyDynamicQRCode,
} = require('../utils/hoTroChamCong');
const { updateAttendanceByAdmin } = require('../services/chamCong/quanTriChamCong.service');
const chamCongRoutes = require('../routes/chamCong.routes');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

describe('1. Thời gian chấm công VN & tính trạng thái vào/tan ca', () => {
  it('chuẩn hóa múi giờ UTC+7 idempotent và xuất đúng phạm vi ngày VN', () => {
    const sampleUtc = new Date('2026-11-30T01:00:00.000Z'); // 08:00 giờ VN
    const vn1 = getVietnamTime(sampleUtc);
    const vn2 = getVietnamTime(vn1);
    assert.equal(vn1.getHours(), 8);
    assert.equal(vn2.getHours(), 8);

    const range = getVietnamDayRange(vn1);
    assert.equal(range.dateStr, '2026-11-30');
    assert.equal(range.startOfDay.toISOString(), '2026-11-29T17:00:00.000Z');
  });

  it('tính đúng trạng thái vào ca (on_time / late) và tan ca (early_leave / qua đêm)', () => {
    const shiftMorning = { gio_bat_dau: '08:00', gio_ket_thuc: '17:00' };
    const onTimeIn = new Date('2026-11-30T07:55:00+07:00');
    const lateIn = new Date('2026-11-30T08:15:00+07:00');

    assert.equal(calculateAttendanceStatus(onTimeIn, shiftMorning), 'on_time');
    assert.equal(calculateAttendanceStatus(lateIn, shiftMorning), 'late');

    // Về sớm khi ban đầu on_time -> early_leave
    const earlyOut = new Date('2026-11-30T16:30:00+07:00');
    const resEarly = calculateCheckOutStatus(earlyOut, shiftMorning, 'on_time');
    assert.equal(resEarly.finalStatus, 'early_leave');
    assert.equal(resEarly.isEarlyLeave, true);
    assert.equal(resEarly.earlyMinutes, 30);

    // Nếu ban đầu đã late mà về sớm -> vẫn giữ late
    const resLateEarly = calculateCheckOutStatus(earlyOut, shiftMorning, 'late');
    assert.equal(resLateEarly.finalStatus, 'late');

    // Ca qua đêm 22:00 -> 06:00, tan ca 06:05 không tính về sớm
    const nightShift = { gio_bat_dau: '22:00', gio_ket_thuc: '06:00' };
    const nightOut = new Date('2026-12-01T06:05:00+07:00');
    const resNight = calculateCheckOutStatus(nightOut, nightShift, 'on_time');
    assert.equal(resNight.isEarlyLeave, false);
    assert.equal(resNight.finalStatus, 'on_time');
  });
});

describe('2. GPS Accuracy, Haversine, IP Whitelist & QR TOTP động', () => {
  it('tính khoảng cách GPS Haversine, kiểm tra sai số GPS và dải mạng nội bộ', () => {
    const dSame = calculateDistanceMeters(20.965483, 105.729905, 20.965483, 105.729905);
    assert.equal(dSame, 0);

    assert.doesNotThrow(() => assertReliableGpsAccuracy(120));
    assert.throws(
      () => assertReliableGpsAccuracy(1500),
      (err) => err.statusCode === 400 && err.errorCode === 'GPS_ACCURACY_UNRELIABLE'
    );

    assert.equal(verifyCampusNetwork('127.0.0.1').isCampusIp, true);
    assert.equal(verifyCampusNetwork('192.168.1.50').isCampusIp, true);
    assert.equal(verifyCampusNetwork('8.8.8.8').isCampusIp, false);
  });

  it('tạo và xác minh chữ ký mã QR TOTP động; từ chối mã giả mạo', () => {
    const qr = generateDynamicQRCode({ roomId: 'A101' });
    assert.ok(qr.qrToken.includes('.'));
    assert.equal(qr.expiresIn, 20);

    const verified = verifyDynamicQRCode(qr.qrToken);
    assert.equal(verified.valid, true);
    assert.equal(verified.data.room, 'A101');

    const forged = verifyDynamicQRCode(`${qr.qrToken.split('.')[0]}.00000000000000000000000000000000`);
    assert.equal(forged.valid, false);
  });
});

describe('3. Bảo vệ kỳ công đã khóa & Routes /api/cham-cong', () => {
  it('không cho hiệu chỉnh bản ghi đã chốt sổ lương (da_chot = true) hoặc Trưởng khoa tự sửa công mình', async () => {
    const tk = makeUser({ id: UUIDS.TRUONG_KHOA, vai_tro_chinh: 'truong_khoa' });
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });

    stub(NhatKyChamCong, 'findByPk', async () => ({
      id: UUIDS.ATTENDANCE_1,
      nguoi_dung_id: UUIDS.TRUONG_KHOA,
      da_chot: true,
    }));

    await assert.rejects(
      () => updateAttendanceByAdmin({ id: UUIDS.ATTENDANCE_1, currentUser: tk, trang_thai: 'on_time' }),
      (err) => err.statusCode === 403 && err.errorCode === 'CANNOT_OVERRIDE_OWN_ATTENDANCE'
    );

    await assert.rejects(
      () => updateAttendanceByAdmin({ id: UUIDS.ATTENDANCE_1, currentUser: admin, trang_thai: 'on_time' }),
      (err) => err.statusCode === 403 && err.errorCode === 'ATTENDANCE_LOCKED_BY_PAYROLL'
    );
  });

  it('chặn giảng viên gọi /quet-vang-mat (403) & /dieu-chinh (403) và cho phép xem lịch sử bản thân', async () => {
    const app = createMountedApp('/api/cham-cong', chamCongRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(NhatKyChamCong, 'findAndCountAll', async () => ({ count: 0, rows: [] }));
    stub(NhatKyChamCong, 'findAll', async () => []);

    const absentCronBlocked = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/cham-cong/quet-vang-mat',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { ngay: '2026-11-30' },
    });
    assert.equal(absentCronBlocked.status, 403);

    const adjustBlocked = await dispatchRequest(app, {
      method: 'PUT',
      url: `/api/cham-cong/${UUIDS.ATTENDANCE_1}/dieu-chinh`,
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
      body: { trang_thai: 'on_time' },
    });
    assert.equal(adjustBlocked.status, 403);

    const myHistory = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/cham-cong/lich-su-cua-toi',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(myHistory.status, 200);
    assert.equal(myHistory.body.success, true);
  });
});
