import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Building2,
  BookOpen,
  User,
  Plus,
  Eye,
  Edit,
  Trash2,
  X,
  Maximize2,
  Minimize2,
  AlertCircle,
  AlertTriangle,
  Check,
  Loader2,
  CheckCircle2,
  LayoutGrid,
  Users,
  Table as TableIcon,
  CalendarDays,
  Filter,
  Search,
  RotateCcw,
  Sparkles,
  GraduationCap,
  ChevronDown,
  FileSpreadsheet,
  LocateFixed,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { DepartmentSelect } from '../../components/chung/ChonDonVi';
import { scheduleApi } from '../../api/lichTrinh.api';
import { holidayApi, HolidayItem } from '../../api/ngayNghiLe.api';
import { apiClient, extractArray } from '../../api/apiClient';
import { useAuthStore } from '../../stores/useXacThucStore';
import { Button } from '../../components/chung/NutBam';
import { hasRole, isSuperAdmin, canManageSubjects } from '../../utils/phanQuyen';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { ModalNgoaiLeLichTrinh } from './components/ModalNgoaiLeLichTrinh';
import { ModalFormLichTrinh } from './components/lichTrinh/ModalFormLichTrinh';
import { ModalChiTietLichTrinh } from './components/lichTrinh/ModalChiTietLichTrinh';
import { LichTrinhMatrixView } from './components/lichTrinh/LichTrinhMatrixView';
import { LichTrinhLecturerView } from './components/lichTrinh/LichTrinhLecturerView';
import { LichTrinhTableView } from './components/lichTrinh/LichTrinhTableView';
import { LichTrinhCalendarView } from './components/lichTrinh/LichTrinhCalendarView';
import { SearchInput } from '../../components/chung/OTimKiem';
import {
  buildSearchIndexEntry,
  matchesSearchEntry,
  parseSearchQuery,
  SearchIndexEntry,
} from '../../utils/timKiem';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
  DepartmentItem,
} from '../../types/index';

import {
  ScheduleType,
  ScheduleExceptionStatus,
  ViewMode,
  ScheduleFormData,
  WEEKDAYS,
  getMondayOfWeek,
  toIsoDateString,
  parseIsoDateOnly,
  toSafeIsoDateOnly,
  sanitizeExcelCell,
  getScheduleLecturer,
  getScheduleLecturerId,
  getScheduleShift,
  formatDayMonth,
  formatDateFull,
  resolveSubject,
  computeSingleOccurrenceIso,
  isAdminShiftName,
  isAdministrativeScheduleRecord,
  getNoSubjectWorkLabel,
  isUserOwnSchedule,
  isSubjectRequiredForScheduleForm,
  getExceptionsForDate,
  getActiveOrUpcomingExceptions,
  matchScheduleToShift,
  isScheduleActiveOnDate,
} from './components/lichTrinh/lichTrinh.helpers';

export type { ScheduleType, ScheduleExceptionStatus, ViewMode };

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export const Schedules: React.FC = () => {
  const { user } = useAuthStore();
  const isAdminOrDean = useMemo(() => canManageSubjects(user), [user]);
  const isGlobalTopAdmin = useMemo(() => hasRole(user, ['admin', 'bgh']), [user]);
  const canShowMyScheduleToggle = useMemo(
    () =>
      Boolean(user?.id) &&
      !isSuperAdmin(user) &&
      (isAdminOrDean || hasRole(user, ['tccb', 'ke_toan', 'truong_phong', 'pho_phong'])),
    [user, isAdminOrDean]
  );

  // 1. View Mode: 'matrix' (Thời khóa biểu tuần) | 'lecturer' (Theo giảng viên) | 'table' (Dạng bảng) | 'calendar' (Lịch tháng)
  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [isMyScheduleOnly, setIsMyScheduleOnly] = useState<boolean>(false);
  const canCreateAnySchedule = isAdminOrDean && !isMyScheduleOnly;
  const canModifyScheduleItem = useCallback(
    (item?: ScheduleItem | null): boolean => {
      if (!item || !isAdminOrDean || isMyScheduleOnly) return false;
      if (isGlobalTopAdmin) return true;
      return !isUserOwnSchedule(item, String(user?.id || ''));
    },
    [isAdminOrDean, isMyScheduleOnly, isGlobalTopAdmin, user?.id]
  );

  // 2. Filters State: Ca, Ngành/Khoa, Giảng viên, Môn học, Từ khóa tìm kiếm
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>('all');
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState<string>('all');
  const [selectedLecturerFilter, setSelectedLecturerFilter] = useState<string>('all');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // 3. Width mode for matrix: 'fit' (vừa màn hình) vs 'scroll' (cuộn rộng)
  const [widthMode, setWidthMode] = useState<'fit' | 'scroll'>('fit');
  const matrixScrollRef = useRef<HTMLDivElement | null>(null);

  // 4. Day filter: 'all' (7 ngày) or specific weekday (1 to 6, 0 for Sunday)
  const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | number>('all');

  // Shift dropdown filter state
  const [isShiftFilterOpen, setIsShiftFilterOpen] = useState<boolean>(false);

  // Searchable lecturer & subject dropdown filter states (outer bar)
  const [isLecturerFilterOpen, setIsLecturerFilterOpen] = useState<boolean>(false);
  const [lecturerSearchQuery, setLecturerSearchQuery] = useState<string>('');
  const [isSubjectFilterOpen, setIsSubjectFilterOpen] = useState<boolean>(false);
  const [subjectFilterSearch, setSubjectFilterSearch] = useState<string>('');

  // Form Lecturer & Subject Search/Filter states (inside Create/Edit modal)
  const [isFormLecturerOpen, setIsFormLecturerOpen] = useState<boolean>(false);
  const [formLecturerSearch, setFormLecturerSearch] = useState<string>('');
  const [formLecturerDeptFilter, setFormLecturerDeptFilter] = useState<string>('');
  const [isFormSubjectOpen, setIsFormSubjectOpen] = useState<boolean>(false);
  const [formSubjectSearch, setFormSubjectSearch] = useState<string>('');
  const [formSubjectDeptFilter, setFormSubjectDeptFilter] = useState<string>('');

  // 6. Week navigation (for matrix & lecturer views)
  const [weekRefDate, setWeekRefDate] = useState<Date>(() => new Date());

  // 7. Month navigation (for calendar view)
  const [calendarMonthDate, setCalendarMonthDate] = useState<Date>(() => new Date());

  // 8. Table View Pagination
  const [tablePage, setTablePage] = useState<number>(1);
  const [tablePageSize, setTablePageSize] = useState<number>(10);

  // Data states
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [lecturers, setLecturers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isExceptionModalOpen, setIsExceptionModalOpen] = useState<boolean>(false);
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  // Form State
  const [formData, setFormData] = useState<ScheduleFormData>({
    userId: '',
    shiftId: '',
    subjectId: '',
    roomId: '',
    co_so: '',
    weekday: '',
    startPeriod: '',
    periodCount: '',
    startTime: '',
    endTime: '',
    startDate: '',
    endDate: '',
    isRecurring: true,
    scheduleType: 'chinh_khoa' as ScheduleType,
    makeupDate: '',
    academicYear: '',
    semester: '',
    latitude: 20.9752,
    longitude: 105.7628,
    radiusMeters: 100,
    la_truc_tuyen: false,
  });
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [formValidationErrors, setFormValidationErrors] = useState<string[]>([]);

  const handleUseCurrentCoordinatesForSchedule = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Trình duyệt hiện tại không hỗ trợ định vị GPS.');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setFormData((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        setIsLocatingGps(false);
        toast.success(
          `Đã đặt vị trí hiện tại: ${lat}, ${lng}${pos.coords.accuracy ? ` (sai số ~${Math.round(pos.coords.accuracy)}m)` : ''}.`
        );
      },
      (err) => {
        setIsLocatingGps(false);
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
  };

  // Exception Form State
  const [exceptionData, setExceptionData] = useState({
    date: toIsoDateString(new Date()),
    status: 'nghi' as ScheduleExceptionStatus,
    reason: '',
    makeupDate: '',
    substituteLecturerId: '',
    replacementShiftId: '',
  });
  const [exceptionSubmitting, setExceptionSubmitting] = useState<boolean>(false);

  // =============================================================================
  // DATA FETCHING (Tải toàn bộ lịch phân công không phụ thuộc học kỳ)
  // =============================================================================

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await scheduleApi.getSchedules({ gioi_han: 1000 });
      const list = extractArray<ScheduleItem>(res);
      setSchedules(list);
    } catch (err: any) {
      console.error('Error fetching schedules:', err);
      toast.error('Không thể tải danh sách thời khóa biểu');
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMeta = useCallback(async () => {
    try {
      const canFetchUsers = hasRole(user, ['admin', 'bgh', 'tccb', 'dao_tao', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
      const [shiftsRes, subjectsRes, usersRes, deptsRes, holidaysList] = await Promise.all([
        scheduleApi.getShifts().catch(() => ({ data: [] })),
        scheduleApi.getSubjects().catch(() => ({ data: [] })),
        canFetchUsers ? scheduleApi.getUsers({ gioi_han: 500 }).catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
        apiClient.get('/phong-ban').catch(() => ({ data: [] })),
        holidayApi.getHolidays().catch(() => []),
      ]);

      const shiftList = extractArray<ShiftItem>(shiftsRes);
      if (shiftList.length > 0) setShifts(shiftList);

      const subjectList = extractArray<SubjectItem>(subjectsRes);
      if (subjectList.length > 0) setSubjects(subjectList);

      const userList = extractArray<UserProfile>(usersRes);
      if (userList.length > 0) {
        // Ẩn tài khoản Quản trị hệ thống (admin) và Ban Giám Hiệu (bgh) khỏi danh sách phân công lịch giảng dạy
        setLecturers(userList.filter((u) => !isSuperAdmin(u) && u.kich_hoat !== false));
      }

      const deptList = extractArray<DepartmentItem>(deptsRes);
      if (deptList.length > 0) setDepartments(deptList);

      if (Array.isArray(holidaysList)) setHolidays(holidaysList);
    } catch (err) {
      console.error('Error fetching meta:', err);
    }
  }, [user]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  // Department mapping lookup
  const departmentMap = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => {
      if (d.id) map.set(d.id, d.ten_phong_ban);
    });
    return map;
  }, [departments]);

  // Tập các ngày nghỉ lễ dạng YYYY-MM-DD để ẩn tiết dạy trên lịch tuần/tháng
  const holidayDatesSet = useMemo(() => {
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
  }, [holidays]);

  // Kiểm tra 1 đơn vị có nằm trong cây đơn vị được chọn (hỗ trợ đa cấp Khoa -> Bộ môn -> Tổ)
  const isDepartmentInTargetTree = useCallback(
    (deptIdRaw: any, targetDeptId: string): boolean => {
      if (!deptIdRaw || !targetDeptId) return false;
      let curId: string | null = typeof deptIdRaw === 'object' ? deptIdRaw?.id || null : String(deptIdRaw);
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
    },
    [departments]
  );

  // Helper to resolve user's department name
  const getUserDepartmentName = useCallback(
    (u?: any): string => {
      if (!u || typeof u === 'string') return 'Chưa phân đơn vị';
      if (u.ten_phong_ban) return u.ten_phong_ban;
      if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object' && u.don_vi_chinh.ten_phong_ban) {
        return u.don_vi_chinh.ten_phong_ban;
      }
      if (u.don_vi_chinh_id) {
        if (typeof u.don_vi_chinh_id === 'object' && u.don_vi_chinh_id?.ten_phong_ban) {
          return u.don_vi_chinh_id.ten_phong_ban;
        }
        const deptId = typeof u.don_vi_chinh_id === 'string' ? u.don_vi_chinh_id : u.don_vi_chinh_id?.id;
        if (deptId && departmentMap.has(deptId)) {
          return departmentMap.get(deptId)!;
        }
      }
      return 'Chưa phân đơn vị';
    },
    [departmentMap]
  );

  // Sort shifts in logical sequence matching the design:
  // 1. Ca Sáng (07:00 - 11:30)
  // 2. Ca Hành Chính Cố Định (08:00 - 17:00)
  // 3. Ca Chiều (12:30 - 17:00)
  // 4. Ca Tối (17:30 - 21:00)
  const sortedShifts = useMemo(() => {
    const orderRank = (name: string) => {
      const n = (name || '').toLowerCase();
      if (n.includes('sáng') || n.includes('sang')) return 1;
      if (n.includes('hành chính') || n.includes('hanh chinh')) return 2;
      if (n.includes('chiều') || n.includes('chieu')) return 3;
      if (n.includes('tối') || n.includes('toi')) return 4;
      return 5;
    };
    return [...shifts].sort((a, b) => orderRank(a.ten_ca || '') - orderRank(b.ten_ca || ''));
  }, [shifts]);

  // Filtered Shifts to display in the Matrix view
  const displayedShifts = useMemo(() => {
    if (!selectedShiftFilter || selectedShiftFilter === 'all') {
      return sortedShifts;
    }
    return sortedShifts.filter((s) => s.id === selectedShiftFilter);
  }, [sortedShifts, selectedShiftFilter]);

  // Cascaded Lecturers based on Department Filter
  const filteredLecturerOptions = useMemo(() => {
    if (!selectedDepartmentFilter || selectedDepartmentFilter === 'all') {
      return lecturers;
    }
    const targetDept = departments.find((d) => d.id === selectedDepartmentFilter);
    return lecturers.filter((lec) => {
      const deptId = typeof lec.don_vi_chinh_id === 'object' ? lec.don_vi_chinh_id?.id : lec.don_vi_chinh_id;
      const deptName = getUserDepartmentName(lec);
      if (isDepartmentInTargetTree(deptId, selectedDepartmentFilter)) return true;
      if (targetDept && deptName.toLowerCase() === targetDept.ten_phong_ban.toLowerCase()) return true;
      return false;
    });
  }, [lecturers, selectedDepartmentFilter, departments, getUserDepartmentName, isDepartmentInTargetTree]);

  // Danh sách đơn vị phân cấp gọn cho thẻ <select> lọc theo Khoa/Bộ môn trong modal
  const hierarchicalDeptOptions = useMemo(() => {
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
        const pId = typeof bm.don_vi_cha_id === 'object' ? (bm.don_vi_cha_id as any)?.id : bm.don_vi_cha_id;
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
  }, [departments]);

  const getSubjectDeptId = useCallback((sub?: SubjectItem | null): string => {
    if (!sub) return '';
    if (sub.phong_ban && typeof sub.phong_ban === 'object' && sub.phong_ban.id) return String(sub.phong_ban.id);
    if (sub.phong_ban_id && typeof sub.phong_ban_id === 'object') return String((sub.phong_ban_id as any).id || '');
    return sub.phong_ban_id ? String(sub.phong_ban_id) : '';
  }, []);

  const getSubjectDeptName = useCallback(
    (sub?: SubjectItem | null): string => {
      if (!sub) return 'Chưa gắn khoa';
      if (sub.phong_ban?.ten_phong_ban) return sub.phong_ban.ten_phong_ban;
      if (sub.phong_ban_id && typeof sub.phong_ban_id === 'object' && (sub.phong_ban_id as any).ten_phong_ban) {
        return (sub.phong_ban_id as any).ten_phong_ban;
      }
      const dId = getSubjectDeptId(sub);
      return dId && departmentMap.has(dId) ? departmentMap.get(dId)! : 'Chưa gắn khoa';
    },
    [departmentMap, getSubjectDeptId]
  );

  // Reset Lecturer filter if current selected lecturer is not in the filtered department
  useEffect(() => {
    if (selectedDepartmentFilter !== 'all' && selectedLecturerFilter !== 'all') {
      const exists = filteredLecturerOptions.some((l) => l.id === selectedLecturerFilter);
      if (!exists) {
        setSelectedLecturerFilter('all');
      }
    }
  }, [selectedDepartmentFilter, selectedLecturerFilter, filteredLecturerOptions]);

  // Danh sách môn lọc ở thanh ngoài (theo Khoa đang chọn + từ khóa tìm kiếm)
  const filteredOuterSubjectOptions = useMemo(() => {
    const q = parseSearchQuery(subjectFilterSearch);
    return subjects
      .filter((sub) => {
        if (selectedDepartmentFilter && selectedDepartmentFilter !== 'all') {
          const sDeptId = getSubjectDeptId(sub);
          if (!isDepartmentInTargetTree(sDeptId, selectedDepartmentFilter)) return false;
        }
        if (q.accented) {
          const entry = buildSearchIndexEntry([sub.ma_mon, sub.ten_mon, getSubjectDeptName(sub)]);
          if (!matchesSearchEntry(entry, q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.ma_mon || '').localeCompare(b.ma_mon || '', 'vi'));
  }, [subjects, selectedDepartmentFilter, subjectFilterSearch, getSubjectDeptId, getSubjectDeptName, isDepartmentInTargetTree]);

  // =============================================================================
  // FILTERED SCHEDULES (Applied across all view modes)
  // =============================================================================

  const displayBaseSchedules = useMemo<ScheduleItem[]>(() => {
    if (!isMyScheduleOnly || !user?.id) return schedules;
    return schedules.filter((item) => isUserOwnSchedule(item, String(user.id)));
  }, [schedules, isMyScheduleOnly, user]);

  // Pre-index O(1) tìm kiếm cho toàn bộ lịch trình (tính 1 lần khi dữ liệu đổi, không cấp phát rác khi gõ)
  const scheduleSearchIndex = useMemo(() => {
    const map = new Map<string, SearchIndexEntry>();
    displayBaseSchedules.forEach((item) => {
      const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
      const lec = getScheduleLecturer(item, lecturers);
      map.set(
        item.id,
        buildSearchIndexEntry([
          subInfo?.name,
          subInfo?.code,
          lec?.ho_ten,
          lec?.ma_can_bo,
          item.phong_hoc,
        ])
      );
    });
    return map;
  }, [displayBaseSchedules, subjects, lecturers]);

  const parsedSearchQuery = useMemo(() => parseSearchQuery(searchKeyword), [searchKeyword]);

  const filteredSchedules = useMemo(() => {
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
      // 1. Filter by Shift
      if (targetShift && !matchScheduleToShift(item, targetShift)) {
        return false;
      }

      // 2. Filter by Department / Ngành (chỉ áp dụng ở chế độ xem chung)
      if (!isMyScheduleOnly && selectedDepartmentFilter && selectedDepartmentFilter !== 'all') {
        const lec = getScheduleLecturer(item, lecturers);
        if (!lec) return false;
        const deptId = typeof lec.don_vi_chinh_id === 'object' ? lec.don_vi_chinh_id?.id : lec.don_vi_chinh_id;
        const deptName = getUserDepartmentName(lec);
        const matchTree = isDepartmentInTargetTree(deptId, selectedDepartmentFilter);
        const matchName = targetDeptLower ? deptName.toLowerCase() === targetDeptLower : false;

        if (!matchTree && !matchName) return false;
      }

      // 3. Filter by Lecturer (chỉ áp dụng ở chế độ xem chung)
      if (!isMyScheduleOnly && selectedLecturerFilter && selectedLecturerFilter !== 'all') {
        if (!isUserOwnSchedule(item, selectedLecturerFilter)) return false;
      }

      // 3.5 Filter by Subject
      if (selectedSubjectFilter && selectedSubjectFilter !== 'all') {
        const subId =
          typeof item.mon_hoc === 'object' && item.mon_hoc?.id
            ? item.mon_hoc.id
            : typeof item.mon_hoc_id === 'object'
              ? item.mon_hoc_id?.id
              : item.mon_hoc_id;
        if (String(subId || '') !== String(selectedSubjectFilter)) return false;
      }

      // 4. Keyword Search O(1) qua chỉ mục dựng sẵn (hỗ trợ cả có dấu & không dấu Tiếng Việt)
      if (parsedSearchQuery.accented) {
        if (!matchesSearchEntry(scheduleSearchIndex.get(item.id), parsedSearchQuery)) {
          return false;
        }
      }

      return true;
    });
  }, [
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
    isDepartmentInTargetTree,
  ]);

  const scheduleStats = useMemo(() => {
    const total = filteredSchedules.length;
    const makeupCount = filteredSchedules.filter((s) => s.loai_lich === 'day_bu').length;
    const regularCount = total - makeupCount;
    const lecturerIds = new Set(
      filteredSchedules
        .map((s) => getScheduleLecturerId(s))
        .filter(Boolean)
    );
    const regularRate = total > 0 ? Math.round((regularCount / total) * 100) : 0;
    return {
      total,
      regularCount,
      makeupCount,
      lecturerCount: lecturerIds.size,
      regularRate,
    };
  }, [filteredSchedules]);

  const hasActiveFilters =
    (selectedShiftFilter && selectedShiftFilter !== 'all') ||
    (!isMyScheduleOnly && selectedDepartmentFilter && selectedDepartmentFilter !== 'all') ||
    (!isMyScheduleOnly && selectedLecturerFilter && selectedLecturerFilter !== 'all') ||
    (selectedSubjectFilter && selectedSubjectFilter !== 'all') ||
    Boolean(searchKeyword.trim());

  const handleResetFilters = () => {
    setSelectedShiftFilter('all');
    setSelectedDepartmentFilter('all');
    setSelectedLecturerFilter('all');
    setSelectedSubjectFilter('all');
    setIsShiftFilterOpen(false);
    setIsLecturerFilterOpen(false);
    setIsSubjectFilterOpen(false);
    setSearchKeyword('');
    setTablePage(1);
  };

  // =============================================================================
  // WEEKDAYS COMPUTATION
  // =============================================================================

  const monday = useMemo(() => getMondayOfWeek(weekRefDate), [weekRefDate]);

  const weekDaysList = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const weekday = d.getDay(); // 0: CN, 1: T2, ..., 6: T7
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
  }, [monday]);

  // Days to display based on selectedDayFilter
  const displayedDays = useMemo(() => {
    if (selectedDayFilter === 'all') return weekDaysList;
    return weekDaysList.filter((d) => d.weekday === selectedDayFilter);
  }, [weekDaysList, selectedDayFilter]);

  // Week navigation handlers
  const handlePrevWeek = () => {
    setWeekRefDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() - 7);
      return d;
    });
  };

  const handleNextWeek = () => {
    setWeekRefDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + 7);
      return d;
    });
  };

  const handleTodayWeek = () => {
    setWeekRefDate(new Date());
  };

  // Đã bỏ handleSemesterYearChange

  // =============================================================================
  // MONTH CALENDAR COMPUTATION
  // =============================================================================

  const calendarDays = useMemo(() => {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const startDayOfWeek = firstDay.getDay(); // 0 is Sunday, 1 is Monday...
    const startOffset = startDayOfWeek === 0 ? -6 : 1 - startDayOfWeek;
    const startDate = new Date(firstDay);
    startDate.setDate(firstDay.getDate() + startOffset);

    const days = [];
    const current = new Date(startDate);

    for (let i = 0; i < 35; i++) {
      const isCurrentMonth = current.getMonth() === month;
      const isToday = toIsoDateString(current) === toIsoDateString(new Date());
      const weekday = current.getDay();
      days.push({
        date: new Date(current),
        isoDate: toIsoDateString(current),
        dayNumber: current.getDate(),
        isCurrentMonth,
        isToday,
        weekday,
      });
      current.setDate(current.getDate() + 1);
    }
    return days;
  }, [calendarMonthDate]);

  const handlePrevMonth = () => {
    setCalendarMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleTodayMonth = () => {
    setCalendarMonthDate(new Date());
  };

  // =============================================================================
  // MODAL HANDLERS
  // =============================================================================

  const openCreateModal = (initWeekday?: number, initShift?: ShiftItem, initUserId?: string) => {
    if (!isAdminOrDean) return;
    setIsEditing(false);
    setSelectedSchedule(null);
    setConflictError(null);
    setFormValidationErrors([]);

    setIsFormLecturerOpen(false);
    setFormLecturerSearch('');
    setFormLecturerDeptFilter('');
    setIsFormSubjectOpen(false);
    setFormSubjectSearch('');
    setFormSubjectDeptFilter('');

    setFormData({
      userId: initUserId || '',
      shiftId: initShift?.id || '',
      subjectId: '',
      roomId: '',
      co_so: '',
      weekday: initWeekday !== undefined ? initWeekday : '',
      startPeriod: '',
      periodCount: '',
      startTime: initShift?.gio_bat_dau || '',
      endTime: initShift?.gio_ket_thuc || '',
      startDate: '',
      endDate: '',
      isRecurring: true,
      scheduleType: 'chinh_khoa',
      makeupDate: '',
      academicYear: '',
      semester: '',
      latitude: 20.9752,
      longitude: 105.7628,
      radiusMeters: 100,
      la_truc_tuyen: false,
    });
    setIsFormModalOpen(true);
  };

  const openEditModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsEditing(true);
    setSelectedSchedule(item);
    setConflictError(null);
    setFormValidationErrors([]);

    const uId = getScheduleLecturerId(item);
    const shId = getScheduleShift(item, shifts)?.id || (typeof item.ca_id === 'string' ? item.ca_id : item.ca_id?.id);
    const subId = item.mon_hoc?.id || (typeof item.mon_hoc_id === 'object' ? item.mon_hoc_id?.id : item.mon_hoc_id);

    const editIsRecurring = item.lap_lai_hang_tuan ?? true;
    const editWeekday = item.thu_trong_tuan ?? 1;
    const editStartDate = toSafeIsoDateOnly(item.ngay_bat_dau) || toIsoDateString(new Date());
    const rawEditEndDate = toSafeIsoDateOnly(item.ngay_ket_thuc) || editStartDate;
    const editEndDate =
      !editIsRecurring && item.loai_lich !== 'day_bu'
        ? computeSingleOccurrenceIso(editStartDate, editWeekday) || rawEditEndDate
        : rawEditEndDate;

    setFormData({
      userId: uId || user?.id || '',
      shiftId: shId || '',
      subjectId: subId || '',
      roomId: item.phong_hoc || '',
      co_so: item.co_so || '',
      weekday: editWeekday,
      startPeriod: item.tiet_bat_dau || 1,
      periodCount: item.so_tiet || 4,
      startTime: item.gio_bat_dau || '07:00',
      endTime: item.gio_ket_thuc || '11:30',
      startDate: editStartDate,
      endDate: editEndDate,
      isRecurring: editIsRecurring,
      scheduleType: (item.loai_lich || 'chinh_khoa') as ScheduleType,
      makeupDate: toSafeIsoDateOnly(item.ngay_day_bu),
      academicYear: item.nam_hoc || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
      semester: item.hoc_ky || 1,
      latitude: item.vi_do ?? 20.9752,
      longitude: item.kinh_do ?? 105.7628,
      radiusMeters: item.ban_kinh_met ?? 100,
      la_truc_tuyen: item.la_truc_tuyen ?? false,
    });
    setIsFormLecturerOpen(false);
    setFormLecturerSearch('');
    setFormLecturerDeptFilter('');
    setIsFormSubjectOpen(false);
    setFormSubjectSearch('');
    setFormSubjectDeptFilter('');
    setIsDetailModalOpen(false);
    setIsFormModalOpen(true);
  };

  const openDetailModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedSchedule(item);
    setIsDetailModalOpen(true);
  };

  const openExceptionModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedSchedule(item);
    setExceptionData({
      date: toIsoDateString(new Date()),
      status: 'nghi',
      reason: '',
      makeupDate: '',
      substituteLecturerId: '',
      replacementShiftId: '',
    });
    setIsDetailModalOpen(false);
    setIsExceptionModalOpen(true);
  };

  const isSubjectRequired = useMemo(
    () => isSubjectRequiredForScheduleForm(formData.userId, formData.shiftId, lecturers, shifts),
    [formData.userId, formData.shiftId, lecturers, shifts]
  );

  const selectedFormShift = useMemo(
    () => shifts.find((s) => s.id === formData.shiftId) || null,
    [shifts, formData.shiftId]
  );

  const isAdministrativeScheduleForm = useMemo(() => {
    if (selectedFormShift && isAdminShiftName(selectedFormShift.ten_ca)) return true;
    return Boolean(formData.userId) && !isSubjectRequired && !formData.subjectId;
  }, [selectedFormShift, formData.userId, isSubjectRequired, formData.subjectId]);

  const selectedFormLecturer = useMemo(
    () => lecturers.find((l) => l.id === formData.userId) || null,
    [lecturers, formData.userId]
  );

  const selectedLecturerDeptId = useMemo(() => {
    if (!selectedFormLecturer) return '';
    const raw = selectedFormLecturer.don_vi_chinh_id;
    return typeof raw === 'object' ? String((raw as any)?.id || '') : raw ? String(raw) : '';
  }, [selectedFormLecturer]);

  const filteredFormLecturers = useMemo(() => {
    const q = parseSearchQuery(formLecturerSearch);
    const selfId = String(user?.id || '');
    return lecturers.filter((lec) => {
      if (isSuperAdmin(lec) || lec.kich_hoat === false) return false;
      if (!isGlobalTopAdmin && selfId && String(lec.id) === selfId) return false;
      if (formLecturerDeptFilter) {
        const lecDeptId = typeof lec.don_vi_chinh_id === 'object' ? (lec.don_vi_chinh_id as any)?.id : lec.don_vi_chinh_id;
        if (!isDepartmentInTargetTree(lecDeptId, formLecturerDeptFilter)) return false;
      }
      if (q.accented) {
        const entry = buildSearchIndexEntry([lec.ho_ten, lec.ma_can_bo, lec.email, getUserDepartmentName(lec)]);
        if (!matchesSearchEntry(entry, q)) return false;
      }
      return true;
    });
  }, [lecturers, formLecturerDeptFilter, formLecturerSearch, isDepartmentInTargetTree, getUserDepartmentName, isGlobalTopAdmin, user?.id]);

  const filteredFormSubjects = useMemo(() => {
    const q = parseSearchQuery(formSubjectSearch);
    // Tìm Khoa gốc của giảng viên đang chọn để ưu tiên đưa môn cùng Khoa lên đầu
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
      if (sub.kich_hoat === false && sub.id !== formData.subjectId) return false;
      const sDeptId = getSubjectDeptId(sub);
      if (formSubjectDeptFilter && !isDepartmentInTargetTree(sDeptId, formSubjectDeptFilter)) return false;
      if (q.accented) {
        const entry = buildSearchIndexEntry([sub.ma_mon, sub.ten_mon, getSubjectDeptName(sub)]);
        if (!matchesSearchEntry(entry, q)) return false;
      }
      return true;
    });

    return list
      .map((sub) => {
        const sDeptId = getSubjectDeptId(sub);
        const sameDept = Boolean(lecturerFacultyId && isDepartmentInTargetTree(sDeptId, lecturerFacultyId));
        return { sub, sameDept };
      })
      .sort((a, b) => {
        if (a.sameDept !== b.sameDept) return a.sameDept ? -1 : 1;
        return (a.sub.ma_mon || '').localeCompare(b.sub.ma_mon || '', 'vi');
      });
  }, [
    subjects,
    departments,
    selectedLecturerDeptId,
    formData.subjectId,
    formSubjectDeptFilter,
    formSubjectSearch,
    getSubjectDeptId,
    getSubjectDeptName,
    isDepartmentInTargetTree,
  ]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictError(null);
    setFormValidationErrors([]);

    const missingErrors: string[] = [];
    if (!formData.userId) missingErrors.push('Nhân sự / Giảng viên phụ trách');
    if (!formData.shiftId) missingErrors.push('Ca làm việc');
    if (isSubjectRequired && !formData.subjectId) {
      missingErrors.push('Môn học (bắt buộc đối với Giảng viên)');
    }
    if (formData.weekday === '' || formData.weekday === null || formData.weekday === undefined) {
      missingErrors.push('Thứ trong tuần');
    }
    if (!formData.roomId.trim()) missingErrors.push('Phòng học / Địa điểm');
    if (!formData.startTime) missingErrors.push('Giờ bắt đầu');
    if (!formData.endTime) missingErrors.push('Giờ kết thúc');
    if (formData.startTime && formData.endTime && formData.startTime >= formData.endTime) {
      missingErrors.push('Giờ bắt đầu phải trước giờ kết thúc');
    }
    if (!isAdministrativeScheduleForm) {
      if (formData.startPeriod === '' || !Number.isInteger(Number(formData.startPeriod)) || Number(formData.startPeriod) < 1) {
        missingErrors.push('Tiết bắt đầu (số nguyên từ 1 trở lên)');
      }
      if (formData.periodCount === '' || !Number.isInteger(Number(formData.periodCount)) || Number(formData.periodCount) < 1) {
        missingErrors.push('Số tiết (số nguyên từ 1 trở lên)');
      }
      if (!String(formData.academicYear || '').trim()) missingErrors.push('Năm học');
      if (formData.semester === '' || ![1, 2, 3].includes(Number(formData.semester))) {
        missingErrors.push('Học kỳ');
      }
    }
    if (formData.scheduleType === 'day_bu' && !formData.makeupDate) {
      missingErrors.push('Ngày dạy bù');
    }
    if (!formData.startDate) missingErrors.push('Hiệu lực từ ngày');
    if (!formData.endDate) missingErrors.push('Đến hết ngày');
    if (formData.startDate && formData.endDate && formData.startDate > formData.endDate) {
      missingErrors.push('Ngày bắt đầu không được lớn hơn ngày kết thúc');
    }

    if (missingErrors.length > 0) {
      setFormValidationErrors(missingErrors);
      toast.error(`Chưa điền đầy đủ thông tin bắt buộc: ${missingErrors[0]}`);
      return;
    }

    setFormSubmitting(true);
    try {
      const refYear = formData.startDate ? Number(formData.startDate.slice(0, 4)) : new Date().getFullYear();
      const fallbackAcademicYear = `${refYear}-${refYear + 1}`;
      const payload: any = {
        nguoi_dung_id: formData.userId,
        ca_id: formData.shiftId || undefined,
        mon_hoc_id: formData.subjectId || (isEditing ? null : undefined),
        phong_hoc: formData.roomId.trim(),
        co_so: formData.co_so.trim(),
        thu_trong_tuan: Number(formData.weekday),
        tiet_bat_dau: isAdministrativeScheduleForm ? (Number(formData.startPeriod) || 1) : Number(formData.startPeriod),
        so_tiet: isAdministrativeScheduleForm ? (Number(formData.periodCount) || 1) : Number(formData.periodCount),
        gio_bat_dau: formData.startTime,
        gio_ket_thuc: formData.endTime,
        ngay_bat_dau: formData.startDate,
        ngay_ket_thuc: formData.endDate,
        lap_lai_hang_tuan: formData.isRecurring,
        loai_lich: formData.scheduleType,
        ngay_day_bu: formData.makeupDate || undefined,
        nam_hoc: String(formData.academicYear || '').trim() || fallbackAcademicYear,
        hoc_ky: isAdministrativeScheduleForm ? (Number(formData.semester) || 1) : Number(formData.semester),
        vi_do: Number(formData.latitude),
        kinh_do: Number(formData.longitude),
        ban_kinh_met: Number(formData.radiusMeters),
        la_truc_tuyen: Boolean(formData.la_truc_tuyen),
      };

      if (isEditing && selectedSchedule) {
        await scheduleApi.updateSchedule(selectedSchedule.id, payload);
        toast.success('Cập nhật lịch phân công thành công');
      } else {
        await scheduleApi.createSchedule(payload);
        toast.success('Tạo mới lịch phân công thành công');
      }

      setIsFormModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Lưu lịch thất bại';
      const code = err.response?.data?.errorCode;
      if (
        err.response?.status === 409 ||
        code === 'SCHEDULE_LECTURER_CONFLICT' ||
        code === 'SCHEDULE_ROOM_CONFLICT' ||
        code === 'SCHEDULE_HOLIDAY_CONFLICT' ||
        code === 'SCHEDULE_002'
      ) {
        setConflictError(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteSchedule = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Bạn có chắc chắn muốn xóa lịch phân công này?')) return;

    try {
      await scheduleApi.deleteSchedule(id);
      toast.success('Đã xóa lịch phân công');
      if (selectedSchedule?.id === id) {
        setIsDetailModalOpen(false);
      }
      loadSchedules();
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Xóa lịch thất bại');
    }
  };

  const handleExceptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule) return;

    const statusLower = String(exceptionData.status).toLowerCase();
    if (
      statusLower === 'doi_ca' &&
      !exceptionData.substituteLecturerId &&
      !exceptionData.replacementShiftId &&
      !exceptionData.makeupDate
    ) {
      toast.error('Vui lòng chọn ít nhất Giảng viên dạy thay, Ca thay thế hoặc Ngày đổi ca.');
      return;
    }

    setExceptionSubmitting(true);
    try {
      await scheduleApi.addException(selectedSchedule.id, {
        ngay: exceptionData.date,
        trang_thai: exceptionData.status,
        ly_do:
          exceptionData.reason ||
          (statusLower === 'doi_ca'
            ? 'Đổi ca / phân công giảng viên dạy thay'
            : 'Báo nghỉ / bù từ giao diện lịch trình'),
        ngay_day_bu:
          statusLower === 'day_bu' || (statusLower === 'doi_ca' && exceptionData.makeupDate)
            ? exceptionData.makeupDate
            : undefined,
        giang_vien_day_thay_id:
          statusLower === 'doi_ca' && exceptionData.substituteLecturerId
            ? exceptionData.substituteLecturerId
            : null,
        ca_thay_the_id:
          statusLower === 'doi_ca' && exceptionData.replacementShiftId
            ? exceptionData.replacementShiftId
            : null,
      });

      toast.success('Ghi nhận ngoại lệ buổi học thành công');
      setIsExceptionModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Ghi nhận ngoại lệ thất bại');
    } finally {
      setExceptionSubmitting(false);
    }
  };

  // =============================================================================
  // XUẤT THỜI KHÓA BIỂU RA FILE EXCEL (.XLSX)
  // =============================================================================
  const handleExportScheduleExcel = () => {
    if (!filteredSchedules.length) {
      toast.error('Không có dữ liệu thời khóa biểu để xuất file');
      return;
    }
    try {
      // 1. Sheet 1: Danh Sách Chi Tiết Phân Công
      const detailRows = filteredSchedules.map((item, idx) => {
        const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
        const lec = getScheduleLecturer(item, lecturers);
        const shiftObj = getScheduleShift(item, shifts);
        const shiftName = shiftObj?.ten_ca || 'Ca học';
        const wObj = WEEKDAYS.find((w) => w.value === item.thu_trong_tuan);

        return {
          'STT': idx + 1,
          'Thứ Trong Tuần': sanitizeExcelCell(wObj?.label || `Thứ ${item.thu_trong_tuan}`),
          'Ca Giảng Dạy': sanitizeExcelCell(shiftName),
          'Khung Giờ': sanitizeExcelCell(`${item.gio_bat_dau || ''} - ${item.gio_ket_thuc || ''}`),
          'Tiết Học': sanitizeExcelCell(`Tiết ${item.tiet_bat_dau || 1} - ${(item.tiet_bat_dau || 1) + (item.so_tiet || 4) - 1}`),
          'Môn Học': sanitizeExcelCell(subInfo?.name || 'Hành chính / Sinh hoạt'),
          'Mã Môn': sanitizeExcelCell(subInfo?.code || '--'),
          'Số Tín Chỉ': subInfo?.credits || 0,
          'Giảng Viên / Cán Bộ': sanitizeExcelCell(lec?.ho_ten || 'Chưa phân công'),
          'Mã Cán Bộ': sanitizeExcelCell(lec?.ma_can_bo || '--'),
          'Email': sanitizeExcelCell(lec?.email || '--'),
          'Khoa / Phòng Ban': sanitizeExcelCell(getUserDepartmentName(lec)),
          'Phòng Học': sanitizeExcelCell(item.phong_hoc || '--'),
          'Ngày Bắt Đầu': sanitizeExcelCell(formatDateFull(item.ngay_bat_dau)),
          'Ngày Kết Thúc': sanitizeExcelCell(formatDateFull(item.ngay_ket_thuc)),
          'Loại Lịch': item.loai_lich === 'day_bu' ? 'Dạy bù' : 'Chính khóa',
          'Ngày Bù (nếu có)': sanitizeExcelCell(item.ngay_day_bu ? formatDateFull(item.ngay_day_bu) : ''),
        };
      });

      const wsDetail = XLSX.utils.json_to_sheet(detailRows);
      wsDetail['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 22 },
        { wch: 16 },
        { wch: 14 },
        { wch: 28 },
        { wch: 12 },
        { wch: 10 },
        { wch: 24 },
        { wch: 14 },
        { wch: 28 },
        { wch: 24 },
        { wch: 24 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 16 },
      ];

      // 2. Sheet 2: Ma Trận Thời Khóa Biểu Tuần Hiện Tại
      const matrixHeaders = ['Ca Giảng Dạy', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
      const matrixRows: any[][] = [];
      matrixRows.push(matrixHeaders);

      sortedShifts.forEach((sh) => {
        const row = [sanitizeExcelCell(sh.ten_ca)];
        weekDaysList.forEach((day) => {
          const cellSchedules = filteredSchedules.filter((item) => {
            const { active } = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
            if (!active) return false;
            return matchScheduleToShift(item, sh);
          });

          if (cellSchedules.length === 0) {
            row.push('-');
          } else {
            const desc = cellSchedules.map((item) => {
              const sub = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
              const lec = getScheduleLecturer(item, lecturers);
              return `${sub?.name || getNoSubjectWorkLabel(item, shifts, lecturers)} (${lec?.ho_ten || 'GV'}) [${item.phong_hoc || 'Phòng'}]`;
            }).join('\n---\n');
            row.push(sanitizeExcelCell(desc));
          }
        });
        matrixRows.push(row);
      });

      const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
      wsMatrix['!cols'] = [
        { wch: 22 },
        { wch: 30 },
        { wch: 30 },
        { wch: 30 },
        { wch: 30 },
        { wch: 30 },
        { wch: 30 },
        { wch: 30 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsDetail, 'Chi Tiết Phân Công');
      XLSX.utils.book_append_sheet(wb, wsMatrix, 'Ma Trận TKB Tuần');

      XLSX.writeFile(wb, `Thoi_Khoa_Bieu_${toIsoDateString(new Date())}.xlsx`);
      toast.success('Đã xuất Thời khóa biểu (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất Thời khóa biểu:', err);
      toast.error('Lỗi khi đóng gói tệp Excel.');
    }
  };

  const paginatedSchedules = useMemo(() => {
    const start = (tablePage - 1) * tablePageSize;
    return filteredSchedules.slice(start, start + tablePageSize);
  }, [filteredSchedules, tablePage, tablePageSize]);

  const totalPages = Math.ceil(filteredSchedules.length / tablePageSize) || 1;

  // =============================================================================
  // MAIN RETURN JSX
  // =============================================================================

  return (
    <div className="space-y-4 font-sans pb-12 select-none">
      {/* =========================================================================
          PAGE HEADER + ACTIONS
         ========================================================================= */}
      <PageHeader
        title="Lịch Giảng Dạy & Thời Khóa Biểu"
        subtitle="Thời khóa biểu học kỳ, phân bổ phòng học và giảng viên phụ trách."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportScheduleExcel}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất Thời Khóa Biểu ra file Excel (.xlsx)"
            >
              Xuất Excel
            </Button>

            {canCreateAnySchedule && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => openCreateModal()}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Thêm lịch
              </Button>
            )}
          </div>
        }
      />

      {/* =========================================================================
          KPI SUMMARY CARDS
         ========================================================================= */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng lịch giảng dạy',
            value: scheduleStats.total,
            unit: 'lịch',
            subtext: hasActiveFilters ? 'Theo bộ lọc hiện tại' : 'Toàn học kỳ',
            tone: 'neutral',
          },
          {
            label: 'Lịch chính khóa',
            value: scheduleStats.regularCount,
            badge: `${scheduleStats.regularRate}%`,
            progress: scheduleStats.regularRate,
            tone: 'brand',
          },
          {
            label: 'Lịch dạy bù',
            value: scheduleStats.makeupCount,
            unit: 'buổi',
            subtext: 'Bù lịch nghỉ / đổi ca',
            tone: 'warning',
          },
          {
            label: 'Giảng viên phụ trách',
            value: scheduleStats.lecturerCount,
            unit: 'GV',
            subtext: 'Đang có lịch phân công',
            tone: 'success',
          },
        ]}
      />

      {/* =========================================================================
          UNIFIED SCHEDULE WORKSPACE CARD (TABS + FILTERS + WEEK/DAY NAV + VIEW)
         ========================================================================= */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Hàng 1: Chế độ xem + Phạm vi cá nhân + Điều hướng tuần + Độ rộng */}
        <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {canShowMyScheduleToggle && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
                <button
                  type="button"
                  onClick={() => {
                    setIsMyScheduleOnly(false);
                    setTablePage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    !isMyScheduleOnly
                      ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{hasRole(user, ['admin', 'bgh', 'dao_tao', 'tccb', 'ke_toan']) ? 'Toàn trường' : 'Đơn vị'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMyScheduleOnly(true);
                    setTablePage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    isMyScheduleOnly
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Lịch của tôi</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>TKB tuần</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('lecturer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'lecturer'
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Theo giảng viên</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Dạng bảng</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Lịch tháng</span>
            </button>
            </div>
          </div>

          {(viewMode === 'matrix' || viewMode === 'lecturer') && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevWeek}
                  title="Tuần trước"
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="h-8 flex items-center gap-1.5 px-3 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    Tuần: {formatDayMonth(weekDaysList[0].date)}/{weekDaysList[0].date.getFullYear()} - {formatDayMonth(weekDaysList[6].date)}/{weekDaysList[6].date.getFullYear()}
                  </span>
                  <label title="Chọn ngày để chuyển tuần" className="cursor-pointer ml-0.5 flex items-center text-brand-600 dark:text-brand-400 hover:text-brand-700">
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <input
                      type="date"
                      value={toIsoDateString(weekRefDate)}
                      onChange={(e) => {
                        if (e.target.value) {
                          setWeekRefDate(new Date(e.target.value));
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleNextWeek}
                  title="Tuần sau"
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleTodayWeek}
                  className="h-8 px-2.5 rounded-full text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors cursor-pointer"
                >
                  Tuần này
                </button>
              </div>

              {viewMode === 'matrix' && (
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-full border border-slate-200/70 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => setWidthMode('fit')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      widthMode === 'fit'
                        ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">Vừa màn hình</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWidthMode('scroll');
                      if (selectedDayFilter !== 'all') {
                        setSelectedDayFilter('all');
                      }
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      widthMode === 'scroll'
                        ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">Cuộn rộng</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Hàng 2: Thanh lọc Ca, Khoa, Giảng viên, Từ khóa */}
        <div className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Filter Icon & Label */}
          <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 pl-1 shrink-0">
            <Filter className="w-3.5 h-3.5 text-blue-600" />
            <span className="text-xs font-bold">Lọc theo:</span>
          </div>

          {/* Filter 1: LỌC THEO CA (Custom Dropdown) */}
          <div className="relative">
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 text-xs">
              <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setIsShiftFilterOpen((prev) => !prev);
                  setIsLecturerFilterOpen(false);
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <span>
                  {selectedShiftFilter === 'all'
                    ? 'Tất cả các ca'
                    : (() => {
                        const sel = sortedShifts.find((s) => s.id === selectedShiftFilter);
                        return sel ? `${sel.ten_ca} (${sel.gio_bat_dau} - ${sel.gio_ket_thuc})` : 'Ca đã chọn';
                      })()}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {selectedShiftFilter !== 'all' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedShiftFilter('all');
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                  title="Bỏ chọn ca"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Shift Dropdown Popup */}
            {isShiftFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsShiftFilterOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1 w-64 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-40 p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedShiftFilter('all');
                      setIsShiftFilterOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                      selectedShiftFilter === 'all'
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>Tất cả các ca ({sortedShifts.length} ca)</span>
                    {selectedShiftFilter === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                  </button>

                  {sortedShifts.map((s) => {
                    const isSelected = selectedShiftFilter === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedShiftFilter(s.id || 'all');
                          setIsShiftFilterOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                          isSelected
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{s.ten_ca}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {s.gio_bat_dau} - {s.gio_ket_thuc}
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Filter 2: LỌC THEO KHOA / BỘ MÔN (DepartmentSelect Phân Cấp) */}
          {!isMyScheduleOnly && (
          <div className="min-w-[200px] max-w-[260px]">
            <DepartmentSelect
              departments={departments}
              value={selectedDepartmentFilter === 'all' ? '' : selectedDepartmentFilter}
              onChange={(val) => {
                setSelectedDepartmentFilter(val || 'all');
                setSelectedLecturerFilter('all');
                setSelectedSubjectFilter('all');
              }}
              allowAll={true}
              allLabel="Tất cả khoa / ban"
              placeholder="Chọn đơn vị trực thuộc"
              size="sm"
            />
          </div>
          )}

          {/* Filter 3: LỌC THEO GIẢNG VIÊN (Searchable Combobox) */}
          {!isMyScheduleOnly && (
          <div className="relative">
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 text-xs">
              <User className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setIsLecturerFilterOpen((prev) => !prev);
                  setIsShiftFilterOpen(false);
                  setLecturerSearchQuery('');
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <span>
                  {selectedLecturerFilter === 'all'
                    ? 'Tất cả giảng viên'
                    : (() => {
                        const sel = lecturers.find((l) => l.id === selectedLecturerFilter);
                        return sel ? `${sel.ho_ten} (${sel.ma_can_bo || 'GV'})` : 'Giảng viên đã chọn';
                      })()}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {selectedLecturerFilter !== 'all' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedLecturerFilter('all');
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                  title="Bỏ chọn giảng viên"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Dropdown Popup */}
            {isLecturerFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsLecturerFilterOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1 w-72 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-40 p-2 space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      value={lecturerSearchQuery}
                      onChange={(e) => setLecturerSearchQuery(e.target.value)}
                      placeholder="Tìm theo tên hoặc mã GV..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLecturerFilter('all');
                        setIsLecturerFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                        selectedLecturerFilter === 'all'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span>Tất cả giảng viên</span>
                      {selectedLecturerFilter === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    {filteredLecturerOptions
                      .filter((lec) => {
                        if (!lecturerSearchQuery.trim()) return true;
                        const q = lecturerSearchQuery.toLowerCase();
                        const name = (lec.ho_ten || '').toLowerCase();
                        const code = (lec.ma_can_bo || '').toLowerCase();
                        return name.includes(q) || code.includes(q);
                      })
                      .map((lec) => {
                        const isSelected = selectedLecturerFilter === lec.id;
                        return (
                          <button
                            key={lec.id}
                            type="button"
                            onClick={() => {
                              setSelectedLecturerFilter(lec.id);
                              setIsLecturerFilterOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                              isSelected
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="truncate pr-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {lec.ho_ten}
                              </span>
                              {lec.ma_can_bo && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
                                  {lec.ma_can_bo}
                                </span>
                              )}
                              <div className="text-[10px] text-slate-400 truncate">
                                {getUserDepartmentName(lec)}
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </>
            )}
          </div>
          )}

          {/* Filter 3.5: LỌC THEO MÔN HỌC (Searchable Combobox) */}
          <div className="relative">
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 text-xs">
              <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setIsSubjectFilterOpen((prev) => !prev);
                  setIsLecturerFilterOpen(false);
                  setIsShiftFilterOpen(false);
                  setSubjectFilterSearch('');
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none max-w-[200px]"
              >
                <span className="truncate">
                  {selectedSubjectFilter === 'all'
                    ? 'Tất cả môn học'
                    : (() => {
                        const sel = subjects.find((s) => s.id === selectedSubjectFilter);
                        return sel ? `${sel.ma_mon ? `[${sel.ma_mon}] ` : ''}${sel.ten_mon}` : 'Môn học đã chọn';
                      })()}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {selectedSubjectFilter !== 'all' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSubjectFilter('all');
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                  title="Bỏ chọn môn học"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {isSubjectFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsSubjectFilterOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1 w-80 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-40 p-2 space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      value={subjectFilterSearch}
                      onChange={(e) => setSubjectFilterSearch(e.target.value)}
                      placeholder="Tìm mã môn, tên môn hoặc khoa..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-0.5 custom-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubjectFilter('all');
                        setIsSubjectFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                        selectedSubjectFilter === 'all'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span>Tất cả môn học</span>
                      {selectedSubjectFilter === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    {filteredOuterSubjectOptions.length === 0 ? (
                      <div className="px-2.5 py-3 text-center text-[11px] text-slate-400">
                        Không tìm thấy môn học phù hợp.
                      </div>
                    ) : (
                      filteredOuterSubjectOptions.map((sub) => {
                        const isSelected = selectedSubjectFilter === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setSelectedSubjectFilter(sub.id);
                              setIsSubjectFilterOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                              isSelected
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="truncate pr-2">
                              <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {sub.ma_mon && (
                                  <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400">
                                    {sub.ma_mon}
                                  </span>
                                )}
                                {sub.ten_mon}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {getSubjectDeptName(sub)} • {sub.so_tin_chi || 3} TC
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Filter 4: TÌM KIẾM TỪ KHÓA (Môn học, Giảng viên, Phòng) */}
          <SearchInput
            value={searchKeyword}
            onChange={(next) => {
              setSearchKeyword(next);
              setTablePage(1);
            }}
            debounceMs={180}
            placeholder="Tìm môn học, phòng, cán bộ..."
            className="relative min-w-[200px] flex-1 max-w-xs"
          />

          {/* Reset Filter Button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              title="Đặt lại bộ lọc"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Xóa lọc</span>
            </button>
          )}
        </div>

        {/* Counter Badge */}
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 pr-1">
          Hiển thị <strong className="text-brand-600 dark:text-brand-400">{filteredSchedules.length}</strong> / {displayBaseSchedules.length} phân công
        </div>
      </div>

      {/* Hàng 3 (nếu cần): Xem nhanh theo ngày */}
      {(viewMode === 'matrix' || viewMode === 'lecturer') && (
        <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 mr-1">
            Xem ngày:
          </span>

          <button
            type="button"
            onClick={() => setSelectedDayFilter('all')}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer ${
              selectedDayFilter === 'all'
                ? 'bg-brand-600 text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
            }`}
          >
            Tất cả (7 ngày)
          </button>

          {weekDaysList.map((day) => {
            const isSelected = selectedDayFilter === day.weekday;
            return (
              <button
                key={day.isoDate}
                type="button"
                onClick={() => setSelectedDayFilter(day.weekday)}
                className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium transition-all shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-brand-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                <span>{day.shortLabel}</span>
                <span className="opacity-80">({day.dayNumber}/{day.monthNumber})</span>
                {day.isToday && (
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-brand-600'} animate-pulse`} />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* =========================================================================
          MAIN CONTENT AREA ACCORDING TO VIEW MODE
         ========================================================================= */}
      {viewMode === 'matrix' && (
        <LichTrinhMatrixView
          loading={loading}
          displayedDays={displayedDays}
          displayedShifts={displayedShifts}
          filteredSchedules={filteredSchedules}
          subjects={subjects}
          shifts={shifts}
          lecturers={lecturers}
          holidayDatesSet={holidayDatesSet}
          widthMode={widthMode}
          matrixScrollRef={matrixScrollRef}
          canCreateAnySchedule={canCreateAnySchedule}
          canModifyScheduleItem={canModifyScheduleItem}
          getUserDepartmentName={getUserDepartmentName}
          onResetFilters={handleResetFilters}
          onOpenCreate={openCreateModal}
          onOpenDetail={openDetailModal}
          onOpenEdit={openEditModal}
          onOpenException={openExceptionModal}
          onDelete={handleDeleteSchedule}
        />
      )}
      {viewMode === 'lecturer' && (
        <LichTrinhLecturerView
          loading={loading}
          isMyScheduleOnly={isMyScheduleOnly}
          currentUser={user}
          lecturers={lecturers}
          filteredLecturerOptions={filteredLecturerOptions}
          selectedLecturerFilter={selectedLecturerFilter}
          filteredSchedules={filteredSchedules}
          weekDaysList={weekDaysList}
          subjects={subjects}
          shifts={shifts}
          holidayDatesSet={holidayDatesSet}
          canCreateAnySchedule={canCreateAnySchedule}
          isGlobalTopAdmin={isGlobalTopAdmin}
          canModifyScheduleItem={canModifyScheduleItem}
          getUserDepartmentName={getUserDepartmentName}
          onResetFilters={handleResetFilters}
          onOpenCreate={openCreateModal}
          onOpenDetail={openDetailModal}
          onOpenEdit={openEditModal}
          onOpenException={openExceptionModal}
          onDelete={handleDeleteSchedule}
        />
      )}
      {viewMode === 'table' && (
        <LichTrinhTableView
          loading={loading}
          paginatedSchedules={paginatedSchedules}
          totalItems={filteredSchedules.length}
          tablePage={tablePage}
          totalPages={totalPages}
          tablePageSize={tablePageSize}
          subjects={subjects}
          shifts={shifts}
          lecturers={lecturers}
          canModifyScheduleItem={canModifyScheduleItem}
          getUserDepartmentName={getUserDepartmentName}
          onPageChange={setTablePage}
          onPageSizeChange={(newSize) => {
            setTablePageSize(newSize);
            setTablePage(1);
          }}
          onOpenDetail={openDetailModal}
          onOpenEdit={openEditModal}
          onOpenException={openExceptionModal}
          onDelete={handleDeleteSchedule}
        />
      )}
      {viewMode === 'calendar' && (
        <LichTrinhCalendarView
          calendarMonthDate={calendarMonthDate}
          calendarDays={calendarDays}
          filteredSchedules={filteredSchedules}
          subjects={subjects}
          shifts={shifts}
          lecturers={lecturers}
          holidayDatesSet={holidayDatesSet}
          canCreateAnySchedule={canCreateAnySchedule}
          onPrevMonth={handlePrevMonth}
          onTodayMonth={handleTodayMonth}
          onNextMonth={handleNextMonth}
          onOpenCreate={openCreateModal}
          onOpenDetail={openDetailModal}
        />
      )}
      </div>

      <ModalFormLichTrinh
        isOpen={isFormModalOpen}
        isEditing={isEditing}
        formData={formData}
        setFormData={setFormData}
        formValidationErrors={formValidationErrors}
        conflictError={conflictError}
        formSubmitting={formSubmitting}
        isLocatingGps={isLocatingGps}
        onLocateGps={handleUseCurrentCoordinatesForSchedule}
        isFormLecturerOpen={isFormLecturerOpen}
        setIsFormLecturerOpen={setIsFormLecturerOpen}
        formLecturerSearch={formLecturerSearch}
        setFormLecturerSearch={setFormLecturerSearch}
        formLecturerDeptFilter={formLecturerDeptFilter}
        setFormLecturerDeptFilter={setFormLecturerDeptFilter}
        isFormSubjectOpen={isFormSubjectOpen}
        setIsFormSubjectOpen={setIsFormSubjectOpen}
        formSubjectSearch={formSubjectSearch}
        setFormSubjectSearch={setFormSubjectSearch}
        formSubjectDeptFilter={formSubjectDeptFilter}
        setFormSubjectDeptFilter={setFormSubjectDeptFilter}
        lecturers={lecturers}
        filteredFormLecturers={filteredFormLecturers}
        shifts={shifts}
        sortedShifts={sortedShifts}
        subjects={subjects}
        filteredFormSubjects={filteredFormSubjects}
        hierarchicalDeptOptions={hierarchicalDeptOptions}
        selectedLecturerDeptId={selectedLecturerDeptId}
        isSubjectRequired={isSubjectRequired}
        isAdministrativeScheduleForm={isAdministrativeScheduleForm}
        getUserDepartmentName={getUserDepartmentName}
        getSubjectDeptName={getSubjectDeptName}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleFormSubmit}
      />

      <ModalChiTietLichTrinh
        isOpen={Boolean(isDetailModalOpen && selectedSchedule)}
        schedule={selectedSchedule}
        subjects={subjects}
        shifts={shifts}
        lecturers={lecturers}
        getUserDepartmentName={getUserDepartmentName}
        canModifyScheduleItem={canModifyScheduleItem}
        onClose={() => setIsDetailModalOpen(false)}
        onDelete={handleDeleteSchedule}
        onOpenException={openExceptionModal}
        onOpenEdit={openEditModal}
      />

      <ModalNgoaiLeLichTrinh
        isOpen={Boolean(isExceptionModalOpen && selectedSchedule)}
        exceptionData={exceptionData}
        submitting={exceptionSubmitting}
        lecturers={lecturers}
        shifts={shifts}
        currentLecturerId={
          selectedSchedule
            ? typeof selectedSchedule.nguoi_dung_id === 'object'
              ? selectedSchedule.nguoi_dung_id?.id || ''
              : String(selectedSchedule.nguoi_dung_id || '')
            : ''
        }
        onChange={(next) => setExceptionData(next as any)}
        onClose={() => setIsExceptionModalOpen(false)}
        onSubmit={handleExceptionSubmit}
      />
    </div>
  );
};

export default Schedules;
