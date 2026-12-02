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
const { resolveSingleOccurrenceTimestamp } = require('../../utils/ngayLichTrinh.utils');
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { UNIT_LEADER_ROLES, GLOBAL_ADMIN_ROLES, ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { PERMISSIONS, hasPermission } = require('../../config/permissions');
const { isValidCalendarDate } = require('./ngayNghiLe.service');
const ServiceError = require('../../utils/loiNghiepVu');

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

// Quy đổi chuỗi giờ HH:mm thành tổng số phút trong ngày
const timeStringToMinutes = (timeStr) => {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

// Chuẩn hóa tên phòng học để so sánh trùng phòng
const normalizeRoomKey = (room) => {
  if (!room || typeof room !== 'string') return '';
  return room
    .toLowerCase()
    .trim()
    .replace(/^(phòng\s*học|phòng|giảng\s*đường|hội\s*trường|khu|p\.)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
};

// Kiểm tra hai tên phòng học có chỉ cùng một phòng vật lý hay không
const isSameRoom = (room1, room2) => {
  if (!room1 || !room2) return false;
  const r1 = room1.trim().toLowerCase();
  const r2 = room2.trim().toLowerCase();
  if (r1 === r2) return true;
  const n1 = normalizeRoomKey(r1);
  const n2 = normalizeRoomKey(r2);
  return Boolean(n1 && n2 && n1 === n2);
};

// Kiểm tra hai lịch trình có giao nhau về khung giờ thực tế (ưu tiên) hoặc tiết học hay không
const checkPeriodOrTimeOverlap = (schedA, schedB) => {
  const hasTimesA = Boolean(schedA.gio_bat_dau && schedA.gio_ket_thuc);
  const hasTimesB = Boolean(schedB.gio_bat_dau && schedB.gio_ket_thuc);
  if (hasTimesA && hasTimesB) {
    const aStartMin = timeStringToMinutes(schedA.gio_bat_dau);
    const aEndMin = timeStringToMinutes(schedA.gio_ket_thuc);
    const bStartMin = timeStringToMinutes(schedB.gio_bat_dau);
    const bEndMin = timeStringToMinutes(schedB.gio_ket_thuc);
    return Math.max(aStartMin, bStartMin) < Math.min(aEndMin, bEndMin);
  }

  const startA = schedA.tiet_bat_dau;
  const countA = schedA.so_tiet;
  const startB = schedB.tiet_bat_dau;
  const countB = schedB.so_tiet;

  if (startA && countA && startB && countB) {
    const endA = startA + countA - 1;
    const endB = startB + countB - 1;
    return Math.max(startA, startB) <= Math.min(endA, endB);
  }

  return false;
};

// Kiểm tra hai danh sách tuần học có tuần nào trùng nhau hay không
const hasCommonWeek = (weeksA, weeksB) => {
  if (!Array.isArray(weeksA) || !Array.isArray(weeksB)) return true;
  if (weeksA.length === 0 || weeksB.length === 0) return true;
  const setB = new Set(weeksB.map(Number));
  return weeksA.some((w) => setB.has(Number(w)));
};

const toUtcDayMs = (dateStr) => {
  if (!dateStr) return null;
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
};

const ADMIN_STAFF_ROLES = new Set([
  ROLES.ADMIN,
  ROLES.BGH,
  ROLES.TCCB,
  ROLES.DAO_TAO,
  ROLES.KE_TOAN,
  ROLES.TRUONG_PHONG,
  ROLES.PHO_PHONG,
  ROLES.NHAN_VIEN,
]);

const isAdminShiftName = (shiftName = '') => {
  const normalized = String(shiftName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  return normalized.includes('hanh chinh');
};

// Giảng viên (không phải nhân viên hành chính / Ca Hành chính) bắt buộc phải chọn Môn học
const assertSubjectRequiredIfLecturer = ({ userDoc, shiftDoc, mon_hoc_id }) => {
  if (!userDoc || mon_hoc_id) return;
  if (isAdminShiftName(shiftDoc?.ten_ca)) return;
  const role = String(userDoc.vai_tro_chinh || '').trim().toLowerCase();
  if (!role || ADMIN_STAFF_ROLES.has(role)) return;
  const staffType = String(userDoc.ho_so?.loai_nhan_su || userDoc.loai_nhan_su || '').trim().toLowerCase();
  if (staffType && staffType !== 'giang_vien') return;
  if (role === ROLES.GIANG_VIEN) {
    throw new ServiceError(
      'Phân công lịch cho Giảng viên bắt buộc phải chọn Môn học (không được để trống trừ Ca Hành chính).',
      400,
      'SCHEDULE_SUBJECT_REQUIRED'
    );
  }
};

const msToIsoDate = (ms) => new Date(ms).toISOString().slice(0, 10);

// Xác định đúng 1 ngày diễn ra duy nhất cho lịch không lặp lại hàng tuần (lap_lai_hang_tuan = false)
const resolveNonRecurringSingleDate = (startDateStr, endDateStr, weekday) => {
  const startMs = toUtcDayMs(startDateStr);
  const endMs = toUtcDayMs(endDateStr);
  if (startMs === null || endMs === null) return startDateStr;
  const singleMs = resolveSingleOccurrenceTimestamp(startMs, weekday);
  if (singleMs === null) return startDateStr;
  if (singleMs > endMs) {
    throw new ServiceError(
      'Khoảng ngày hiệu lực không chứa Thứ đã chọn cho lịch học 1 buổi (không lặp lại). Vui lòng điều chỉnh Ngày bắt đầu / Đến hết ngày hoặc Thứ trong tuần.',
      400,
      'SCHEDULE_NON_RECURRING_WEEKDAY_MISMATCH'
    );
  }
  return msToIsoDate(singleMs);
};

// Sinh tập các ngày dương lịch thực tế (YYYY-MM-DD) mà lịch trình diễn ra theo [ngay_bat_dau, ngay_ket_thuc]
const getEffectiveCalendarDates = (sched) => {
  const result = new Set();
  const startMs = toUtcDayMs(sched.ngay_bat_dau);
  const endMs = toUtcDayMs(sched.ngay_ket_thuc || sched.ngay_bat_dau);
  if (startMs === null || endMs === null || startMs > endMs) return result;

  const DAY_MS = 24 * 60 * 60 * 1000;
  const targetWeekday = Number(sched.thu_trong_tuan);
  const exceptions = Array.isArray(sched.ngoai_le) ? sched.ngoai_le : [];

  const isExcludedOnDate = (dateIso) =>
    exceptions.some((ex) => {
      if (!ex.ngay || String(ex.ngay).slice(0, 10) !== dateIso) return false;
      if (['nghi', 'huy'].includes(ex.trang_thai)) return true;
      if (ex.trang_thai === 'day_bu' && ex.ngay_day_bu && String(ex.ngay_day_bu).slice(0, 10) !== dateIso) {
        return true;
      }
      if (ex.trang_thai === 'doi_ca') {
        if (ex.giang_vien_day_thay_id && String(ex.giang_vien_day_thay_id) !== String(sched.nguoi_dung_id)) {
          return true;
        }
        if (ex.ngay_day_bu && String(ex.ngay_day_bu).slice(0, 10) !== dateIso) {
          return true;
        }
      }
      return false;
    });

  const isRecurring = sched.lap_lai_hang_tuan !== false;
  const maxSpanDays = Math.min(400, Math.floor((endMs - startMs) / DAY_MS) + 1);
  for (let offset = 0; offset < maxSpanDays; offset++) {
    const curMs = startMs + offset * DAY_MS;
    const curWeekday = new Date(curMs).getUTCDay();
    if (curWeekday !== targetWeekday) continue;
    const iso = msToIsoDate(curMs);
    if (!isExcludedOnDate(iso)) {
      result.add(iso);
    }
    if (!isRecurring) break;
  }
  return result;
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

// Kiểm tra tính hợp lệ của các thông số thời gian lịch trình
const validateScheduleTimeAndDates = ({
  thu_trong_tuan,
  tiet_bat_dau,
  so_tiet,
  gio_bat_dau,
  gio_ket_thuc,
  ngay_bat_dau,
  ngay_ket_thuc,
  ban_kinh_met,
}) => {
  const weekday = Number(thu_trong_tuan);
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    throw new ServiceError('Thứ trong tuần phải là số nguyên từ 0 (Chủ Nhật) đến 6 (Thứ Bảy).', 400);
  }
  if (!isValidCalendarDate(String(ngay_bat_dau || '').slice(0, 10)) || !isValidCalendarDate(String(ngay_ket_thuc || '').slice(0, 10))) {
    throw new ServiceError('Ngày bắt đầu và ngày kết thúc phải có định dạng YYYY-MM-DD hợp lệ.', 400);
  }
  if (String(ngay_bat_dau).slice(0, 10) > String(ngay_ket_thuc).slice(0, 10)) {
    throw new ServiceError('Ngày bắt đầu không được lớn hơn ngày kết thúc.', 400);
  }
  const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!timeRegex.test(String(gio_bat_dau || '').trim()) || !timeRegex.test(String(gio_ket_thuc || '').trim())) {
    throw new ServiceError('Giờ bắt đầu và giờ kết thúc phải có định dạng HH:mm.', 400);
  }
  if (timeStringToMinutes(String(gio_ket_thuc).trim()) <= timeStringToMinutes(String(gio_bat_dau).trim())) {
    throw new ServiceError('Giờ kết thúc phải sau giờ bắt đầu.', 400);
  }
  if (!Number.isFinite(Number(tiet_bat_dau)) || Number(tiet_bat_dau) < 1) {
    throw new ServiceError('Tiết bắt đầu phải lớn hơn hoặc bằng 1.', 400);
  }
  if (!Number.isFinite(Number(so_tiet)) || Number(so_tiet) < 1) {
    throw new ServiceError('Số tiết giảng dạy phải lớn hơn hoặc bằng 1.', 400);
  }
  if (ban_kinh_met !== undefined && (!Number.isFinite(Number(ban_kinh_met)) || Number(ban_kinh_met) < 1)) {
    throw new ServiceError('Bán kính điểm danh (ban_kinh_met) phải lớn hơn hoặc bằng 1 mét.', 400);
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
  assertSubjectRequiredIfLecturer,
  resolveNonRecurringSingleDate,
  getEffectiveCalendarDates,
  validateHolidayForScheduleDate,
  detectScheduleConflicts,
  applyLecturerAndSubstituteFilter,
  validateScheduleTimeAndDates,
};
