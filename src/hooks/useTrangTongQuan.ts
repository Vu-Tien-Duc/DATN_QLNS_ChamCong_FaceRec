import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import type { DepartmentItem } from '@/components/chung/ChonDonVi';
import { useAuthStore } from '@/stores/useXacThucStore';
import { canPersonalCheckIn, hasRole, canApproveLeaveRequest, canApproveLevel1 } from '@/utils/phanQuyen';
import { apiClient, extractArray } from '@/services/ketNoiApi';
import { attendanceApi, AttendanceHistoryItem, KhoiHomNayResponse } from '@/services/chamCong.api';
import { leaveRequestApi, LeaveRequestData } from '@/services/donNghiPhep.api';
import { payrollApi } from '@/services/phieuLuong.api';
import { scheduleApi } from '@/services/lichTrinh.api';
import { useSocketEvent } from '@/services/ketNoiSocket';
import type { ScheduleItem } from '@/types/index';
import {
  getDescendantDepartmentIds,
  getPersonalTodayAttendanceSummary,
} from '@/pages/tongQuan/components/tongQuan.helpers';
import {
  BoLocPhuongThuc,
  NhanSuTongQuan,
  PhamViThoiGian,
  computeDonutStats,
  computePersonalSevenDayStats,
  computeTodayAttendanceStats,
  computeWeeklyTrend,
  countPunchMethods,
  createScopedRecordPredicate,
  filterPunches,
  filterRecordsOfUser,
  filterUsersByDepartmentScope,
  formatVietnameseDateLabel,
  resolveMyCurrentRecord,
  resolvePayrollStatusLabel,
  shiftDays,
  splitActiveDashboardUsers,
  toIsoDate,
} from '@/utils/thongKeTongQuan.utils';

interface NewPunchSocketPayload {
  nguoi_dung_id?: string;
  loai_quet?: string;
  ho_ten?: string;
}

interface FraudAlertSocketPayload {
  message?: string;
}

interface LeaveRequestsPayload {
  data?: LeaveRequestData[];
  requests?: LeaveRequestData[];
}

interface PayrollSummaryPayload {
  tong_thuc_linh?: number;
  da_khoa?: boolean;
  da_khoa_mot_phan?: boolean;
}

const readHttpErrorMessage = (err: unknown, fallback: string): string => {
  const errObj = err as { response?: { data?: { message?: string } }; message?: string };
  return errObj?.response?.data?.message || errObj?.message || fallback;
};

export function useTrangTongQuan() {
  const { user } = useAuthStore();

  const isAdminRole = hasRole(user, ['admin']);
  const isBGHRole = hasRole(user, ['bgh']);
  const isTCCBRole = hasRole(user, ['tccb']);
  const isKeToanRole = hasRole(user, ['ke_toan']);
  const isUnitLeader = hasRole(user, ['truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong']);
  const isSchoolWideManager = isAdminRole || isBGHRole || isTCCBRole || isKeToanRole;
  const isManagerView = isSchoolWideManager || isUnitLeader;
  const isPersonalView = !isManagerView;
  const canApproveAny = canApproveLevel1(user) || hasRole(user, ['admin', 'bgh', 'tccb']);
  const canViewPayrollSummary = hasRole(user, ['admin', 'bgh', 'ke_toan', 'truong_khoa', 'pho_khoa']);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scannerMode, setScannerMode] = useState<'check-in' | 'check-out' | null>(null);
  const [isApprovingId, setIsApprovingId] = useState<string | null>(null);

  const [allUsersList, setAllUsersList] = useState<NhanSuTongQuan[]>([]);
  const [totalActiveAccounts, setTotalActiveAccounts] = useState<number>(0);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [totalDepartments, setTotalDepartments] = useState<number>(0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);
  const [pendingLeaveList, setPendingLeaveList] = useState<LeaveRequestData[]>([]);
  const [payrollNetSalary, setPayrollNetSalary] = useState<number>(0);
  const [payrollStatus, setPayrollStatus] = useState<string>('Dự thảo');
  const [campusInfo, setCampusInfo] = useState<{ name: string; radiusMeters: number } | null>(null);

  const [todaySchedules, setTodaySchedules] = useState<ScheduleItem[]>([]);
  const [khoiHomNay, setKhoiHomNay] = useState<KhoiHomNayResponse | null>(null);

  const [todayAttendanceRecords, setTodayAttendanceRecords] = useState<AttendanceHistoryItem[]>([]);
  const [sevenDaysRecords, setSevenDaysRecords] = useState<AttendanceHistoryItem[]>([]);
  const [donutScope, setDonutScope] = useState<PhamViThoiGian>('today');
  const [tableDateScope, setTableDateScope] = useState<PhamViThoiGian>('today');
  const [tableFilter, setTableFilter] = useState<BoLocPhuongThuc>('ALL');
  const [searchPunchKeyword, setSearchPunchKeyword] = useState<string>('');

  const currentDateStr = useMemo(() => formatVietnameseDateLabel(new Date()), []);
  const todayDateIso = useMemo(() => toIsoDate(new Date()), []);
  const userIdStr = String(user?.id || '');
  const dashboardRefreshTimerRef = useRef<number | null>(null);

  const fetchDashboardData = useCallback(async (opts?: { silent?: boolean }) => {
    const isSilent = Boolean(opts?.silent);
    if (!isSilent) {
      setIsLoading(true);
      setLoadError(null);
    }
    try {
      const now = new Date();
      const startIso = toIsoDate(shiftDays(now, -6));

      const fetchTodayAttendance = isPersonalView
        ? attendanceApi.getMyAttendanceHistory({ tu_ngay: todayDateIso, den_ngay: todayDateIso, gioi_han: 100 })
        : attendanceApi.getAttendanceHistory({ tu_ngay: todayDateIso, den_ngay: todayDateIso, gioi_han: 100 });

      const fetchSevenDaysAttendance = isPersonalView
        ? attendanceApi.getMyAttendanceHistory({ tu_ngay: startIso, den_ngay: todayDateIso, gioi_han: 100 })
        : attendanceApi.getAttendanceHistory({ tu_ngay: startIso, den_ngay: todayDateIso, gioi_han: 100 });

      const currentUserObj = useAuthStore.getState().user;
      const shouldFetchKhoi = canPersonalCheckIn(currentUserObj);

      const [
        usersSettled,
        deptsSettled,
        campusSettled,
        todaySettled,
        leaveSettled,
        payrollSettled,
        schedSettled,
        sevenDaysSettled,
        khoiSettled,
      ] = await Promise.allSettled([
        isManagerView ? apiClient.get('/nguoi-dung?gioi_han=100') : Promise.resolve({ data: { data: [] } }),
        apiClient.get('/phong-ban?cay=false'),
        attendanceApi.getCampusConfig(),
        fetchTodayAttendance,
        leaveRequestApi.getLeaveRequests({ trang_thai: 'pending' }),
        canViewPayrollSummary
          ? payrollApi.getPayrollSummary(now.getMonth() + 1, now.getFullYear())
          : Promise.resolve<PayrollSummaryPayload>({ tong_thuc_linh: 0, da_khoa: false, da_khoa_mot_phan: false }),
        scheduleApi.getTodaySchedules(
          isPersonalView && userIdStr ? { ngay: todayDateIso, nguoi_dung_id: userIdStr } : { ngay: todayDateIso }
        ),
        fetchSevenDaysAttendance,
        shouldFetchKhoi ? attendanceApi.getKhoiHomNay() : Promise.resolve<KhoiHomNayResponse | null>(null),
      ]);

      if (usersSettled.status === 'fulfilled') {
        const rawUsers = extractArray<NhanSuTongQuan>(usersSettled.value.data);
        const { activeCount, usersList } = splitActiveDashboardUsers(rawUsers);
        setTotalActiveAccounts(activeCount);
        setAllUsersList(usersList);
      }

      if (deptsSettled.status === 'fulfilled') {
        const deptsList = extractArray<DepartmentItem>(deptsSettled.value.data);
        setDepartments(deptsList);
        setTotalDepartments(deptsList.length);
      }

      if (campusSettled.status === 'fulfilled' && campusSettled.value) {
        setCampusInfo({
          name: campusSettled.value.name || campusSettled.value.ten_co_so || 'Cơ sở chấm công',
          radiusMeters: Number(campusSettled.value.radiusMeters ?? campusSettled.value.ban_kinh_met ?? 150),
        });
      }

      if (todaySettled.status === 'fulfilled') {
        const rawToday = todaySettled.value.records || [];
        setTodayAttendanceRecords(isPersonalView ? filterRecordsOfUser(rawToday, userIdStr) : rawToday);
      }

      if (leaveSettled.status === 'fulfilled') {
        const leaveRes = leaveSettled.value as LeaveRequestsPayload | LeaveRequestData[];
        const requests = Array.isArray(leaveRes)
          ? leaveRes
          : Array.isArray(leaveRes?.data)
            ? leaveRes.data
            : Array.isArray(leaveRes?.requests)
              ? leaveRes.requests
              : [];
        const scopedRequests = canApproveAny
          ? requests.filter((r) => canApproveLeaveRequest(currentUserObj, r))
          : filterRecordsOfUser(requests, userIdStr);
        setPendingLeaveCount(scopedRequests.length);
        setPendingLeaveList(scopedRequests.slice(0, 4));
      }

      if (canViewPayrollSummary && payrollSettled.status === 'fulfilled') {
        const payrollRes = payrollSettled.value as PayrollSummaryPayload;
        setPayrollNetSalary(payrollRes.tong_thuc_linh || 0);
        setPayrollStatus(resolvePayrollStatusLabel(payrollRes));
      } else if (!canViewPayrollSummary) {
        setPayrollNetSalary(0);
        setPayrollStatus('Không áp dụng');
      }

      if (schedSettled.status === 'fulfilled') {
        setTodaySchedules(extractArray<ScheduleItem>(schedSettled.value.data || []));
      }

      if (sevenDaysSettled.status === 'fulfilled') {
        const rawSevenDays = sevenDaysSettled.value.records || [];
        setSevenDaysRecords(isPersonalView ? filterRecordsOfUser(rawSevenDays, userIdStr) : rawSevenDays);
      }

      setKhoiHomNay(khoiSettled.status === 'fulfilled' ? khoiSettled.value || null : null);

      const coreChecks: PromiseSettledResult<unknown>[] = [deptsSettled, todaySettled, sevenDaysSettled, schedSettled];
      if (isManagerView) coreChecks.push(usersSettled);
      const rejectedCoreCount = coreChecks.filter((item) => item.status === 'rejected').length;
      if (
        rejectedCoreCount === coreChecks.length ||
        (todaySettled.status === 'rejected' && sevenDaysSettled.status === 'rejected')
      ) {
        const msg = 'Không thể tải dữ liệu từ máy chủ. Vui lòng kiểm tra kết nối Backend/CSDL và thử lại.';
        setLoadError(msg);
        if (!isSilent) toast.error(msg, { id: 'dashboard-load-error' });
      } else {
        setLoadError(null);
      }
    } catch (err: unknown) {
      console.error('Lỗi khi tải dữ liệu Dashboard:', err);
      const msg = 'Không thể đồng bộ toàn bộ dữ liệu Dashboard.';
      setLoadError(msg);
      if (!isSilent) toast.error(msg, { id: 'dashboard-load-error' });
    } finally {
      if (!isSilent) setIsLoading(false);
    }
  }, [todayDateIso, userIdStr, isManagerView, isPersonalView, canApproveAny, canViewPayrollSummary]);

  const scheduleSilentRefresh = useCallback(() => {
    if (dashboardRefreshTimerRef.current) {
      window.clearTimeout(dashboardRefreshTimerRef.current);
    }
    dashboardRefreshTimerRef.current = window.setTimeout(() => {
      dashboardRefreshTimerRef.current = null;
      void fetchDashboardData({ silent: true });
    }, 500);
  }, [fetchDashboardData]);

  useEffect(() => {
    void fetchDashboardData({ silent: false });
    return () => {
      if (dashboardRefreshTimerRef.current) {
        window.clearTimeout(dashboardRefreshTimerRef.current);
        dashboardRefreshTimerRef.current = null;
      }
    };
  }, [fetchDashboardData]);

  useSocketEvent<NewPunchSocketPayload>('attendance:new-punch', (punchData) => {
    const isMyPunch = String(punchData?.nguoi_dung_id || '').toLowerCase() === userIdStr.toLowerCase();
    if (isManagerView || isMyPunch) {
      const isCheckOut = punchData?.loai_quet === 'check_out';
      const punchUserName = punchData?.ho_ten || 'Cán bộ';
      toast.success(`Điểm danh: ${punchUserName} vừa quét ${isCheckOut ? 'tan ca' : 'vào ca'}!`, { icon: '⚡' });
    }
    scheduleSilentRefresh();
  });

  useSocketEvent('attendance:update', scheduleSilentRefresh);

  useSocketEvent<FraudAlertSocketPayload>('security:fraud-alert', (alertData) => {
    if (!isManagerView) return;
    toast.error(`Cảnh báo an ninh: ${alertData?.message || 'Phát hiện vị trí chấm công ngoài vùng trường!'}`, {
      icon: '🚨',
      duration: 6000,
    });
  });

  useSocketEvent('leave:status-changed', scheduleSilentRefresh);

  const handleQuickApproveLeave = async (requestId: string) => {
    setIsApprovingId(requestId);
    try {
      await leaveRequestApi.approveLeaveRequest(requestId, 'Phê duyệt nhanh qua Dashboard.');
      toast.success('Đã phê duyệt đơn nghỉ phép thành công!');
      window.dispatchEvent(new Event('leave-requests:changed'));
      await fetchDashboardData();
    } catch (err: unknown) {
      toast.error(readHttpErrorMessage(err, 'Không thể phê duyệt đơn.'));
    } finally {
      setIsApprovingId(null);
    }
  };

  const scopedDeptIds = useMemo(
    () => (departmentFilter === 'ALL' ? null : getDescendantDepartmentIds(departmentFilter, departments)),
    [departmentFilter, departments]
  );

  const filteredUsersList = useMemo(
    () => filterUsersByDepartmentScope(allUsersList, departments, departmentFilter, scopedDeptIds),
    [allUsersList, departments, departmentFilter, scopedDeptIds]
  );

  const totalStaff = filteredUsersList.length;

  const faceRegisteredCount = useMemo(
    () => filteredUsersList.filter((u) => Boolean(u.da_dang_ky_face)).length,
    [filteredUsersList]
  );

  const myTodayRecord = useMemo(
    () => resolveMyCurrentRecord(todayAttendanceRecords, sevenDaysRecords, userIdStr, isPersonalView),
    [todayAttendanceRecords, sevenDaysRecords, userIdStr, isPersonalView]
  );

  const isMyOpenShift = Boolean(myTodayRecord?.thoi_gian_vao && !myTodayRecord?.thoi_gian_ra);
  const canTriggerAttendanceModal = isMyOpenShift || !khoiHomNay || Boolean(khoiHomNay.co_the_check_in);
  const attendanceButtonTooltip = !canTriggerAttendanceModal
    ? khoiHomNay?.thong_bao || 'Hiện không có ca điểm danh phù hợp'
    : undefined;

  const personalAttendanceDisplay = useMemo(
    () => getPersonalTodayAttendanceSummary(myTodayRecord, khoiHomNay, isLoading, todaySchedules.length),
    [myTodayRecord, khoiHomNay, isLoading, todaySchedules.length]
  );

  const personalSevenDayStats = useMemo(
    () => computePersonalSevenDayStats(sevenDaysRecords),
    [sevenDaysRecords]
  );

  const isLogInScopedDept = useMemo(
    () => createScopedRecordPredicate(scopedDeptIds, filteredUsersList),
    [scopedDeptIds, filteredUsersList]
  );

  const scopedTodayPunches = useMemo(
    () => (scopedDeptIds ? todayAttendanceRecords.filter(isLogInScopedDept) : todayAttendanceRecords),
    [todayAttendanceRecords, scopedDeptIds, isLogInScopedDept]
  );

  const scopedSevenDaysPunches = useMemo(
    () => (scopedDeptIds ? sevenDaysRecords.filter(isLogInScopedDept) : sevenDaysRecords),
    [sevenDaysRecords, scopedDeptIds, isLogInScopedDept]
  );

  const todayAttendanceStats = useMemo(
    () => computeTodayAttendanceStats(scopedTodayPunches, totalStaff),
    [scopedTodayPunches, totalStaff]
  );

  const donutStats = useMemo(
    () => computeDonutStats(donutScope === 'today' ? scopedTodayPunches : scopedSevenDaysPunches, donutScope, totalStaff),
    [donutScope, scopedTodayPunches, scopedSevenDaysPunches, totalStaff]
  );

  const weeklyTrendData = useMemo(
    () => computeWeeklyTrend(scopedSevenDaysPunches),
    [scopedSevenDaysPunches]
  );

  const activeTableSource = tableDateScope === 'today' ? scopedTodayPunches : scopedSevenDaysPunches;

  const punchMethodCounts = useMemo(() => countPunchMethods(activeTableSource), [activeTableSource]);

  const filteredPunches = useMemo(
    () => filterPunches(activeTableSource, tableFilter, searchPunchKeyword),
    [activeTableSource, tableFilter, searchPunchKeyword]
  );

  return {
    user,
    isTCCBRole,
    isUnitLeader,
    isSchoolWideManager,
    isManagerView,
    isPersonalView,
    canApproveAny,
    isLoading,
    loadError,
    scannerMode,
    setScannerMode,
    isApprovingId,
    allUsersList,
    departments,
    departmentFilter,
    setDepartmentFilter,
    totalDepartments,
    pendingLeaveCount,
    pendingLeaveList,
    payrollNetSalary,
    payrollStatus,
    campusInfo,
    todaySchedules,
    donutScope,
    setDonutScope,
    tableDateScope,
    setTableDateScope,
    tableFilter,
    setTableFilter,
    searchPunchKeyword,
    setSearchPunchKeyword,
    currentDateStr,
    fetchDashboardData,
    handleQuickApproveLeave,
    totalStaff,
    totalActiveAccounts,
    faceRegisteredCount,
    isMyOpenShift,
    canTriggerAttendanceModal,
    attendanceButtonTooltip,
    personalAttendanceDisplay,
    personalSevenDayStats,
    todayAttendanceStats,
    donutStats,
    weeklyTrendData,
    scopedTodayPunches,
    scopedSevenDaysPunches,
    punchMethodCounts,
    filteredPunches,
  };
}
