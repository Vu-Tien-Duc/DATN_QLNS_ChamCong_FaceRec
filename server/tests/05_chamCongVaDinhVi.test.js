// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Điểm danh GPS/QR/TOTP, Múi giờ VN & Điều chỉnh công
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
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
  getCampusConfig,
} = require('../utils/hoTroChamCong');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Múi giờ VN & Trạng thái vào/tan ca', () => {
  it('chuẩn hóa múi giờ UTC+7 và xuất phạm vi ngày VN chính xác', () => {
    const sampleUtc = new Date('2026-11-30T01:00:00.000Z');
    const vn1 = getVietnamTime(sampleUtc);
    const vn2 = getVietnamTime(vn1);
    assert.equal(vn1.getHours(), 8);
    assert.equal(vn2.getHours(), 8);

    const range = getVietnamDayRange(vn1);
    assert.equal(range.dateStr, '2026-11-30');
    assert.equal(range.startOfDay.toISOString(), '2026-11-29T17:00:00.000Z');
  });

  it('tính đúng trạng thái on_time, late, early_leave và ca qua đêm', () => {
    const shiftDay = { gio_bat_dau: '08:00', gio_ket_thuc: '17:00' };
    assert.equal(calculateAttendanceStatus(new Date('2026-11-30T07:55:00+07:00'), shiftDay), 'on_time');
    assert.equal(calculateAttendanceStatus(new Date('2026-11-30T08:15:00+07:00'), shiftDay), 'late');

    const earlyRes = calculateCheckOutStatus(new Date('2026-11-30T16:30:00+07:00'), shiftDay, 'on_time');
    assert.equal(earlyRes.finalStatus, 'early_leave');
    assert.equal(earlyRes.isEarlyLeave, true);
    assert.equal(earlyRes.earlyMinutes, 30);

    const nightShift = { gio_bat_dau: '22:00', gio_ket_thuc: '06:00' };
    const nightOut = calculateCheckOutStatus(new Date('2026-12-01T06:05:00+07:00'), nightShift, 'on_time');
    assert.equal(nightOut.isEarlyLeave, false);
    assert.equal(nightOut.finalStatus, 'on_time');
  });
});

describe('2. GPS Accuracy, Haversine, IP nội bộ & QR TOTP động', () => {
  it('tính khoảng cách GPS, kiểm tra độ chính xác và chữ ký QR động', () => {
    const distSame = calculateDistanceMeters(20.965483, 105.729905, 20.965483, 105.729905);
    assert.equal(distSame, 0);
    assert.throws(() => assertReliableGpsAccuracy(1200), { errorCode: 'GPS_ACCURACY_UNRELIABLE' });

    assert.equal(verifyCampusNetwork('127.0.0.1').isCampusIp, true);

    const qr = generateDynamicQRCode({ issuedBy: 'test' });
    assert.equal(verifyDynamicQRCode(qr.qrToken).valid, true);
    assert.equal(verifyDynamicQRCode(`${qr.qrToken}tampered`).valid, false);
  });
});

describe('3. Luồng HTTP thật Vào ca -> Tan ca -> Điều chỉnh công & Khóa sổ trên SQL Server', () => {
  it('nhân sự chấm công vào/tan ca thật trong SQL Server, Admin điều chỉnh & bị chặn khi da_chot = true', async () => {
    const tag = ctx.uniqueTag();
    const phongBan = await ctx.createRealDept({ loai_don_vi: 'phong_ban' });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { user: staff, token: staffToken } = await ctx.createRealUser({
      vai_tro_chinh: 'nhan_vien',
      don_vi_chinh_id: phongBan.id,
      loai_nhan_su: 'nhan_vien',
    });
    const { user: dean, token: deanToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: phongBan.id,
    });

    const startDt = getVietnamTime(new Date(Date.now() - 30 * 60000));
    const endDt = getVietnamTime(new Date(Date.now() + 120 * 60000));
    const pad2 = (n) => String(n).padStart(2, '0');
    const shift = await ctx.models.CaLamViec.create({
      ten_ca: `Ca Hành chính Test ${tag}`,
      gio_bat_dau: `${pad2(startDt.getHours())}:${pad2(startDt.getMinutes())}`,
      gio_ket_thuc: `${pad2(endDt.getHours())}:${pad2(endDt.getMinutes())}`,
      nguong_di_muon_phut: 15,
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift.id);

    const campus = getCampusConfig();

    // Check-in thật qua POST /api/cham-cong/vao-ca
    const checkInRes = await ctx.requestJson('POST', '/api/cham-cong/vao-ca', {
      token: staffToken,
      body: {
        ca_id: shift.id,
        vi_do: campus.vi_do,
        kinh_do: campus.kinh_do,
        do_chinh_xac: 15,
      },
    });
    assert.equal(checkInRes.status, 201, JSON.stringify(checkInRes.body));
    const logId = checkInRes.body.data.attendanceLog.id;
    ctx.trackId('attendanceIds', logId);

    // Cập nhật giờ kết thúc ca vừa qua hiện tại (mô phỏng đã hết ca) rồi Check-out thật qua POST /api/cham-cong/tan-ca
    const justEndedDt = getVietnamTime(new Date(Date.now() - 2 * 60000));
    await shift.update({ gio_ket_thuc: `${pad2(justEndedDt.getHours())}:${pad2(justEndedDt.getMinutes())}` });

    const checkOutRes = await ctx.requestJson('POST', '/api/cham-cong/tan-ca', {
      token: staffToken,
      body: {
        cham_cong_id: logId,
        vi_do: campus.vi_do,
        kinh_do: campus.kinh_do,
        do_chinh_xac: 15,
      },
    });
    assert.equal(checkOutRes.status, 200, JSON.stringify(checkOutRes.body));

    // Giảng viên/nhân sự bị chặn 403 khi tự gọi /dieu-chinh hoặc /quet-vang-mat
    const staffAdj = await ctx.requestJson('PUT', `/api/cham-cong/${logId}/dieu-chinh`, {
      token: staffToken,
      body: { trang_thai: 'on_time', ghi_chu: 'Tự sửa' },
    });
    assert.equal(staffAdj.status, 403);

    const staffTrigger = await ctx.requestJson('POST', '/api/cham-cong/quet-vang-mat', {
      token: staffToken,
    });
    assert.equal(staffTrigger.status, 403);

    // Admin điều chỉnh hợp lệ -> 200
    const adminAdj = await ctx.requestJson('PUT', `/api/cham-cong/${logId}/dieu-chinh`, {
      token: adminToken,
      body: { trang_thai: 'on_time', ghi_chu: 'Xác nhận công thực tế' },
    });
    assert.equal(adminAdj.status, 200);

    // Tạo bản ghi riêng cho Trưởng khoa rồi kiểm tra không cho tự sửa công mình
    const deanLog = await ctx.models.NhatKyChamCong.create({
      nguoi_dung_id: dean.id,
      ca_id: shift.id,
      ngay_cong: '2098-01-10',
      trang_thai: 'late',
      da_chot: false,
    });
    ctx.trackId('attendanceIds', deanLog.id);

    const selfDeanAdj = await ctx.requestJson('PUT', `/api/cham-cong/${deanLog.id}/dieu-chinh`, {
      token: deanToken,
      body: { trang_thai: 'on_time', ghi_chu: 'Tự sửa công mình' },
    });
    assert.equal(selfDeanAdj.status, 403);

    // Khóa bản ghi (da_chot = true) -> Admin không được điều chỉnh nữa
    await ctx.models.NhatKyChamCong.update({ da_chot: true }, { where: { id: logId } });
    const lockedAdj = await ctx.requestJson('PUT', `/api/cham-cong/${logId}/dieu-chinh`, {
      token: adminToken,
      body: { trang_thai: 'absent', ghi_chu: 'Sửa sau chốt' },
    });
    assert.equal(lockedAdj.status, 403);
    assert.equal(lockedAdj.body.errorCode, 'ATTENDANCE_LOCKED_BY_PAYROLL');

    // Nhân sự xem lịch sử của bản thân -> 200 chứa logId
    const myHist = await ctx.requestJson('GET', '/api/cham-cong/lich-su-cua-toi', {
      token: staffToken,
    });
    assert.equal(myHist.status, 200);
    assert.ok(Array.isArray(myHist.body.data.records));
    assert.ok(myHist.body.data.records.some((l) => l.id === logId && l.nguoi_dung_id === staff.id));
  });
});
