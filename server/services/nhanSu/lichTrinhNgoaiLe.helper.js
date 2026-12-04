// Ghi nhận ngoại lệ buổi học (nghỉ, hủy, dạy bù, đổi ca) và tổng hợp lịch dạy trong ngày.
const { Op } = require('sequelize');
const {
  LichTrinh,
  NgoaiLeLichTrinh,
  VaiTroNguoiDung,
  CaLamViec,
  NguoiDung,
  DonNghiPhep,
  NgayNghiLe,
  NhatKyKiemToan,
} = require('../../models');
const { getDeanScopedUserIds, isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { isScheduleActiveOnDate } = require('../../utils/ngayLichTrinh.utils');
const { getVietnamTime, getVietnamDayRange } = require('../../utils/thoiGianChamCong.utils');
const { withDistributedLock } = require('../../utils/khoaPhanTan');
const { GLOBAL_ADMIN_ROLES, UNIT_LEADER_ROLES, ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { isValidCalendarDate } = require('./ngayNghiLe.service');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  INCLUDE_SCHEDULE,
  INCLUDE_USER_SCHEDULE_CHECK,
  canManageSchedules,
  validateHolidayForScheduleDate,
  fetchScheduleById,
  isUnitLeaderOnly,
  isTeachingCapableUser,
  isAdminShiftName,
  formatScheduleOutput,
  detectScheduleConflicts,
} = require('./lichTrinhXungDot.helper');

// Ghi nhận ngoại lệ cho một buổi học (nghỉ, hủy, dạy bù hoặc đổi ca/dạy thay)
const addScheduleException = async ({
  lich_trinh_id,
  ngay,
  ly_do,
  trang_thai = 'nghi',
  ngay_day_bu,
  giang_vien_day_thay_id = null,
  ca_thay_the_id = null,
  currentUser,
}) => {
  if (!isValidUuid(lich_trinh_id)) {
    throw new ServiceError('ID lịch trình không hợp lệ.', 400);
  }
  const cleanDate = String(ngay || '').slice(0, 10);
  if (!isValidCalendarDate(cleanDate)) {
    throw new ServiceError('Ngày áp dụng ngoại lệ không hợp lệ (yêu cầu YYYY-MM-DD).', 400);
  }
  const ALLOWED_EXCEPTION_STATUSES = ['nghi', 'huy', 'day_bu', 'doi_ca'];
  if (!ALLOWED_EXCEPTION_STATUSES.includes(trang_thai)) {
    throw new ServiceError('Trạng thái ngoại lệ không hợp lệ (chỉ hỗ trợ: nghi, huy, day_bu, doi_ca).', 400);
  }

  const schedule = await LichTrinh.findByPk(lich_trinh_id);
  if (!schedule) {
    throw new ServiceError('Không tìm thấy lịch giảng dạy.', 404);
  }

  const schedStartIso = String(schedule.ngay_bat_dau || '').slice(0, 10);
  const schedEndIso = String(schedule.ngay_ket_thuc || schedStartIso).slice(0, 10);
  if ((schedStartIso && cleanDate < schedStartIso) || (schedEndIso && cleanDate > schedEndIso)) {
    throw new ServiceError(
      `Ngày áp dụng ngoại lệ (${cleanDate}) phải nằm trong khoảng hiệu lực của lịch (${schedStartIso} đến ${schedEndIso}).`,
      400,
      'SCHEDULE_EXCEPTION_DATE_MISMATCH'
    );
  }
  const cleanDateWeekday = getVietnamTime(`${cleanDate}T08:00:00+07:00`).getDay();
  if (cleanDateWeekday !== Number(schedule.thu_trong_tuan)) {
    throw new ServiceError(
      'Ngày áp dụng ngoại lệ phải khớp đúng Thứ trong tuần của lịch học gốc.',
      400,
      'SCHEDULE_EXCEPTION_DATE_MISMATCH'
    );
  }

  const isManager = canManageSchedules(currentUser);
  const isOwner = String(schedule.nguoi_dung_id) === String(currentUser.id);
  if (!isManager && !isOwner) {
    if (isUnitLeaderOnly(currentUser)) {
      const inScope = await isUserInDeanScope(currentUser, schedule.nguoi_dung_id);
      if (!inScope) {
        throw new ServiceError('Bạn chỉ có quyền cập nhật ngoại lệ lịch cho nhân sự trong phạm vi đơn vị quản lý.', 403);
      }
    } else {
      throw new ServiceError('Bạn chỉ có quyền báo nghỉ/bù cho lịch của chính mình.', 403);
    }
  } else if (isUnitLeaderOnly(currentUser) && !isOwner) {
    const inScope = await isUserInDeanScope(currentUser, schedule.nguoi_dung_id);
    if (!inScope) {
      throw new ServiceError('Bạn chỉ có quyền cập nhật ngoại lệ lịch cho nhân sự trong phạm vi đơn vị quản lý.', 403);
    }
  }

  let cleanMakeupDate = null;
  let validSubstituteLecturerId = null;
  let validReplacementShiftId = null;
  let replacementShiftDoc = null;

  if (trang_thai === 'day_bu') {
    cleanMakeupDate = ngay_day_bu ? String(ngay_day_bu).slice(0, 10) : '';
    if (!isValidCalendarDate(cleanMakeupDate)) {
      throw new ServiceError('Vui lòng cung cấp ngày dạy bù hợp lệ (YYYY-MM-DD) khi xếp lịch dạy bù.', 400);
    }
    if (cleanMakeupDate === cleanDate) {
      throw new ServiceError('Ngày dạy bù không được trùng với ngày nghỉ gốc.', 400);
    }
    await validateHolidayForScheduleDate(cleanMakeupDate);
  } else if (trang_thai === 'doi_ca') {
    const rawSubId = giang_vien_day_thay_id ? String(giang_vien_day_thay_id).trim() : '';
    const rawShiftId = ca_thay_the_id ? String(ca_thay_the_id).trim() : '';
    const rawSwapDate = ngay_day_bu ? String(ngay_day_bu).slice(0, 10) : '';

    if (rawSwapDate) {
      if (!isValidCalendarDate(rawSwapDate)) {
        throw new ServiceError('Ngày đổi ca không hợp lệ (yêu cầu YYYY-MM-DD).', 400);
      }
      await validateHolidayForScheduleDate(rawSwapDate);
      cleanMakeupDate = rawSwapDate;
    }

    if (rawSubId) {
      if (!isValidUuid(rawSubId)) {
        throw new ServiceError('ID giảng viên dạy thay không đúng định dạng UUID.', 400);
      }
      if (rawSubId === String(schedule.nguoi_dung_id)) {
        throw new ServiceError('Giảng viên dạy thay không được trùng với giảng viên phụ trách chính của buổi học.', 400);
      }
      const subLecturer = await NguoiDung.findByPk(rawSubId, {
        attributes: ['id', 'vai_tro_chinh', 'kich_hoat', 'trang_thai_lam_viec'],
        include: INCLUDE_USER_SCHEDULE_CHECK,
      });
      if (!subLecturer || subLecturer.kich_hoat === false || subLecturer.trang_thai_lam_viec === 'da_nghi_viec') {
        throw new ServiceError('Không tìm thấy giảng viên dạy thay đang hoạt động trên hệ thống.', 404);
      }
      if (hasAnyActiveRole(subLecturer, [ROLES.ADMIN])) {
        throw new ServiceError(
          'Tài khoản Quản trị viên hệ thống (Admin) không tham gia chấm công hoặc giảng dạy.',
          403,
          'SCHEDULE_ADMIN_EXEMPT'
        );
      }
      if (!isTeachingCapableUser(subLecturer)) {
        throw new ServiceError(
          'Chỉ được phân công Giảng viên hoặc Lãnh đạo chuyên môn làm người dạy thay.',
          400,
          'SCHEDULE_SUBSTITUTE_NOT_TEACHER'
        );
      }
      validSubstituteLecturerId = rawSubId;
    }

    if (rawShiftId) {
      if (!isValidUuid(rawShiftId)) {
        throw new ServiceError('ID ca thay thế không đúng định dạng UUID.', 400);
      }
      replacementShiftDoc = await CaLamViec.findByPk(rawShiftId);
      if (!replacementShiftDoc) {
        throw new ServiceError('Không tìm thấy ca làm việc thay thế được chọn.', 404);
      }
      if (replacementShiftDoc.kich_hoat === false) {
        throw new ServiceError('Ca làm việc thay thế đã ngừng kích hoạt, vui lòng chọn ca khác.', 400);
      }
      if (schedule.mon_hoc_id && isAdminShiftName(replacementShiftDoc.ten_ca)) {
        throw new ServiceError(
          'Không thể chuyển ca giảng dạy môn học sang Ca Hành chính.',
          400,
          'SCHEDULE_REPLACEMENT_SHIFT_INVALID'
        );
      }
      validReplacementShiftId = rawShiftId;
    }

    if (!validSubstituteLecturerId && !validReplacementShiftId && !cleanMakeupDate) {
      throw new ServiceError(
        'Vui lòng chọn ít nhất Giảng viên dạy thay, Ca thay thế hoặc Ngày đổi ca khi ghi nhận ngoại lệ đổi ca.',
        400
      );
    }
  }

  await withDistributedLock('schedule_write_lock', 15, async () => {
    if (trang_thai === 'day_bu') {
      const makeupVn = getVietnamTime(`${cleanMakeupDate}T08:00:00+07:00`);
      const makeupWeekday = makeupVn.getDay();

      await detectScheduleConflicts({
        nguoi_dung_id: schedule.nguoi_dung_id,
        phong_hoc: schedule.phong_hoc,
        la_truc_tuyen: Boolean(schedule.la_truc_tuyen),
        thu_trong_tuan: makeupWeekday,
        tiet_bat_dau: schedule.tiet_bat_dau,
        so_tiet: schedule.so_tiet,
        gio_bat_dau: schedule.gio_bat_dau,
        gio_ket_thuc: schedule.gio_ket_thuc,
        ngay_bat_dau: cleanMakeupDate,
        ngay_ket_thuc: cleanMakeupDate,
        danh_sach_tuan: [],
        loai_lich: 'day_bu',
        excludeScheduleId: null,
        excludeExceptionNgay: { lich_trinh_id: schedule.id, ngay: cleanDate },
      });
    } else if (trang_thai === 'doi_ca') {
      const swapTargetDate = cleanMakeupDate || cleanDate;
      const swapVn = getVietnamTime(`${swapTargetDate}T08:00:00+07:00`);
      const swapWeekday = swapVn.getDay();
      const targetStartTime = replacementShiftDoc?.gio_bat_dau || schedule.gio_bat_dau;
      const targetEndTime = replacementShiftDoc?.gio_ket_thuc || schedule.gio_ket_thuc;

      await detectScheduleConflicts({
        nguoi_dung_id: validSubstituteLecturerId || schedule.nguoi_dung_id,
        phong_hoc: schedule.phong_hoc,
        la_truc_tuyen: Boolean(schedule.la_truc_tuyen),
        thu_trong_tuan: swapWeekday,
        tiet_bat_dau: replacementShiftDoc ? null : schedule.tiet_bat_dau,
        so_tiet: replacementShiftDoc ? null : schedule.so_tiet,
        gio_bat_dau: targetStartTime,
        gio_ket_thuc: targetEndTime,
        ngay_bat_dau: swapTargetDate,
        ngay_ket_thuc: swapTargetDate,
        danh_sach_tuan: [],
        loai_lich: 'day_bu',
        excludeScheduleId: swapTargetDate === cleanDate ? schedule.id : null,
        excludeExceptionNgay: { lich_trinh_id: schedule.id, ngay: cleanDate },
      });
    }

    const existing = await NgoaiLeLichTrinh.findOne({
      where: { lich_trinh_id: schedule.id, ngay: cleanDate },
    });

    if (existing && existing.trang_thai === 'doi_ca' && String(existing.ly_do || '').includes('#')) {
      throw new ServiceError(
        'Buổi học này đã gắn với đơn đổi ca/dạy thay được phê duyệt. Vui lòng hủy đơn tương ứng trước khi chỉnh sửa ngoại lệ.',
        409,
        'SCHEDULE_EXCEPTION_LOCKED'
      );
    }

    if (existing) {
      existing.ly_do = ly_do || existing.ly_do;
      existing.trang_thai = trang_thai;
      existing.ngay_day_bu = cleanMakeupDate;
      existing.giang_vien_day_thay_id = trang_thai === 'doi_ca' ? validSubstituteLecturerId : null;
      existing.ca_thay_the_id = trang_thai === 'doi_ca' ? validReplacementShiftId : null;
      await existing.save();
    } else {
      await NgoaiLeLichTrinh.create({
        lich_trinh_id: schedule.id,
        ngay: cleanDate,
        ly_do: ly_do || (trang_thai === 'doi_ca' ? 'Đổi ca / phân công giảng viên dạy thay' : 'Giảng viên có lý do công tác'),
        trang_thai,
        ngay_day_bu: cleanMakeupDate,
        giang_vien_day_thay_id: trang_thai === 'doi_ca' ? validSubstituteLecturerId : null,
        ca_thay_the_id: trang_thai === 'doi_ca' ? validReplacementShiftId : null,
      });
    }
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'ADD_SCHEDULE_EXCEPTION',
    doi_tuong_id: String(schedule.id),
    loai_doi_tuong: 'ngoai_le_lich_trinh',
    chi_tiet: { ngay: cleanDate, trang_thai, ngay_day_bu: cleanMakeupDate, ly_do: ly_do || null },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return fetchScheduleById(schedule.id, currentUser);
};

// Lấy lịch giảng dạy có hiệu lực trong ngày (loại trừ ngày nghỉ lễ, gộp lịch dạy bù và đổi ca/dạy thay)
const fetchTodaySchedules = async ({ nguoi_dung_id, ngay, currentUser }) => {
  if (nguoi_dung_id && !isValidUuid(nguoi_dung_id)) {
    throw new ServiceError('Định dạng ID giảng viên không hợp lệ.', 400);
  }
  if (ngay && !isValidCalendarDate(String(ngay).slice(0, 10))) {
    throw new ServiceError('Tham số ngày không hợp lệ (yêu cầu YYYY-MM-DD).', 400);
  }

  const rawDate = ngay ? new Date(`${String(ngay).slice(0, 10)}T08:00:00+07:00`) : new Date();
  const vnTime = getVietnamTime(rawDate);
  const { dateStr } = getVietnamDayRange(rawDate);

  // Loại trừ ngày nghỉ lễ toàn trường
  const holidayToday = await NgayNghiLe.findOne({
    where: {
      ngay_bat_dau: { [Op.lte]: dateStr },
      ngay_ket_thuc: { [Op.gte]: dateStr },
    },
  });
  if (holidayToday) {
    return [];
  }

  const currentWeekday = vnTime.getDay();
  const isGlobalViewer = hasAnyActiveRole(currentUser, [...GLOBAL_ADMIN_ROLES, 'dao_tao']);
  const isUnitLeader = !isGlobalViewer && hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES);

  const where = {
    thu_trong_tuan: currentWeekday,
    ngay_bat_dau: { [Op.lte]: dateStr },
    ngay_ket_thuc: { [Op.gte]: dateStr },
  };

  if (isGlobalViewer) {
    if (nguoi_dung_id) {
      where.nguoi_dung_id = nguoi_dung_id;
    }
  } else if (isUnitLeader) {
    const scopedIds = await getDeanScopedUserIds(currentUser);
    if (nguoi_dung_id) {
      if (!scopedIds.includes(String(nguoi_dung_id)) && String(nguoi_dung_id) !== String(currentUser.id)) {
        throw new ServiceError('Bạn không có quyền xem lịch giảng dạy của nhân sự ngoài đơn vị.', 403);
      }
      where.nguoi_dung_id = nguoi_dung_id;
    } else {
      where.nguoi_dung_id = { [Op.in]: [...new Set([...scopedIds, String(currentUser.id)])] };
    }
  } else {
    if (nguoi_dung_id && String(nguoi_dung_id) !== String(currentUser.id)) {
      throw new ServiceError('Bạn chỉ có quyền xem lịch giảng dạy hôm nay của chính mình.', 403);
    }
    where.nguoi_dung_id = currentUser.id;
  }

  const makeupScheduleWhere = where.nguoi_dung_id ? { nguoi_dung_id: where.nguoi_dung_id } : undefined;
  const swapUserFilter = nguoi_dung_id || (!isGlobalViewer ? where.nguoi_dung_id : null);
  const swapWhere = {
    loai_don: 'doi_ca',
    trang_thai: 'approved',
    lich_trinh_id: { [Op.ne]: null },
    [Op.and]: [
      {
        [Op.or]: [
          { ngay_day_bu: dateStr },
          { ngay_day_bu: { [Op.is]: null }, ngay_bat_dau: { [Op.lte]: dateStr }, ngay_ket_thuc: { [Op.gte]: dateStr } },
        ],
      },
      ...(swapUserFilter
        ? [
            {
              [Op.or]: [
                { giang_vien_day_thay_id: swapUserFilter },
                { giang_vien_day_thay_id: null, nguoi_dung_id: swapUserFilter },
              ],
            },
          ]
        : []),
    ],
  };

  const [schedules, makeupExceptions, swapExceptions] = await Promise.all([
    LichTrinh.findAll({
      where,
      include: INCLUDE_SCHEDULE,
      order: [['tiet_bat_dau', 'ASC'], ['gio_bat_dau', 'ASC']],
    }),
    NgoaiLeLichTrinh.findAll({
      where: {
        trang_thai: 'day_bu',
        [Op.or]: [
          { ngay_day_bu: dateStr },
          { ngay_day_bu: { [Op.is]: null }, ngay: dateStr },
        ],
      },
      include: [
        {
          model: LichTrinh,
          as: 'lich_trinh',
          ...(makeupScheduleWhere ? { where: makeupScheduleWhere } : {}),
          required: true,
          include: INCLUDE_SCHEDULE,
        },
      ],
    }),
    DonNghiPhep.findAll({
      where: swapWhere,
      include: [
        {
          model: LichTrinh,
          as: 'lich_trinh',
          required: true,
          include: INCLUDE_SCHEDULE,
        },
        { model: CaLamViec, as: 'ca_thay_the', attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc', 'nguong_di_muon_phut'] },
        { model: NguoiDung, as: 'giang_vien_day_thay', attributes: ['id', 'ho_ten', 'email', 'ma_can_bo', 'vai_tro_chinh', 'don_vi_chinh_id', 'anh_dai_dien'] },
      ],
    }),
  ]);

  const mergedById = new Map();
  for (const s of schedules) mergedById.set(String(s.id), s);
  for (const ex of makeupExceptions) {
    if (ex.lich_trinh && !mergedById.has(String(ex.lich_trinh.id))) {
      mergedById.set(String(ex.lich_trinh.id), ex.lich_trinh);
    }
  }
  for (const ex of swapExceptions) {
    if (!ex.lich_trinh) continue;
    const plain = ex.lich_trinh.toJSON ? ex.lich_trinh.toJSON() : { ...ex.lich_trinh };
    plain._isSubstituteOverride = true;
    plain.ngoai_le = Array.isArray(plain.ngoai_le) ? [...plain.ngoai_le] : [];
    const targetSwapDate = ex.ngay_day_bu ? String(ex.ngay_day_bu).slice(0, 10) : dateStr;
    if (!plain.ngoai_le.some((n) => n.trang_thai === 'doi_ca' && String(n.ngay_day_bu || n.ngay).slice(0, 10) === targetSwapDate)) {
      plain.ngoai_le.push({
        ngay: ex.ngay_bat_dau ? String(ex.ngay_bat_dau).slice(0, 10) : dateStr,
        trang_thai: 'doi_ca',
        ngay_day_bu: targetSwapDate,
        giang_vien_day_thay_id: ex.giang_vien_day_thay_id || null,
      });
    }
    if (ex.giang_vien_day_thay_id) plain.nguoi_dung_id = ex.giang_vien_day_thay_id;
    if (ex.giang_vien_day_thay) {
      plain.giang_vien = ex.giang_vien_day_thay.toJSON ? ex.giang_vien_day_thay.toJSON() : ex.giang_vien_day_thay;
    }
    if (ex.ca_thay_the) {
      const shiftPlain = ex.ca_thay_the.toJSON ? ex.ca_thay_the.toJSON() : ex.ca_thay_the;
      plain.ca_id = shiftPlain.id;
      plain.ca = shiftPlain;
      plain.gio_bat_dau = shiftPlain.gio_bat_dau;
      plain.gio_ket_thuc = shiftPlain.gio_ket_thuc;
    }
    mergedById.set(`swap-${ex.lich_trinh.id}-${ex.id}`, plain);
  }

  return Array.from(mergedById.values())
    .filter((s) => isScheduleActiveOnDate(s, rawDate))
    .map(formatScheduleOutput);
};

module.exports = { addScheduleException, fetchTodaySchedules };
