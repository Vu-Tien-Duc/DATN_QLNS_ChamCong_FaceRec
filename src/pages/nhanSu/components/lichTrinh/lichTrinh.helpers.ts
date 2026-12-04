import {
  ScheduleItem,
  ScheduleType,
  ScheduleExceptionStatus,
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';

export type { ScheduleType, ScheduleExceptionStatus };
export type ViewMode = 'matrix' | 'table';

export interface WeekDaySlot {
  date: Date;
  isoDate: string;
  dayNumber: string;
  monthNumber: string;
  weekday: number;
  label: string;
  shortLabel: string;
  short: string;
  isToday: boolean;
}

export function getShiftCardStyle(shiftName: string) {
  const sName = (shiftName || '').toLowerCase();
  if (sName.includes('sáng') || sName.includes('sang')) {
    return {
      bg: 'bg-blue-50/70 border-blue-200/90 dark:bg-blue-950/25 dark:border-blue-900/60',
      tagBg: 'bg-white/90 text-blue-700 dark:bg-slate-900/90 dark:text-blue-300 border-blue-200/60',
      badgeColor: 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300',
      hoverBorder: 'hover:border-blue-400',
    };
  }
  if (sName.includes('hành chính') || sName.includes('hanh chinh')) {
    return {
      bg: 'bg-emerald-50/70 border-emerald-200/90 dark:bg-emerald-950/25 dark:border-emerald-900/60',
      tagBg: 'bg-white/90 text-rose-700 dark:bg-slate-900/90 dark:text-rose-300 border-rose-200/60',
      badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300',
      hoverBorder: 'hover:border-emerald-400',
    };
  }
  if (sName.includes('chiều') || sName.includes('chieu')) {
    return {
      bg: 'bg-amber-50/60 border-amber-200/90 dark:bg-amber-950/25 dark:border-amber-900/60',
      tagBg: 'bg-white/90 text-amber-700 dark:bg-slate-900/90 dark:text-amber-300 border-amber-200/60',
      badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300',
      hoverBorder: 'hover:border-amber-400',
    };
  }
  return {
    bg: 'bg-purple-50/60 border-purple-200/90 dark:bg-purple-950/25 dark:border-purple-900/60',
    tagBg: 'bg-white/90 text-purple-700 dark:bg-slate-900/90 dark:text-purple-300 border-purple-200/60',
    badgeColor: 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300',
    hoverBorder: 'hover:border-purple-400',
  };
}

export interface ScheduleFormData {
  nguoi_dung_id: string;
  ca_id: string;
  mon_hoc_id: string;
  phong_hoc: string;
  co_so: string;
  thu_trong_tuan: number | '';
  tiet_bat_dau: number | '';
  so_tiet: number | '';
  gio_bat_dau: string;
  gio_ket_thuc: string;
  ngay_bat_dau: string;
  ngay_ket_thuc: string;
  lap_lai_hang_tuan: boolean;
  loai_lich: ScheduleType;
  ngay_day_bu: string;
  nam_hoc: string;
  hoc_ky: number | '';
  vi_do: number;
  kinh_do: number;
  ban_kinh_met: number;
  la_truc_tuyen: boolean;
}

export interface ScheduleExceptionFormData {
  ngay: string;
  trang_thai: ScheduleExceptionStatus | string;
  ly_do: string;
  ngay_day_bu: string;
  giang_vien_day_thay_id: string;
  ca_thay_the_id: string;
}

// 7 Days of week in chronological order Monday -> Sunday
export const WEEKDAYS = [
  { value: 1, label: 'THỨ HAI', shortLabel: 'Thứ 2', short: 'T2' },
  { value: 2, label: 'THỨ BA', shortLabel: 'Thứ 3', short: 'T3' },
  { value: 3, label: 'THỨ TƯ', shortLabel: 'Thứ 4', short: 'T4' },
  { value: 4, label: 'THỨ NĂM', shortLabel: 'Thứ 5', short: 'T5' },
  { value: 5, label: 'THỨ SÁU', shortLabel: 'Thứ 6', short: 'T6' },
  { value: 6, label: 'THỨ BẢY', shortLabel: 'Thứ 7', short: 'T7' },
  { value: 0, label: 'CHỦ NHẬT', shortLabel: 'Chủ Nhật', short: 'CN' },
] as const;

export function getMondayOfWeek(d: Date): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday is 1, Sunday is 0
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function toIsoDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseIsoDateOnly(val?: string | Date): Date | null {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : new Date(val.getFullYear(), val.getMonth(), val.getDate());
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export function toSafeIsoDateOnly(val?: string | Date | null): string {
  if (!val) return '';
  if (typeof val === 'string') {
    const m = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const d = parseIsoDateOnly(val);
  return d ? toIsoDateString(d) : '';
}

export function sanitizeExcelCell(val: unknown): string | number {
  if (typeof val === 'number') return val;
  if (val === null || val === undefined) return '';
  const str = String(val);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

export function getScheduleLecturer(item: ScheduleItem, lecturers: UserProfile[] = []): any {
  if (item.giang_vien && typeof item.giang_vien === 'object') return item.giang_vien;
  if (item.nguoi_dung && typeof item.nguoi_dung === 'object') return item.nguoi_dung;
  if (item.nguoi_dung_id && typeof item.nguoi_dung_id === 'object') return item.nguoi_dung_id;
  if (typeof item.nguoi_dung_id === 'string') {
    return lecturers.find((l) => String(l.id) === String(item.nguoi_dung_id)) || null;
  }
  return null;
}

export function getScheduleLecturerId(item: ScheduleItem): string {
  if (typeof item.nguoi_dung_id === 'string') return item.nguoi_dung_id;
  if (item.nguoi_dung_id && typeof item.nguoi_dung_id === 'object') return item.nguoi_dung_id.id || '';
  return item.giang_vien?.id || item.nguoi_dung?.id || '';
}

export function getScheduleShift(item: ScheduleItem, shifts: ShiftItem[] = []): ShiftItem | null {
  if (item.ca && typeof item.ca === 'object') return item.ca;
  if (item.ca_id && typeof item.ca_id === 'object') return item.ca_id;
  if (typeof item.ca_id === 'string') {
    return shifts.find((s) => String(s.id) === String(item.ca_id)) || null;
  }
  return null;
}

export function formatDayMonth(d?: string | Date): string {
  const dateObj = parseIsoDateOnly(d);
  if (!dateObj) return '--/--';
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

export function formatDateFull(d?: string | Date): string {
  const dateObj = parseIsoDateOnly(d);
  if (!dateObj) return '--/--/----';
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}/${month}/${year}`;
}

export function resolveSubject(
  subjectRaw: any,
  subjectList: SubjectItem[] = []
): { name: string; code: string; credits?: number } | null {
  if (!subjectRaw) return null;
  let target: any = null;

  if (typeof subjectRaw === 'object' && subjectRaw !== null) {
    if (subjectRaw.ten_mon) {
      target = subjectRaw;
    } else if (subjectRaw.id) {
      target = subjectList.find((s) => String(s.id) === String(subjectRaw.id));
    }
  } else if (typeof subjectRaw === 'string') {
    target = subjectList.find((s) => String(s.id) === String(subjectRaw));
  }

  if (!target) return null;
  const name = target.ten_mon || '';
  const code = target.ma_mon || '';
  const credits = target.so_tin_chi;

  if (!name && !code) return null;
  return { name, code, credits };
}

export function toMinutesOfDay(hhmm?: string): number {
  if (!hhmm || typeof hhmm !== 'string') return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatSemesterLabel(semester?: number | null): string {
  if (Number(semester) === 3) return 'Học kỳ Hè';
  if (Number(semester) === 2) return 'Học kỳ 2';
  return 'Học kỳ 1';
}

export function computeSingleOccurrenceIso(startDateStr: string, weekday: number | ''): string {
  const startIso = toSafeIsoDateOnly(startDateStr);
  if (!startIso) return '';
  if (weekday === '' || !Number.isFinite(Number(weekday))) return startIso;
  const [y, m, d] = startIso.split('-').map(Number);
  const startUtc = new Date(Date.UTC(y, m - 1, d));
  const deltaDays = (Number(weekday) - startUtc.getUTCDay() + 7) % 7;
  return new Date(startUtc.getTime() + deltaDays * 86400000).toISOString().slice(0, 10);
}

export function isAdminShiftName(shiftName?: string): boolean {
  const normalized = String(shiftName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized || /\btiet\s*\d/.test(normalized)) return false;
  return /(hanh chinh|van phong|ca ngay|truc hanh chinh)/.test(normalized);
}

export function extractPeriodRangeFromShiftName(
  shiftName?: string
): { tiet_bat_dau: number; so_tiet: number } | null {
  const normalized = String(shiftName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  const match = normalized.match(/tiet\s*(\d+)\s*[-–]\s*(\d+)/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
    return null;
  }
  return { tiet_bat_dau: start, so_tiet: end - start + 1 };
}

export function getDefaultAcademicContext(refDate: Date = new Date()): {
  nam_hoc: string;
  hoc_ky: 1 | 2 | 3;
} {
  const y = refDate.getFullYear();
  const m = refDate.getMonth() + 1;
  if (m >= 8) return { nam_hoc: `${y}-${y + 1}`, hoc_ky: 1 };
  if (m >= 6) return { nam_hoc: `${y - 1}-${y}`, hoc_ky: 3 };
  return { nam_hoc: `${y - 1}-${y}`, hoc_ky: 2 };
}

export function validateAcademicYearAndSemester(params: {
  nam_hoc: string;
  hoc_ky: number | '';
  ngay_bat_dau?: string;
  ngay_ket_thuc?: string;
}): string[] {
  const errors: string[] = [];
  const cleanYear = String(params.nam_hoc || '').trim();
  const match = cleanYear.match(/^(\d{4})-(\d{4})$/);
  if (!match) {
    errors.push('Năm học phải đúng định dạng YYYY-YYYY (VD: 2026-2027)');
    return errors;
  }
  const y1 = Number(match[1]);
  const y2 = Number(match[2]);
  if (y2 !== y1 + 1) {
    errors.push('Năm học không hợp lệ (năm kết thúc phải bằng năm bắt đầu + 1)');
    return errors;
  }
  const sem = Number(params.hoc_ky);
  if (![1, 2, 3].includes(sem)) {
    return errors;
  }
  const startIso = String(params.ngay_bat_dau || '').slice(0, 10);
  const endIso = String(params.ngay_ket_thuc || startIso).slice(0, 10);
  if (!startIso) return errors;

  const windows: Record<number, { minStart: string; maxStart: string; maxEnd: string; label: string }> = {
    1: { minStart: `${y1}-08-01`, maxStart: `${y2}-01-31`, maxEnd: `${y2}-03-31`, label: `Học kỳ 1 (${cleanYear})` },
    2: { minStart: `${y2}-01-01`, maxStart: `${y2}-06-30`, maxEnd: `${y2}-07-31`, label: `Học kỳ 2 (${cleanYear})` },
    3: { minStart: `${y2}-06-01`, maxStart: `${y2}-08-31`, maxEnd: `${y2}-08-31`, label: `Học kỳ Hè (${cleanYear})` },
  };
  const win = windows[sem];
  if (startIso < win.minStart || startIso > win.maxStart || (endIso && endIso > win.maxEnd)) {
    errors.push(
      `Khoảng ngày (${startIso} – ${endIso || startIso}) không khớp với ${win.label} (${win.minStart} đến ${win.maxEnd})`
    );
  }
  return errors;
}

const ADMIN_ROLES_SET = new Set([
  'admin',
  'bgh',
  'dao_tao',
  'tccb',
  'ke_toan',
  'truong_phong',
  'pho_phong',
  'nhan_vien',
]);

const TEACHING_CAPABLE_ROLES_SET = new Set([
  'giang_vien',
  'truong_khoa',
  'pho_khoa',
  'truong_bo_mon',
  'pho_bo_mon',
]);

export function isTeachingCapableUser(user?: UserProfile | any): boolean {
  if (!user) return false;
  const role = String(user.vai_tro_chinh || '').trim().toLowerCase();
  const staffType = String(user?.ho_so?.loai_nhan_su || user?.loai_nhan_su || '')
    .trim()
    .toLowerCase();
  if (ADMIN_ROLES_SET.has(role) && staffType !== 'giang_vien') return false;
  return staffType === 'giang_vien' || TEACHING_CAPABLE_ROLES_SET.has(role);
}

export function isAdministrativeScheduleRecord(
  item: ScheduleItem,
  shifts: ShiftItem[],
  lecturers: UserProfile[]
): boolean {
  if (item.mon_hoc || item.mon_hoc_id) return false;
  const sh = getScheduleShift(item, shifts);
  if (sh && isAdminShiftName(sh.ten_ca)) return true;
  const lec = getScheduleLecturer(item, lecturers);
  if (!lec) return false;
  return !isTeachingCapableUser(lec);
}

export function getNoSubjectWorkLabel(
  item: ScheduleItem,
  shifts: ShiftItem[],
  lecturers: UserProfile[]
): string {
  return isAdministrativeScheduleRecord(item, shifts, lecturers)
    ? 'Làm việc hành chính'
    : 'Công tác chuyên môn';
}

export function isUserOwnSchedule(item: ScheduleItem, userId: string): boolean {
  if (!userId) return false;
  if (String(getScheduleLecturerId(item)) === String(userId)) return true;
  return (
    Array.isArray(item.ngoai_le) &&
    item.ngoai_le.some(
      (e: any) =>
        e?.trang_thai === 'doi_ca' &&
        e?.giang_vien_day_thay_id &&
        String(e.giang_vien_day_thay_id) === String(userId)
    )
  );
}

export function isSubjectRequiredForScheduleForm(
  userId: string,
  shiftId: string,
  lecturers: UserProfile[],
  shifts: ShiftItem[]
): boolean {
  if (!userId) return false;
  const selectedShift = shifts.find((s) => s.id === shiftId);
  if (selectedShift && isAdminShiftName(selectedShift.ten_ca)) return false;
  const selectedUser = lecturers.find((l) => l.id === userId);
  if (!selectedUser) return false;
  return isTeachingCapableUser(selectedUser);
}

// Chỉ lấy các ngoại lệ thực sự diễn ra đúng vào ngày đang xem (tránh mang badge tuần trước sang tuần này)
export function getExceptionsForDate(item: ScheduleItem, targetIsoDate: string): any[] {
  if (!Array.isArray(item.ngoai_le) || !targetIsoDate) return [];
  return item.ngoai_le.filter((e: any) => {
    const origDate = toSafeIsoDateOnly(e.ngay);
    const makeupDate = toSafeIsoDateOnly(e.ngay_day_bu);
    return origDate === targetIsoDate || makeupDate === targetIsoDate;
  });
}

// Lọc các ngoại lệ từ mốc ngày tham chiếu trở đi (dùng cho dạng bảng tổng hợp)
export function getActiveOrUpcomingExceptions(item: ScheduleItem, fromIsoDate: string): any[] {
  if (!Array.isArray(item.ngoai_le) || !fromIsoDate) return [];
  return item.ngoai_le.filter((e: any) => {
    const origDate = toSafeIsoDateOnly(e.ngay);
    const makeupDate = toSafeIsoDateOnly(e.ngay_day_bu);
    return (origDate && origDate >= fromIsoDate) || (makeupDate && makeupDate >= fromIsoDate);
  });
}

export function matchScheduleToShift(item: ScheduleItem, shift: ShiftItem): boolean {
  // 1. Direct ca_id match (Ưu tiên tuyệt đối nếu có ca_id / ca.id)
  const itemShiftId =
    typeof item.ca === 'object' && item.ca?.id
      ? item.ca.id
      : typeof item.ca_id === 'object'
      ? item.ca_id?.id
      : item.ca_id;
  const shiftIdVal = shift.id;
  if (itemShiftId && shiftIdVal) {
    return String(itemShiftId) === String(shiftIdVal);
  }

  // 2. So khớp khung giờ khi item không có ca_id
  const sStart = (item.gio_bat_dau || '07:00').slice(0, 5);
  const sEnd = (item.gio_ket_thuc || '11:30').slice(0, 5);
  const shiftStartTime = String((shift as any).gio_bat_dau || shift.gio_bat_dau || '').slice(0, 5);
  const shiftEndTime = String((shift as any).gio_ket_thuc || shift.gio_ket_thuc || '').slice(0, 5);

  if (sStart === shiftStartTime && sEnd === shiftEndTime) return true;
  if (shiftStartTime && shiftEndTime) {
    const aStart = toMinutesOfDay(sStart);
    const aEnd = toMinutesOfDay(sEnd);
    const bStart = toMinutesOfDay(shiftStartTime);
    const bEnd = toMinutesOfDay(shiftEndTime);
    if (bEnd > bStart && aStart >= bStart && aEnd <= bEnd) return true;
  }

  const shiftNameLower = (shift.ten_ca || '').toLowerCase();
  const startHour = parseInt(sStart.split(':')[0], 10) || 7;
  if (shiftNameLower.includes('hành chính') || shiftNameLower.includes('hanh chinh')) {
    return startHour === 8 && sEnd === '17:00';
  }
  if (shiftNameLower.includes('tối') || shiftNameLower.includes('toi')) {
    return startHour >= 17 || (item.tiet_bat_dau ? item.tiet_bat_dau >= 9 : false);
  }
  if (shiftNameLower.includes('chiều') || shiftNameLower.includes('chieu')) {
    return (startHour >= 12 && startHour < 17) || (item.tiet_bat_dau ? item.tiet_bat_dau >= 5 && item.tiet_bat_dau <= 8 : false);
  }
  if (shiftNameLower.includes('sáng') || shiftNameLower.includes('sang')) {
    return startHour < 12 || (item.tiet_bat_dau ? item.tiet_bat_dau <= 4 && startHour < 12 : false);
  }

  return false;
}

export interface ScheduleActiveStatus {
  active: boolean;
  isException?: boolean;
  exceptionReason?: string;
  isMakeup?: boolean;
  isShiftSwap?: boolean;
  substituteLecturerId?: string;
}

export function isScheduleActiveOnDate(
  item: ScheduleItem,
  targetIsoDate: string,
  targetWeekday: number,
  holidayDatesSet?: Set<string>
): ScheduleActiveStatus {
  if (holidayDatesSet && holidayDatesSet.has(targetIsoDate)) {
    return { active: false, isException: true, exceptionReason: 'Ngày nghỉ lễ toàn trường' };
  }

  const exceptions = item.ngoai_le || [];

  // 1. Ngoại lệ dạy bù hoặc đổi ca dời sang đúng ngày targetIsoDate
  const makeupExc = exceptions.find((e: any) => {
    if (e.trang_thai !== 'day_bu' && e.trang_thai !== 'doi_ca') return false;
    if (e.trang_thai === 'doi_ca' && !e.ngay_day_bu) return false;
    const mDate = e.ngay_day_bu || e.ngay;
    return mDate ? toSafeIsoDateOnly(mDate) === targetIsoDate : false;
  });
  if (makeupExc) {
    if (makeupExc.trang_thai === 'doi_ca') {
      return {
        active: true,
        isShiftSwap: true,
        substituteLecturerId: makeupExc.giang_vien_day_thay_id || undefined,
        exceptionReason: makeupExc.ly_do || 'Đổi ca / Dạy thay',
      };
    }
    return { active: true, isMakeup: true, exceptionReason: makeupExc.ly_do || 'Dạy bù' };
  }

  // 2. Nếu là Lịch Dạy Bù (day_bu): hiển thị đúng vào ngày bù hoặc khoảng [startDate, endDate]
  const sType = item.loai_lich;
  if (sType === 'day_bu') {
    const makeupIso = toSafeIsoDateOnly(item.ngay_day_bu);
    if (makeupIso) {
      return makeupIso === targetIsoDate ? { active: true, isMakeup: true } : { active: false };
    }
    const startIsoOnly = toSafeIsoDateOnly(item.ngay_bat_dau);
    const endIsoOnly = toSafeIsoDateOnly(item.ngay_ket_thuc) || startIsoOnly;
    const itemWeekdayOnly = item.thu_trong_tuan ?? 1;
    if (startIsoOnly && targetIsoDate >= startIsoOnly && targetIsoDate <= endIsoOnly && itemWeekdayOnly === targetWeekday) {
      return { active: true, isMakeup: true };
    }
    return { active: false };
  }

  // 3. Kiểm tra ngoại lệ gốc vào ngày targetIsoDate (Nghỉ, Hủy, Dạy bù dời sang ngày khác, Đổi ca)
  const exc = exceptions.find((e: any) => toSafeIsoDateOnly(e.ngay) === targetIsoDate);
  if (exc) {
    const excStatus = exc.trang_thai;
    const excMakeup = toSafeIsoDateOnly(exc.ngay_day_bu);
    if (excStatus === 'nghi' || excStatus === 'huy') {
      return { active: false, isException: true, exceptionReason: exc.ly_do || 'Báo nghỉ' };
    }
    if (excStatus === 'day_bu' && excMakeup && excMakeup !== targetIsoDate) {
      return { active: false, isException: true, exceptionReason: exc.ly_do || 'Đã dời sang ngày dạy bù' };
    }
    if (excStatus === 'doi_ca') {
      if (excMakeup && excMakeup !== targetIsoDate) {
        return { active: false, isException: true, exceptionReason: exc.ly_do || 'Đã đổi ca sang ngày khác' };
      }
      return {
        active: true,
        isShiftSwap: true,
        substituteLecturerId: exc.giang_vien_day_thay_id || undefined,
        exceptionReason: exc.ly_do || 'Đổi ca / Dạy thay',
      };
    }
  }

  // 4. Lịch Chính Khóa: Thứ trong tuần phải khớp
  const itemWeekday = item.thu_trong_tuan ?? 1;
  if (itemWeekday !== targetWeekday) {
    return { active: false };
  }

  // 5. Kiểm tra khoảng ngày hiệu lực [startDate, endDate]
  const startIso = toSafeIsoDateOnly(item.ngay_bat_dau);
  const endIso = toSafeIsoDateOnly(item.ngay_ket_thuc);

  if (startIso && targetIsoDate < startIso) {
    return { active: false };
  }
  if (endIso && targetIsoDate > endIso) {
    return { active: false };
  }

  // 6. Nếu tắt lặp lại hàng tuần (lap_lai_hang_tuan === false), chỉ hiển thị duy nhất buổi đầu tiên khớp thứ
  if (item.lap_lai_hang_tuan === false && startIso) {
    const singleOccurIso = computeSingleOccurrenceIso(startIso, itemWeekday);
    if (singleOccurIso && targetIsoDate !== singleOccurIso) {
      return { active: false };
    }
  }

  return { active: true };
}
