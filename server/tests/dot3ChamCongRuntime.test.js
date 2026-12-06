// Kiểm thử tích hợp HTTP + SQL Server thật cho Đợt 3 — Chấm công, Quét lặp, Concurrency, QR Replay và Cron Idempotency.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const { getVietnamTime, getVietnamDayRange } = require('../utils/thoiGianChamCong.utils');
const { getCampusConfig } = require('../services/chamCong');
const {
  danhDauThieuCheckOut,
  scanAndMarkExpiredShiftsAbsent,
  processScheduleAttendanceCheck,
} = require('../services/heThong/tacVuDinhKy.service');

const resolveCampusCoords = () => {
  const campus = getCampusConfig() || {};
  const lat = Number(campus.vi_do ?? campus.lat ?? 20.965483);
  const lng = Number(campus.kinh_do ?? campus.lng ?? 105.729905);
  const radius = Number(campus.ban_kinh_met ?? campus.radiusMeters ?? 500);
  return { lat, lng, radius: Math.max(500, Number.isFinite(radius) ? radius : 500) };
};

const pad2 = (n) => String(n).padStart(2, '0');
const minutesToHHMM = (totalMin) => `${pad2(Math.floor(totalMin / 60))}:${pad2(totalMin % 60)}`;

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  if (ctx) {
    await ctx.teardown();
  }
});

describe('Đợt 3 — Runtime Chấm công, Quét lặp, Concurrency, QR Replay & Cron Idempotency', () => {
  it('1. Check-in GPS, chặn quét lặp, concurrency 2 luồng, check-out, điều chỉnh và phân quyền Admin', async () => {
    const tag = ctx.uniqueTag();
    const now = new Date();
    const nowVN = getVietnamTime(now);
    const { dateStr: todayStr } = getVietnamDayRange(now);
    const curMin = nowVN.getHours() * 60 + nowVN.getMinutes();
    const startMin = Math.max(0, curMin - 45);
    const endMin = Math.min(23 * 60 + 55, Math.max(startMin + 90, curMin + 90));
    const shiftStart = minutesToHHMM(startMin);
    const shiftEnd = minutesToHHMM(endMin);

    const campus = resolveCampusCoords();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa CC1 ${tag}`,
      vi_do: campus.lat,
      kinh_do: campus.lng,
      ban_kinh_met: campus.radius,
    });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });
    const { user: gv1, token: gv1Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: gv2, token: gv2Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });

    // Admin bị chặn chấm công cá nhân & xem lịch sử cá nhân
    const adminSelfIn = await ctx.requestJson('POST', '/api/cham-cong/vao-ca', {
      token: adminToken,
      body: { vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
    });
    assert.equal(adminSelfIn.status, 403);
    assert.equal(adminSelfIn.body.errorCode, 'ATTENDANCE_ROLE_FORBIDDEN');

    const adminMyHist = await ctx.requestJson('GET', '/api/cham-cong/lich-su-cua-toi', { token: adminToken });
    assert.equal(adminMyHist.status, 403);

    // Tạo ca làm việc phủ khung giờ hiện tại, môn học và lịch hôm nay cho gv1 & gv2
    const shift = await ctx.models.CaLamViec.create({
      ten_ca: `Ca Dot3 ${tag}`,
      gio_bat_dau: shiftStart,
      gio_ket_thuc: shiftEnd,
      nguong_di_muon_phut: 60,
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift.id);

    const subject = await ctx.models.MonHoc.create({
      ma_mon: `CC${tag.slice(0, 6).toUpperCase()}`,
      ten_mon: `Môn Chấm Công ${tag}`,
      so_tin_chi: 3,
      phong_ban_id: khoa.id,
      kich_hoat: true,
    });
    ctx.trackId('subjectIds', subject.id);

    const makeSchedule = async (userId, roomSuffix) => {
      const sched = await ctx.models.LichTrinh.create({
        nguoi_dung_id: userId,
        ca_id: shift.id,
        mon_hoc_id: subject.id,
        thu_trong_tuan: nowVN.getDay(),
        tiet_bat_dau: 1,
        so_tiet: 3,
        gio_bat_dau: shiftStart,
        gio_ket_thuc: shiftEnd,
        phong_hoc: `P-CC-${roomSuffix}-${tag.slice(0, 4)}`,
        ten_lop: `LOP-CC-${roomSuffix}`,
        nam_hoc: '2026-2027',
        hoc_ky: 1,
        ngay_bat_dau: todayStr,
        ngay_ket_thuc: todayStr,
        lap_lai_hang_tuan: false,
        vi_do: campus.lat,
        kinh_do: campus.lng,
        ban_kinh_met: 500,
      });
      ctx.trackId('scheduleIds', sched.id);
      return sched;
    };

    await makeSchedule(gv1.id, '1');
    await makeSchedule(gv2.id, '2');

    // GET /api/cham-cong/khoi-hom-nay trả trạng thái sẵn sàng check-in
    const khoiRes = await ctx.requestJson('GET', '/api/cham-cong/khoi-hom-nay', { token: gv1Token });
    assert.equal(khoiRes.status, 200, JSON.stringify(khoiRes.body));
    assert.equal(khoiRes.body.data.co_the_check_in, true);

    // 1a. Check-in GPS lần 1 thành công (201)
    const in1 = await ctx.requestJson('POST', '/api/cham-cong/vao-ca', {
      token: gv1Token,
      body: { vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
    });
    assert.equal(in1.status, 201, JSON.stringify(in1.body));
    const attId1 = in1.body.data.attendanceLog.id;
    ctx.trackId('attendanceIds', attId1);

    // 1b. Quét lặp lần 2 trong cùng ca -> bị chặn, không tạo bản ghi trùng
    const in2 = await ctx.requestJson('POST', '/api/cham-cong/vao-ca', {
      token: gv1Token,
      body: { vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
    });
    assert.ok([400, 409].includes(in2.status), `Quét lặp phải bị chặn 400/409, nhận ${in2.status}`);
    const gv1Count = await ctx.models.NhatKyChamCong.count({
      where: { nguoi_dung_id: gv1.id, ngay_cong: todayStr },
    });
    assert.equal(gv1Count, 1, 'Không được sinh bản ghi chấm công trùng khi quét lặp');

    // 1c. Concurrency: 2 request check-in đồng thời cho gv2 -> tối đa 1 thành công, CSDL chỉ có đúng 1 bản ghi
    const [concA, concB] = await Promise.all([
      ctx.requestJson('POST', '/api/cham-cong/vao-ca', {
        token: gv2Token,
        body: { vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
      }),
      ctx.requestJson('POST', '/api/cham-cong/vao-ca', {
        token: gv2Token,
        body: { vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
      }),
    ]);
    const concStatuses = [concA.status, concB.status];
    assert.equal(concStatuses.filter((s) => s === 201).length, 1, `Đúng 1 luồng đồng thời được phép thành công: ${JSON.stringify(concStatuses)}`);
    assert.equal(concStatuses.filter((s) => s === 400 || s === 409).length, 1);

    const gv2Logs = await ctx.models.NhatKyChamCong.findAll({
      where: { nguoi_dung_id: gv2.id, ngay_cong: todayStr },
    });
    assert.equal(gv2Logs.length, 1, 'Concurrency check-in chỉ được tạo đúng 1 bản ghi DB');
    ctx.trackId('attendanceIds', gv2Logs[0].id);

    // 1d. Admin check-out hộ + xem lịch sử cá nhân + thống kê hàng đợi
    const outRes = await ctx.requestJson('POST', '/api/cham-cong/tan-ca', {
      token: adminToken,
      body: {
        nguoi_dung_id: gv1.id,
        cham_cong_id: attId1,
        phuong_thuc: 'thu_cong_admin',
      },
    });
    assert.equal(outRes.status, 200, JSON.stringify(outRes.body));
    assert.ok(outRes.body.data.attendanceLog.thoi_gian_ra);

    const myHist = await ctx.requestJson('GET', '/api/cham-cong/lich-su-cua-toi?trang=1&gioi_han=10', {
      token: gv1Token,
    });
    assert.equal(myHist.status, 200);
    assert.ok((myHist.body.data.records || []).some((r) => String(r.id) === String(attId1)));

    const queueStats = await ctx.requestJson('GET', '/api/cham-cong/hang-doi/thong-ke', { token: adminToken });
    assert.equal(queueStats.status, 200);
    assert.ok(['ONLINE', 'OFFLINE'].includes(queueStats.body.data.status));
  });

  it('2. QR động & Chống Replay: quét lần 1 thành công, quét lặp cùng mã QR bị chặn 409 QR_REPLAY_DETECTED', async () => {
    const tag = ctx.uniqueTag();
    const now = new Date();
    const nowVN = getVietnamTime(now);
    const { dateStr: todayStr } = getVietnamDayRange(now);
    const curMin = nowVN.getHours() * 60 + nowVN.getMinutes();
    const startMin = Math.max(0, curMin - 45);
    const endMin = Math.min(23 * 60 + 55, Math.max(startMin + 90, curMin + 90));
    const shiftStart = minutesToHHMM(startMin);
    const shiftEnd = minutesToHHMM(endMin);

    const campus = resolveCampusCoords();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa QR ${tag}`,
      vi_do: campus.lat,
      kinh_do: campus.lng,
      ban_kinh_met: campus.radius,
    });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });
    const { user: gvQr, token: gvQrToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });

    const shift = await ctx.models.CaLamViec.create({
      ten_ca: `Ca QR ${tag}`,
      gio_bat_dau: shiftStart,
      gio_ket_thuc: shiftEnd,
      nguong_di_muon_phut: 60,
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift.id);

    const subject = await ctx.models.MonHoc.create({
      ma_mon: `QR${tag.slice(0, 6).toUpperCase()}`,
      ten_mon: `Môn QR ${tag}`,
      so_tin_chi: 2,
      phong_ban_id: khoa.id,
      kich_hoat: true,
    });
    ctx.trackId('subjectIds', subject.id);

    const sched = await ctx.models.LichTrinh.create({
      nguoi_dung_id: gvQr.id,
      ca_id: shift.id,
      mon_hoc_id: subject.id,
      thu_trong_tuan: nowVN.getDay(),
      tiet_bat_dau: 1,
      so_tiet: 3,
      gio_bat_dau: shiftStart,
      gio_ket_thuc: shiftEnd,
      phong_hoc: `P-QR-${tag.slice(0, 4)}`,
      ten_lop: 'LOP-QR',
      nam_hoc: '2026-2027',
      hoc_ky: 1,
      ngay_bat_dau: todayStr,
      ngay_ket_thuc: todayStr,
      lap_lai_hang_tuan: false,
      vi_do: campus.lat,
      kinh_do: campus.lng,
      ban_kinh_met: 500,
    });
    ctx.trackId('scheduleIds', sched.id);

    // Sinh mã QR động (giảng viên bị chặn 403, admin được phép 200)
    const gvGenQr = await ctx.requestJson('GET', `/api/cham-cong/qr/tao-ma?ca_id=${shift.id}`, { token: gvQrToken });
    assert.equal(gvGenQr.status, 403);

    const qrGen = await ctx.requestJson('GET', `/api/cham-cong/qr/tao-ma?ca_id=${shift.id}`, { token: adminToken });
    assert.equal(qrGen.status, 200, JSON.stringify(qrGen.body));
    const qrToken = qrGen.body.data.qrToken || qrGen.body.data.ma_qr || qrGen.body.data.token;
    assert.ok(qrToken, `Phải trả về qrToken: ${JSON.stringify(qrGen.body)}`);

    // Quét QR lần 1 -> 200 check_in
    const scan1 = await ctx.requestJson('POST', '/api/cham-cong/qr/quet-ma', {
      token: gvQrToken,
      body: { ma_qr: qrToken, vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
    });
    assert.equal(scan1.status, 200, JSON.stringify(scan1.body));
    assert.equal(scan1.body.data.loai_quet, 'check_in');
    ctx.trackId('attendanceIds', scan1.body.data.nhat_ky_cham_cong.id);

    // Quét lại chính mã QR đó -> 409 QR_REPLAY_DETECTED
    const scanReplay = await ctx.requestJson('POST', '/api/cham-cong/qr/quet-ma', {
      token: gvQrToken,
      body: { ma_qr: qrToken, vi_do: campus.lat, kinh_do: campus.lng, do_chinh_xac: 10 },
    });
    assert.equal(scanReplay.status, 409);
    assert.equal(scanReplay.body.errorCode, 'QR_REPLAY_DETECTED');
  });

  it('3. Cron đánh vắng & chốt thiếu check-out: chạy lặp nhiều lần hoàn toàn idempotent và bỏ qua ngày tương lai', async () => {
    const tag = ctx.uniqueTag();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yesterdayVN = getVietnamTime(yesterday);
    const { dateStr: yesterdayStr } = getVietnamDayRange(yesterday);

    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa Cron ${tag}` });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });
    const { user: gvMissingOut } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: gvAbsent } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
      email: `gv_absent_${tag}@example.com`,
    });

    const shift = await ctx.models.CaLamViec.create({
      ten_ca: `Ca Cron ${tag}`,
      gio_bat_dau: '07:00',
      gio_ket_thuc: '11:30',
      nguong_di_muon_phut: 15,
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift.id);

    const subject = await ctx.models.MonHoc.create({
      ma_mon: `CR${tag.slice(0, 6).toUpperCase()}`,
      ten_mon: `Môn Cron ${tag}`,
      so_tin_chi: 2,
      phong_ban_id: khoa.id,
      kich_hoat: true,
    });
    ctx.trackId('subjectIds', subject.id);

    // 3a. Bản ghi quên check-out ngày hôm qua -> danhDauThieuCheckOut chạy 2 lần chỉ đánh dấu 1 lần
    const openLog = await ctx.models.NhatKyChamCong.create({
      nguoi_dung_id: gvMissingOut.id,
      ca_id: shift.id,
      ngay_cong: yesterdayStr,
      thoi_gian_vao: new Date(`${yesterdayStr}T07:05:00+07:00`),
      thoi_gian_ra: null,
      trang_thai: 'on_time',
      da_chot: false,
    });
    ctx.trackId('attendanceIds', openLog.id);

    const missRun1 = await danhDauThieuCheckOut(new Date());
    assert.ok(missRun1.flaggedCount >= 1);
    const updatedOpenLog = await ctx.models.NhatKyChamCong.findByPk(openLog.id);
    assert.equal(updatedOpenLog.trang_thai, 'thieu_check_out');

    const missRun2 = await danhDauThieuCheckOut(new Date());
    assert.equal(missRun2.flaggedCount, 0, 'Chạy lặp danhDauThieuCheckOut không được đánh dấu lại bản ghi đã thieu_check_out');

    // 3b. Lịch hôm qua chưa chấm công -> processScheduleAttendanceCheck & scanAndMarkExpiredShiftsAbsent chạy lặp chỉ sinh đúng 1 bản ghi absent
    const schedYesterday = await ctx.models.LichTrinh.create({
      nguoi_dung_id: gvAbsent.id,
      ca_id: shift.id,
      mon_hoc_id: subject.id,
      thu_trong_tuan: yesterdayVN.getDay(),
      tiet_bat_dau: 1,
      so_tiet: 3,
      gio_bat_dau: '07:00',
      gio_ket_thuc: '09:30',
      phong_hoc: `P-CR-${tag.slice(0, 4)}`,
      ten_lop: 'LOP-CR',
      nam_hoc: '2026-2027',
      hoc_ky: 1,
      ngay_bat_dau: yesterdayStr,
      ngay_ket_thuc: yesterdayStr,
      lap_lai_hang_tuan: false,
    });
    ctx.trackId('scheduleIds', schedYesterday.id);

    const hydratedSched = await ctx.models.LichTrinh.findByPk(schedYesterday.id, {
      include: [
        { model: ctx.models.NguoiDung, as: 'giang_vien' },
        { model: ctx.models.CaLamViec, as: 'ca' },
        { model: ctx.models.MonHoc, as: 'mon_hoc' },
      ],
    });
    const yesterdayRange = getVietnamDayRange(yesterday);
    const checkRun1 = await processScheduleAttendanceCheck(hydratedSched, yesterdayRange);
    assert.equal(checkRun1.action, 'CREATED');
    assert.equal(checkRun1.status, 'absent');

    const absentLogs1 = await ctx.models.NhatKyChamCong.findAll({
      where: { nguoi_dung_id: gvAbsent.id, ngay_cong: yesterdayStr },
    });
    assert.equal(absentLogs1.length, 1, 'Lần chạy đầu phải tạo đúng 1 bản ghi vắng');
    assert.equal(absentLogs1[0].trang_thai, 'absent');
    ctx.trackId('attendanceIds', absentLogs1[0].id);

    // Chạy lặp processScheduleAttendanceCheck + scanAndMarkExpiredShiftsAbsent -> SKIPPED, không nhân đôi bản ghi vắng
    const checkRun2 = await processScheduleAttendanceCheck(hydratedSched, yesterdayRange);
    assert.equal(checkRun2.action, 'SKIPPED');

    await scanAndMarkExpiredShiftsAbsent(new Date(`${yesterdayStr}T23:00:00+07:00`));
    const absentLogs2 = await ctx.models.NhatKyChamCong.findAll({
      where: { nguoi_dung_id: gvAbsent.id, ngay_cong: yesterdayStr },
    });
    assert.equal(absentLogs2.length, 1, 'Chạy lặp đánh vắng tuyệt đối không tạo bản ghi vắng trùng');

    // 3c. API kích hoạt quét vắng mặt với ngày tương lai -> bỏ qua an toàn
    const futureScan = await ctx.requestJson('POST', '/api/cham-cong/quet-vang-mat', {
      token: adminToken,
      body: { ngay: '2035-12-31' },
    });
    assert.equal(futureScan.status, 200);
    assert.equal(futureScan.body.data.absentCreatedCount, 0);
  });
});
