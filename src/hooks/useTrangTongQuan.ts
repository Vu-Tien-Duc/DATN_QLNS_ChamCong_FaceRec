import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import type { DepartmentItem } from '@/components/chung/ChonDonVi';
import { useAuthStore } from '@/stores/useXacThucStore';
import { canPersonalCheckIn, hasRole, canApproveLeaveRequest, canApproveLevel1 } from '@/utils/phanQuyen';
import { apiClient, extractArray } from '@/services/ketNoiApi';
import { attendanceApi, AttendanceHistoryItem } from '@/services/chamCong.api';
import { leaveRequestApi, LeaveRequestData } from '@/services/donNghiPhep.api';
import { payrollApi } from '@/services/phieuLuong.api';
import { scheduleApi } from '@/services/lichTrinh.api';
import { useSocketEvent } from '@/services/ketNoiSocket';
import type { ScheduleItem } from '@/types/index';
import {
  getDescendantDepartmentIds,
  pickPreferredAttendanceRecord,
  KhoiHomNayInfo,
  getPersonalTodayAttendanceSummary,
  getEmpDepartmentId,
} from '@/pages/tongQuan/components/tongQuan.helpers';

export function useTrangTongQuan() {
  const { user } = useAuthStore();

  // =========================================================================
  // ROLE FLAGS — tính 1 lần, dùng xuyên suốt component
  // =========================================================================
  const isAdminRole   = hasRole(user, ['admin']);
  const isBGHRole     = hasRole(user, ['bgh']);
  const isTCCBRole    = hasRole(user, ['tccb']);
  const isKeToanRole  = hasRole(user, ['ke_toan']);
  const isUnitLeader  = hasRole(user, ['truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong']);
  const isSchoolWideManager = isAdminRole || isBGHRole || isTCCBRole || isKeToanRole;
  /** Các role cấp trên có thể xem thống kê tổng thể nhiều người */
  const isManagerView = isSchoolWideManager || isUnitLeader;
  /** Giảng viên / Nhân viên / Đào tạo — xem tổng quan cá nhân */
  const isPersonalView = !isManagerView;
  /** Có quyền duyệt đơn từ (cấp 1 hoặc cấp 2) */
  const canApproveAny = canApproveLevel1(user) || hasRole(user, ['admin', 'bgh', 'tccb']);

  // Loading & Modal states
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scannerMode, setScannerMode] = useState<'check-in' | 'check-out' | null>(null);
  const [isApprovingId, setIsApprovingId] = useState<string | null>(null);

  // Real backend metrics
  const [allUsersList, setAllUsersList] = useState<any[]>([]);
  const [totalActiveAccounts, setTotalActiveAccounts] = useState<number>(0);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [totalDepartments, setTotalDepartments] = useState<number>(0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);
  const [pendingLeaveList, setPendingLeaveList] = useState<LeaveRequestData[]>([]);
  const [payrollNetSalary, setPayrollNetSalary] = useState<number>(0);
  const [payrollStatus, setPayrollStatus] = useState<string>('Dự thảo');
  const [campusInfo, setCampusInfo] = useState<{ name: string; radiusMeters: number } | null>(null);

  // Today schedules & events
  const [todaySchedules, setTodaySchedules] = useState<ScheduleItem[]>([]);
  const [khoiHomNay, setKhoiHomNay] = useState<KhoiHomNayInfo | null>(null);

  // Today punches & 7-day logs
  const [todayAttendanceRecords, setTodayAttendanceRecords] = useState<AttendanceHistoryItem[]>([]);
  const [sevenDaysRecords, setSevenDaysRecords] = useState<AttendanceHistoryItem[]>([]);
  const [donutScope, setDonutScope] = useState<'today' | '7days'>('today');
  const [tableDateScope, setTableDateScope] = useState<'today' | '7days'>('today');
  const [tableFilter, setTableFilter] = useState<'ALL' | 'face_ai' | 'qr_code' | 'GPS'>('ALL');
  const [searchPunchKeyword, setSearchPunchKeyword] = useState<string>('');

  // Today date label (static per mount — không re-render mỗi giây)
  const currentDateStr = useMemo(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const daysOfWeek = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return `${daysOfWeek[now.getDay()]}, ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  }, []);

  // Today ISO Date string (YYYY-MM-DD)
  const todayDateIso = useMemo(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }, []);

  // ===========================================================================
  // DATA FETCHING (100% REAL APIS)
  // ===========================================================================

  const canViewPayrollSummary = hasRole(user, ['admin', 'bgh', 'ke_toan', 'truong_khoa', 'pho_khoa']);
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
      const currentMonth = now.getMonth() + 1;
      const currentYear = now.getFullYear();

      const canViewUsers = isManagerView;
      const canViewLeaves = true;

      const pad = (n: number) => String(n).padStart(2, '0');
      const dStart = new Date();
      dStart.setDate(dStart.getDate() - 6);
      const startIso = `${dStart.getFullYear()}-${pad(dStart.getMonth() + 1)}-${pad(dStart.getDate())}`;

      const fetchTodayAttendance = isPersonalView
        ? attendanceApi.getMyAttendanceHistory({ tu_ngay: todayDateIso, den_ngay: todayDateIso, gioi_han: 100 })
        : attendanceApi.getAttendanceHistory({ tu_ngay: todayDateIso, den_ngay: todayDateIso, gioi_han: 100 });

      const fetchSevenDaysAttendance = isPersonalView
        ? attendanceApi.getMyAttendanceHistory({ tu_ngay: startIso, den_ngay: todayDateIso, gioi_han: 100 })
        : attendanceApi.getAttendanceHistory({ tu_ngay: startIso, den_ngay: todayDateIso, gioi_han: 100 });

      // Tải song song toàn bộ API để tránh nghẽn chuỗi tuần tự (waterfall)
      const shouldFetchKhoi = canPersonalCheckIn(useAuthStore.getState().user);
      const [usersSettled, deptsSettled, campusSettled, todaySettled, leaveSettled, payrollSettled, schedSettled, sevenDaysSettled, khoiSettled] =
        await Promise.allSettled([
          canViewUsers ? apiClient.get('/nguoi-dung?gioi_han=100') : Promise.resolve({ data: { data: [] } }),
          apiClient.get('/phong-ban?cay=false'),
          attendanceApi.getCampusConfig(),
          fetchTodayAttendance,
          canViewLeaves ? leaveRequestApi.getLeaveRequests({ trang_thai: 'pending' }) : Promise.resolve({ data: [] }),
          canViewPayrollSummary
            ? payrollApi.getPayrollSummary(currentMonth, currentYear)
            : Promise.resolve({ tong_thuc_linh: 0, da_khoa: false, da_khoa_mot_phan: false }),
          scheduleApi.getTodaySchedules(
            isPersonalView && userIdStr ? { ngay: todayDateIso, nguoi_dung_id: userIdStr } : { ngay: todayDateIso }
          ),
          fetchSevenDaysAttendance,
          shouldFetchKhoi ? attendanceApi.getKhoiHomNay() : Promise.resolve(null),
        ]);

      if (usersSettled.status === 'fulfilled') {
        const rawUsersList = extractArray(usersSettled.value.data);
        const activeUsers = rawUsersList.filter(
          (u: any) => u?.kich_hoat !== false && u?.trang_thai_lam_viec !== 'da_nghi_viec'
        );
        const usersList = activeUsers.filter(
          (u: any) => !['admin', 'bgh'].includes(String(u.vai_tro_chinh || '').trim().toLowerCase())
        );
        setTotalActiveAccounts(activeUsers.length);
        setAllUsersList(usersList);
      }
      if (deptsSettled.status === 'fulfilled') {
        const deptsList = extractArray(deptsSettled.value.data);
        setDepartments(deptsList as DepartmentItem[]);
        setTotalDepartments(deptsList.length || 0);
      }
      if (campusSettled.status === 'fulfilled' && campusSettled.value) {
        setCampusInfo({
          name:
            campusSettled.value.name || 'Cơ sở chấm công',
          radiusMeters: Number(campusSettled.value.radiusMeters ?? 150),
        });
      }

      const currentUserId = userIdStr.toLowerCase();
      const matchesCurrentUser = (r: any) => {
        if (!currentUserId) return true;
        const rid = String(r?.nguoi_dung_id || r?.nguoi_dung?.id || r?.nguoi_dung?._id || '').toLowerCase();
        return !rid || rid === currentUserId;
      };

      if (todaySettled.status === 'fulfilled') {
        const rawTodayRecords = todaySettled.value.records || [];
        setTodayAttendanceRecords(
          isPersonalView ? rawTodayRecords.filter(matchesCurrentUser) : rawTodayRecords
        );
      }

      if (canViewLeaves && leaveSettled.status === 'fulfilled') {
        const leaveRes: any = leaveSettled.value;
        const requests = Array.isArray(leaveRes?.data)
          ? leaveRes.data
          : Array.isArray(leaveRes?.requests)
            ? leaveRes.requests
            : [];
        const currentUserObj = useAuthStore.getState().user;
        const scopedRequests = canApproveAny
          ? requests.filter((r: any) => canApproveLeaveRequest(currentUserObj, r))
          : requests.filter(matchesCurrentUser);
        setPendingLeaveCount(scopedRequests.length);
        setPendingLeaveList(scopedRequests.slice(0, 4));
      } else if (!canViewLeaves) {
        setPendingLeaveCount(0);
        setPendingLeaveList([]);
      }

      if (canViewPayrollSummary && payrollSettled.status === 'fulfilled') {
        const payrollRes: any = payrollSettled.value;
        setPayrollNetSalary(payrollRes.tong_thuc_linh || 0);
        setPayrollStatus(
          payrollRes.da_khoa
            ? 'Đã khóa sổ'
            : payrollRes.da_khoa_mot_phan
              ? 'Khóa một phần'
              : 'Dự thảo'
        );
      } else if (!canViewPayrollSummary) {
        setPayrollNetSalary(0);
        setPayrollStatus('Không áp dụng');
      }

      if (schedSettled.status === 'fulfilled') {
        setTodaySchedules(extractArray<ScheduleItem>(schedSettled.value.data || []));
      }

      if (sevenDaysSettled.status === 'fulfilled') {
        const rawSevenDays = sevenDaysSettled.value.records || [];
        setSevenDaysRecords(
          isPersonalView ? rawSevenDays.filter(matchesCurrentUser) : rawSevenDays
        );
      }

      if (khoiSettled.status === 'fulfilled') {
        setKhoiHomNay(khoiSettled.value || null);
      } else {
        setKhoiHomNay(null);
      }

      const coreChecks: PromiseSettledResult<unknown>[] = [deptsSettled, todaySettled, sevenDaysSettled, schedSettled];
      if (canViewUsers) {
        coreChecks.push(usersSettled);
      }
      const rejectedCoreCount = coreChecks.filter((item) => item.status === 'rejected').length;
      if (rejectedCoreCount === coreChecks.length || (todaySettled.status === 'rejected' && sevenDaysSettled.status === 'rejected')) {
        const msg = 'Không thể tải dữ liệu từ máy chủ. Vui lòng kiểm tra kết nối Backend/CSDL và thử lại.';
        setLoadError(msg);
        if (!isSilent) {
          toast.error(msg, { id: 'dashboard-load-error' });
        }
      } else {
        setLoadError(null);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải dữ liệu Dashboard:', err);
      const msg = 'Không thể đồng bộ toàn bộ dữ liệu Dashboard.';
      setLoadError(msg);
      if (!isSilent) {
        toast.error(msg, { id: 'dashboard-load-error' });
      }
    } finally {
      if (!isSilent) {
        setIsLoading(false);
      }
    }
  }, [todayDateIso, userIdStr, isManagerView, isPersonalView, canApproveAny, canViewPayrollSummary]);

  const scheduleSilentRefresh = useCallback(() => {
    if (dashboardRefreshTimerRef.current) {
      window.clearTimeout(dashboardRefreshTimerRef.current);
    }
    dashboardRefreshTimerRef.current = window.setTimeout(() => {
      dashboardRefreshTimerRef.current = null;
      fetchDashboardData({ silent: true });
    }, 500);
  }, [fetchDashboardData]);

  useEffect(() => {
    fetchDashboardData({ silent: false });
    return () => {
      if (dashboardRefreshTimerRef.current) {
        window.clearTimeout(dashboardRefreshTimerRef.current);
        dashboardRefreshTimerRef.current = null;
      }
    };
  }, [fetchDashboardData]);

  // ===========================================================================
  // REALTIME SOCKET.IO LISTENERS (DEBOUNCED & SILENT REFRESH)
  // ===========================================================================
  useSocketEvent('attendance:new-punch', (punchData: any) => {
    const isMyPunch = String(punchData?.nguoi_dung_id || '').toLowerCase() === userIdStr.toLowerCase();
    if (isManagerView || isMyPunch) {
      const isCheckOut = punchData?.loai_quet === 'check_out';
      const punchUserName = punchData?.ho_ten || 'Cán bộ';
      toast.success(
        `Điểm danh: ${punchUserName} vừa quét ${
          isCheckOut ? 'tan ca' : 'vào ca'
        }!`,
        { icon: '⚡' }
      );
    }
    scheduleSilentRefresh();
  });

  useSocketEvent('attendance:update', () => {
    scheduleSilentRefresh();
  });

  useSocketEvent('security:fraud-alert', (alertData: any) => {
    if (!isManagerView) return;
    toast.error(`Cảnh báo an ninh: ${alertData?.message || 'Phát hiện vị trí chấm công ngoài vùng trường!'}`, {
      icon: '🚨',
      duration: 6000,
    });
  });

  useSocketEvent('leave:status-changed', () => {
    scheduleSilentRefresh();
  });

  // Handler duyệt nhanh 1-click đơn nghỉ phép
  const handleQuickApproveLeave = async (requestId: string) => {
    setIsApprovingId(requestId);
    try {
      await leaveRequestApi.approveLeaveRequest(requestId, 'Phê duyệt nhanh qua Dashboard.');
      toast.success('Đã phê duyệt đơn nghỉ phép thành công!');
      window.dispatchEvent(new Event('leave-requests:changed'));
      fetchDashboardData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể phê duyệt đơn.');
    } finally {
      setIsApprovingId(null);
    }
  };

  // Tập đơn vị con đa cấp theo bộ lọc Khoa/Viện
  const scopedDeptIds = useMemo(() => {
    if (departmentFilter === 'ALL') return null;
    return getDescendantDepartmentIds(departmentFilter, departments);
  }, [departmentFilter, departments]);

  // Lọc danh sách nhân viên áp dụng bộ lọc Khoa / Bộ môn đa cấp
  const filteredUsersList = useMemo(() => {
    if (!scopedDeptIds) return allUsersList;
    const selectedDept = departments.find((d) => String(d.id) === String(departmentFilter));
    const isBghFilter = selectedDept
      ? String(selectedDept.loai_don_vi || '').toLowerCase().includes('bgh') ||
        String(selectedDept.ten_phong_ban || '').toLowerCase().includes('giám hiệu')
      : false;

    return allUsersList.filter((u) => {
      const uDeptId = getEmpDepartmentId(u);
      if (isBghFilter) {
        return String(u.vai_tro_chinh || '').toLowerCase().includes('bgh') || scopedDeptIds.has(uDeptId);
      }
      if (uDeptId && scopedDeptIds.has(uDeptId)) return true;

      const roleList = Array.isArray(u.danh_sach_vai_tro) ? u.danh_sach_vai_tro : [];
      return roleList.some((r: any) => {
        const rDept = r.don_vi_id;
        if (!rDept) return false;
        const rId = typeof rDept === 'object' && rDept !== null ? String(rDept.id || '') : String(rDept);
        return scopedDeptIds.has(rId);
      });
    });
  }, [allUsersList, departmentFilter, departments, scopedDeptIds]);

  const totalStaff = filteredUsersList.length;

  const faceRegisteredCount = useMemo(
    () => filteredUsersList.filter((u: any) => Boolean(u.da_dang_ky_face)).length,
    [filteredUsersList]
  );

  const myTodayRecord = useMemo(() => {
    const myId = String(user?.id || '').toLowerCase();
    const todayMatch = pickPreferredAttendanceRecord(todayAttendanceRecords, myId);
    if (todayMatch?.thoi_gian_vao && !todayMatch?.thoi_gian_ra) {
      return todayMatch;
    }
    // Hỗ trợ ca qua đêm: kiểm tra trong 7 ngày gần nhất có ca đang mở từ hôm trước không
    const openOvernight = sevenDaysRecords.find(
      (r: any) =>
        String(r?.nguoi_dung_id || r?.nguoi_dung?.id || '').toLowerCase() === myId &&
        Boolean(r?.thoi_gian_vao) &&
        !r?.thoi_gian_ra &&
        r?.trang_thai !== 'thieu_check_out'
    );
    if (openOvernight) return openOvernight;
    return todayMatch || (isPersonalView ? todayAttendanceRecords[0] : null) || null;
  }, [todayAttendanceRecords, sevenDaysRecords, user?.id, isPersonalView]);

  const isMyOpenShift = Boolean(myTodayRecord?.thoi_gian_vao && !myTodayRecord?.thoi_gian_ra);
  const canTriggerAttendanceModal = isMyOpenShift || !khoiHomNay || Boolean(khoiHomNay.co_the_check_in);
  const attendanceButtonTooltip = !canTriggerAttendanceModal
    ? khoiHomNay?.thong_bao || 'Hiện không có ca điểm danh phù hợp'
    : undefined;
  const personalAttendanceDisplay = useMemo(
    () => getPersonalTodayAttendanceSummary(myTodayRecord, khoiHomNay, isLoading, todaySchedules.length),
    [myTodayRecord, khoiHomNay, isLoading, todaySchedules.length]
  );

  const personalSevenDayStats = useMemo(() => {
    let onTime = 0;
    let lateAndEarly = 0;
    let total = sevenDaysRecords.length;
    sevenDaysRecords.forEach((r: any) => {
      if (r.trang_thai === 'on_time') onTime++;
      else if (r.trang_thai === 'late' || r.trang_thai === 'early_leave') lateAndEarly++;
    });
    const present = onTime + lateAndEarly + sevenDaysRecords.filter((r: any) => r.trang_thai === 'thieu_check_out').length;
    const rate = total > 0 ? Math.min(100, Math.round((present / total) * 100)) : 0;
    return { onTime, lateAndEarly, present, total, rate };
  }, [sevenDaysRecords]);

  const isLogInScopedDept = useCallback(
    (log: any) => {
      if (!scopedDeptIds) return true;
      const uObj = log?.nguoi_dung;
      if (uObj) {
        const uDept = getEmpDepartmentId(uObj);
        if (uDept && scopedDeptIds.has(uDept)) return true;
      }
      const uid = String(log?.nguoi_dung_id || uObj?.id || '');
      return filteredUsersList.some((u) => String(u.id) === uid);
    },
    [scopedDeptIds, filteredUsersList]
  );

  // Thống kê điểm danh hôm nay tính động theo bộ lọc đơn vị & đọc đúng trường chuẩn trang_thai
  const todayAttendanceStats = useMemo(() => {
    const scopedToday = todayAttendanceRecords.filter(isLogInScopedDept);
    let onTime = 0;
    let late = 0;
    let early = 0;
    let absent = 0;
    let excused = 0;
    let thieuCheckOut = 0;

    scopedToday.forEach((r: any) => {
      const st = r.trang_thai;
      if (st === 'on_time') onTime++;
      else if (st === 'late') late++;
      else if (st === 'early_leave') early++;
      else if (st === 'excused_absence') excused++;
      else if (st === 'absent') absent++;
      else if (st === 'thieu_check_out') thieuCheckOut++;
    });

    const present = onTime + late + early + thieuCheckOut;
    const totalExpected = totalStaff > 0 ? totalStaff : present + absent + excused || 1;
    const calculatedRate = totalExpected > 0 ? Math.round((present / totalExpected) * 100) : 0;

    return {
      present,
      onTime,
      late,
      earlyLeave: early,
      absent,
      excused,
      thieuCheckOut,
      rate: Math.min(100, calculatedRate),
    };
  }, [todayAttendanceRecords, isLogInScopedDept, totalStaff]);

  // Thống kê cho biểu đồ Donut hỗ trợ chuyển đổi linh hoạt giữa "Hôm nay" và "7 ngày gần nhất"
  const donutStats = useMemo(() => {
    const source = donutScope === 'today' ? todayAttendanceRecords : sevenDaysRecords;
    const scoped = source.filter(isLogInScopedDept);
    let onTime = 0;
    let late = 0;
    let early = 0;
    let absent = 0;
    let excused = 0;
    let thieuCheckOut = 0;

    scoped.forEach((r: any) => {
      const st = r.trang_thai;
      if (st === 'on_time') onTime++;
      else if (st === 'late') late++;
      else if (st === 'early_leave') early++;
      else if (st === 'excused_absence') excused++;
      else if (st === 'absent') absent++;
      else if (st === 'thieu_check_out') thieuCheckOut++;
    });

    const lateAndEarly = late + early;
    const present = onTime + lateAndEarly + thieuCheckOut;
    const totalRecords = onTime + lateAndEarly + excused + absent + thieuCheckOut;
    const denom = donutScope === 'today' && totalStaff > 0 ? Math.max(totalStaff, totalRecords) : totalRecords;
    const rate = denom > 0 ? Math.min(100, Math.round((present / denom) * 100)) : 0;

    return {
      onTime,
      lateAndEarly,
      excused,
      absent,
      thieuCheckOut,
      present,
      totalRecords,
      rate,
    };
  }, [donutScope, todayAttendanceRecords, sevenDaysRecords, isLogInScopedDept, totalStaff]);

  // Biểu đồ xu hướng 7 ngày tính động theo bộ lọc đơn vị
  const weeklyTrendData = useMemo(() => {
    const daysOfWeek = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const past7Days: Array<{ day: string; dateStr: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const pad = (n: number) => String(n).padStart(2, '0');
      const dStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const dayLabel = i === 0 ? 'Hôm nay' : `${daysOfWeek[d.getDay()]} (${pad(d.getDate())})`;
      past7Days.push({ day: dayLabel, dateStr: dStr });
    }

    const scopedSevenDays = sevenDaysRecords.filter(isLogInScopedDept);
    return past7Days.map((item) => {
      const dayLogs = scopedSevenDays.filter((r: any) => r.ngay_cong === item.dateStr);
      const pCount = dayLogs.filter((r: any) => r.trang_thai === 'on_time').length;
      const lCount = dayLogs.filter((r: any) => r.trang_thai === 'late' || r.trang_thai === 'early_leave').length;
      const eCount = dayLogs.filter((r: any) => r.trang_thai === 'excused_absence').length;
      const mCount = dayLogs.filter((r: any) => r.trang_thai === 'thieu_check_out').length;
      const aCount = dayLogs.filter((r: any) => r.trang_thai === 'absent').length;
      return {
        day: item.day,
        dateStr: item.dateStr,
        present: pCount,
        late: lCount,
        excused: eCount,
        missingCo: mCount,
        absent: aCount,
      };
    });
  }, [sevenDaysRecords, isLogInScopedDept]);

  // Trích xuất tập phương thức chấm công từ toàn bộ lượt quét của bản ghi (check-in / check-out)
  const getPunchMethodFlags = useCallback((item: any) => {
    const methods: string[] = Array.isArray(item.luot_quet)
      ? item.luot_quet.map((lq: any) => String(lq?.phuong_thuc || '').toLowerCase()).filter(Boolean)
      : [];
    const isGps = methods.some((m) => m.includes('gps'));
    const isQr = methods.some((m) => m.includes('qr'));
    const isFace = methods.some((m) => m.includes('face')) || (methods.length === 0 && Boolean(item.thoi_gian_vao));
    return { isFace, isQr, isGps };
  }, []);

  // Nguồn dữ liệu bảng chấm công theo khoảng thời gian chuẩn (Hôm nay vs 7 ngày qua)
  const scopedTodayPunches = useMemo(
    () => (scopedDeptIds ? todayAttendanceRecords.filter(isLogInScopedDept) : todayAttendanceRecords),
    [todayAttendanceRecords, scopedDeptIds, isLogInScopedDept]
  );

  const scopedSevenDaysPunches = useMemo(
    () => (scopedDeptIds ? sevenDaysRecords.filter(isLogInScopedDept) : sevenDaysRecords),
    [sevenDaysRecords, scopedDeptIds, isLogInScopedDept]
  );

  const activeTableSource = tableDateScope === 'today' ? scopedTodayPunches : scopedSevenDaysPunches;

  // Đếm số lượng bản ghi theo phương thức trong phạm vi đơn vị & ngày đang chọn
  const punchMethodCounts = useMemo(() => {
    let all = 0;
    let face = 0;
    let qr = 0;
    let gps = 0;
    activeTableSource.forEach((item: any) => {
      all++;
      const { isFace, isQr, isGps } = getPunchMethodFlags(item);
      if (isFace) face++;
      if (isQr) qr++;
      if (isGps) gps++;
    });
    return { all, face, qr, gps };
  }, [activeTableSource, getPunchMethodFlags]);

  // Filtered live punch list
  const filteredPunches = useMemo(() => {
    return activeTableSource.filter((item: any) => {
      const { isFace, isQr, isGps } = getPunchMethodFlags(item);

      // Filter by device type
      if (tableFilter === 'face_ai' && !isFace) return false;
      if (tableFilter === 'qr_code' && !isQr) return false;
      if (tableFilter === 'GPS' && !isGps) return false;

      // Filter by keyword
      if (searchPunchKeyword.trim()) {
        const kw = searchPunchKeyword.toLowerCase().trim();
        const userObj = item.nguoi_dung;
        const name = (userObj?.ho_ten || '').toLowerCase();
        const code = (userObj?.ma_can_bo || '').toLowerCase();
        const dept = (userObj?.don_vi_chinh?.ten_phong_ban || '').toLowerCase();
        if (!name.includes(kw) && !code.includes(kw) && !dept.includes(kw)) return false;
      }

      return true;
    });
  }, [activeTableSource, tableFilter, searchPunchKeyword, getPunchMethodFlags]);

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
