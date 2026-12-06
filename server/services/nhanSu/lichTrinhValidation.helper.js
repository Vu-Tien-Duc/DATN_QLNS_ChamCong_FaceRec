// Các quy tắc nghiệp vụ và kiểm tra đầu vào thuần (không phụ thuộc CSDL) cho lịch trình.
const { resolveSingleOccurrenceTimestamp } = require('../../utils/ngayLichTrinh.utils');
const { getVietnamTime } = require('../../utils/thoiGianChamCong.utils');
const { ROLES } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Kiểm tra ngày dương lịch thực sự tồn tại (chặn 2026-02-30, 2026-04-31...)
const isValidCalendarDate = (value) => {
  if (typeof value !== 'string' || !DATE_REGEX.test(value.trim())) return false;
  const [y, m, d] = value.trim().split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === m - 1 && utc.getUTCDate() === d;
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

const TEACHING_CAPABLE_ROLES = new Set([
  ROLES.GIANG_VIEN,
  ROLES.TRUONG_KHOA,
  ROLES.PHO_KHOA,
  ROLES.TRUONG_BO_MON,
  ROLES.PHO_BO_MON,
]);

const isAdminShiftName = (shiftName = '') => {
  const normalized = String(shiftName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized || /\btiet\s*\d/.test(normalized)) return false;
  return /(hanh chinh|van phong|ca ngay|truc hanh chinh)/.test(normalized);
};

const extractPeriodRangeFromShiftName = (shiftName = '') => {
  const normalized = String(shiftName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  const match = normalized.match(/tiet\s*(\d+)\s*[-–]\s*(\d+)/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) return null;
  return { startPeriod: start, endPeriod: end, maxPeriods: end - start + 1 };
};

const isTeachingCapableUser = (userDoc) => {
  if (!userDoc) return false;
  const role = String(userDoc.vai_tro_chinh || '').trim().toLowerCase();
  const staffType = String(userDoc.ho_so?.loai_nhan_su || userDoc.loai_nhan_su || '').trim().toLowerCase();
  if (ADMIN_STAFF_ROLES.has(role) && staffType !== 'giang_vien') return false;
  return staffType === 'giang_vien' || TEACHING_CAPABLE_ROLES.has(role);
};

// Chặn xếp nhân sự hành chính thuần (chấm công tự động theo Ca Hành chính T2-T6) vào Thời khóa biểu giảng dạy
const assertTeachingCapableTarget = (userDoc) => {
  if (!isTeachingCapableUser(userDoc)) {
    throw new ServiceError(
      'Nhân sự khối hành chính chấm công tự động theo Ca Hành chính (Thứ 2 – Thứ 6), không xếp vào Thời khóa biểu giảng dạy.',
      400,
      'SCHEDULE_NON_TEACHING_STAFF_FORBIDDEN'
    );
  }
};

// Giảng viên và lãnh đạo khoa/bộ môn khi xếp ca giảng dạy (không phải Ca Hành chính) bắt buộc phải chọn Môn học
const assertSubjectRequiredIfLecturer = ({ userDoc, shiftDoc, mon_hoc_id }) => {
  if (!userDoc || mon_hoc_id) return;
  if (isAdminShiftName(shiftDoc?.ten_ca)) return;
  if (isTeachingCapableUser(userDoc)) {
    throw new ServiceError(
      'Phân công ca giảng dạy cho Giảng viên / Lãnh đạo chuyên môn bắt buộc phải chọn Môn học (chỉ được bỏ trống khi xếp Ca Hành chính).',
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

// Kiểm tra các quy tắc đầu vào thuần cho lịch dạy bù (chưa kiểm tra ngày lễ trong CSDL)
const validateMakeupScheduleInput = ({
  ngay_day_bu,
  ngay_bat_dau,
  ngay_ket_thuc,
  rawLapLaiHangTuan,
}) => {
  if (rawLapLaiHangTuan === true || rawLapLaiHangTuan === 'true' || rawLapLaiHangTuan === 1) {
    throw new ServiceError(
      'Lịch dạy bù không được phép lặp lại hàng tuần.',
      400,
      'SCHEDULE_MAKEUP_RECURRING_FORBIDDEN'
    );
  }
  const startStr = ngay_bat_dau ? String(ngay_bat_dau).slice(0, 10) : '';
  const endStr = ngay_ket_thuc ? String(ngay_ket_thuc).slice(0, 10) : '';
  if (startStr && endStr && startStr !== endStr) {
    throw new ServiceError(
      'Lịch dạy bù chỉ được phép diễn ra trong một ngày duy nhất (Ngày bắt đầu phải trùng Ngày kết thúc).',
      400,
      'SCHEDULE_MAKEUP_MULTI_DAY_FORBIDDEN'
    );
  }
  const makeupStr = String(ngay_day_bu || startStr).slice(0, 10);
  if (!isValidCalendarDate(makeupStr)) {
    throw new ServiceError('Ngày dạy bù không hợp lệ (yêu cầu YYYY-MM-DD).', 400);
  }
  if (ngay_day_bu && startStr && String(ngay_day_bu).slice(0, 10) !== startStr) {
    throw new ServiceError(
      'Ngày dạy bù phải trùng với Ngày bắt đầu / Ngày kết thúc.',
      400,
      'SCHEDULE_MAKEUP_DATE_MISMATCH'
    );
  }

  return {
    ngay_bat_dau: makeupStr,
    ngay_ket_thuc: makeupStr,
    thu_trong_tuan: getVietnamTime(`${makeupStr}T08:00:00+07:00`).getDay(),
    lap_lai_hang_tuan: false,
    danh_sach_tuan: [1],
  };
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
  shiftDoc = null,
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
  const cleanStartTime = String(gio_bat_dau || '').trim();
  const cleanEndTime = String(gio_ket_thuc || '').trim();
  if (!TIME_REGEX.test(cleanStartTime) || !TIME_REGEX.test(cleanEndTime)) {
    throw new ServiceError('Giờ bắt đầu và giờ kết thúc phải có định dạng HH:mm.', 400);
  }
  const startMin = timeStringToMinutes(cleanStartTime);
  const endMin = timeStringToMinutes(cleanEndTime);
  if (endMin <= startMin) {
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

  if (shiftDoc) {
    const shiftStart = String(shiftDoc.gio_bat_dau || '').slice(0, 5);
    const shiftEnd = String(shiftDoc.gio_ket_thuc || '').slice(0, 5);
    if (TIME_REGEX.test(shiftStart) && TIME_REGEX.test(shiftEnd)) {
      const shiftStartMin = timeStringToMinutes(shiftStart);
      const shiftEndMin = timeStringToMinutes(shiftEnd);
      if (shiftEndMin > shiftStartMin && (startMin < shiftStartMin || endMin > shiftEndMin)) {
        throw new ServiceError(
          `Khung giờ (${cleanStartTime} - ${cleanEndTime}) phải nằm trong khung giờ của ca "${shiftDoc.ten_ca}" (${shiftStart} - ${shiftEnd}).`,
          400,
          'SCHEDULE_TIME_OUTSIDE_SHIFT'
        );
      }
    }

    if (!isAdminShiftName(shiftDoc.ten_ca)) {
      const periodRange = extractPeriodRangeFromShiftName(shiftDoc.ten_ca);
      if (periodRange) {
        const pStart = Number(tiet_bat_dau);
        const pEnd = pStart + Number(so_tiet) - 1;
        if (pStart < periodRange.startPeriod || pEnd > periodRange.endPeriod) {
          throw new ServiceError(
            `Tiết học (Tiết ${pStart}-${pEnd}) phải nằm trong khung tiết của ca "${shiftDoc.ten_ca}" (Tiết ${periodRange.startPeriod}-${periodRange.endPeriod}).`,
            400,
            'SCHEDULE_PERIOD_OUTSIDE_SHIFT'
          );
        }
      }
    }
  }
};

// Khóa cứng định dạng Năm học (YYYY-YYYY) và đối chiếu Học kỳ với khoảng ngày hiệu lực
const validateAcademicYearAndSemester = ({ nam_hoc, hoc_ky, ngay_bat_dau, ngay_ket_thuc }) => {
  const cleanYear = String(nam_hoc || '').trim();
  const match = cleanYear.match(/^(\d{4})-(\d{4})$/);
  if (!match) {
    throw new ServiceError('Năm học phải đúng định dạng YYYY-YYYY (ví dụ: 2026-2027).', 400, 'SCHEDULE_ACADEMIC_YEAR_INVALID');
  }
  const y1 = Number(match[1]);
  const y2 = Number(match[2]);
  if (y2 !== y1 + 1) {
    throw new ServiceError('Năm học không hợp lệ (năm kết thúc phải bằng năm bắt đầu + 1).', 400, 'SCHEDULE_ACADEMIC_YEAR_INVALID');
  }

  const sem = Number(hoc_ky);
  if (![1, 2, 3].includes(sem)) {
    throw new ServiceError('Học kỳ phải là 1 (HK1), 2 (HK2) hoặc 3 (HK Hè).', 400, 'SCHEDULE_SEMESTER_INVALID');
  }

  const startIso = String(ngay_bat_dau || '').slice(0, 10);
  const endIso = String(ngay_ket_thuc || startIso).slice(0, 10);
  const semesterWindows = {
    1: { minStart: `${y1}-08-01`, maxStart: `${y2}-01-31`, maxEnd: `${y2}-03-31`, label: `Học kỳ 1 (${cleanYear})` },
    2: { minStart: `${y2}-01-01`, maxStart: `${y2}-06-30`, maxEnd: `${y2}-07-31`, label: `Học kỳ 2 (${cleanYear})` },
    3: { minStart: `${y2}-06-01`, maxStart: `${y2}-08-31`, maxEnd: `${y2}-08-31`, label: `Học kỳ Hè (${cleanYear})` },
  };
  const win = semesterWindows[sem];
  if (startIso < win.minStart || startIso > win.maxStart || endIso > win.maxEnd) {
    throw new ServiceError(
      `Khoảng ngày hiệu lực (${startIso} đến ${endIso}) không khớp với ${win.label} (chỉ hợp lệ từ ${win.minStart} đến ${win.maxEnd}).`,
      400,
      'SCHEDULE_SEMESTER_DATE_MISMATCH'
    );
  }
};

module.exports = {
  isValidCalendarDate,
  timeStringToMinutes,
  normalizeRoomKey,
  isSameRoom,
  checkPeriodOrTimeOverlap,
  hasCommonWeek,
  toUtcDayMs,
  ADMIN_STAFF_ROLES,
  TEACHING_CAPABLE_ROLES,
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
};
