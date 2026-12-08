// Quản lý thời khóa biểu giảng dạy, ngoại lệ lịch và kiểm tra trùng lịch.
const { Op } = require('sequelize');
const {
  LichTrinh,
  CaLamViec,
  NguoiDung,
  MonHoc,
  DonNghiPhep,
  NhatKyChamCong,
  NhatKyKiemToan,
} = require('../../models');
const { getDeanScopedUserIds, isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { getVietnamTime } = require('../../utils/thoiGianChamCong.utils');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { withDistributedLock } = require('../../utils/khoaPhanTan');
const { UNIT_LEADER_ROLES, GLOBAL_ADMIN_ROLES, ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { isValidUuid, normalizePagination } = require('../../utils/hoTroSequelize');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  getRegisteredRooms,
  resolveAndSyncRoomGps,
  syncExistingScheduleRoomsToConfig,
} = require('./phongHocLichTrinh.helper');
const {
  timeStringToMinutes,
  assertSubjectRequiredIfLecturer,
  assertTeachingCapableTarget,
  isAdminShiftName,
  extractPeriodRangeFromShiftName,
  resolveNonRecurringSingleDate,
  validateScheduleTimeAndDates,
  validateAcademicYearAndSemester,
} = require('./lichTrinhValidation.helper');
const {
  INCLUDE_SCHEDULE,
  fetchScheduleById,
  INCLUDE_USER_SCHEDULE_CHECK,
  canManageSchedules,
  isUnitLeaderOnly,
  assertNotSelfModifyingSchedule,
  formatScheduleOutput,
  validateAndResolveMakeupSchedule,
  detectScheduleConflicts,
  applyLecturerAndSubstituteFilter,
} = require('./lichTrinhXungDot.helper');
const { addScheduleException, fetchTodaySchedules } = require('./lichTrinhNgoaiLe.helper');

const fetchSchedules = async (params = {}) => {
  const {
    ca_id,
    thu_trong_tuan,
    ngay_bat_dau,
    ngay_ket_thuc,
    ngay,
    nam_hoc,
    hoc_ky,
    currentUser,
  } = params;
  const nguoi_dung_id = params.nguoi_dung_id;

  if (nguoi_dung_id && !isValidUuid(nguoi_dung_id)) {
    throw new ServiceError('Định dạng ID giảng viên không hợp lệ.', 400);
  }
  if (ca_id && !isValidUuid(ca_id)) {
    throw new ServiceError('Định dạng ID ca làm việc không hợp lệ.', 400);
  }

  const where = {};
  const { page: pageNum, limit: limitNum, offset } = normalizePagination(
    params.page,
    params.limit,
    500
  );
  const isGlobalViewer = hasAnyActiveRole(currentUser, [...GLOBAL_ADMIN_ROLES, 'dao_tao']);
  const isUnitLeader = !isGlobalViewer && hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES);
  const isStaffOnly = !isGlobalViewer && !isUnitLeader;

  if (isStaffOnly) {
    await applyLecturerAndSubstituteFilter(where, [currentUser.id]);
  } else if (isUnitLeader) {
    const scopedIds = await getDeanScopedUserIds(currentUser);

    if (nguoi_dung_id) {
      if (!scopedIds.map(String).includes(String(nguoi_dung_id)) && String(nguoi_dung_id) !== String(currentUser.id)) {
        throw new ServiceError('Bạn chỉ có quyền xem lịch của giảng viên thuộc khoa mình.', 403);
      }
      await applyLecturerAndSubstituteFilter(where, [nguoi_dung_id]);
    } else if (!scopedIds.length) {
      await applyLecturerAndSubstituteFilter(where, [currentUser.id]);
    } else {
      await applyLecturerAndSubstituteFilter(where, [...scopedIds, String(currentUser.id)]);
    }
  } else if (nguoi_dung_id) {
    await applyLecturerAndSubstituteFilter(where, [nguoi_dung_id]);
  }

  if (ca_id) where.ca_id = ca_id;
  if (thu_trong_tuan !== undefined && thu_trong_tuan !== '') where.thu_trong_tuan = Number(thu_trong_tuan);
  if (nam_hoc) where.nam_hoc = nam_hoc;
  if (hoc_ky !== undefined && Number(hoc_ky) !== 0) where.hoc_ky = Number(hoc_ky);

  if (ngay_bat_dau && ngay_ket_thuc) {
    where.ngay_bat_dau = { [Op.lte]: ngay_ket_thuc };
    where.ngay_ket_thuc = { [Op.gte]: ngay_bat_dau };
  } else if (ngay) {
    where.ngay_bat_dau = { [Op.lte]: ngay };
    where.ngay_ket_thuc = { [Op.gte]: ngay };
  }

  const { count: total, rows } = await LichTrinh.findAndCountAll({
    where,
    include: INCLUDE_SCHEDULE,
    order: [['thu_trong_tuan', 'ASC'], ['tiet_bat_dau', 'ASC'], ['gio_bat_dau', 'ASC']],
    offset,
    limit: limitNum,
    distinct: true,
  });

  return {
    schedules: rows.map(formatScheduleOutput),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  };
};

// Tạo mới lịch trình giảng dạy kèm danh sách tuần học và kiểm tra chống trùng lịch (có khóa phân tán)
const getDefaultAcademicYear = (refDateStr = null) => {
  const vnNow = refDateStr ? getVietnamTime(`${String(refDateStr).slice(0, 10)}T08:00:00+07:00`) : getVietnamTime();
  const y = vnNow.getFullYear();
  const m = vnNow.getMonth() + 1;
  return m >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
};

const createNewSchedule = async (data, currentUser) => {
  if (!canManageSchedules(currentUser)) {
    throw new ServiceError('Tài khoản Giảng viên / Nhân viên không có quyền phân công lịch trình.', 403);
  }

  const {
    nguoi_dung_id,
    ca_id,
    gio_bat_dau,
    gio_ket_thuc,
    tiet_bat_dau,
    so_tiet,
    phong_hoc,
    co_so,
    la_truc_tuyen = false,
    mon_hoc_id,
    vi_do,
    kinh_do,
    ban_kinh_met = 100,
    thu_trong_tuan,
    lap_lai_hang_tuan = true,
    ngay_bat_dau,
    ngay_ket_thuc,
    loai_lich = 'chinh_khoa',
    ngay_day_bu,
    danh_sach_tuan = [],
    nam_hoc,
    hoc_ky = 1,
  } = data;

  const resolvedAcademicYear = String(nam_hoc || '').trim() || getDefaultAcademicYear(ngay_day_bu || ngay_bat_dau);

  if (!nguoi_dung_id || !ca_id || thu_trong_tuan === undefined || !ngay_bat_dau || !ngay_ket_thuc) {
    throw new ServiceError('Vui lòng điền đầy đủ Giảng viên, Ca làm việc, Thứ trong tuần, Ngày bắt đầu và Ngày kết thúc.', 400);
  }

  assertNotSelfModifyingSchedule(nguoi_dung_id, currentUser, 'tự tạo');

  if (!isValidUuid(nguoi_dung_id)) {
    throw new ServiceError('Mã giảng viên / nhân sự không hợp lệ.', 400);
  }
  if (!isValidUuid(ca_id)) {
    throw new ServiceError('Mã ca làm việc không hợp lệ.', 400);
  }
  if (mon_hoc_id && !isValidUuid(mon_hoc_id)) {
    throw new ServiceError('Mã môn học không hợp lệ.', 400);
  }

  const [lecturerDoc, shiftDoc, subjectDoc] = await Promise.all([
    NguoiDung.findByPk(nguoi_dung_id, {
      attributes: ['id', 'vai_tro_chinh', 'kich_hoat', 'trang_thai_lam_viec'],
      include: INCLUDE_USER_SCHEDULE_CHECK,
    }),
    CaLamViec.findByPk(ca_id),
    mon_hoc_id ? MonHoc.findByPk(mon_hoc_id, { attributes: ['id'] }) : Promise.resolve(null),
  ]);

  if (!lecturerDoc) {
    throw new ServiceError('Không tìm thấy giảng viên / nhân sự được chọn.', 404);
  }
  if (hasAnyActiveRole(lecturerDoc, [ROLES.ADMIN])) {
    throw new ServiceError(
      'Tài khoản Quản trị viên hệ thống (Admin) không tham gia chấm công hoặc giảng dạy.',
      403,
      'SCHEDULE_ADMIN_EXEMPT'
    );
  }
  assertTeachingCapableTarget(lecturerDoc);
  if (!shiftDoc) {
    throw new ServiceError('Không tìm thấy ca làm việc được chọn.', 404);
  }
  if (shiftDoc.kich_hoat === false) {
    throw new ServiceError('Ca làm việc này đã bị ngừng kích hoạt, vui lòng chọn ca khác.', 400);
  }
  if (mon_hoc_id && !subjectDoc) {
    throw new ServiceError('Không tìm thấy môn học được chọn.', 404);
  }

  if (isUnitLeaderOnly(currentUser)) {
    const inScope = await isUserInDeanScope(currentUser, nguoi_dung_id);
    if (!inScope) {
      throw new ServiceError('Bạn chỉ có quyền phân công lịch trình cho nhân sự trong phạm vi đơn vị quản lý.', 403);
    }
  }

  let effectiveStartDate = String(ngay_bat_dau).slice(0, 10);
  let effectiveEndDate = String(ngay_ket_thuc).slice(0, 10);
  let effectiveWeekday = Number(thu_trong_tuan);
  let effectiveRecurring = Boolean(lap_lai_hang_tuan);
  let effectiveWeeks = Array.isArray(danh_sach_tuan) ? danh_sach_tuan : [];

  if (loai_lich === 'day_bu') {
    const resolvedMakeup = await validateAndResolveMakeupSchedule({
      ngay_day_bu,
      ngay_bat_dau: effectiveStartDate,
      ngay_ket_thuc: effectiveEndDate,
      rawLapLaiHangTuan: data.lap_lai_hang_tuan,
    });
    effectiveStartDate = resolvedMakeup.ngay_bat_dau;
    effectiveEndDate = resolvedMakeup.ngay_ket_thuc;
    effectiveWeekday = resolvedMakeup.thu_trong_tuan;
    effectiveRecurring = resolvedMakeup.lap_lai_hang_tuan;
    effectiveWeeks = resolvedMakeup.danh_sach_tuan;
  } else if (!effectiveRecurring) {
    // Tắt lặp lại hàng tuần: thu gọn khoảng hiệu lực về đúng 1 buổi duy nhất khớp Thứ đã chọn
    const singleDate = resolveNonRecurringSingleDate(effectiveStartDate, effectiveEndDate, effectiveWeekday);
    effectiveStartDate = singleDate;
    effectiveEndDate = singleDate;
  }

  assertSubjectRequiredIfLecturer({
    userDoc: lecturerDoc,
    shiftDoc,
    mon_hoc_id,
  });

  const shiftPeriodRange = !isAdminShiftName(shiftDoc.ten_ca)
    ? extractPeriodRangeFromShiftName(shiftDoc.ten_ca)
    : null;
  const resolvedStartPeriod = Number(tiet_bat_dau) || (shiftPeriodRange ? shiftPeriodRange.startPeriod : 1);
  const resolvedPeriodCount = Number(so_tiet) || (shiftPeriodRange ? shiftPeriodRange.maxPeriods : 3);
  const resolvedStartTime = String(gio_bat_dau || shiftDoc.gio_bat_dau || '07:00').slice(0, 5);
  const resolvedEndTime = String(gio_ket_thuc || shiftDoc.gio_ket_thuc || '11:30').slice(0, 5);

  validateScheduleTimeAndDates({
    thu_trong_tuan: effectiveWeekday,
    tiet_bat_dau: resolvedStartPeriod,
    so_tiet: resolvedPeriodCount,
    gio_bat_dau: resolvedStartTime,
    gio_ket_thuc: resolvedEndTime,
    ngay_bat_dau: effectiveStartDate,
    ngay_ket_thuc: effectiveEndDate,
    ban_kinh_met,
    shiftDoc,
  });

  if (mon_hoc_id || !isAdminShiftName(shiftDoc.ten_ca)) {
    validateAcademicYearAndSemester({
      nam_hoc: resolvedAcademicYear,
      hoc_ky,
      ngay_bat_dau: effectiveStartDate,
      ngay_ket_thuc: effectiveEndDate,
    });
  }

  let createdId = null;
  await withDistributedLock(`schedule_write_lock`, 15, async () => {
    await detectScheduleConflicts({
      nguoi_dung_id,
      phong_hoc,
      la_truc_tuyen: Boolean(la_truc_tuyen),
      thu_trong_tuan: effectiveWeekday,
      tiet_bat_dau: resolvedStartPeriod,
      so_tiet: resolvedPeriodCount,
      gio_bat_dau: resolvedStartTime,
      gio_ket_thuc: resolvedEndTime,
      ngay_bat_dau: effectiveStartDate,
      ngay_ket_thuc: effectiveEndDate,
      danh_sach_tuan: effectiveWeeks,
      lap_lai_hang_tuan: effectiveRecurring,
      loai_lich,
      nam_hoc: resolvedAcademicYear,
      hoc_ky,
    });

    await runInTransaction(async (transaction) => {
      const resolvedRoomGps = await resolveAndSyncRoomGps({
        phong_hoc,
        la_truc_tuyen: Boolean(la_truc_tuyen),
        vi_do,
        kinh_do,
        ban_kinh_met,
        currentUser,
      });
      const newSchedule = await LichTrinh.create(
        {
          nguoi_dung_id,
          ca_id: ca_id || null,
          gio_bat_dau: resolvedStartTime,
          gio_ket_thuc: resolvedEndTime,
          tiet_bat_dau: resolvedStartPeriod,
          so_tiet: resolvedPeriodCount,
          phong_hoc: phong_hoc || '',
          co_so: co_so || '',
          la_truc_tuyen: Boolean(la_truc_tuyen),
          mon_hoc_id: mon_hoc_id || null,
          vi_do: resolvedRoomGps.vi_do ?? null,
          kinh_do: resolvedRoomGps.kinh_do ?? null,
          ban_kinh_met: resolvedRoomGps.ban_kinh_met,
          thu_trong_tuan: effectiveWeekday,
          lap_lai_hang_tuan: effectiveRecurring,
          ngay_bat_dau: effectiveStartDate,
          ngay_ket_thuc: effectiveEndDate,
          loai_lich,
          nam_hoc: resolvedAcademicYear,
          hoc_ky: Number(hoc_ky) || 1,
        },
        { transaction }
      );
      createdId = newSchedule.id;
    });
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'CREATE_SCHEDULE',
    doi_tuong_id: String(createdId),
    loai_doi_tuong: 'lich_trinh',
    chi_tiet: { phong_hoc, thu_trong_tuan: effectiveWeekday, tiet_bat_dau: resolvedStartPeriod, loai_lich },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return fetchScheduleById(createdId, currentUser);
};

// Cập nhật lịch trình và kiểm tra lại xung đột lịch (có kiểm tra IDOR & khóa phân tán)
const updateExistingSchedule = async (id, data, currentUser) => {
  if (!canManageSchedules(currentUser)) {
    throw new ServiceError('Tài khoản Giảng viên / Nhân viên không có quyền chỉnh sửa phân công lịch trình.', 403);
  }
  if (!isValidUuid(id)) {
    throw new ServiceError('ID lịch trình không hợp lệ.', 400);
  }

  const schedule = await LichTrinh.findByPk(id);
  if (!schedule) {
    throw new ServiceError('Không tìm thấy lịch cần cập nhật.', 404);
  }

  const nextUserId = data.nguoi_dung_id || schedule.nguoi_dung_id;
  if (!isValidUuid(nextUserId)) {
    throw new ServiceError('Mã giảng viên / nhân sự mới không hợp lệ.', 400);
  }

  assertNotSelfModifyingSchedule([schedule.nguoi_dung_id, nextUserId], currentUser, 'tự chỉnh sửa');

  if (isUnitLeaderOnly(currentUser)) {
    const [oldInScope, newInScope] = await Promise.all([
      isUserInDeanScope(currentUser, schedule.nguoi_dung_id),
      isUserInDeanScope(currentUser, nextUserId),
    ]);
    if (!oldInScope || !newInScope) {
      throw new ServiceError('Bạn không có quyền sửa hoặc chuyển lịch trình cho nhân sự ngoài khoa.', 403);
    }
  }

  let targetLecturerDoc = null;
  if (data.nguoi_dung_id) {
    targetLecturerDoc = await NguoiDung.findByPk(nextUserId, {
      attributes: ['id', 'vai_tro_chinh'],
      include: INCLUDE_USER_SCHEDULE_CHECK,
    });
    if (!targetLecturerDoc) {
      throw new ServiceError('Không tìm thấy giảng viên / nhân sự được chọn.', 404);
    }
    if (hasAnyActiveRole(targetLecturerDoc, [ROLES.ADMIN])) {
      throw new ServiceError(
        'Tài khoản Quản trị viên hệ thống (Admin) không tham gia chấm công hoặc giảng dạy.',
        403,
        'SCHEDULE_ADMIN_EXEMPT'
      );
    }
    assertTeachingCapableTarget(targetLecturerDoc);
  }

  let nextShiftDoc = null;
  if (data.ca_id !== undefined && data.ca_id !== null) {
    if (!isValidUuid(data.ca_id)) {
      throw new ServiceError('Mã ca làm việc không hợp lệ.', 400);
    }
    nextShiftDoc = await CaLamViec.findByPk(data.ca_id);
    if (!nextShiftDoc) {
      throw new ServiceError('Không tìm thấy ca làm việc được chọn.', 404);
    }
    if (String(data.ca_id) !== String(schedule.ca_id) && nextShiftDoc.kich_hoat === false) {
      throw new ServiceError('Ca làm việc này đã bị ngừng kích hoạt.', 400);
    }
  }

  if (data.mon_hoc_id !== undefined && data.mon_hoc_id !== null && data.mon_hoc_id !== '') {
    if (!isValidUuid(data.mon_hoc_id)) {
      throw new ServiceError('Mã môn học không hợp lệ.', 400);
    }
    const subDoc = await MonHoc.findByPk(data.mon_hoc_id, { attributes: ['id'] });
    if (!subDoc) {
      throw new ServiceError('Không tìm thấy môn học được chọn.', 404);
    }
  }

  let effectiveShiftDoc = nextShiftDoc;
  if (!effectiveShiftDoc && schedule.ca_id) {
    effectiveShiftDoc = await CaLamViec.findByPk(schedule.ca_id, {
      attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc'],
    });
  }

  const nextSubjectId = data.mon_hoc_id !== undefined ? data.mon_hoc_id : schedule.mon_hoc_id;
  if (!nextSubjectId) {
    if (!targetLecturerDoc) {
      targetLecturerDoc = await NguoiDung.findByPk(nextUserId, {
        attributes: ['id', 'vai_tro_chinh'],
        include: INCLUDE_USER_SCHEDULE_CHECK,
      });
    }
    assertSubjectRequiredIfLecturer({
      userDoc: targetLecturerDoc,
      shiftDoc: effectiveShiftDoc,
      mon_hoc_id: nextSubjectId,
    });
  }

  const nextRoom = data.phong_hoc !== undefined ? data.phong_hoc : schedule.phong_hoc;
  const nextOnline = data.la_truc_tuyen !== undefined ? Boolean(data.la_truc_tuyen) : Boolean(schedule.la_truc_tuyen);
  const nextLoaiLich = data.loai_lich || schedule.loai_lich;
  let nextWeekday = data.thu_trong_tuan !== undefined ? Number(data.thu_trong_tuan) : schedule.thu_trong_tuan;
  const nextStartPeriod = data.tiet_bat_dau !== undefined ? Number(data.tiet_bat_dau) : schedule.tiet_bat_dau;
  const nextPeriodCount = data.so_tiet !== undefined ? Number(data.so_tiet) : schedule.so_tiet;
  const shiftChanged = data.ca_id && String(data.ca_id) !== String(schedule.ca_id);
  const nextStartTime = String(
    data.gio_bat_dau || (shiftChanged && nextShiftDoc ? nextShiftDoc.gio_bat_dau : schedule.gio_bat_dau)
  ).slice(0, 5);
  const nextEndTime = String(
    data.gio_ket_thuc || (shiftChanged && nextShiftDoc ? nextShiftDoc.gio_ket_thuc : schedule.gio_ket_thuc)
  ).slice(0, 5);
  const nextAcademicYear = data.nam_hoc || schedule.nam_hoc;
  const nextSemester = data.hoc_ky !== undefined ? data.hoc_ky : schedule.hoc_ky;
  let nextStartDate = String(data.ngay_bat_dau || schedule.ngay_bat_dau).slice(0, 10);
  let nextEndDate = String(data.ngay_ket_thuc || schedule.ngay_ket_thuc).slice(0, 10);

  const nextRecurring = data.lap_lai_hang_tuan !== undefined ? Boolean(data.lap_lai_hang_tuan) : schedule.lap_lai_hang_tuan !== false;

  if (nextLoaiLich === 'day_bu') {
    const resolvedMakeup = await validateAndResolveMakeupSchedule({
      ngay_day_bu: data.ngay_day_bu,
      ngay_bat_dau: nextStartDate,
      ngay_ket_thuc: nextEndDate,
      rawLapLaiHangTuan: data.lap_lai_hang_tuan,
    });
    nextStartDate = resolvedMakeup.ngay_bat_dau;
    nextEndDate = resolvedMakeup.ngay_ket_thuc;
    nextWeekday = resolvedMakeup.thu_trong_tuan;
    data = { ...data, lap_lai_hang_tuan: false };
  } else if (!nextRecurring) {
    const singleDate = resolveNonRecurringSingleDate(nextStartDate, nextEndDate, nextWeekday);
    nextStartDate = singleDate;
    nextEndDate = singleDate;
  }

  validateScheduleTimeAndDates({
    thu_trong_tuan: nextWeekday,
    tiet_bat_dau: nextStartPeriod,
    so_tiet: nextPeriodCount,
    gio_bat_dau: nextStartTime,
    gio_ket_thuc: nextEndTime,
    ngay_bat_dau: nextStartDate,
    ngay_ket_thuc: nextEndDate,
    ban_kinh_met: data.ban_kinh_met !== undefined ? data.ban_kinh_met : schedule.ban_kinh_met,
    shiftDoc: effectiveShiftDoc,
  });

  if (nextSubjectId || !isAdminShiftName(effectiveShiftDoc?.ten_ca)) {
    validateAcademicYearAndSemester({
      nam_hoc: nextAcademicYear,
      hoc_ky: nextSemester,
      ngay_bat_dau: nextStartDate,
      ngay_ket_thuc: nextEndDate,
    });
  }

  await withDistributedLock('schedule_write_lock', 15, async () => {
    await detectScheduleConflicts({
      nguoi_dung_id: nextUserId,
      phong_hoc: nextRoom,
      la_truc_tuyen: nextOnline,
      thu_trong_tuan: nextWeekday,
      tiet_bat_dau: nextStartPeriod,
      so_tiet: nextPeriodCount,
      gio_bat_dau: nextStartTime,
      gio_ket_thuc: nextEndTime,
      ngay_bat_dau: nextStartDate,
      ngay_ket_thuc: nextEndDate,
      danh_sach_tuan: data.danh_sach_tuan !== undefined ? data.danh_sach_tuan : schedule.danh_sach_tuan,
      lap_lai_hang_tuan: data.lap_lai_hang_tuan !== undefined ? Boolean(data.lap_lai_hang_tuan) : schedule.lap_lai_hang_tuan,
      loai_lich: nextLoaiLich,
      nam_hoc: nextAcademicYear,
      hoc_ky: nextSemester,
      excludeScheduleId: schedule.id,
    });

    await runInTransaction(async (transaction) => {
      const updatable = [
        'ca_id', 'mon_hoc_id', 'phong_hoc', 'co_so', 'la_truc_tuyen', 'vi_do', 'kinh_do',
        'ban_kinh_met', 'lap_lai_hang_tuan', 'loai_lich', 'nam_hoc', 'hoc_ky',
      ];
      for (const field of updatable) {
        if (data[field] !== undefined) {
          schedule[field] = field === 'la_truc_tuyen' ? Boolean(data[field]) : data[field];
        }
      }
      const resolvedRoomGps = await resolveAndSyncRoomGps({
        phong_hoc: nextRoom,
        la_truc_tuyen: nextOnline,
        vi_do: data.vi_do !== undefined ? data.vi_do : schedule.vi_do,
        kinh_do: data.kinh_do !== undefined ? data.kinh_do : schedule.kinh_do,
        ban_kinh_met: data.ban_kinh_met !== undefined ? data.ban_kinh_met : schedule.ban_kinh_met,
        currentUser,
      });
      schedule.vi_do = resolvedRoomGps.vi_do ?? null;
      schedule.kinh_do = resolvedRoomGps.kinh_do ?? null;
      schedule.ban_kinh_met = resolvedRoomGps.ban_kinh_met;
      schedule.nguoi_dung_id = nextUserId;
      schedule.thu_trong_tuan = nextWeekday;
      schedule.gio_bat_dau = nextStartTime;
      schedule.gio_ket_thuc = nextEndTime;
      schedule.ngay_bat_dau = nextStartDate;
      schedule.ngay_ket_thuc = nextEndDate;
      schedule.tiet_bat_dau = nextStartPeriod;
      schedule.so_tiet = nextPeriodCount;
      await schedule.save({ transaction });
    });
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'UPDATE_SCHEDULE',
    doi_tuong_id: String(schedule.id),
    loai_doi_tuong: 'lich_trinh',
    chi_tiet: { updatedFields: Object.keys(data) },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return fetchScheduleById(schedule.id, currentUser);
};

// Xóa lịch trình nếu chưa phát sinh dữ liệu chấm công (kể cả khối ca liên tục) hay đơn nghỉ liên quan
const removeSchedule = async (id, currentUser) => {
  if (!canManageSchedules(currentUser)) {
    throw new ServiceError('Tài khoản Giảng viên / Nhân viên không có quyền xóa phân công lịch trình.', 403);
  }
  if (!isValidUuid(id)) {
    throw new ServiceError('ID lịch trình không hợp lệ.', 400);
  }

  const schedule = await LichTrinh.findByPk(id);
  if (!schedule) {
    throw new ServiceError('Không tìm thấy lịch để xóa.', 404);
  }
  assertNotSelfModifyingSchedule(schedule.nguoi_dung_id, currentUser, 'tự xóa');
  if (isUnitLeaderOnly(currentUser)) {
    if (!(await isUserInDeanScope(currentUser, schedule.nguoi_dung_id))) {
      throw new ServiceError('Bạn không có quyền xóa lịch trình của nhân sự ngoài khoa.', 403);
    }
  }

  const [linkedAttendance, linkedLeaves] = await Promise.all([
    NhatKyChamCong.count({
      where: {
        [Op.or]: [
          { lich_trinh_id: schedule.id },
          { ds_lich_trinh_id: { [Op.like]: `%${schedule.id}%` } },
        ],
      },
    }),
    DonNghiPhep.count({ where: { lich_trinh_id: schedule.id } }),
  ]);
  if (linkedAttendance > 0 || linkedLeaves > 0) {
    throw new ServiceError(
      'Không thể xóa lịch trình vì đã có dữ liệu chấm công, khối ca liên tục hoặc đơn nghỉ phép tham chiếu đến lịch này.',
      409,
      'SCHEDULE_IN_USE'
    );
  }

  await schedule.destroy();

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'DELETE_SCHEDULE',
    doi_tuong_id: String(id),
    loai_doi_tuong: 'lich_trinh',
    chi_tiet: { phong_hoc: schedule.phong_hoc, thu_trong_tuan: schedule.thu_trong_tuan },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return { message: 'Đã xóa lịch giảng dạy/công tác thành công.' };
};


// Lấy danh mục phòng học chuẩn đã đăng ký GPS từ DANH_SACH_PHONG_HOC
const fetchRegisteredRooms = async () => {
  await syncExistingScheduleRoomsToConfig();
  return getRegisteredRooms();
};

module.exports = {
  ServiceError,
  timeStringToMinutes,
  detectScheduleConflicts,
  fetchSchedules,
  fetchRegisteredRooms,
  fetchScheduleById,
  createNewSchedule,
  updateExistingSchedule,
  removeSchedule,
  addScheduleException,
  fetchTodaySchedules,
};
