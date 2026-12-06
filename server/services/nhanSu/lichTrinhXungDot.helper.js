// Các hàm bổ trợ kiểm tra xung đột lịch trình, ràng buộc vai trò và định dạng dữ liệu lịch trình.
const { Op } = require('sequelize');
const {
  LichTrinh,
  NgoaiLeLichTrinh,
  CaLamViec,
  NguoiDung,
  HoSoCanBo,
  VaiTroNguoiDung,
  MonHoc,
  DonNghiPhep,
  NgayNghiLe,
} = require('../../models');
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { UNIT_LEADER_ROLES, GLOBAL_ADMIN_ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { PERMISSIONS, hasPermission } = require('../../config/permissions');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  isValidCalendarDate,
  timeStringToMinutes,
  normalizeRoomKey,
  isSameRoom,
  checkPeriodOrTimeOverlap,
  hasCommonWeek,
  toUtcDayMs,
  isAdminShiftName,
  extractPeriodRangeFromShiftName,
  isTeachingCapableUser,
  assertTeachingCapableTarget,
  assertSubjectRequiredIfLecturer,
  resolveNonRecurringSingleDate,
  getEffectiveCalendarDates,
  validateMakeupScheduleInput,
  validateScheduleTimeAndDates,
  validateAcademicYearAndSemester,
} = require('./lichTrinhValidation.helper');

const INCLUDE_SCHEDULE = [
  { model: NguoiDung, as: 'giang_vien', attributes: ['id', 'ho_ten', 'email', 'ma_can_bo', 'vai_tro_chinh', 'don_vi_chinh_id', 'anh_dai_dien'] },
  { model: CaLamViec, as: 'ca', attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc', 'nguong_di_muon_phut'] },
  { model: MonHoc, as: 'mon_hoc', attributes: ['id', 'ten_mon', 'ma_mon', 'so_tin_chi', 'phong_ban_id'] },
  {
    model: NgoaiLeLichTrinh,
    as: 'ngoai_le',
    include: [
      { model: NguoiDung, as: 'giang_vien_day_thay', attributes: ['id', 'ho_ten', 'email', 'ma_can_bo'] },
      { model: CaLamViec, as: 'ca_thay_the', attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc', 'nguong_di_muon_phut'] },
    ],
  },
];

const INCLUDE_USER_SCHEDULE_CHECK = [
  { model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'] },
  ...(HoSoCanBo ? [{ model: HoSoCanBo, as: 'ho_so', attributes: ['loai_nhan_su'] }] : []),
];

const isGlobalScheduleManager = (user) => hasAnyActiveRole(user, ['admin', 'bgh', 'dao_tao']);
const canManageSchedules = (user) => isGlobalScheduleManager(user) || hasPermission(user, PERMISSIONS.LICH_XEP_LICH);
const isUnitLeaderOnly = (user) => !isGlobalScheduleManager(user) && hasAnyActiveRole(user, UNIT_LEADER_ROLES);

// Chặn người dùng tự tạo/sửa/xóa lịch trình của chính mình (chỉ admin/bgh mới có quyền điều chỉnh trực tiếp)
const assertNotSelfModifyingSchedule = (targetUserIds, currentUser, actionLabel) => {
  if (hasAnyActiveRole(currentUser, GLOBAL_ADMIN_ROLES)) return;
  const actorId = String(currentUser?.id || '');
  if (!actorId) return;
  const ids = Array.isArray(targetUserIds) ? targetUserIds : [targetUserIds];
  if (ids.some((id) => id && String(id) === actorId)) {
    throw new ServiceError(
      `Lịch trình cá nhân chỉ có quyền xem; bạn không được phép ${actionLabel} lịch của chính mình.`,
      403,
      'SCHEDULE_SELF_MODIFY_FORBIDDEN'
    );
  }
};

// Định dạng dữ liệu lịch trình: giữ nguyên UUID ở các trường *_id và gắn object ở giang_vien, ca, mon_hoc
const formatScheduleOutput = (sched) => {
  if (!sched) return null;
  const raw = sched.toJSON ? sched.toJSON() : { ...sched };

  return {
    ...raw,
    id: raw.id,
    nguoi_dung_id: (typeof raw.nguoi_dung_id === 'object' ? raw.nguoi_dung_id?.id : raw.nguoi_dung_id) || raw.giang_vien?.id || null,
    ca_id: (typeof raw.ca_id === 'object' ? raw.ca_id?.id : raw.ca_id) || raw.ca?.id || null,
    mon_hoc_id: (typeof raw.mon_hoc_id === 'object' ? raw.mon_hoc_id?.id : raw.mon_hoc_id) || raw.mon_hoc?.id || null,
    ngay_day_bu: raw.loai_lich === 'day_bu' && raw.ngay_bat_dau ? String(raw.ngay_bat_dau).slice(0, 10) : (raw.ngay_day_bu || null),
    ngoai_le: raw.ngoai_le || [],
  };
};

const validateHolidayForScheduleDate = async (dateStr) => {
  const holiday = await NgayNghiLe.findOne({
    where: { ngay_bat_dau: { [Op.lte]: dateStr }, ngay_ket_thuc: { [Op.gte]: dateStr } },
  });
  if (holiday) {
    throw new ServiceError(
      `Không thể xếp lịch dạy bù vào ngày nghỉ lễ "${holiday.ten_ngay_le}".`,
      409,
      'SCHEDULE_HOLIDAY_CONFLICT'
    );
  }
};

// Khóa cứng quy tắc lịch dạy bù: chỉ diễn ra 1 ngày duy nhất, không lặp lại hàng tuần, không trùng ngày lễ
const validateAndResolveMakeupSchedule = async ({
  ngay_day_bu,
  ngay_bat_dau,
  ngay_ket_thuc,
  rawLapLaiHangTuan,
}) => {
  const resolved = validateMakeupScheduleInput({
    ngay_day_bu,
    ngay_bat_dau,
    ngay_ket_thuc,
    rawLapLaiHangTuan,
  });
  await validateHolidayForScheduleDate(resolved.ngay_bat_dau);
  return resolved;
};

// Kiểm tra xung đột trùng giảng viên hoặc trùng phòng học vật lý (xét theo ngày lịch thực, ngoại lệ dạy bù & đơn đổi ca)
const detectScheduleConflicts = async ({
  nguoi_dung_id,
  phong_hoc,
  la_truc_tuyen = false,
  thu_trong_tuan,
  tiet_bat_dau,
  so_tiet,
  gio_bat_dau,
  gio_ket_thuc,
  ngay_bat_dau,
  ngay_ket_thuc,
  danh_sach_tuan = [],
  lap_lai_hang_tuan = true,
  loai_lich = 'chinh_khoa',
  excludeScheduleId = null,
  excludeExceptionNgay = null,
}) => {
  const incomingDates = getEffectiveCalendarDates({
    ngay_bat_dau,
    ngay_ket_thuc,
    thu_trong_tuan,
    lap_lai_hang_tuan,
    loai_lich,
  });

  // Fallback nếu khoảng ngày quá dài (> 400 ngày) hoặc chưa đủ thông tin để sinh ngày cụ thể
  const startStr = ngay_bat_dau ? String(ngay_bat_dau).slice(0, 10) : null;
  const endStr = ngay_ket_thuc ? String(ngay_ket_thuc).slice(0, 10) : startStr;

  const where = {};
  if (excludeScheduleId) {
    where.id = { [Op.ne]: excludeScheduleId };
  }
  if (startStr && endStr) {
    where.ngay_bat_dau = { [Op.lte]: endStr };
    where.ngay_ket_thuc = { [Op.gte]: startStr };
  } else {
    where.thu_trong_tuan = Number(thu_trong_tuan);
  }

  const [existingSchedules, makeupExceptions, approvedSwaps] = await Promise.all([
    LichTrinh.findAll({
      where,
      include: [
        { model: NguoiDung, as: 'giang_vien', attributes: ['id', 'ho_ten', 'email', 'ma_can_bo'] },
        { model: NgoaiLeLichTrinh, as: 'ngoai_le', attributes: ['ngay', 'trang_thai', 'ngay_day_bu', 'giang_vien_day_thay_id'] },
      ],
    }),
    startStr && endStr
      ? NgoaiLeLichTrinh.findAll({
          where: {
            trang_thai: 'day_bu',
            [Op.or]: [
              { ngay_day_bu: { [Op.between]: [startStr, endStr] } },
              { ngay_day_bu: { [Op.is]: null }, ngay: { [Op.between]: [startStr, endStr] } },
            ],
          },
          include: [
            {
              model: LichTrinh,
              as: 'lich_trinh',
              required: true,
              include: [{ model: NguoiDung, as: 'giang_vien', attributes: ['id', 'ho_ten'] }],
            },
            { model: NguoiDung, as: 'giang_vien_day_thay', attributes: ['id', 'ho_ten'] },
            { model: CaLamViec, as: 'ca_thay_the', attributes: ['id', 'gio_bat_dau', 'gio_ket_thuc'] },
          ],
        })
      : Promise.resolve([]),
    startStr && endStr
      ? DonNghiPhep.findAll({
          where: {
            loai_don: 'doi_ca',
            trang_thai: 'approved',
            lich_trinh_id: { [Op.ne]: null },
            [Op.or]: [
              { ngay_day_bu: { [Op.between]: [startStr, endStr] } },
              { ngay_day_bu: { [Op.is]: null }, ngay_bat_dau: { [Op.lte]: endStr }, ngay_ket_thuc: { [Op.gte]: startStr } },
            ],
          },
          include: [
            {
              model: LichTrinh,
              as: 'lich_trinh',
              required: true,
              include: [{ model: NguoiDung, as: 'giang_vien', attributes: ['id', 'ho_ten'] }],
            },
            { model: NguoiDung, as: 'giang_vien_day_thay', attributes: ['id', 'ho_ten'] },
            { model: CaLamViec, as: 'ca_thay_the', attributes: ['id', 'gio_bat_dau', 'gio_ket_thuc'] },
          ],
        })
      : Promise.resolve([]),
  ]);

  const incomingSched = {
    tiet_bat_dau: Number(tiet_bat_dau),
    so_tiet: Number(so_tiet),
    gio_bat_dau,
    gio_ket_thuc,
  };

  const formatWeekdayLabel = (weekdayNum) => {
    const labels = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const num = Number(weekdayNum);
    return Number.isInteger(num) && num >= 0 && num <= 6 ? labels[num] : `Thứ ${weekdayNum}`;
  };

  const assertNoConflictWithCandidate = (cand, candId, candLecturerId, candLecturerName, candWeekday) => {
    if (!checkPeriodOrTimeOverlap(incomingSched, cand)) return;

    const weekdayLabel = formatWeekdayLabel(candWeekday);
    if (String(candLecturerId) === String(nguoi_dung_id)) {
      throw new ServiceError(
        `Xung đột lịch Giảng viên: ${candLecturerName || 'Giảng viên'} đã có lịch giảng dạy khác vào ${
          cand.gio_bat_dau || `tiết ${cand.tiet_bat_dau}`
        } (${weekdayLabel})!`,
        409,
        'SCHEDULE_LECTURER_CONFLICT',
        { conflictingScheduleId: candId }
      );
    }

    if (!la_truc_tuyen && !cand.la_truc_tuyen && phong_hoc && cand.phong_hoc && isSameRoom(phong_hoc, cand.phong_hoc)) {
      throw new ServiceError(
        `Xung đột Phòng học: ${phong_hoc} đã được bố trí cho lớp học khác vào ${
          cand.gio_bat_dau || `tiết ${cand.tiet_bat_dau}`
        } (${weekdayLabel})!`,
        409,
        'SCHEDULE_ROOM_CONFLICT',
        { conflictingScheduleId: candId, room: phong_hoc }
      );
    }
  };

  for (const exist of existingSchedules) {
    if (!hasCommonWeek(danh_sach_tuan, exist.danh_sach_tuan)) continue;
    if (incomingDates.size > 0) {
      const existDates = getEffectiveCalendarDates(exist);
      const hasSharedDate = Array.from(incomingDates).some((d) => existDates.has(d));
      if (!hasSharedDate) continue;
    } else {
      if (Number(exist.thu_trong_tuan) !== Number(thu_trong_tuan)) continue;
    }

    assertNoConflictWithCandidate(
      exist,
      exist.id,
      exist.nguoi_dung_id,
      exist.giang_vien?.ho_ten,
      thu_trong_tuan
    );
  }

  for (const ex of makeupExceptions || []) {
    if (!ex.lich_trinh) continue;
    if (excludeScheduleId && String(ex.lich_trinh_id) === String(excludeScheduleId)) continue;
    if (
      excludeExceptionNgay &&
      String(ex.lich_trinh_id) === String(excludeExceptionNgay.lich_trinh_id) &&
      String(ex.ngay || '').slice(0, 10) === String(excludeExceptionNgay.ngay).slice(0, 10)
    ) {
      continue;
    }
    const makeupIso = String(ex.ngay_day_bu || ex.ngay).slice(0, 10);
    if (incomingDates.size > 0 && !incomingDates.has(makeupIso)) continue;
    const cand = {
      tiet_bat_dau: ex.lich_trinh.tiet_bat_dau,
      so_tiet: ex.lich_trinh.so_tiet,
      gio_bat_dau: ex.ca_thay_the?.gio_bat_dau || ex.lich_trinh.gio_bat_dau,
      gio_ket_thuc: ex.ca_thay_the?.gio_ket_thuc || ex.lich_trinh.gio_ket_thuc,
      phong_hoc: ex.lich_trinh.phong_hoc,
      la_truc_tuyen: ex.lich_trinh.la_truc_tuyen,
    };
    const lecId = ex.giang_vien_day_thay_id || ex.lich_trinh.nguoi_dung_id;
    const lecName = ex.giang_vien_day_thay?.ho_ten || ex.lich_trinh.giang_vien?.ho_ten;
    assertNoConflictWithCandidate(cand, ex.lich_trinh.id, lecId, lecName, thu_trong_tuan);
  }

  for (const sw of approvedSwaps || []) {
    if (!sw.lich_trinh) continue;
    if (excludeScheduleId && String(sw.lich_trinh_id) === String(excludeScheduleId)) continue;
    const swapIso = sw.ngay_day_bu ? String(sw.ngay_day_bu).slice(0, 10) : String(sw.ngay_bat_dau).slice(0, 10);
    const swapEndIso = sw.ngay_day_bu ? swapIso : String(sw.ngay_ket_thuc || sw.ngay_bat_dau).slice(0, 10);
    const hasOverlapDate =
      incomingDates.size > 0
        ? Array.from(incomingDates).some((d) => d >= swapIso && d <= swapEndIso)
        : true;
    if (!hasOverlapDate) continue;

    const cand = {
      tiet_bat_dau: sw.lich_trinh.tiet_bat_dau,
      so_tiet: sw.lich_trinh.so_tiet,
      gio_bat_dau: sw.ca_thay_the?.gio_bat_dau || sw.lich_trinh.gio_bat_dau,
      gio_ket_thuc: sw.ca_thay_the?.gio_ket_thuc || sw.lich_trinh.gio_ket_thuc,
      phong_hoc: sw.lich_trinh.phong_hoc,
      la_truc_tuyen: sw.lich_trinh.la_truc_tuyen,
    };
    const lecId = sw.giang_vien_day_thay_id || sw.lich_trinh.nguoi_dung_id;
    const lecName = sw.giang_vien_day_thay?.ho_ten || sw.lich_trinh.giang_vien?.ho_ten;
    assertNoConflictWithCandidate(cand, sw.lich_trinh.id, lecId, lecName, thu_trong_tuan);
  }

  return true;
};

const applyLecturerAndSubstituteFilter = async (where, userIds) => {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean).map(String))];
  if (!uniqueIds.length) return;

  const subExceptions = await NgoaiLeLichTrinh.findAll({
    where: {
      trang_thai: 'doi_ca',
      giang_vien_day_thay_id: uniqueIds.length === 1 ? uniqueIds[0] : { [Op.in]: uniqueIds },
    },
    attributes: ['lich_trinh_id'],
    raw: true,
  });
  const subScheduleIds = [...new Set(subExceptions.map((e) => String(e.lich_trinh_id)).filter(Boolean))];
  const lecturerMatcher = uniqueIds.length === 1 ? uniqueIds[0] : { [Op.in]: uniqueIds };

  if (subScheduleIds.length > 0) {
    where[Op.or] = [{ nguoi_dung_id: lecturerMatcher }, { id: { [Op.in]: subScheduleIds } }];
  } else {
    where.nguoi_dung_id = lecturerMatcher;
  }
};

const fetchScheduleById = async (scheduleId, currentUser) => {
  if (!isValidUuid(scheduleId)) {
    throw new ServiceError('ID lịch trình không hợp lệ.', 400);
  }
  const schedule = await LichTrinh.findByPk(scheduleId, { include: INCLUDE_SCHEDULE });
  if (!schedule) {
    throw new ServiceError('Không tìm thấy thông tin lịch giảng dạy/công tác.', 404);
  }

  const isGlobalViewer = hasAnyActiveRole(currentUser, [...GLOBAL_ADMIN_ROLES, 'dao_tao']);
  const isUnitLeader = !isGlobalViewer && hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES);
  const substituteIds = Array.isArray(schedule.ngoai_le)
    ? schedule.ngoai_le
        .filter((e) => e?.trang_thai === 'doi_ca' && e?.giang_vien_day_thay_id)
        .map((e) => String(e.giang_vien_day_thay_id))
    : [];
  const isAssignedSubstitute = substituteIds.includes(String(currentUser.id));

  if (!isGlobalViewer && !isUnitLeader) {
    if (String(schedule.nguoi_dung_id) !== String(currentUser.id) && !isAssignedSubstitute) {
      throw new ServiceError('Bạn không có quyền xem lịch trình của người khác.', 403);
    }
  } else if (isUnitLeader) {
    const inScope = await isUserInDeanScope(currentUser, schedule.nguoi_dung_id);
    if (!inScope && String(schedule.nguoi_dung_id) !== String(currentUser.id) && !isAssignedSubstitute) {
      throw new ServiceError('Bạn không có quyền xem lịch trình của nhân sự ngoài khoa.', 403);
    }
  }

  return formatScheduleOutput(schedule);
};

module.exports = {
  fetchScheduleById,
  INCLUDE_SCHEDULE,
  INCLUDE_USER_SCHEDULE_CHECK,
  isGlobalScheduleManager,
  canManageSchedules,
  isUnitLeaderOnly,
  assertNotSelfModifyingSchedule,
  formatScheduleOutput,
  timeStringToMinutes,
  normalizeRoomKey,
  isSameRoom,
  checkPeriodOrTimeOverlap,
  hasCommonWeek,
  toUtcDayMs,
  isAdminShiftName,
  extractPeriodRangeFromShiftName,
  isTeachingCapableUser,
  assertTeachingCapableTarget,
  assertSubjectRequiredIfLecturer,
  resolveNonRecurringSingleDate,
  getEffectiveCalendarDates,
  isValidCalendarDate,
  validateMakeupScheduleInput,
  validateHolidayForScheduleDate,
  validateAndResolveMakeupSchedule,
  detectScheduleConflicts,
  applyLecturerAndSubstituteFilter,
  validateScheduleTimeAndDates,
  validateAcademicYearAndSemester,
};
