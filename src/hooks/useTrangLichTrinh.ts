import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { scheduleApi } from '@/services/lichTrinh.api';
import { HolidayItem } from '@/services/ngayNghiLe.api';
import { extractArray } from '@/services/ketNoiApi';
import { useAuthStore } from '@/stores/useXacThucStore';
import { hasRole, isSuperAdmin, canManageSubjects } from '@/utils/phanQuyen';
import { parseSearchQuery } from '@/utils/timKiem';
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';
import { ScheduleItem, ShiftItem, SubjectItem, UserProfile, DepartmentItem } from '@/types/index';
import {
  ViewMode,
  getMondayOfWeek,
  isUserOwnSchedule,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinh.helpers';
import {
  buildHolidayDatesSet,
  resolveUserDeptName,
  resolveSubjectDeptName,
  sortShiftsByPeriod,
  buildHierarchicalDeptOptions,
  computeWeekDaysList,
  filterSchedulesList,
  buildScheduleSearchIndexMap,
  filterOuterLecturersList,
  filterOuterSubjectsList,
  computeScheduleStatsSummary,
  fetchScheduleMetadata,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinhXuLy.helpers';
import { exportScheduleToExcel } from '@/pages/nhanSu/components/lichTrinh/xuatLichTrinhExcel';
import { useBieuMauLichTrinh } from './useBieuMauLichTrinh';

export function useTrangLichTrinh() {
  const { user } = useAuthStore();
  const isAdminOrDean = useMemo(() => canManageSubjects(user), [user]);
  const isGlobalTopAdmin = useMemo(() => hasRole(user, ['admin', 'bgh']), [user]);
  const canShowMyScheduleToggle = useMemo(
    () =>
      Boolean(user?.id) &&
      !isSuperAdmin(user) &&
      hasRole(user, ['truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']),
    [user, isAdminOrDean]
  );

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

  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>('all');
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState<string>('all');
  const [selectedLecturerFilter, setSelectedLecturerFilter] = useState<string>('all');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [widthMode, setWidthMode] = useState<'fit' | 'scroll'>('fit');
  const matrixScrollRef = useRef<HTMLDivElement | null>(null);
  const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return new Date().getDay();
    }
    return 'all';
  });

  const [isShiftFilterOpen, setIsShiftFilterOpen] = useState<boolean>(false);
  const [isLecturerFilterOpen, setIsLecturerFilterOpen] = useState<boolean>(false);
  const [lecturerSearchQuery, setLecturerSearchQuery] = useState<string>('');
  const [isSubjectFilterOpen, setIsSubjectFilterOpen] = useState<boolean>(false);
  const [subjectFilterSearch, setSubjectFilterSearch] = useState<string>('');

  const [weekRefDate, setWeekRefDate] = useState<Date>(() => new Date());
  const [tablePage, setTablePage] = useState<number>(1);
  const [tablePageSize, setTablePageSize] = useState<number>(10);

  const initialScheduleSnap = getPageCache<ScheduleItem[]>('lich-trinh:items');
  const initialScheduleMetaSnap = getPageCache<{
    shifts: ShiftItem[];
    subjects: SubjectItem[];
    lecturers: UserProfile[];
    departments: DepartmentItem[];
    holidays: HolidayItem[];
  }>('lich-trinh:meta');

  const [schedules, setSchedules] = useState<ScheduleItem[]>(() => initialScheduleSnap ?? []);
  const [shifts, setShifts] = useState<ShiftItem[]>(() => initialScheduleMetaSnap?.shifts ?? []);
  const [subjects, setSubjects] = useState<SubjectItem[]>(() => initialScheduleMetaSnap?.subjects ?? []);
  const [lecturers, setLecturers] = useState<UserProfile[]>(() => initialScheduleMetaSnap?.lecturers ?? []);
  const [departments, setDepartments] = useState<DepartmentItem[]>(() => initialScheduleMetaSnap?.departments ?? []);
  const [holidays, setHolidays] = useState<HolidayItem[]>(() => initialScheduleMetaSnap?.holidays ?? []);
  const [loading, setLoading] = useState<boolean>(() => !initialScheduleSnap);

  const loadSchedules = useCallback(async () => {
    const cached = getPageCache<ScheduleItem[]>('lich-trinh:items');
    if (!cached) {
      setLoading(true);
    }
    try {
      const res = await scheduleApi.getSchedules({ gioi_han: 1000 });
      const nextSchedules = extractArray<ScheduleItem>(res);
      setSchedules(nextSchedules);
      setPageCache('lich-trinh:items', nextSchedules);
    } catch (err: any) {
      console.error('Error fetching schedules:', err);
      if (!cached) {
        toast.error('Không thể tải danh sách thời khóa biểu');
        setSchedules([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMeta = useCallback(async () => {
    try {
      const canFetchUsers = hasRole(user, [
        'admin',
        'bgh',
        'tccb',
        'dao_tao',
        'truong_khoa',
        'pho_khoa',
        'truong_bo_mon',
        'pho_bo_mon',
      ]);
      const meta = await fetchScheduleMetadata(canFetchUsers);
      if (meta.shifts.length > 0) setShifts(meta.shifts);
      if (meta.subjects.length > 0) setSubjects(meta.subjects);
      if (meta.lecturers.length > 0) setLecturers(meta.lecturers);
      if (meta.departments.length > 0) setDepartments(meta.departments);
      if (meta.holidays.length > 0) setHolidays(meta.holidays);
      setPageCache('lich-trinh:meta', meta);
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

  const departmentMap = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => {
      if (d.id) map.set(d.id, d.ten_phong_ban);
    });
    return map;
  }, [departments]);

  const holidayDatesSet = useMemo(() => buildHolidayDatesSet(holidays), [holidays]);

  const getUserDepartmentName = useCallback(
    (u?: any): string => resolveUserDeptName(u, departmentMap),
    [departmentMap]
  );

  const sortedShifts = useMemo(() => sortShiftsByPeriod(shifts), [shifts]);

  const displayedShifts = useMemo(() => {
    if (!selectedShiftFilter || selectedShiftFilter === 'all') return sortedShifts;
    return sortedShifts.filter((s) => s.id === selectedShiftFilter);
  }, [sortedShifts, selectedShiftFilter]);

  const filteredLecturerOptions = useMemo(
    () =>
      filterOuterLecturersList({
        lecturers,
        selectedDepartmentFilter,
        departments,
        getUserDepartmentName,
      }),
    [lecturers, selectedDepartmentFilter, departments, getUserDepartmentName]
  );

  const hierarchicalDeptOptions = useMemo(
    () => buildHierarchicalDeptOptions(departments),
    [departments]
  );

  const getSubjectDeptName = useCallback(
    (sub?: SubjectItem | null): string => resolveSubjectDeptName(sub, departmentMap),
    [departmentMap]
  );

  useEffect(() => {
    if (selectedDepartmentFilter !== 'all' && selectedLecturerFilter !== 'all') {
      const exists = filteredLecturerOptions.some((l) => l.id === selectedLecturerFilter);
      if (!exists) setSelectedLecturerFilter('all');
    }
  }, [selectedDepartmentFilter, selectedLecturerFilter, filteredLecturerOptions]);

  const filteredOuterSubjectOptions = useMemo(
    () =>
      filterOuterSubjectsList({
        subjects,
        selectedDepartmentFilter,
        subjectFilterSearch,
        departments,
        getSubjectDeptName,
      }),
    [subjects, selectedDepartmentFilter, subjectFilterSearch, getSubjectDeptName, departments]
  );

  const displayBaseSchedules = useMemo<ScheduleItem[]>(() => {
    if (!isMyScheduleOnly || !user?.id) return schedules;
    return schedules.filter((item) => isUserOwnSchedule(item, String(user.id)));
  }, [schedules, isMyScheduleOnly, user]);

  const scheduleSearchIndex = useMemo(
    () => buildScheduleSearchIndexMap(displayBaseSchedules, subjects, lecturers),
    [displayBaseSchedules, subjects, lecturers]
  );

  const parsedSearchQuery = useMemo(() => parseSearchQuery(searchKeyword), [searchKeyword]);

  const filteredSchedules = useMemo(
    () =>
      filterSchedulesList({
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
      }),
    [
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
    ]
  );

  const scheduleStats = useMemo(
    () => computeScheduleStatsSummary(filteredSchedules),
    [filteredSchedules]
  );

  const hasActiveFilters = Boolean(
    (selectedShiftFilter && selectedShiftFilter !== 'all') ||
      (!isMyScheduleOnly && selectedDepartmentFilter && selectedDepartmentFilter !== 'all') ||
      (!isMyScheduleOnly && selectedLecturerFilter && selectedLecturerFilter !== 'all') ||
      (selectedSubjectFilter && selectedSubjectFilter !== 'all') ||
      searchKeyword.trim()
  );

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

  const monday = useMemo(() => getMondayOfWeek(weekRefDate), [weekRefDate]);
  const weekDaysList = useMemo(() => computeWeekDaysList(monday), [monday]);

  const displayedDays = useMemo(() => {
    if (selectedDayFilter === 'all') return weekDaysList;
    return weekDaysList.filter((d) => d.weekday === selectedDayFilter);
  }, [weekDaysList, selectedDayFilter]);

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

  const handleTodayWeek = () => setWeekRefDate(new Date());

  const scheduleForm = useBieuMauLichTrinh({
    user,
    isAdminOrDean,
    isGlobalTopAdmin,
    shifts,
    subjects,
    lecturers,
    departments,
    getUserDepartmentName,
    getSubjectDeptName,
    loadSchedules,
  });

  const handleExportScheduleExcel = () =>
    exportScheduleToExcel({
      filteredSchedules,
      subjects,
      lecturers,
      shifts,
      sortedShifts,
      weekDaysList,
      holidayDatesSet,
      getUserDepartmentName,
    });

  const paginatedSchedules = useMemo(() => {
    const start = (tablePage - 1) * tablePageSize;
    return filteredSchedules.slice(start, start + tablePageSize);
  }, [filteredSchedules, tablePage, tablePageSize]);

  const totalPages = Math.ceil(filteredSchedules.length / tablePageSize) || 1;

  return {
    user,
    isGlobalTopAdmin,
    canShowMyScheduleToggle,
    viewMode,
    setViewMode,
    isMyScheduleOnly,
    setIsMyScheduleOnly,
    canCreateAnySchedule,
    canModifyScheduleItem,
    selectedShiftFilter,
    setSelectedShiftFilter,
    selectedDepartmentFilter,
    setSelectedDepartmentFilter,
    selectedLecturerFilter,
    setSelectedLecturerFilter,
    selectedSubjectFilter,
    setSelectedSubjectFilter,
    searchKeyword,
    setSearchKeyword,
    widthMode,
    setWidthMode,
    matrixScrollRef,
    selectedDayFilter,
    setSelectedDayFilter,
    isShiftFilterOpen,
    setIsShiftFilterOpen,
    isLecturerFilterOpen,
    setIsLecturerFilterOpen,
    lecturerSearchQuery,
    setLecturerSearchQuery,
    isSubjectFilterOpen,
    setIsSubjectFilterOpen,
    subjectFilterSearch,
    setSubjectFilterSearch,
    weekRefDate,
    setWeekRefDate,
    tablePage,
    setTablePage,
    tablePageSize,
    setTablePageSize,
    shifts,
    subjects,
    lecturers,
    departments,
    loading,
    ...scheduleForm,
    holidayDatesSet,
    getUserDepartmentName,
    sortedShifts,
    displayedShifts,
    filteredLecturerOptions,
    hierarchicalDeptOptions,
    getSubjectDeptName,
    filteredOuterSubjectOptions,
    displayBaseSchedules,
    filteredSchedules,
    scheduleStats,
    hasActiveFilters,
    handleResetFilters,
    weekDaysList,
    displayedDays,
    handlePrevWeek,
    handleNextWeek,
    handleTodayWeek,
    handleExportScheduleExcel,
    paginatedSchedules,
    totalPages,
  };
}
