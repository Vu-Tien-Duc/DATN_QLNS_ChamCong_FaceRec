import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { scheduleApi } from '@/services/lichTrinh.api';
import { HolidayItem } from '@/services/ngayNghiLe.api';
import { extractArray } from '@/services/ketNoiApi';
import { useAuthStore } from '@/stores/useXacThucStore';
import { hasRole, isSuperAdmin, canManageSubjects } from '@/utils/phanQuyen';
import { parseSearchQuery } from '@/utils/timKiem';
import { ScheduleItem, ShiftItem, SubjectItem, UserProfile, DepartmentItem } from '@/types/index';
import {
  ViewMode,
  ScheduleFormData,
  getMondayOfWeek,
  isAdminShiftName,
  isUserOwnSchedule,
  isSubjectRequiredForScheduleForm,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinh.helpers';
import {
  buildHolidayDatesSet,
  resolveUserDeptName,
  resolveSubjectDeptName,
  sortShiftsByPeriod,
  buildHierarchicalDeptOptions,
  computeWeekDaysList,
  computeCalendarDays,
  filterSchedulesList,
  buildScheduleSearchIndexMap,
  filterFormLecturersList,
  filterFormSubjectsList,
  filterOuterLecturersList,
  filterOuterSubjectsList,
  computeScheduleStatsSummary,
  fetchScheduleMetadata,
  locateCurrentGpsCoordinates,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinhXuLy.helpers';
import {
  ScheduleExceptionFormData,
  createInitialExceptionData,
  buildScheduleExceptionPayload,
  parseScheduleSubmitError,
  createEmptyScheduleFormData,
  buildEditScheduleFormData,
  validateScheduleForm,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinhBieuMau.helpers';
import { exportScheduleToExcel } from '@/pages/nhanSu/components/lichTrinh/xuatLichTrinhExcel';

export function useTrangLichTrinh() {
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
  const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | number>('all');

  const [isShiftFilterOpen, setIsShiftFilterOpen] = useState<boolean>(false);
  const [isLecturerFilterOpen, setIsLecturerFilterOpen] = useState<boolean>(false);
  const [lecturerSearchQuery, setLecturerSearchQuery] = useState<string>('');
  const [isSubjectFilterOpen, setIsSubjectFilterOpen] = useState<boolean>(false);
  const [subjectFilterSearch, setSubjectFilterSearch] = useState<string>('');

  const [isFormLecturerOpen, setIsFormLecturerOpen] = useState<boolean>(false);
  const [formLecturerSearch, setFormLecturerSearch] = useState<string>('');
  const [formLecturerDeptFilter, setFormLecturerDeptFilter] = useState<string>('');
  const [isFormSubjectOpen, setIsFormSubjectOpen] = useState<boolean>(false);
  const [formSubjectSearch, setFormSubjectSearch] = useState<string>('');
  const [formSubjectDeptFilter, setFormSubjectDeptFilter] = useState<string>('');

  const [weekRefDate, setWeekRefDate] = useState<Date>(() => new Date());
  const [calendarMonthDate, setCalendarMonthDate] = useState<Date>(() => new Date());
  const [tablePage, setTablePage] = useState<number>(1);
  const [tablePageSize, setTablePageSize] = useState<number>(10);

  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [lecturers, setLecturers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isExceptionModalOpen, setIsExceptionModalOpen] = useState<boolean>(false);
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  const [formData, setFormData] = useState<ScheduleFormData>(() => createEmptyScheduleFormData());
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [formValidationErrors, setFormValidationErrors] = useState<string[]>([]);

  const [exceptionData, setExceptionData] = useState<ScheduleExceptionFormData>(() =>
    createInitialExceptionData()
  );
  const [exceptionSubmitting, setExceptionSubmitting] = useState<boolean>(false);

  const handleUseCurrentCoordinatesForSchedule = () => {
    setIsLocatingGps(true);
    locateCurrentGpsCoordinates(
      (lat, lng) => setFormData((prev) => ({ ...prev, vi_do: lat, kinh_do: lng })),
      () => setIsLocatingGps(false)
    );
  };

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await scheduleApi.getSchedules({ gioi_han: 1000 });
      setSchedules(extractArray<ScheduleItem>(res));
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

  const calendarDays = useMemo(
    () => computeCalendarDays(calendarMonthDate),
    [calendarMonthDate]
  );

  const handlePrevMonth = () =>
    setCalendarMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  const handleNextMonth = () =>
    setCalendarMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  const handleTodayMonth = () => setCalendarMonthDate(new Date());

  const resetFormModalState = () => {
    setConflictError(null);
    setFormValidationErrors([]);
    setIsFormLecturerOpen(false);
    setFormLecturerSearch('');
    setFormLecturerDeptFilter('');
    setIsFormSubjectOpen(false);
    setFormSubjectSearch('');
    setFormSubjectDeptFilter('');
  };

  const openCreateModal = (initWeekday?: number, initShift?: ShiftItem, initUserId?: string) => {
    if (!isAdminOrDean) return;
    setIsEditing(false);
    setSelectedSchedule(null);
    resetFormModalState();
    setFormData(createEmptyScheduleFormData(initWeekday, initShift, initUserId));
    setIsFormModalOpen(true);
  };

  const openEditModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsEditing(true);
    setSelectedSchedule(item);
    resetFormModalState();
    setFormData(buildEditScheduleFormData(item, shifts, user?.id || ''));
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
    setExceptionData(createInitialExceptionData());
    setIsDetailModalOpen(false);
    setIsExceptionModalOpen(true);
  };

  const isSubjectRequired = useMemo(
    () =>
      isSubjectRequiredForScheduleForm(formData.nguoi_dung_id, formData.ca_id, lecturers, shifts),
    [formData.nguoi_dung_id, formData.ca_id, lecturers, shifts]
  );

  const selectedFormShift = useMemo(
    () => shifts.find((s) => s.id === formData.ca_id) || null,
    [shifts, formData.ca_id]
  );

  const isAdministrativeScheduleForm = useMemo(() => {
    if (selectedFormShift && isAdminShiftName(selectedFormShift.ten_ca)) return true;
    return Boolean(formData.nguoi_dung_id) && !isSubjectRequired && !formData.mon_hoc_id;
  }, [selectedFormShift, formData.nguoi_dung_id, isSubjectRequired, formData.mon_hoc_id]);

  const selectedFormLecturer = useMemo(
    () => lecturers.find((l) => l.id === formData.nguoi_dung_id) || null,
    [lecturers, formData.nguoi_dung_id]
  );

  const selectedLecturerDeptId = useMemo(() => {
    if (!selectedFormLecturer) return '';
    const raw = selectedFormLecturer.don_vi_chinh_id;
    return typeof raw === 'object' ? String((raw as any)?.id || '') : raw ? String(raw) : '';
  }, [selectedFormLecturer]);

  const filteredFormLecturers = useMemo(
    () =>
      filterFormLecturersList({
        lecturers,
        formLecturerDeptFilter,
        formLecturerSearch,
        departments,
        getUserDepartmentName,
        isGlobalTopAdmin,
        selfUserId: String(user?.id || ''),
      }),
    [
      lecturers,
      formLecturerDeptFilter,
      formLecturerSearch,
      departments,
      getUserDepartmentName,
      isGlobalTopAdmin,
      user?.id,
    ]
  );

  const filteredFormSubjects = useMemo(
    () =>
      filterFormSubjectsList({
        subjects,
        departments,
        selectedLecturerDeptId,
        currentSubjectId: formData.mon_hoc_id,
        formSubjectDeptFilter,
        formSubjectSearch,
        getSubjectDeptName,
      }),
    [
      subjects,
      departments,
      selectedLecturerDeptId,
      formData.mon_hoc_id,
      formSubjectDeptFilter,
      formSubjectSearch,
      getSubjectDeptName,
    ]
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictError(null);
    setFormValidationErrors([]);

    const { missingErrors, payload } = validateScheduleForm({
      formData,
      isSubjectRequired,
      isAdministrativeScheduleForm,
      isEditing,
    });

    if (missingErrors.length > 0) {
      setFormValidationErrors(missingErrors);
      toast.error(`Chưa điền đầy đủ thông tin bắt buộc: ${missingErrors[0]}`);
      return;
    }

    setFormSubmitting(true);
    try {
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
      const { isConflict, message } = parseScheduleSubmitError(err);
      if (isConflict) {
        setConflictError(message);
      } else {
        toast.error(message);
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
      if (selectedSchedule?.id === id) setIsDetailModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Xóa lịch thất bại');
    }
  };

  const handleExceptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule) return;

    const { error, payload } = buildScheduleExceptionPayload(exceptionData);
    if (error || !payload) {
      toast.error(error || 'Dữ liệu ngoại lệ không hợp lệ');
      return;
    }

    setExceptionSubmitting(true);
    try {
      await scheduleApi.addException(selectedSchedule.id, payload);
      toast.success('Ghi nhận ngoại lệ buổi học thành công');
      setIsExceptionModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Ghi nhận ngoại lệ thất bại');
    } finally {
      setExceptionSubmitting(false);
    }
  };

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
    viewMode, setViewMode,
    isMyScheduleOnly, setIsMyScheduleOnly,
    canCreateAnySchedule,
    canModifyScheduleItem,
    selectedShiftFilter, setSelectedShiftFilter,
    selectedDepartmentFilter, setSelectedDepartmentFilter,
    selectedLecturerFilter, setSelectedLecturerFilter,
    selectedSubjectFilter, setSelectedSubjectFilter,
    searchKeyword, setSearchKeyword,
    widthMode, setWidthMode,
    matrixScrollRef,
    selectedDayFilter, setSelectedDayFilter,
    isShiftFilterOpen, setIsShiftFilterOpen,
    isLecturerFilterOpen, setIsLecturerFilterOpen,
    lecturerSearchQuery, setLecturerSearchQuery,
    isSubjectFilterOpen, setIsSubjectFilterOpen,
    subjectFilterSearch, setSubjectFilterSearch,
    isFormLecturerOpen, setIsFormLecturerOpen,
    formLecturerSearch, setFormLecturerSearch,
    formLecturerDeptFilter, setFormLecturerDeptFilter,
    isFormSubjectOpen, setIsFormSubjectOpen,
    formSubjectSearch, setFormSubjectSearch,
    formSubjectDeptFilter, setFormSubjectDeptFilter,
    weekRefDate, setWeekRefDate,
    calendarMonthDate,
    tablePage, setTablePage,
    tablePageSize, setTablePageSize,
    shifts, subjects, lecturers, departments,
    loading,
    isFormModalOpen, setIsFormModalOpen,
    isDetailModalOpen, setIsDetailModalOpen,
    isExceptionModalOpen, setIsExceptionModalOpen,
    selectedSchedule,
    isEditing,
    formData, setFormData,
    formSubmitting,
    isLocatingGps,
    conflictError,
    formValidationErrors,
    exceptionData, setExceptionData,
    exceptionSubmitting,
    handleUseCurrentCoordinatesForSchedule,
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
    handlePrevWeek, handleNextWeek, handleTodayWeek,
    calendarDays,
    handlePrevMonth, handleNextMonth, handleTodayMonth,
    openCreateModal, openEditModal, openDetailModal, openExceptionModal,
    isSubjectRequired,
    isAdministrativeScheduleForm,
    selectedLecturerDeptId,
    filteredFormLecturers,
    filteredFormSubjects,
    handleFormSubmit,
    handleDeleteSchedule,
    handleExceptionSubmit,
    handleExportScheduleExcel,
    paginatedSchedules,
    totalPages,
  };
}
