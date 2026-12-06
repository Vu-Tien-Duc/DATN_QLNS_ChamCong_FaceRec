// Đồng bộ nhật ký chấm công và ngoại lệ lịch trình khi phê duyệt đơn (tái xuất helper quyền/phiên bản để tương thích ngược).
const { Op } = require('sequelize');
const {
  DonNghiPhep,
  NguoiDung,
  NhatKyChamCong,
  LichTrinh,
  NgoaiLeLichTrinh,
  CaLamViec,
  HoSoCanBo,
} = require('../../models');
const { isScheduleActiveOnDate } = require('../../utils/ngayLichTrinh.utils');
const { normalizeRole, UNIT_LEADER_ROLES } = require('../../utils/vaiTro.utils');
const { timeStringToMinutes } = require('../../utils/thoiGianChamCong.utils');
const { restoreAttendanceLogOnCancel, cleanupScheduleExceptionsOnCancel } = require('./hoanTacChamCongDonTu.helper');
const {
  validateLeaveApprovalPermission,
  assertExpectedVersion,
  formatAndEmitLeaveUpdate,
  assertSufficientAnnualLeaveQuota,
} = require('./quyenVaPhienBanDon.helper');
const {
  ServiceError,
  assertAttendanceLogUnlocked,
  getVietnamDateKey,
  getLeaveOccurrenceDates,
  getHolidayDateSet,
} = require('./tinhPhepNam.helper');

// Xử lý chốt công giải trình thiếu check-out khi duyệt cuối
const applyMissingCheckOutApproval = async (request, { nguoi_thuc_hien_id, so_tiet_xac_nhan, transaction }) => {
  if (request.loai_don !== 'giai_trinh_thieu_check_out' || !request.nhat_ky_id) return;

  const logRecord = await NhatKyChamCong.findByPk(request.nhat_ky_id, { transaction });
  if (!logRecord) {
    throw new ServiceError('Bản ghi nhật ký chấm công liên kết không còn tồn tại.', 404, 'LOG_NOT_FOUND');
  }
  assertAttendanceLogUnlocked(logRecord, String(logRecord.ngay_cong));
  if (logRecord.trang_thai !== 'thieu_check_out') {
    throw new ServiceError(
      `Bản ghi nhật ký này không còn ở trạng thái thiếu check-out (hiện: ${logRecord.trang_thai}).`,
      409,
      'LOG_STATUS_CHANGED'
    );
  }

  const rawPeriods =
    so_tiet_xac_nhan !== undefined
      ? so_tiet_xac_nhan
      : (request.so_tiet_xac_nhan ?? (request.so_tiet_nghi > 0 ? request.so_tiet_nghi : null));
  const parsedPeriods = rawPeriods !== null && rawPeriods !== undefined ? Number(rawPeriods) : NaN;
  if (logRecord.lich_trinh_id && (!Number.isInteger(parsedPeriods) || parsedPeriods < 1 || parsedPeriods > 15)) {
    throw new ServiceError(
      'Vui lòng nhập số tiết xác nhận hợp lệ (số nguyên từ 1 đến 15) khi phê duyệt giải trình thiếu check-out.',
      400,
      'INVALID_CONFIRMED_PERIODS'
    );
  }

  const confirmedPeriods = Number.isInteger(parsedPeriods) && parsedPeriods >= 1 ? parsedPeriods : 1;
  const checkInTime = logRecord.thoi_gian_vao ? new Date(logRecord.thoi_gian_vao) : null;
  let estimatedCheckOut = checkInTime
    ? new Date(checkInTime.getTime() + confirmedPeriods * 50 * 60 * 1000)
    : null;

  if (!logRecord.lich_trinh_id && rawPeriods === null && logRecord.ca_id && checkInTime) {
    const adminShift = await CaLamViec.findByPk(logRecord.ca_id, {
      attributes: ['gio_bat_dau', 'gio_ket_thuc'],
      transaction,
    });
    if (adminShift?.gio_ket_thuc) {
      const [endH, endM] = String(adminShift.gio_ket_thuc).split(':').map(Number);
      const candidateOut = new Date(
        `${String(logRecord.ngay_cong).slice(0, 10)}T${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}:00+07:00`
      );
      const isOvernightShift = Boolean(adminShift.gio_bat_dau && adminShift.gio_ket_thuc < adminShift.gio_bat_dau);
      if (!Number.isNaN(candidateOut.getTime()) && isOvernightShift && candidateOut <= checkInTime) {
        candidateOut.setTime(candidateOut.getTime() + 24 * 60 * 60 * 1000);
      }
      if (!Number.isNaN(candidateOut.getTime()) && candidateOut > checkInTime) {
        estimatedCheckOut = candidateOut;
      }
    }
  }

  const durationMinutes =
    estimatedCheckOut && checkInTime
      ? Math.round((estimatedCheckOut.getTime() - checkInTime.getTime()) / 60000)
      : 0;

  logRecord.trang_thai = Number(logRecord.di_muon_phut || 0) > 0 ? 'late' : 'on_time';
  logRecord.thoi_gian_ra = estimatedCheckOut;
  logRecord.thoi_luong_lam_viec_phut = durationMinutes;
  logRecord.so_tiet_thuc_day = logRecord.lich_trinh_id ? confirmedPeriods : 0;
  logRecord.don_tu_id = request.id;
  logRecord.nguoi_ghi_de_id = nguoi_thuc_hien_id;
  logRecord.ly_do_ghi_de = `Duyệt đơn giải trình thiếu check-out #${request.id}`;
  await logRecord.save({ transaction });

  if (logRecord.lich_trinh_id || (Number.isInteger(parsedPeriods) && parsedPeriods >= 1)) {
    await DonNghiPhep.update({ so_tiet_xac_nhan: confirmedPeriods }, { where: { id: request.id }, transaction });
  }
};

// Tạo/cập nhật ngoại lệ dạy bù / đổi ca khi duyệt cuối (kiểm tra xung đột đã chạy trước transaction để tránh SQL Server self-deadlock)
const syncScheduleExceptionsOnApproval = async (request, transaction) => {
  if (!['day_bu', 'doi_ca'].includes(request.loai_don) || !request.lich_trinh_id) return;

  const upsertLeaveException = async (lichTrinhId, ngay, payload) => {
    const [ex, created] = await NgoaiLeLichTrinh.findOrCreate({
      where: { lich_trinh_id: lichTrinhId, ngay },
      defaults: payload,
      transaction,
    });
    if (!created) {
      const existingReason = String(ex.ly_do || '');
      if (!existingReason.includes(`#${request.id}`)) {
        throw new ServiceError(
          `Ngày ${ngay} đã có ngoại lệ lịch trình khác tồn tại (${existingReason || ex.trang_thai}).`,
          409,
          'SCHEDULE_EXCEPTION_CONFLICT'
        );
      }
      await ex.update(payload, { transaction });
    }
  };

  if (request.loai_don === 'day_bu' && request.ngay_day_bu) {
    await upsertLeaveException(request.lich_trinh_id, request.ngay_day_bu, {
      ly_do: `Dạy bù theo đơn nghỉ phép #${request.id}`,
      trang_thai: 'day_bu',
      ngay_day_bu: request.ngay_day_bu,
      giang_vien_day_thay_id: request.giang_vien_day_thay_id || null,
      ca_thay_the_id: request.ca_thay_the_id || null,
    });
    return;
  }

  if (request.loai_don === 'doi_ca') {
    const shiftDateKey = getVietnamDateKey(request.ngay_bat_dau);
    const hasSubstituteOrShiftSwap = Boolean(request.giang_vien_day_thay_id || request.ca_thay_the_id);
    await upsertLeaveException(request.lich_trinh_id, shiftDateKey, {
      ly_do: `Đổi ca theo đơn #${request.id}`,
      trang_thai: hasSubstituteOrShiftSwap ? 'doi_ca' : 'nghi',
      ngay_day_bu: request.ngay_day_bu || null,
      giang_vien_day_thay_id: request.giang_vien_day_thay_id || null,
      ca_thay_the_id: request.ca_thay_the_id || null,
    });
    if (request.ngay_day_bu && request.ngay_day_bu !== shiftDateKey) {
      await upsertLeaveException(request.lich_trinh_id, request.ngay_day_bu, {
        ly_do: `Lịch dạy thay thế (đổi ca) theo đơn #${request.id}`,
        trang_thai: 'day_bu',
        ngay_day_bu: request.ngay_day_bu,
        giang_vien_day_thay_id: request.giang_vien_day_thay_id || null,
        ca_thay_the_id: request.ca_thay_the_id || null,
      });
    }
  }
};

const calcShiftDurationMinutes = (startHm, endHm, fallbackMinutes = 480) => {
  if (!startHm || !endHm) return fallbackMinutes;
  const s = timeStringToMinutes(startHm);
  const e = timeStringToMinutes(endHm);
  const diff = e >= s ? e - s : e + 1440 - s;
  return diff > 0 ? diff : fallbackMinutes;
};

// Hồi tố bảng chấm công cho lịch giảng dạy và ca hành chính khi duyệt đơn nghỉ/giải trình công
const retroactiveSyncAttendanceOnApproval = async (request, nguoi_thuc_hien_id, transaction) => {
  if (['day_bu', 'doi_ca', 'giai_trinh_thieu_check_out'].includes(request.loai_don)) return;

  const isHalfDayLeave = Number(request.so_ngay) === 0.5;
  const isExplanationReq = request.loai_don === 'giai_trinh_cong';
  const schedules = await LichTrinh.findAll({
    where: {
      nguoi_dung_id: request.nguoi_dung_id,
      ngay_bat_dau: { [Op.lte]: request.ngay_ket_thuc },
      ngay_ket_thuc: { [Op.gte]: request.ngay_bat_dau },
      ...(request.lich_trinh_id ? { id: request.lich_trinh_id } : {}),
    },
    include: [{ model: NgoaiLeLichTrinh, as: 'ngoai_le' }],
    order: [['gio_bat_dau', 'ASC']],
    transaction,
  });
  const holidayDates = await getHolidayDateSet(request.ngay_bat_dau, request.ngay_ket_thuc, { transaction });

  const handledTeachingDates = new Set();
  const halfDayHandledDates = new Set();

  for (const sch of schedules) {
    const plainSchedule = typeof sch.toJSON === 'function' ? sch.toJSON() : { ...sch };
    const occurrenceStart = new Date(Math.max(new Date(request.ngay_bat_dau).getTime(), new Date(sch.ngay_bat_dau).getTime()));
    const occurrenceEnd = new Date(Math.min(new Date(request.ngay_ket_thuc).getTime(), new Date(sch.ngay_ket_thuc).getTime()));
    const occurrenceDates = getLeaveOccurrenceDates(occurrenceStart, occurrenceEnd, sch.thu_trong_tuan);

    for (const workDateStr of occurrenceDates) {
      if (holidayDates.has(workDateStr) || !isScheduleActiveOnDate(plainSchedule, workDateStr)) continue;
      handledTeachingDates.add(workDateStr);
      if (isHalfDayLeave && !request.lich_trinh_id && halfDayHandledDates.has(workDateStr)) continue;

      let existing = await NhatKyChamCong.findOne({
        where: { nguoi_dung_id: request.nguoi_dung_id, ngay_cong: workDateStr, lich_trinh_id: sch.id },
        transaction,
      });
      if (!existing) {
        existing = await NhatKyChamCong.findOne({
          where: {
            nguoi_dung_id: request.nguoi_dung_id,
            ngay_cong: workDateStr,
            ds_lich_trinh_id: { [Op.like]: `%${sch.id}%` },
          },
          transaction,
        });
      }
      if (isHalfDayLeave && !isExplanationReq && existing?.thoi_gian_vao) continue;

      if (isExplanationReq) {
        const shiftPeriods = Number(sch.so_tiet || 3);
        const workDurationMins = calcShiftDurationMinutes(sch.gio_bat_dau, sch.gio_ket_thuc, shiftPeriods * 50);
        if (existing) {
          assertAttendanceLogUnlocked(existing, workDateStr);
          existing.trang_thai = 'on_time';
          existing.di_muon_phut = 0;
          existing.ve_som_phut = 0;
          existing.thoi_luong_lam_viec_phut = Math.max(Number(existing.thoi_luong_lam_viec_phut || 0), workDurationMins);
          existing.so_tiet_thuc_day = shiftPeriods;
          existing.don_tu_id = request.id;
          existing.nguoi_ghi_de_id = nguoi_thuc_hien_id;
          existing.ly_do_ghi_de = `Duyệt đơn giải trình công #${request.id}`;
          await existing.save({ transaction });
        } else {
          await NhatKyChamCong.create(
            {
              nguoi_dung_id: request.nguoi_dung_id,
              ca_id: sch.ca_id,
              lich_trinh_id: sch.id,
              ngay_cong: workDateStr,
              trang_thai: 'on_time',
              di_muon_phut: 0,
              ve_som_phut: 0,
              thoi_luong_lam_viec_phut: workDurationMins,
              so_tiet_thuc_day: shiftPeriods,
              don_tu_id: request.id,
              nguoi_ghi_de_id: nguoi_thuc_hien_id,
              ly_do_ghi_de: `Duyệt đơn giải trình công #${request.id}`,
            },
            { transaction }
          );
        }
      } else if (existing) {
        assertAttendanceLogUnlocked(existing, workDateStr);
        const wasAbsent = existing.trang_thai === 'absent' && !existing.thoi_gian_vao;
        existing.trang_thai = 'excused_absence';
        existing.don_tu_id = request.id;
        existing.thoi_gian_vao = null;
        existing.thoi_gian_ra = null;
        existing.thoi_luong_lam_viec_phut = 0;
        existing.di_muon_phut = 0;
        existing.ve_som_phut = 0;
        existing.so_tiet_thuc_day = 0;
        existing.ly_do_ghi_de = wasAbsent
          ? 'Nghỉ phép có đơn được duyệt (Hồi tố từ vắng)'
          : 'Nghỉ phép có đơn được duyệt (Hồi tố)';
        await existing.save({ transaction });
      } else {
        await NhatKyChamCong.create(
          {
            nguoi_dung_id: request.nguoi_dung_id,
            ca_id: sch.ca_id,
            lich_trinh_id: sch.id,
            ngay_cong: workDateStr,
            trang_thai: 'excused_absence',
            don_tu_id: request.id,
            ly_do_ghi_de: 'Nghỉ phép có đơn được duyệt (Tạo mới hồi tố)',
          },
          { transaction }
        );
      }

      if (isHalfDayLeave) halfDayHandledDates.add(workDateStr);
    }
  }

  // Hồi tố ca hành chính cho nhân viên hành chính hoặc ngày không có lịch giảng dạy của cán bộ kiêm nhiệm
  const applicantRoleOwner = await NguoiDung.findByPk(request.nguoi_dung_id, {
    attributes: ['id', 'vai_tro_chinh'],
    include: [{ model: HoSoCanBo, as: 'ho_so', attributes: ['loai_nhan_su'] }],
    transaction,
  });
  const ownerRole = normalizeRole(applicantRoleOwner?.vai_tro_chinh);
  const loaiNhanSu = String(applicantRoleOwner?.ho_so?.loai_nhan_su || '').toLowerCase();
  const isPureLecturer = ownerRole === 'giang_vien' || (loaiNhanSu === 'giang_vien' && !UNIT_LEADER_ROLES.includes(ownerRole));
  const shouldRetroAdminDays = (!isPureLecturer || schedules.length === 0) && !(isExplanationReq && request.lich_trinh_id);
  if (!shouldRetroAdminDays) return;

  const fallbackShift =
    (request.ca_thay_the_id ? await CaLamViec.findByPk(request.ca_thay_the_id, { transaction }) : null) ||
    (await CaLamViec.findOne({ where: { kich_hoat: true }, transaction }));
  if (!fallbackShift) return;

  const targetStatus = isExplanationReq ? 'on_time' : 'excused_absence';
  const adminDurationMins = isExplanationReq
    ? calcShiftDurationMinutes(fallbackShift.gio_bat_dau, fallbackShift.gio_ket_thuc, 480)
    : 0;

  const cur = new Date(`${getVietnamDateKey(request.ngay_bat_dau)}T00:00:00Z`);
  const endCur = new Date(`${getVietnamDateKey(request.ngay_ket_thuc)}T00:00:00Z`);
  while (cur <= endCur) {
    const workDateStr = cur.toISOString().slice(0, 10);
    if (cur.getUTCDay() !== 0 && !holidayDates.has(workDateStr) && !handledTeachingDates.has(workDateStr)) {
      const existing = await NhatKyChamCong.findOne({
        where: {
          nguoi_dung_id: request.nguoi_dung_id,
          ngay_cong: workDateStr,
          ca_id: fallbackShift.id,
          lich_trinh_id: null,
        },
        transaction,
      });
      if (!(isHalfDayLeave && !isExplanationReq && existing?.thoi_gian_vao)) {
        if (existing) {
          assertAttendanceLogUnlocked(existing, workDateStr);
          const wasAbsent = existing.trang_thai === 'absent' && !existing.thoi_gian_vao;
          existing.trang_thai = targetStatus;
          existing.don_tu_id = request.id;
          existing.di_muon_phut = 0;
          existing.ve_som_phut = 0;
          if (isExplanationReq) {
            existing.nguoi_ghi_de_id = nguoi_thuc_hien_id;
            existing.thoi_luong_lam_viec_phut = Math.max(Number(existing.thoi_luong_lam_viec_phut || 0), adminDurationMins);
            existing.ly_do_ghi_de = `Duyệt đơn giải trình công #${request.id}`;
          } else {
            existing.thoi_gian_vao = null;
            existing.thoi_gian_ra = null;
            existing.thoi_luong_lam_viec_phut = 0;
            existing.so_tiet_thuc_day = 0;
            existing.ly_do_ghi_de = wasAbsent
              ? 'Nghỉ phép có đơn được duyệt (Hồi tố từ vắng)'
              : 'Nghỉ phép có đơn được duyệt (Hồi tố)';
          }
          await existing.save({ transaction });
        } else {
          await NhatKyChamCong.create(
            {
              nguoi_dung_id: request.nguoi_dung_id,
              ca_id: fallbackShift.id,
              ngay_cong: workDateStr,
              trang_thai: targetStatus,
              don_tu_id: request.id,
              di_muon_phut: 0,
              ve_som_phut: 0,
              thoi_luong_lam_viec_phut: adminDurationMins,
              ...(isExplanationReq ? { nguoi_ghi_de_id: nguoi_thuc_hien_id } : {}),
              ly_do_ghi_de: isExplanationReq
                ? `Duyệt đơn giải trình công #${request.id}`
                : 'Nghỉ phép có đơn được duyệt (Tạo mới hồi tố)',
            },
            { transaction }
          );
        }
      }
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
};

module.exports = {
  validateLeaveApprovalPermission,
  assertExpectedVersion,
  assertAttendanceLogUnlocked,
  formatAndEmitLeaveUpdate,
  assertSufficientAnnualLeaveQuota,
  applyMissingCheckOutApproval,
  syncScheduleExceptionsOnApproval,
  retroactiveSyncAttendanceOnApproval,
  restoreAttendanceLogOnCancel,
  cleanupScheduleExceptionsOnCancel,
};
