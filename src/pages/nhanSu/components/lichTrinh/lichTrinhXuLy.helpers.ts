import toast from 'react-hot-toast';
import { scheduleApi } from '@/services/lichTrinh.api';
import { apiClient, extractArray } from '@/services/ketNoiApi';
import { holidayApi, HolidayItem } from '@/services/ngayNghiLe.api';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
  DepartmentItem,
} from '@/types/index';
import {
  buildSearchIndexEntry,
  matchesSearchEntry,
  parseSearchQuery,
  SearchIndexEntry,
} from '@/utils/timKiem';
import { isSuperAdmin } from '@/utils/phanQuyen';
import {
  WEEKDAYS,
  toIsoDateString,
  parseIsoDateOnly,
  getScheduleLecturer,
  getScheduleLecturerId,
  resolveSubject,
  isUserOwnSchedule,
  matchScheduleToShift,
} from './lichTrinh.helpers';

export function buildHolidayDatesSet(holidays: HolidayItem[]): Set<string> {
  const set = new Set<string>();
  holidays.forEach((h) => {
    const start = parseIsoDateOnly(h.ngay_bat_dau);
    const end = parseIsoDateOnly(h.ngay_ket_thuc);
    if (!start || !end || start > end) return;
    const cur = new Date(start);
    let guard = 0;
    while (cur <= end && guard < 90) {
      set.add(toIsoDateString(cur));
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
  });
  return set;
}

export function isDepartmentInTree(
  deptIdRaw: any,
  targetDeptId: string,
  departments: DepartmentItem[]
): boolean {
  if (!deptIdRaw || !targetDeptId) return false;
  let curId: string | null =
    typeof deptIdRaw === 'object' ? deptIdRaw?.id || null : String(deptIdRaw);
  const visited = new Set<string>();
  while (curId && !visited.has(curId)) {
    if (curId === targetDeptId) return true;
    visited.add(curId);
    const dept = departments.find((d) => String(d.id) === curId);
    const rawParent = dept?.don_vi_cha_id;
    curId = rawParent
      ? typeof rawParent === 'object' && 'id' in rawParent
        ? String((rawParent as any).id)
        : String(rawParent)
      : null;
  }
  return false;
}

export function resolveUserDeptName(u: any, departmentMap: Map<string, string>): string {
  if (!u || typeof u === 'string') return 'Chưa phân đơn vị';
  if (u.ten_phong_ban) return u.ten_phong_ban;
  if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object' && u.don_vi_chinh.ten_phong_ban) {
    return u.don_vi_chinh.ten_phong_ban;
  }
  if (u.don_vi_chinh_id) {
    if (typeof u.don_vi_chinh_id === 'object' && u.don_vi_chinh_id?.ten_phong_ban) {
      return u.don_vi_chinh_id.ten_phong_ban;
    }
    const deptId =
      typeof u.don_vi_chinh_id === 'string' ? u.don_vi_chinh_id : u.don_vi_chinh_id?.id;
    if (deptId && departmentMap.has(deptId)) {
      return departmentMap.get(deptId)!;
    }
  }
  return 'Chưa phân đơn vị';
}

export function sortShiftsByPeriod(shifts: ShiftItem[]): ShiftItem[] {
  const orderRank = (name: string) => {
    const n = (name || '').toLowerCase();
    if (n.includes('sáng') || n.includes('sang')) return 1;
    if (n.includes('hành chính') || n.includes('hanh chinh')) return 2;
    if (n.includes('chiều') || n.includes('chieu')) return 3;
    if (n.includes('tối') || n.includes('toi')) return 4;
    return 5;
  };
  return [...shifts].sort((a, b) => orderRank(a.ten_ca || '') - orderRank(b.ten_ca || ''));
}

export function buildHierarchicalDeptOptions(
  departments: DepartmentItem[]
): Array<{ id: string; label: string }> {
  const result: Array<{ id: string; label: string }> = [];
  const faculties = departments
    .filter((d) => d.loai_don_vi === 'khoa')
    .sort((a, b) => a.ten_phong_ban.localeCompare(b.ten_phong_ban, 'vi'));
  const childDepts = departments
    .filter((d) => d.loai_don_vi === 'bo_mon')
    .sort((a, b) => a.ten_phong_ban.localeCompare(b.ten_phong_ban, 'vi'));
  const others = departments
    .filter((d) => d.loai_don_vi !== 'khoa' && d.loai_don_vi !== 'bo_mon')
    .sort((a, b) => a.ten_phong_ban.localeCompare(b.ten_phong_ban, 'vi'));

  const attachedIds = new Set<string>();
  faculties.forEach((f) => {
    result.push({ id: f.id, label: f.ten_phong_ban });
    attachedIds.add(f.id);
    childDepts.forEach((bm) => {
      const pId =
        typeof bm.don_vi_cha_id === 'object' ? (bm.don_vi_cha_id as any)?.id : bm.don_vi_cha_id;
      if (String(pId || '') === String(f.id)) {
        result.push({ id: bm.id, label: `↳ ${bm.ten_phong_ban}` });
        attachedIds.add(bm.id);
      }
    });
  });
  childDepts.forEach((bm) => {
    if (!attachedIds.has(bm.id)) result.push({ id: bm.id, label: bm.ten_phong_ban });
  });
  others.forEach((o) => {
    if (!attachedIds.has(o.id)) result.push({ id: o.id, label: o.ten_phong_ban });
  });
  return result;
}

export function extractSubjectDeptId(sub?: SubjectItem | null): string {
  if (!sub) return '';
  if (sub.phong_ban && typeof sub.phong_ban === 'object' && sub.phong_ban.id) {
    return String(sub.phong_ban.id);
  }
  if (sub.phong_ban_id && typeof sub.phong_ban_id === 'object') {
    return String((sub.phong_ban_id as any).id || '');
  }
  return sub.phong_ban_id ? String(sub.phong_ban_id) : '';
}

export function resolveSubjectDeptName(
  sub: SubjectItem | null | undefined,
  departmentMap: Map<string, string>
): string {
  if (!sub) return 'Chưa gắn khoa';
  if (sub.phong_ban?.ten_phong_ban) return sub.phong_ban.ten_phong_ban;
  if (
    sub.phong_ban_id &&
    typeof sub.phong_ban_id === 'object' &&
    (sub.phong_ban_id as any).ten_phong_ban
  ) {
    return (sub.phong_ban_id as any).ten_phong_ban;
  }
  const dId = extractSubjectDeptId(sub);
  return dId && departmentMap.has(dId) ? departmentMap.get(dId)! : 'Chưa gắn khoa';
}

export function computeWeekDaysList(monday: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const weekday = d.getDay();
    const isToday = toIsoDateString(d) === toIsoDateString(new Date());
    const wObj = WEEKDAYS.find((w) => w.value === weekday);
    return {
      date: d,
      isoDate: toIsoDateString(d),
      dayNumber: String(d.getDate()).padStart(2, '0'),
      monthNumber: String(d.getMonth() + 1).padStart(2, '0'),
      weekday,
      label: wObj?.label || 'THỨ',
      shortLabel: wObj?.shortLabel || 'Thứ',
      short: wObj?.short || 'T',
      isToday,
    };
  });
}

export function computeCalendarDays(calendarMonthDate: Date) {
  const year = calendarMonthDate.getFullYear();
  const month = calendarMonthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startDayOfWeek = firstDay.getDay();
  const startOffset = startDayOfWeek === 0 ? -6 : 1 - startDayOfWeek;
  const startDate = new Date(firstDay);
  startDate.setDate(firstDay.getDate() + startOffset);

  const days = [];
  const current = new Date(startDate);
  for (let i = 0; i < 35; i++) {
    days.push({
      date: new Date(current),
      isoDate: toIsoDateString(current),
      dayNumber: current.getDate(),
      isCurrentMonth: current.getMonth() === month,
      isToday: toIsoDateString(current) === toIsoDateString(new Date()),
      weekday: current.getDay(),
    });
    current.setDate(current.getDate() + 1);
  }
  return days;
}

export function filterSchedulesList(params: {
  displayBaseSchedules: ScheduleItem[];
  isMyScheduleOnly: boolean;
  selectedShiftFilter: string;
  selectedDepartmentFilter: string;
  selectedLecturerFilter: string;
  selectedSubjectFilter: string;
  parsedSearchQuery: ReturnType<typeof parseSearchQuery>;
  scheduleSearchIndex: Map<string, SearchIndexEntry>;
  shifts: ShiftItem[];
  departments: DepartmentItem[];
  lecturers: UserProfile[];
  getUserDepartmentName: (u?: any) => string;
}): ScheduleItem[] {
  const {
    displayBaseSchedules,
    isMyScheduleOnly,
    selectedShiftFilter,
    selectedDepartmentFilter,
    selectedLecturerFilter,
    selectedSubjectFilter,
    parsedSearchQuery,
    scheduleSearchIndex,
    shifts,
    departments,
    lecturers,
    getUserDepartmentName,
  } = params;

  const targetShift =
    selectedShiftFilter && selectedShiftFilter !== 'all'
      ? shifts.find((s) => s.id === selectedShiftFilter)
      : null;
  const targetDept =
    !isMyScheduleOnly && selectedDepartmentFilter && selectedDepartmentFilter !== 'all'
      ? departments.find((d) => d.id === selectedDepartmentFilter)
      : null;
  const targetDeptLower = targetDept ? targetDept.ten_phong_ban.toLowerCase() : '';

  return displayBaseSchedules.filter((item) => {
    if (targetShift && !matchScheduleToShift(item, targetShift)) return false;

    if (!isMyScheduleOnly && selectedDepartmentFilter && selectedDepartmentFilter !== 'all') {
      const lec = getScheduleLecturer(item, lecturers);
      if (!lec) return false;
      const deptId =
        typeof lec.don_vi_chinh_id === 'object' ? lec.don_vi_chinh_id?.id : lec.don_vi_chinh_id;
      const deptName = getUserDepartmentName(lec);
      const matchTree = isDepartmentInTree(deptId, selectedDepartmentFilter, departments);
      const matchName = targetDeptLower ? deptName.toLowerCase() === targetDeptLower : false;
      if (!matchTree && !matchName) return false;
    }

    if (!isMyScheduleOnly && selectedLecturerFilter && selectedLecturerFilter !== 'all') {
      if (!isUserOwnSchedule(item, selectedLecturerFilter)) return false;
    }

    if (selectedSubjectFilter && selectedSubjectFilter !== 'all') {
      const subId =
        typeof item.mon_hoc === 'object' && item.mon_hoc?.id
          ? item.mon_hoc.id
          : typeof item.mon_hoc_id === 'object'
            ? item.mon_hoc_id?.id
            : item.mon_hoc_id;
      if (String(subId || '') !== String(selectedSubjectFilter)) return false;
    }

    if (parsedSearchQuery.accented) {
      if (!matchesSearchEntry(scheduleSearchIndex.get(item.id), parsedSearchQuery)) return false;
    }

    return true;
  });
}

export function buildScheduleSearchIndexMap(
  displayBaseSchedules: ScheduleItem[],
  subjects: SubjectItem[],
  lecturers: UserProfile[]
): Map<string, SearchIndexEntry> {
  const map = new Map<string, SearchIndexEntry>();
  displayBaseSchedules.forEach((item) => {
    const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
    const lec = getScheduleLecturer(item, lecturers);
    map.set(
      item.id,
      buildSearchIndexEntry([subInfo?.name, subInfo?.code, lec?.ho_ten, lec?.ma_can_bo, item.phong_hoc])
    );
  });
  return map;
}

export function filterFormLecturersList(params: {
  lecturers: UserProfile[];
  formLecturerDeptFilter: string;
  formLecturerSearch: string;
  departments: DepartmentItem[];
  getUserDepartmentName: (u?: any) => string;
  isGlobalTopAdmin: boolean;
  selfUserId: string;
}): UserProfile[] {
  const {
    lecturers,
    formLecturerDeptFilter,
    formLecturerSearch,
    departments,
    getUserDepartmentName,
    isGlobalTopAdmin,
    selfUserId,
  } = params;
  const q = parseSearchQuery(formLecturerSearch);
  return lecturers.filter((lec) => {
    if (isSuperAdmin(lec) || lec.kich_hoat === false) return false;
    if (!isGlobalTopAdmin && selfUserId && String(lec.id) === selfUserId) return false;
    if (formLecturerDeptFilter) {
      const lecDeptId =
        typeof lec.don_vi_chinh_id === 'object'
          ? (lec.don_vi_chinh_id as any)?.id
          : lec.don_vi_chinh_id;
      if (!isDepartmentInTree(lecDeptId, formLecturerDeptFilter, departments)) return false;
    }
    if (q.accented) {
      const entry = buildSearchIndexEntry([
        lec.ho_ten,
        lec.ma_can_bo,
        lec.email,
        getUserDepartmentName(lec),
      ]);
      if (!matchesSearchEntry(entry, q)) return false;
    }
    return true;
  });
}

export function filterFormSubjectsList(params: {
  subjects: SubjectItem[];
  departments: DepartmentItem[];
  selectedLecturerDeptId: string;
  currentSubjectId: string;
  formSubjectDeptFilter: string;
  formSubjectSearch: string;
  getSubjectDeptName: (sub?: SubjectItem | null) => string;
}) {
  const {
    subjects,
    departments,
    selectedLecturerDeptId,
    currentSubjectId,
    formSubjectDeptFilter,
    formSubjectSearch,
    getSubjectDeptName,
  } = params;
  const q = parseSearchQuery(formSubjectSearch);
  let lecturerFacultyId = selectedLecturerDeptId;
  if (lecturerFacultyId) {
    const deptObj = departments.find((d) => String(d.id) === String(lecturerFacultyId));
    const parentRaw = deptObj?.don_vi_cha_id;
    const parentId = parentRaw
      ? typeof parentRaw === 'object' && 'id' in parentRaw
        ? String((parentRaw as any).id)
        : String(parentRaw)
      : '';
    if (deptObj?.loai_don_vi === 'bo_mon' && parentId) {
      lecturerFacultyId = parentId;
    }
  }

  const list = subjects.filter((sub) => {
    if (sub.kich_hoat === false && sub.id !== currentSubjectId) return false;
    const sDeptId = extractSubjectDeptId(sub);
    if (formSubjectDeptFilter && !isDepartmentInTree(sDeptId, formSubjectDeptFilter, departments)) {
      return false;
    }
    if (q.accented) {
      const entry = buildSearchIndexEntry([sub.ma_mon, sub.ten_mon, getSubjectDeptName(sub)]);
      if (!matchesSearchEntry(entry, q)) return false;
    }
    return true;
  });

  return list
    .map((sub) => {
      const sDeptId = extractSubjectDeptId(sub);
      const sameDept = Boolean(
        lecturerFacultyId && isDepartmentInTree(sDeptId, lecturerFacultyId, departments)
      );
      return { sub, sameDept };
    })
    .sort((a, b) => {
      if (a.sameDept !== b.sameDept) return a.sameDept ? -1 : 1;
      return (a.sub.ma_mon || '').localeCompare(b.sub.ma_mon || '', 'vi');
    });
}

export function filterOuterLecturersList(params: {
  lecturers: UserProfile[];
  selectedDepartmentFilter: string;
  departments: DepartmentItem[];
  getUserDepartmentName: (u?: any) => string;
}): UserProfile[] {
  const { lecturers, selectedDepartmentFilter, departments, getUserDepartmentName } = params;
  if (!selectedDepartmentFilter || selectedDepartmentFilter === 'all') return lecturers;
  const targetDept = departments.find((d) => d.id === selectedDepartmentFilter);
  return lecturers.filter((lec) => {
    const deptId =
      typeof lec.don_vi_chinh_id === 'object' ? lec.don_vi_chinh_id?.id : lec.don_vi_chinh_id;
    const deptName = getUserDepartmentName(lec);
    if (isDepartmentInTree(deptId, selectedDepartmentFilter, departments)) return true;
    if (targetDept && deptName.toLowerCase() === targetDept.ten_phong_ban.toLowerCase()) return true;
    return false;
  });
}

export function filterOuterSubjectsList(params: {
  subjects: SubjectItem[];
  selectedDepartmentFilter: string;
  subjectFilterSearch: string;
  departments: DepartmentItem[];
  getSubjectDeptName: (sub?: SubjectItem | null) => string;
}): SubjectItem[] {
  const {
    subjects,
    selectedDepartmentFilter,
    subjectFilterSearch,
    departments,
    getSubjectDeptName,
  } = params;
  const q = parseSearchQuery(subjectFilterSearch);
  return subjects
    .filter((sub) => {
      if (selectedDepartmentFilter && selectedDepartmentFilter !== 'all') {
        if (!isDepartmentInTree(extractSubjectDeptId(sub), selectedDepartmentFilter, departments)) {
          return false;
        }
      }
      if (q.accented) {
        const entry = buildSearchIndexEntry([sub.ma_mon, sub.ten_mon, getSubjectDeptName(sub)]);
        if (!matchesSearchEntry(entry, q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.ma_mon || '').localeCompare(b.ma_mon || '', 'vi'));
}

export function computeScheduleStatsSummary(filteredSchedules: ScheduleItem[]) {
  const total = filteredSchedules.length;
  const makeupCount = filteredSchedules.filter((s) => s.loai_lich === 'day_bu').length;
  const regularCount = total - makeupCount;
  const lecturerIds = new Set(
    filteredSchedules.map((s) => getScheduleLecturerId(s)).filter(Boolean)
  );
  const regularRate = total > 0 ? Math.round((regularCount / total) * 100) : 0;
  return { total, regularCount, makeupCount, lecturerCount: lecturerIds.size, regularRate };
}

export async function fetchScheduleMetadata(canFetchUsers: boolean): Promise<{
  shifts: ShiftItem[];
  subjects: SubjectItem[];
  lecturers: UserProfile[];
  departments: DepartmentItem[];
  holidays: HolidayItem[];
}> {
  const [shiftsRes, subjectsRes, usersRes, deptsRes, holidaysList] = await Promise.all([
    scheduleApi.getShifts().catch(() => ({ data: [] })),
    scheduleApi.getSubjects().catch(() => ({ data: [] })),
    canFetchUsers
      ? scheduleApi.getUsers({ gioi_han: 500 }).catch(() => ({ data: [] }))
      : Promise.resolve({ data: [] }),
    apiClient.get('/phong-ban').catch(() => ({ data: [] })),
    holidayApi.getHolidays().catch(() => []),
  ]);

  const userList = extractArray<UserProfile>(usersRes);
  return {
    shifts: extractArray<ShiftItem>(shiftsRes),
    subjects: extractArray<SubjectItem>(subjectsRes),
    lecturers: userList.filter((u) => !isSuperAdmin(u) && u.kich_hoat !== false),
    departments: extractArray<DepartmentItem>(deptsRes),
    holidays: Array.isArray(holidaysList) ? holidaysList : [],
  };
}

export function locateCurrentGpsCoordinates(
  onSuccess: (lat: number, lng: number) => void,
  onDone: () => void
) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    toast.error('Trình duyệt hiện tại không hỗ trợ định vị GPS.');
    onDone();
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      onSuccess(lat, lng);
      onDone();
      toast.success(
        `Đã đặt vị trí hiện tại: ${lat}, ${lng}${pos.coords.accuracy ? ` (sai số ~${Math.round(pos.coords.accuracy)}m)` : ''}.`
      );
    },
    (err) => {
      onDone();
      if (err.code === err.PERMISSION_DENIED) {
        toast.error('Bạn đã từ chối quyền truy cập vị trí. Vui lòng cấp quyền GPS trên trình duyệt.');
      } else if (err.code === err.TIMEOUT) {
        toast.error('Hết thời gian chờ lấy tọa độ GPS. Vui lòng thử lại.');
      } else {
        toast.error('Không thể xác định tọa độ GPS hiện tại.');
      }
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}
