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
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';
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
  const hasManagementAccess = isSchoolWideManager || isUnitLeader;
  const canSwitchDashboardScope = hasManagementAccess && canPersonalCheckIn(user);
  const [dashboardScope, setDashboardScope] = useState<'management' | 'personal'>('management');
  const isManagerView = hasManagementAccess && (!canSwitchDashboardScope || dashboardScope === 'management');
  const isPersonalView = !isManagerView;
  const canApproveAny = canApproveLevel1(user) || hasRole(user, ['admin', 'bgh', 'tccb']);
  const canViewPayrollSummary = hasRole(user, ['admin', 'bgh', 'ke_toan', 'truong_khoa', 'pho_khoa']);

  const currentDateStr = useMemo(() => formatVietnameseDateLabel(new Date()), []);
  const todayDateIso = useMemo(() => toIsoDate(new Date()), []);
  const dashboardCacheKey = `tong-quan:${isManagerView ? 'management' : 'personal'}:${todayDateIso}`;
  const initialDashboardSnap = getPageCache<{
    allUsersList: NhanSuTongQuan[];
    totalActiveAccounts: number;
    departments: DepartmentItem[];
    totalDepartments: number;
    pendingLeaveCount: number;
    allPendingLeaves: LeaveRequestData[];
    payrollNetSalary: number;
    payrollStatus: string;
    campusInfo: { name: string; radiusMeters: number } | null;
    rawTodaySchedules: ScheduleItem[];
    khoiHomNay: KhoiHomNayResponse | null;
    todayAttendanceRecords: AttendanceHistoryItem[];
    sevenDaysRecords: AttendanceHistoryItem[];
  }>(dashboardCacheKey);

  const [isLoading, setIsLoading] = useState<boolean>(() => !initialDashboardSnap);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scannerMode, setScannerMode] = useState<'check-in' | 'check-out' | null>(null);
  const [isApprovingId, setIsApprovingId] = useState<string | null>(null);

  const [allUsersList, setAllUsersList] = useState<NhanSuTongQuan[]>(() => initialDashboardSnap?.allUsersList ?? []);
  const [totalActiveAccounts, setTotalActiveAccounts] = useState<number>(() => initialDashboardSnap?.totalActiveAccounts ?? 0);
  const [departments, setDepartments] = useState<DepartmentItem[]>(() => initialDashboardSnap?.departments ?? []);
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [totalDepartments, setTotalDepartments] = useState<number>(() => initialDashboardSnap?.totalDepartments ?? 0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(() => initialDashboardSnap?.pendingLeaveCount ?? 0);
  const [allPendingLeaves, setAllPendingLeaves] = useState<LeaveRequestData[]>(() => initialDashboardSnap?.allPendingLeaves ?? []);
  const [payrollNetSalary, setPayrollNetSalary] = useState<number>(() => initialDashboardSnap?.payrollNetSalary ?? 0);
  const [payrollStatus, setPayrollStatus] = useState<string>(() => initialDashboardSnap?.payrollStatus ?? 'Dự thảo');
  const [campusInfo, setCampusInfo] = useState<{ name: string; radiusMeters: number } | null>(() => initialDashboardSnap?.campusInfo ?? null);

  const [rawTodaySchedules, setRawTodaySchedules] = useState<ScheduleItem[]>(() => initialDashboardSnap?.rawTodaySchedules ?? []);
  const [khoiHomNay, setKhoiHomNay] = useState<KhoiHomNayResponse | null>(() => initialDashboardSnap?.khoiHomNay ?? null);

  const [todayAttendanceRecords, setTodayAttendanceRecords] = useState<AttendanceHistoryItem[]>(() => initialDashboardSnap?.todayAttendanceRecords ?? []);
  const [sevenDaysRecords, setSevenDaysRecords] = useState<AttendanceHistoryItem[]>(() => initialDashboardSnap?.sevenDaysRecords ?? []);
  const [donutScope, setDonutScope] = useState<PhamViThoiGian>('today');
  const [tableDateScope, setTableDateScope] = useState<PhamViThoiGian>('today');
  const [tableFilter, setTableFilter] = useState<BoLocPhuongThuc>('ALL');
  const [searchPunchKeyword, setSearchPunchKeyword] = useState<string>('');

  const userIdStr = String(user?.id || '');
  const dashboardRefreshTimerRef = useRef<number | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const hasLoadedStaticRef = useRef<boolean>(false);
  const latestSnapRef = useRef({
    allUsersList,
    totalActiveAccounts,
    departments,
    totalDepartments,
    pendingLeaveCount,
    allPendingLeaves,
    payrollNetSalary,
    payrollStatus,
    campusInfo,
    rawTodaySchedules,
    khoiHomNay,
    todayAttendanceRecords,
    sevenDaysRecords,
  });
  latestSnapRef.current = {
    allUsersList,
    totalActiveAccounts,
    departments,
    totalDepartments,
    pendingLeaveCount,
    allPendingLeaves,
    payrollNetSalary,
    payrollStatus,
    campusInfo,
    rawTodaySchedules,
    khoiHomNay,
    todayAttendanceRecords,
    sevenDaysRecords,
  };

  const fetchDashboardData = useCallback(async (opts?: { silent?: boolean }) => {
    if (!userIdStr) return;
    const seq = ++fetchSeqRef.current;
    const isSilent = Boolean(opts?.silent);
    const skipStaticOnSilent = isSilent && hasLoadedStaticRef.current;
    if (!isSilent) {
      setIsLoading(true);
      setLoadError(null);
    }
    try {
      const now = new Date();
      const startIso = toIsoDate(shiftDays(now, -6));

      const allowPersonalAttendance = canPersonalCheckIn(useAuthStore.getState().user);
      const emptyHistoryResult = { records: [] as AttendanceHistoryItem[], pagination: { total: 0, page: 1, limit: 100, totalPages: 1 } };
      const sevenDaysLimit = isPersonalView ? 100 : 200;

      const fetchTodayAttendanceDirect = () =>
        isPersonalView
          ? allowPersonalAttendance
            ? attendanceApi.getMyAttendanceHistory({ tu_ngay: todayDateIso, den_ngay: todayDateIso, gioi_han: 100 })
            : Promise.resolve(emptyHistoryResult)
          : attendanceApi.getAttendanceHistory({ tu_ngay: todayDateIso, den_ngay: todayDateIso, gioi_han: 200 });






      const fetchSevenDaysAttendance = isPersonalView
        ? allowPersonalAttendance
          ? attendanceApi.getMyAttendanceHistory({ tu_ngay: startIso, den_ngay: todayDateIso, gioi_han: sevenDaysLimit })
          : Promise.resolve(emptyHistoryResult)
        : attendanceApi.getAttendanceHistory({ tu_ngay: startIso, den_ngay: todayDateIso, gioi_han: sevenDaysLimit });



      const currentUserObj = useAuthStore.getState().user;
      const shouldFetchKhoi = canPersonalCheckIn(currentUserObj);

      const [
        usersSettled,
        deptsSettled,
        campusSettled,
        leaveSettled,
        payrollSettled,
        schedSettled,
        sevenDaysSettled,
        khoiSettled,
      ] = await Promise.allSettled([
        isManagerView && !skipStaticOnSilent ? apiClient.get('/nguoi-dung?gioi_han=100') : Promise.resolve(null),
        !skipStaticOnSilent ? apiClient.get('/phong-ban?cay=false') : Promise.resolve(null),
        !skipStaticOnSilent ? attendanceApi.getCampusConfig() : Promise.resolve(null),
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

      if (seq !== fetchSeqRef.current) return;

      if (usersSettled.status === 'fulfilled' && usersSettled.value) {
        const rawUsers = extractArray<NhanSuTongQuan>(usersSettled.value.data);
        const { activeCount, usersList } = splitActiveDashboardUsers(rawUsers);
        setTotalActiveAccounts(activeCount);
        setAllUsersList(usersList);
      }

      if (deptsSettled.status === 'fulfilled' && deptsSettled.value) {
        hasLoadedStaticRef.current = true;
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
        setAllPendingLeaves(scopedRequests);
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
        setRawTodaySchedules(extractArray<ScheduleItem>(schedSettled.value.data || []));
      }

      // Gộp an toàn dữ liệu hôm nay từ truy vấn 7 ngày (backend luôn ORDER BY ngay_cong DESC)
      let todayLoadedOk = false;
      if (sevenDaysSettled.status === 'fulfilled') {
        const rawSevenDays = sevenDaysSettled.value.records || [];
        const scopedSevenDays = isPersonalView ? filterRecordsOfUser(rawSevenDays, userIdStr) : rawSevenDays;
        setSevenDaysRecords(scopedSevenDays);

        const totalRecords = Number(sevenDaysSettled.value.pagination?.total ?? rawSevenDays.length);
        const lastRecordDate =
          rawSevenDays.length > 0 ? String(rawSevenDays[rawSevenDays.length - 1]?.ngay_cong || '').slice(0, 10) : '';
        const coversFullToday =
          isPersonalView ||
          totalRecords <= rawSevenDays.length ||
          rawSevenDays.length < sevenDaysLimit ||
          (lastRecordDate !== '' && lastRecordDate < todayDateIso);

        if (coversFullToday) {
          const derivedToday = scopedSevenDays.filter(
            (r) => String(r.ngay_cong || '').slice(0, 10) === todayDateIso
          );
          setTodayAttendanceRecords(derivedToday);
          todayLoadedOk = true;
        } else {
          try {
            const fallbackToday = await fetchTodayAttendanceDirect();
            if (seq !== fetchSeqRef.current) return;
            const rawToday = fallbackToday.records || [];
            setTodayAttendanceRecords(isPersonalView ? filterRecordsOfUser(rawToday, userIdStr) : rawToday);
            todayLoadedOk = true;
          } catch {
            const partialToday = scopedSevenDays.filter(
              (r) => String(r.ngay_cong || '').slice(0, 10) === todayDateIso
            );
            setTodayAttendanceRecords(partialToday);
            todayLoadedOk = true;
          }
        }
      }

      if (khoiSettled.status === 'fulfilled') {
        setKhoiHomNay(khoiSettled.value || null);
      }

      const coreChecks: PromiseSettledResult<unknown>[] = [deptsSettled, sevenDaysSettled, schedSettled];
      if (isManagerView) coreChecks.push(usersSettled);
      const rejectedCoreCount = coreChecks.filter((item) => item.status === 'rejected').length;
      if (rejectedCoreCount === coreChecks.length || (!todayLoadedOk && sevenDaysSettled.status === 'rejected')) {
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
      if (seq === fetchSeqRef.current) setIsLoading(false);
    }
  }, [todayDateIso, userIdStr, isManagerView, isPersonalView, canApproveAny, canViewPayrollSummary]);

  // Đồng bộ snapshot mới nhất vào bộ đệm SWR mỗi khi dữ liệu trang cập nhật (khi đã tải xong lần đầu)
  useEffect(() => {
    if (isLoading || loadError || !userIdStr) return;
    if (departments.length === 0 && sevenDaysRecords.length === 0 && rawTodaySchedules.length === 0 && !khoiHomNay) {
      return;
    }
    setPageCache(dashboardCacheKey, latestSnapRef.current);
  }, [
    dashboardCacheKey,
    isLoading,
    loadError,
    userIdStr,
    allUsersList,
    totalActiveAccounts,
    departments,
    totalDepartments,
    pendingLeaveCount,
    allPendingLeaves,
    payrollNetSalary,
    payrollStatus,
    campusInfo,
    rawTodaySchedules,
    khoiHomNay,
    todayAttendanceRecords,
    sevenDaysRecords,
  ]);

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
    const cached = getPageCache<typeof latestSnapRef.current>(dashboardCacheKey);
    if (cached) {
      setAllUsersList(cached.allUsersList);
      setTotalActiveAccounts(cached.totalActiveAccounts);
      setDepartments(cached.departments);
      setTotalDepartments(cached.totalDepartments);
      setPendingLeaveCount(cached.pendingLeaveCount);
      setAllPendingLeaves(cached.allPendingLeaves);
      setPayrollNetSalary(cached.payrollNetSalary);
      setPayrollStatus(cached.payrollStatus);
      setCampusInfo(cached.campusInfo);
      setRawTodaySchedules(cached.rawTodaySchedules);
      setKhoiHomNay(cached.khoiHomNay);
      setTodayAttendanceRecords(cached.todayAttendanceRecords);
      setSevenDaysRecords(cached.sevenDaysRecords);
      setIsLoading(false);
      void fetchDashboardData({ silent: true });
    } else {
      void fetchDashboardData({ silent: false });
    }
    return () => {
      if (dashboardRefreshTimerRef.current) {
        window.clearTimeout(dashboardRefreshTimerRef.current);
        dashboardRefreshTimerRef.current = null;
      }
    };
  }, [dashboardCacheKey, fetchDashboardData]);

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
    () => resolveMyCurrentRecord(todayAttendanceRecords, userIdStr, isPersonalView),
    [todayAttendanceRecords, userIdStr, isPersonalView]
  );

  const isMyOpenShift = Boolean(
    myTodayRecord?.thoi_gian_vao && !myTodayRecord?.thoi_gian_ra && myTodayRecord?.trang_thai !== 'thieu_check_out'
  );
  const canTriggerAttendanceModal = isMyOpenShift || !khoiHomNay || Boolean(khoiHomNay.co_the_check_in);
  const attendanceButtonTooltip = !canTriggerAttendanceModal
    ? khoiHomNay?.thong_bao || 'Hiện không có ca điểm danh phù hợp'
    : undefined;

  const personalAttendanceDisplay = useMemo(
    () => getPersonalTodayAttendanceSummary(myTodayRecord, khoiHomNay, isLoading, rawTodaySchedules.length),
    [myTodayRecord, khoiHomNay, isLoading, rawTodaySchedules.length]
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

  // PA2: Lọc đồng bộ Đơn chờ duyệt và Lịch giảng dạy hôm nay theo đơn vị đang chọn
  const scopedPendingLeaves = useMemo(() => {
    if (!scopedDeptIds || isPersonalView) return allPendingLeaves;
    const allowedUserIds = new Set(filteredUsersList.map((u) => String(u.id)));
    return allPendingLeaves.filter((req) => {
      const reqDeptId = String(req?.nguoi_dung?.don_vi_chinh_id || req?.nguoi_dung?.don_vi_chinh?.id || '');
      if (reqDeptId && scopedDeptIds.has(reqDeptId)) return true;
      const reqUserId = String(req?.nguoi_dung_id || req?.nguoi_dung?.id || '');
      return Boolean(reqUserId) && allowedUserIds.has(reqUserId);
    });
  }, [allPendingLeaves, scopedDeptIds, isPersonalView, filteredUsersList]);

  const effectivePendingLeaveCount = isPersonalView || !scopedDeptIds ? pendingLeaveCount : scopedPendingLeaves.length;
  const pendingLeaveList = useMemo(() => scopedPendingLeaves.slice(0, 4), [scopedPendingLeaves]);

  const todaySchedules = useMemo(() => {
    if (!scopedDeptIds || isPersonalView) return rawTodaySchedules;
    const allowedUserIds = new Set(filteredUsersList.map((u) => String(u.id)));
    return rawTodaySchedules.filter((sched: any) => {
      const teacherDeptId = String(
        sched?.nguoi_dung?.don_vi_chinh_id ||
          sched?.nguoi_dung?.don_vi_chinh?.id ||
          sched?.giang_vien?.don_vi_chinh_id ||
          sched?.mon_hoc?.phong_ban_id ||
          ''
      );
      if (teacherDeptId && scopedDeptIds.has(teacherDeptId)) return true;
      const teacherId = String(sched?.nguoi_dung_id || sched?.nguoi_dung?.id || sched?.giang_vien?.id || '');
      return Boolean(teacherId) && allowedUserIds.has(teacherId);
    });
  }, [rawTodaySchedules, scopedDeptIds, isPersonalView, filteredUsersList]);

  // PA2: Đồng bộ Quỹ lương tháng khi thay đổi bộ lọc đơn vị trên Dashboard
  useEffect(() => {
    if (!userIdStr || !isManagerView || !canViewPayrollSummary) return;
    let active = true;
    const now = new Date();
    const deptParam = departmentFilter && departmentFilter !== 'ALL' ? departmentFilter : undefined;
    payrollApi
      .getPayrollSummary(now.getMonth() + 1, now.getFullYear(), deptParam)
      .then((res) => {
        if (!active || !res) return;
        setPayrollNetSalary(res.tong_thuc_linh || 0);
        setPayrollStatus(resolvePayrollStatusLabel(res));
      })
      .catch(() => {
        // Giữ nguyên giá trị trước đó nếu lỗi mạng nhẹ
      });
    return () => {
      active = false;
    };
  }, [departmentFilter, isManagerView, canViewPayrollSummary, userIdStr]);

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
    canSwitchDashboardScope,
    dashboardScope,
    setDashboardScope,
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
    pendingLeaveCount: effectivePendingLeaveCount,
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
    myTodayRecord,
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
