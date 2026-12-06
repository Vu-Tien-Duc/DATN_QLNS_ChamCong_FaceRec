// Kiểm thử tích hợp HTTP + SQL Server thật cho Đợt 5 — Nghỉ phép, dạy bù, đổi ca, phân quyền duyệt 2 cấp, optimistic locking, atomicity và hoàn tác.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const {
  DonNghiPhep,
  LichSuDuyetDon,
  NhatKyChamCong,
  NgoaiLeLichTrinh,
} = require('../models');

// Tạo ngày làm việc (Thứ 2 -> Thứ 6) trong tương lai xa để không đụng Chủ nhật / ngày lễ
const nextFutureWeekday = (offsetDays, targetDow = null) => {
  const base = new Date();
  base.setUTCHours(12, 0, 0, 0);
  base.setUTCDate(base.getUTCDate() + offsetDays);
  while (base.getUTCDay() === 0 || (targetDow !== null && base.getUTCDay() !== targetDow)) {
    base.setUTCDate(base.getUTCDate() + 1);
  }
  return base.toISOString().slice(0, 10);
};

const nextFutureSunday = (offsetDays = 10) => {
  const base = new Date();
  base.setUTCHours(12, 0, 0, 0);
  base.setUTCDate(base.getUTCDate() + offsetDays);
  while (base.getUTCDay() !== 0) {
    base.setUTCDate(base.getUTCDate() + 1);
  }
  return base.toISOString().slice(0, 10);
};

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  if (ctx) {
    await ctx.teardown();
  }
});

describe('Đợt 5 — Runtime Nghỉ phép, Dạy bù, Đổi ca, Optimistic Version, Atomicity & Hoàn tác', () => {
  it('1. Quyền tạo đơn, tệp đính kèm, chặn trùng đơn, duyệt 2 cấp + optimistic version, đồng bộ công & hoàn tác khi hủy', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa Dot5 ${tag}`,
    });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });
    const { token: bghToken } = await ctx.createRealUser({ vai_tro_chinh: 'bgh', don_vi_chinh_id: khoa.id });
    const { user: dean, token: deanToken } = await ctx.createRealUser({ vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: khoa.id });
    await khoa.update({ truong_don_vi_id: dean.id });
    const { user: gv, token: gvToken } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
      han_muc_phep_nam: 12,
    });

    // Chọn 4 ngày liên tiếp Thứ 2 -> Thứ 5 trong tương lai (>3 ngày -> yêu cầu duyệt 2 cấp Khoa -> BGH)
    const monStr = nextFutureWeekday(21, 1);
    const thuDate = new Date(`${monStr}T12:00:00Z`);
    thuDate.setUTCDate(thuDate.getUTCDate() + 3);
    const thuStr = thuDate.toISOString().slice(0, 10);

    // 1a. Admin không được nộp đơn cá nhân (403)
    const adminCreate = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: adminToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Admin thử tạo đơn nghỉ phép cá nhân',
        ngay_bat_dau: monStr,
        ngay_ket_thuc: monStr,
      },
    });
    assert.equal(adminCreate.status, 403);

    // 1b. Chặn tệp đính kèm URL độc hại (400 INVALID_ATTACHMENT_URL)
    const badAttach = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gvToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Nộp đơn kèm đường dẫn tệp không hợp lệ',
        ngay_bat_dau: monStr,
        ngay_ket_thuc: monStr,
        tep_dinh_kem: 'javascript:alert(1)',
      },
    });
    assert.equal(badAttach.status, 400);

    // 1c. Tạo lịch trình giảng dạy Thứ 2 để kiểm chứng đồng bộ NhatKyChamCong khi duyệt và hoàn tác khi hủy
    const shift = await ctx.models.CaLamViec.create({
      ten_ca: `Ca Dot5 ${tag}`,
      gio_bat_dau: '07:30',
      gio_ket_thuc: '11:30',
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift.id);

    const subject = await ctx.models.MonHoc.create({
      ma_mon: `D5${tag.slice(0, 6).toUpperCase()}`,
      ten_mon: `Mon Dot5 ${tag}`,
      so_tin_chi: 3,
      phong_ban_id: khoa.id,
      kich_hoat: true,
    });
    ctx.trackId('subjectIds', subject.id);

    const schedule = await ctx.models.LichTrinh.create({
      nguoi_dung_id: gv.id,
      ca_id: shift.id,
      mon_hoc_id: subject.id,
      thu_trong_tuan: 1,
      tiet_bat_dau: 1,
      so_tiet: 4,
      gio_bat_dau: '07:30',
      gio_ket_thuc: '11:30',
      phong_hoc: `P-D5-${tag.slice(0, 4)}`,
      ten_lop: `LOP-D5-${tag.slice(0, 4)}`,
      nam_hoc: '2026-2027',
      hoc_ky: 1,
      ngay_bat_dau: monStr,
      ngay_ket_thuc: thuStr,
      lap_lai_hang_tuan: true,
    });
    ctx.trackId('scheduleIds', schedule.id);

    // 1d. Giảng viên tạo đơn nghỉ phép 4 ngày kèm URL minh chứng hợp lệ -> 201 pending
    const created = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gvToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Xin nghỉ phép 4 ngày giải quyết việc gia đình',
        ngay_bat_dau: monStr,
        ngay_ket_thuc: thuStr,
        tep_dinh_kem: '/api/tai-tep/tep/minh-chung-dot5.pdf',
      },
    });
    assert.equal(created.status, 201);
    const leaveId = created.body?.data?.id;
    assert.ok(leaveId);
    assert.equal(created.body?.data?.trang_thai, 'pending');
    assert.equal(created.body?.data?.so_ngay, 4);

    // 1e. Chặn nộp đơn nghỉ trùng khoảng thời gian -> 409 OVERLAPPING_LEAVE_REQUEST
    const dupLeave = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gvToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Nộp đơn trùng khoảng ngày đang chờ duyệt',
        ngay_bat_dau: monStr,
        ngay_ket_thuc: monStr,
      },
    });
    assert.equal(dupLeave.status, 409);

    // 1f. Kiểm tra số dư phép năm sau khi tạo đơn: so_ngay_cho_duyet = 4, so_ngay_kha_dung = 8
    const balPending = await ctx.requestJson('GET', `/api/don-nghi-phep/so-du?nam=${monStr.slice(0, 4)}`, {
      token: gvToken,
    });
    assert.equal(balPending.status, 200);
    assert.equal(balPending.body?.data?.so_ngay_cho_duyet, 4);
    assert.equal(balPending.body?.data?.so_ngay_kha_dung, 8);

    // 1g. Optimistic locking: gửi phien_ban sai -> 409 OPTIMISTIC_LOCK_CONFLICT
    const staleApprove = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanToken,
      body: { ghi_chu_duyet: 'Thử duyệt bằng phiên bản cũ', phien_ban: 123456 },
    });
    assert.equal(staleApprove.status, 409);

    // 1h. Trưởng khoa duyệt cấp 1 với phien_ban đúng -> chuyển sang pending_bgh
    const reqBeforeLvl1 = await DonNghiPhep.findByPk(leaveId);
    const v1 = new Date(reqBeforeLvl1.cap_nhat_luc).getTime();
    const lvl1Approve = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanToken,
      body: { ghi_chu_duyet: 'Trưởng khoa đồng ý cấp 1', phien_ban: v1 },
    });
    assert.equal(lvl1Approve.status, 200);
    assert.equal(lvl1Approve.body?.data?.trang_thai, 'pending_bgh');

    // 1i. Trưởng khoa thử duyệt lại ở bước pending_bgh -> 403 BGH_APPROVAL_REQUIRED
    const deanRetryLvl2 = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanToken,
      body: { ghi_chu_duyet: 'Trưởng khoa thử duyệt cấp 2' },
    });
    assert.equal(deanRetryLvl2.status, 403);

    // 1j. BGH duyệt cấp 2 -> approved + đồng bộ NhatKyChamCong (excused_absence) + 2 dòng LichSuDuyetDon
    const reqBeforeLvl2 = await DonNghiPhep.findByPk(leaveId);
    const v2 = new Date(reqBeforeLvl2.cap_nhat_luc).getTime();
    const lvl2Approve = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: bghToken,
      body: { ghi_chu_duyet: 'BGH phê duyệt cuối cùng', phien_ban: v2 },
    });
    assert.equal(lvl2Approve.status, 200);
    assert.equal(lvl2Approve.body?.data?.trang_thai, 'approved');

    const historyCount = await LichSuDuyetDon.count({ where: { don_nghi_phep_id: leaveId } });
    assert.equal(historyCount, 2);

    const syncedLogs = await NhatKyChamCong.findAll({
      where: { don_tu_id: leaveId, lich_trinh_id: schedule.id },
    });
    assert.equal(syncedLogs.length, 1);
    assert.equal(syncedLogs[0].trang_thai, 'excused_absence');

    // Số dư phép sau duyệt: so_ngay_da_nghi = 4, so_ngay_con_lai = 8
    const balApproved = await ctx.requestJson('GET', `/api/don-nghi-phep/so-du?nam=${monStr.slice(0, 4)}`, {
      token: gvToken,
    });
    assert.equal(balApproved.body?.data?.so_ngay_da_nghi, 4);
    assert.equal(balApproved.body?.data?.so_ngay_con_lai, 8);

    // 1k. Người khác (Trưởng khoa) không được hủy đơn của giảng viên -> 403 CANCEL_UNAUTHORIZED
    const otherCancel = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/huy`, {
      token: deanToken,
      body: {},
    });
    assert.equal(otherCancel.status, 403);

    // 1l. Chính chủ hủy đơn tương lai đã duyệt -> cancelled + hoàn tác NhatKyChamCong + trả lại số dư phép năm
    const cancelRes = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/huy`, {
      token: gvToken,
      body: {},
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body?.data?.trang_thai, 'cancelled');

    const logsAfterCancel = await NhatKyChamCong.count({ where: { don_tu_id: leaveId } });
    assert.equal(logsAfterCancel, 0);

    const balCancelled = await ctx.requestJson('GET', `/api/don-nghi-phep/so-du?nam=${monStr.slice(0, 4)}`, {
      token: gvToken,
    });
    assert.equal(balCancelled.body?.data?.so_ngay_da_nghi, 0);
    assert.equal(balCancelled.body?.data?.so_ngay_con_lai, 12);
  });

  it('2. Quy tắc day_bu / doi_ca: sở hữu lịch, chặn ngày Chủ nhật, tạo & hoàn tác NgoaiLeLichTrinh và từ chối đơn', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({
      loai_don_vi: 'khoa',
      ten_phong_ban: `Khoa DayBu ${tag}`,
    });
    const { user: dean, token: deanToken } = await ctx.createRealUser({ vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: khoa.id });
    await khoa.update({ truong_don_vi_id: dean.id });
    const { user: gv1, token: gv1Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: gv2, token: gv2Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });

    const shift1 = await ctx.models.CaLamViec.create({
      ten_ca: `Ca DB1 ${tag}`,
      gio_bat_dau: '07:30',
      gio_ket_thuc: '10:30',
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift1.id);

    const shift2 = await ctx.models.CaLamViec.create({
      ten_ca: `Ca DB2 ${tag}`,
      gio_bat_dau: '13:30',
      gio_ket_thuc: '16:30',
      kich_hoat: true,
    });
    ctx.trackId('shiftIds', shift2.id);

    const subject = await ctx.models.MonHoc.create({
      ma_mon: `DB${tag.slice(0, 6).toUpperCase()}`,
      ten_mon: `Mon DB ${tag}`,
      so_tin_chi: 3,
      phong_ban_id: khoa.id,
      kich_hoat: true,
    });
    ctx.trackId('subjectIds', subject.id);

    const tueStr = nextFutureWeekday(35, 2);
    const wedDate = new Date(`${tueStr}T12:00:00Z`);
    wedDate.setUTCDate(wedDate.getUTCDate() + 1);
    const wedStr = wedDate.toISOString().slice(0, 10);
    const sundayStr = nextFutureSunday(35);

    const schGv1 = await ctx.models.LichTrinh.create({
      nguoi_dung_id: gv1.id,
      ca_id: shift1.id,
      mon_hoc_id: subject.id,
      thu_trong_tuan: 2,
      tiet_bat_dau: 1,
      so_tiet: 3,
      gio_bat_dau: '07:30',
      gio_ket_thuc: '10:30',
      phong_hoc: `P-DB-${tag.slice(0, 4)}`,
      ten_lop: `LOP-DB-${tag.slice(0, 4)}`,
      nam_hoc: '2026-2027',
      hoc_ky: 1,
      ngay_bat_dau: tueStr,
      ngay_ket_thuc: wedStr,
      lap_lai_hang_tuan: true,
    });
    ctx.trackId('scheduleIds', schGv1.id);

    // 2a. Giảng viên 2 không thể nộp đơn day_bu cho lịch trình của Giảng viên 1 -> 403 SCHEDULE_NOT_OWNED
    const notOwnerRes = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gv2Token,
      body: {
        loai_don: 'day_bu',
        ly_do: 'Thử nộp đơn dạy bù trên lịch của đồng nghiệp',
        ngay_bat_dau: tueStr,
        ngay_ket_thuc: tueStr,
        ngay_day_bu: wedStr,
        lich_trinh_id: schGv1.id,
      },
    });
    assert.equal(notOwnerRes.status, 403);

    // 2b. Chặn ngày dạy bù rơi vào Chủ nhật -> 400 INVALID_MAKEUP_DATE
    const sundayMakeupRes = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gv1Token,
      body: {
        loai_don: 'day_bu',
        ly_do: 'Đăng ký dạy bù vào Chủ nhật không hợp lệ',
        ngay_bat_dau: tueStr,
        ngay_ket_thuc: tueStr,
        ngay_day_bu: sundayStr,
        lich_trinh_id: schGv1.id,
      },
    });
    assert.equal(sundayMakeupRes.status, 400);

    // 2c. Tạo đơn day_bu hợp lệ -> Trưởng khoa duyệt -> sinh NgoaiLeLichTrinh -> Hủy đơn dọn sạch NgoaiLeLichTrinh
    const dayBuCreated = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gv1Token,
      body: {
        loai_don: 'day_bu',
        ly_do: 'Đăng ký dạy bù sang Thứ 4 do bận họp hội đồng',
        ngay_bat_dau: tueStr,
        ngay_ket_thuc: tueStr,
        ngay_day_bu: wedStr,
        lich_trinh_id: schGv1.id,
        ca_thay_the_id: shift2.id,
      },
    });
    assert.equal(dayBuCreated.status, 201);
    const dayBuId = dayBuCreated.body?.data?.id;

    const approveDayBu = await ctx.requestJson('PUT', `/api/don-nghi-phep/${dayBuId}/phe-duyet`, {
      token: deanToken,
      body: { ghi_chu_duyet: 'Đồng ý bố trí dạy bù' },
    });
    assert.equal(approveDayBu.status, 200);
    assert.equal(approveDayBu.body?.data?.trang_thai, 'approved');

    const createdEx = await NgoaiLeLichTrinh.findOne({
      where: { lich_trinh_id: schGv1.id, ngay: wedStr, trang_thai: 'day_bu' },
    });
    assert.ok(createdEx, 'Phải sinh bản ghi NgoaiLeLichTrinh trạng thái day_bu khi duyệt đơn dạy bù');

    const cancelDayBu = await ctx.requestJson('PUT', `/api/don-nghi-phep/${dayBuId}/huy`, {
      token: gv1Token,
      body: {},
    });
    assert.equal(cancelDayBu.status, 200);
    const exAfterCancel = await NgoaiLeLichTrinh.count({
      where: { lich_trinh_id: schGv1.id, ngay: wedStr },
    });
    assert.equal(exAfterCancel, 0, 'Hủy đơn dạy bù phải dọn sạch NgoaiLeLichTrinh tương ứng');

    // 2d. Tạo đơn doi_ca có người dạy thay -> Trưởng khoa từ chối -> trạng thái rejected + lưu lịch sử từ chối
    const doiCaCreated = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gv1Token,
      body: {
        loai_don: 'doi_ca',
        ly_do: 'Xin đổi ca và nhờ giảng viên cùng khoa dạy thay',
        ngay_bat_dau: tueStr,
        ngay_ket_thuc: tueStr,
        lich_trinh_id: schGv1.id,
        giang_vien_day_thay_id: gv2.id,
      },
    });
    assert.equal(doiCaCreated.status, 201);
    const doiCaId = doiCaCreated.body?.data?.id;

    const rejectRes = await ctx.requestJson('PUT', `/api/don-nghi-phep/${doiCaId}/tu-choi`, {
      token: deanToken,
      body: { ly_do_tu_choi: 'Chưa phù hợp kế hoạch giảng dạy của bộ môn' },
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body?.data?.trang_thai, 'rejected');

    const rejectHistory = await LichSuDuyetDon.findOne({
      where: { don_nghi_phep_id: doiCaId, hanh_dong: 'rejected' },
    });
    assert.ok(rejectHistory);
  });
});
