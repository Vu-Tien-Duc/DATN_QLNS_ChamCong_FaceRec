import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Camera,
  FilePlus,
  Sparkles,
  ArrowRight,
  RefreshCw,
  ScanFace,
  ChevronRight,
  FileText,
  CheckCheck,
  MapPin,
  CalendarDays,
  FileSpreadsheet,
  Users,
  DollarSign,
  QrCode,
} from 'lucide-react';
import { DepartmentSelect, DepartmentItem } from '../../components/chung/ChonDonVi';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { Button } from '../../components/chung/NutBam';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { UserAvatar } from '../../components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '../../components/chung/OTimKiem';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/useXacThucStore';
import { canPersonalCheckIn, getRoleLabel, hasRole, canApproveLeaveRequest, canApproveLevel1, canOperateAttendanceKiosk } from '../../utils/phanQuyen';
import { apiClient, extractArray } from '../../api/apiClient';
import { attendanceApi, AttendanceHistoryItem } from '../../api/chamCong.api';
import { leaveRequestApi, LeaveRequestData } from '../../api/donNghiPhep.api';
import { payrollApi } from '../../api/phieuLuong.api';
import { scheduleApi } from '../../api/lichTrinh.api';
import { useSocketEvent, useSocketStatus } from '../../api/socket';
import { FaceAttendanceScannerModal } from '../../components/sinhTracHoc/ModalQuetChamCong';
import { ScheduleItem } from '../../types/index';
import { formatVND, formatTimeVN } from '../../utils/dinhDang';
import {
  STATUS_CONFIGS,
  formatShortDateDDMM,
  sanitizeExcelCell,
  getDescendantDepartmentIds,
  LiveClockText,
  pickPreferredAttendanceRecord,
  KhoiHomNayInfo,
  getPersonalTodayAttendanceSummary,
} from './components/tongQuan.helpers';
import { TongQuanCharts } from './components/TongQuanCharts';
import { TongQuanBottomSection } from './components/TongQuanBottomSection';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isSocketConnected = useSocketStatus();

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
  const [scannerMode, setScannerMode] = useState<'check-in' | 'check-out' | null>(null);
  const [isApprovingId, setIsApprovingId] = useState<string | null>(null);

  // Real backend metrics
  const [allUsersList, setAllUsersList] = useState<any[]>([]);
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
        const usersList = rawUsersList.filter(
          (u: any) => !['admin', 'bgh'].includes(String(u.vai_tro_chinh || '').trim().toLowerCase())
        );
        setAllUsersList(usersList);
      }
      if (deptsSettled.status === 'fulfilled') {
        const deptsList = extractArray(deptsSettled.value.data);
        setDepartments(deptsList as DepartmentItem[]);
        setTotalDepartments(deptsList.length || 0);
      }
      if (campusSettled.status === 'fulfilled' && campusSettled.value) {
        setCampusInfo({
          name: campusSettled.value.name || 'Cơ sở chính Trường Đại học Nguyễn Trãi',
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
    } catch (err: any) {
      console.error('Lỗi khi tải dữ liệu Dashboard:', err);
      if (!isSilent) {
        toast.error('Không thể đồng bộ toàn bộ dữ liệu Dashboard.');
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

  // Helper lấy ID đơn vị của nhân sự
  const getEmpDepartmentId = (u: any): string => {
    if (u.don_vi_chinh_id) return String(u.don_vi_chinh_id);
    if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object') return String(u.don_vi_chinh.id || '');
    return '';
  };

  // Helper lấy tên hiển thị đơn vị chính xác
  const getEmpDepartmentName = (u: any): string => {
    if (u.ten_phong_ban && String(u.ten_phong_ban).trim()) return String(u.ten_phong_ban).trim();
    if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object' && u.don_vi_chinh.ten_phong_ban) {
      return String(u.don_vi_chinh.ten_phong_ban);
    }
    const deptId = getEmpDepartmentId(u);
    if (deptId && departments.length > 0) {
      const found = departments.find((d) => String(d.id) === deptId);
      if (found) return found.ten_phong_ban || 'Văn phòng / Ban';
    }
    return 'Văn phòng / Ban';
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

  // Xuất Báo Cáo Chấm Công Sáng Nay ra file Excel (.xlsx)
  const handleExportMorningReportExcel = async () => {
    if (!filteredUsersList.length) {
      toast.error('Không có dữ liệu nhân sự để xuất báo cáo.');
      return;
    }
    try {
      const XLSX = await import('xlsx');
      const now = new Date();
      const dateStr = now.toLocaleDateString('vi-VN');

      const dataRows = filteredUsersList.map((emp, i) => {
        const empId = String(emp.id);
        const deptName = getEmpDepartmentName(emp);

        // Tìm kiếm log chấm công hôm nay ưu tiên bản ghi đang mở / đã check-in của cán bộ này
        const punchLog: any = pickPreferredAttendanceRecord(todayAttendanceRecords, empId);

        const hasIn = Boolean(punchLog?.thoi_gian_vao);
        const hasOut = Boolean(punchLog?.thoi_gian_ra);
        const checkInFormatted = hasIn ? formatTimeVN(punchLog?.thoi_gian_vao) : '--:--:--';
        const checkOutFormatted = hasOut ? formatTimeVN(punchLog?.thoi_gian_ra) : '--:--:--';
        const statusMeta = punchLog
          ? STATUS_CONFIGS[punchLog.trang_thai] || { label: 'Có mặt' }
          : { label: 'Chưa check-in' };

        const firstPunch = punchLog?.luot_quet?.[0];
        const rawMethod = String(firstPunch?.phuong_thuc || '').toLowerCase();
        const methodStr = punchLog
          ? rawMethod.includes('gps')
            ? 'Mobile GPS'
            : rawMethod.includes('qr')
              ? 'Mã QR động'
              : rawMethod.includes('thu_cong') || rawMethod.includes('manual')
                ? 'Thủ công (Admin)'
                : 'Face AI Kiosk'
          : '--';

        return {
          'STT': i + 1,
          'Mã Cán Bộ': sanitizeExcelCell(emp.ma_can_bo || '--'),
          'Họ Và Tên': sanitizeExcelCell(emp.ho_ten || '--'),
          'Khoa / Bộ Môn': sanitizeExcelCell(deptName),
          'Chức Vụ': sanitizeExcelCell(emp.chuc_vu || 'Giảng viên'),
          'Ngày Điểm Danh': dateStr,
          'Giờ Check-in': checkInFormatted,
          'Giờ Check-out': checkOutFormatted,
          'Trạng Thái Sáng Nay': statusMeta.label,
          'Phương Thức Xác Thực': methodStr,
          'Độ Tin Cậy AI': firstPunch?.do_tin_cay_ai ? `${Number(firstPunch.do_tin_cay_ai).toFixed(2)} cos` : '--',
          'Face ID': emp.da_dang_ky_face ? 'Đã kích hoạt' : 'Chưa đăng ký',
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 26 },
        { wch: 28 },
        { wch: 18 },
        { wch: 16 },
        { wch: 15 },
        { wch: 15 },
        { wch: 20 },
        { wch: 22 },
        { wch: 16 },
        { wch: 16 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Báo Cáo Sáng Nay');

      const fileName = `Bao_Cao_Cham_Cong_Sang_Nay_${todayDateIso}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Báo cáo chấm công sáng nay (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất Báo cáo sáng nay:', err);
      toast.error('Lỗi khi đóng gói tệp Excel.');
    }
  };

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

  return (
    <div className="space-y-4">
      {/* =====================================================================
          1. PAGE HEADER & ACTIONS
      ===================================================================== */}
      <PageHeader
        title={isPersonalView ? 'Trang Tổng Quan Cá Nhân' : 'Bảng Điều Khiển Giám Sát'}
        subtitle={
          isPersonalView
            ? 'Theo dõi chấm công, lịch dạy và đơn từ của bạn.'
            : 'Theo dõi chấm công nhận diện khuôn mặt, đơn từ và lịch trình toàn trường.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Bộ lọc Đơn vị — chỉ hiện với Manager */}
            {isManagerView && (
              <div className="w-full sm:w-64">
                <DepartmentSelect
                  departments={departments}
                  value={departmentFilter}
                  onChange={(val) => setDepartmentFilter(val)}
                  allowAll={true}
                  allLabel="Tất cả đơn vị"
                  placeholder="Lọc theo Khoa / Phòng ban..."
                  size="sm"
                />
              </div>
            )}

            {/* Xuất Excel — chỉ hiện với Manager */}
            {isManagerView && (
              <Button
                onClick={handleExportMorningReportExcel}
                variant="outline"
                size="sm"
                leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                type="button"
                title="Xuất danh sách điểm danh sáng nay ra file Excel (.xlsx)"
              >
                Xuất sáng nay
              </Button>
            )}

            <Button
              onClick={() => fetchDashboardData({ silent: false })}
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />}
              type="button"
              title="Làm mới dữ liệu Dashboard"
              disabled={isLoading}
            >
              {isLoading ? 'Đang tải...' : 'Làm mới'}
            </Button>

            {canOperateAttendanceKiosk(user) && (
              <Button
                onClick={() => navigate('/diem-danh-khuon-mat?tab=qr')}
                variant="outline"
                size="sm"
                leftIcon={<QrCode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                type="button"
                title="Mở màn hình phát mã QR động 20s tại cửa phòng / trạm điểm danh"
              >
                Phát mã QR Kiosk
              </Button>
            )}

            {canPersonalCheckIn(user) && (
              <>
                <Button
                  onClick={() => navigate('/don-nghi-phep')}
                  variant="outline"
                  size="sm"
                  leftIcon={<CheckCheck className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
                  type="button"
                >
                  Nộp đơn phép
                </Button>

                <Button
                  onClick={() => setScannerMode(isMyOpenShift ? 'check-out' : 'check-in')}
                  disabled={!canTriggerAttendanceModal}
                  title={attendanceButtonTooltip}
                  variant="primary"
                  size="sm"
                  leftIcon={<Camera className="w-3.5 h-3.5" />}
                  type="button"
                >
                  {isMyOpenShift ? 'Tan ca (Check-out)' : 'Điểm danh Face ID'}
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* =====================================================================
          FLUX HERO CARD: GOOD MORNING BANNER + 4 EMBEDDED METRICS
      ===================================================================== */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-50 via-white to-brand-100/70 border border-brand-200/80 dark:from-slate-900 dark:via-slate-900 dark:to-brand-950/90 dark:border-slate-800 p-6 sm:p-7 text-slate-900 dark:text-white shadow-xs dark:shadow-none">
        <div className="relative z-10 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100/80 dark:bg-white/15 backdrop-blur-md text-[11px] font-semibold text-brand-700 dark:text-indigo-100 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300" />
                <span>Hệ thống Nhân sự & Điểm danh Thông minh NTU</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {(() => {
                  const hour = new Date().getHours();
                  if (hour < 12) return 'Chào buổi sáng';
                  if (hour < 18) return 'Chào buổi chiều';
                  return 'Chào buổi tối';
                })()}
                , {user?.ho_ten || 'Quý Thầy/Cô'}!
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-indigo-100/90 mt-1">
                {currentDateStr} • <LiveClockText /> — Chúc Thầy/Cô một ngày làm việc và giảng dạy hiệu quả.
              </p>
            </div>

            {canPersonalCheckIn(user) && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setScannerMode(isMyOpenShift ? 'check-out' : 'check-in')}
                  disabled={!canTriggerAttendanceModal}
                  title={attendanceButtonTooltip}
                  type="button"
                  className={`h-9 px-4 rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-2 transition-all ${
                    canTriggerAttendanceModal
                      ? 'bg-brand-600 hover:bg-brand-700 text-white dark:bg-white dark:hover:bg-indigo-50 dark:text-indigo-700 cursor-pointer'
                      : 'bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-indigo-200/70 cursor-not-allowed'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>{isMyOpenShift ? 'Tan ca (Check-out)' : 'Điểm danh Face ID'}</span>
                </button>
                <button
                  onClick={() => navigate('/don-nghi-phep')}
                  type="button"
                  className="h-9 px-4 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-slate-200 dark:bg-white/15 dark:hover:bg-white/25 dark:text-white dark:border-white/25 backdrop-blur-sm text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer"
                >
                  <FilePlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Nộp đơn phép</span>
                </button>
              </div>
            )}
          </div>

          {/* 4 Metric Cards inside Hero Banner (Role-Aware Flux Style) */}
          {isPersonalView ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Điểm danh hôm nay</span>
                  <ScanFace className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                </div>
                <div className="mt-2">
                  <div className="text-xl sm:text-2xl font-black font-mono tracking-tight truncate text-slate-900 dark:text-white">
                    {personalAttendanceDisplay.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                    {personalAttendanceDisplay.subtitle}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Chuyên cần 7 ngày</span>
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-300">
                    {personalSevenDayStats.rate}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    {personalSevenDayStats.onTime} đúng giờ • {personalSevenDayStats.lateAndEarly} muộn/sớm
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Đơn từ của tôi</span>
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-amber-600 dark:text-amber-300">
                    {String(pendingLeaveCount).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    Đang chờ cấp trên duyệt
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Lịch trình hôm nay</span>
                  <CalendarDays className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                    {todaySchedules.length}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                    {todaySchedules[0]
                      ? `${String((todaySchedules[0] as any).gio_bat_dau || '').slice(0, 5)} • ${(todaySchedules[0] as any).mon_hoc?.ten_mon || 'Lịch giảng dạy'}`
                      : 'Hôm nay chưa có lịch'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>{isUnitLeader && !isSchoolWideManager ? 'Nhân sự đơn vị' : 'Tổng nhân sự'}</span>
                  <Users className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                    {totalStaff}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                    {isUnitLeader && !isSchoolWideManager
                      ? (user?.don_vi_chinh?.ten_phong_ban || 'Đơn vị trực thuộc')
                      : `${totalDepartments} khoa & phòng ban`}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Tỷ lệ đi làm</span>
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-300">
                    {todayAttendanceStats.rate}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    {todayAttendanceStats.onTime} đúng giờ • {todayAttendanceStats.late} muộn
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Đơn chờ duyệt</span>
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-amber-600 dark:text-amber-300">
                    {String(pendingLeaveCount).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    {canApproveAny ? 'Cần bạn phê duyệt' : 'Đang chờ xử lý'}
                  </div>
                </div>
              </div>

              {isTCCBRole && !hasRole(user, ['admin', 'bgh', 'ke_toan']) ? (
                <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                    <span>Đã đăng ký Face ID</span>
                    <ScanFace className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                  </div>
                  <div className="mt-2">
                    <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                      {faceRegisteredCount}/{totalStaff}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                      Tỷ lệ {totalStaff > 0 ? Math.round((faceRegisteredCount / totalStaff) * 100) : 0}% nhân sự
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                    <span>Quỹ lương T{new Date().getMonth() + 1}</span>
                    <DollarSign className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                  </div>
                  <div className="mt-2">
                    <div className="text-xl sm:text-2xl font-black font-mono tracking-tight truncate text-slate-900 dark:text-white">
                      {payrollNetSalary > 0 ? formatVND(payrollNetSalary) : '0 đ'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                      Trạng thái: {payrollStatus}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Decorative background glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-indigo-900/30 blur-2xl" />
      </section>

      {/* =====================================================================
          2. UNIFIED OVERVIEW TOP CARD & ANALYTICS CHARTS
      ===================================================================== */}
      <TongQuanCharts
        isPersonalView={isPersonalView}
        isUnitLeader={isUnitLeader}
        isSchoolWideManager={isSchoolWideManager}
        weeklyTrendData={weeklyTrendData}
        todayAttendanceStats={todayAttendanceStats}
        donutStats={donutStats}
        donutScope={donutScope}
        setDonutScope={setDonutScope}
        totalStaff={totalStaff}
        campusInfo={campusInfo}
        onNavigateReports={() => navigate('/bao-cao')}
      />

      {/* =====================================================================
          4. REALTIME BIOMETRIC ATTENDANCE LIVE FEED (THE STITCH TABLE)
      ===================================================================== */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-6">
        <div className="flex flex-col gap-3.5 mb-5">
          {/* Hàng 1: Tiêu đề + Chuyển phạm vi Hôm nay / Gần đây */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                {isPersonalView ? 'Lịch Sử Điểm Danh Của Bạn' : 'Lịch Sử Điểm Danh Sinh Trắc Học'}
              </h2>
            </div>

            <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setTableDateScope('today')}
                className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tableDateScope === 'today'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Hôm nay ({scopedTodayPunches.length})
              </button>
              <button
                type="button"
                onClick={() => setTableDateScope('7days')}
                className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tableDateScope === '7days'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                7 ngày qua ({scopedSevenDaysPunches.length})
              </button>
            </div>
          </div>

          {/* Hàng 2: Bộ lọc phương thức chấm công + Ô tìm kiếm thẳng hàng */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold gap-0.5">
              <button
                onClick={() => setTableFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tableFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                type="button"
              >
                Tất cả ({punchMethodCounts.all})
              </button>
              <button
                onClick={() => setTableFilter('face_ai')}
                className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tableFilter === 'face_ai'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                type="button"
              >
                Camera Face AI ({punchMethodCounts.face})
              </button>
              <button
                onClick={() => setTableFilter('qr_code')}
                className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tableFilter === 'qr_code'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                type="button"
              >
                Mã QR ({punchMethodCounts.qr})
              </button>
              <button
                onClick={() => setTableFilter('GPS')}
                className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tableFilter === 'GPS'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                type="button"
              >
                Mobile GPS ({punchMethodCounts.gps})
              </button>
            </div>

            {isManagerView && (
              <SearchInput
                value={searchPunchKeyword}
                onChange={setSearchPunchKeyword}
                debounceMs={180}
                placeholder="Lọc mã CB, họ tên..."
                className="relative w-full sm:w-64 shrink-0"
                iconClassName="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                inputClassName="w-full h-9 pl-8 pr-8 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            )}
          </div>
        </div>

        {/* Biometric Attendance List (Optimized 100% Fit - No Horizontal Scrollbar) */}
        <div className="w-full">
          {/* Mobile Card List (< sm screens) */}
          <div className="sm:hidden flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
            {filteredPunches.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Chưa có lượt điểm danh nào phù hợp với bộ lọc hiện tại.
              </div>
            ) : (
              filteredPunches.map((item: any, idx) => {
                const statusInfo = STATUS_CONFIGS[item.trang_thai] || STATUS_CONFIGS.on_time;
                const userObj = item.nguoi_dung;
                const deptName = userObj?.don_vi_chinh?.ten_phong_ban || 'Ban Giám Hiệu';
                const shiftName = item.ca?.ten_ca || 'Ca Hành Chính';
                const conf = item.luot_quet?.[0]?.do_tin_cay_ai;
                const hasCheckedIn = Boolean(item.thoi_gian_vao);
                const hasCheckedOut = Boolean(item.thoi_gian_ra);
                const isAbsent = item.trang_thai === 'absent' || (!hasCheckedIn && !hasCheckedOut);
                const roleLabel = getRoleLabel(userObj?.vai_tro_chinh);

                return (
                  <div key={item.id || idx} className="py-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          user={userObj}
                          size="sm"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-bold text-slate-900 dark:text-white truncate text-xs">
                            {userObj?.ho_ten || 'Cán bộ'}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 truncate">
                            {userObj?.ma_can_bo || 'NTU-CB'} • {roleLabel}
                          </span>
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${statusInfo.badgeCls}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotCls}`}></span>
                        <span>{statusInfo.label}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg">
                      <span className="truncate max-w-[160px] font-medium text-slate-600 dark:text-slate-300">
                        {deptName}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded">
                        {shiftName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono pt-1">
                      <div className="flex items-center gap-3">
                        <span className={hasCheckedIn ? 'font-bold text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                          Vào: {hasCheckedIn ? formatTimeVN(item.thoi_gian_vao) : '--:--:--'}
                        </span>
                        <span className={hasCheckedOut ? 'font-medium text-slate-700 dark:text-slate-300' : 'text-slate-400'}>
                          Ra: {hasCheckedOut ? formatTimeVN(item.thoi_gian_ra) : '--:--:--'}
                        </span>
                      </div>
                      <button
                        onClick={() => navigate('/quan-ly-cham-cong')}
                        className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5 text-[11px] font-bold"
                        type="button"
                      >
                        Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop & Tablet Table (>= sm screens, 100% Width Fit - Table Fixed - No Scrollbar) */}
          <div className="hidden sm:block w-full overflow-hidden">
            <table className="w-full text-left border-collapse table-fixed">
              <colgroup>
                <col className="w-[18%]" /> {/* Cán Bộ / GV - khoảng bé gọn gàng */}
                <col className="w-[19%]" /> {/* Khoa / Đơn Vị */}
                <col className="w-[15%]" /> {/* Ca Làm Việc */}
                <col className="w-[17%]" /> {/* Thời Gian (Vào - Ra) */}
                <col className="w-[14%]" /> {/* Trạng Thái */}
                <col className="w-[13%]" /> {/* Xác Thực */}
                <col className="w-[4%]" />  {/* Chi Tiết */}
              </colgroup>
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-2.5 sm:px-3 rounded-l-xl truncate" title="Cán Bộ / Giảng Viên">Cán Bộ / GV</th>
                  <th className="py-2.5 px-2 truncate">Khoa / Đơn Vị</th>
                  <th className="py-2.5 px-2 truncate">Ca Làm Việc</th>
                  <th className="py-2.5 px-2 truncate">Thời Gian (Vào - Ra)</th>
                  <th className="py-2.5 px-2 truncate">Trạng Thái</th>
                  <th className="py-2.5 px-2 truncate">Xác Thực</th>
                  <th className="py-2.5 px-2 rounded-r-xl text-right">Chi Tiết</th>
                </tr>
              </thead>
              <tbody className="text-xs text-slate-800 dark:text-slate-200 divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPunches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Chưa có lượt điểm danh nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredPunches.map((item: any, idx) => {
                    const statusInfo = STATUS_CONFIGS[item.trang_thai] || STATUS_CONFIGS.on_time;
                    const userObj = item.nguoi_dung;
                    const deptName = userObj?.don_vi_chinh?.ten_phong_ban || 'Ban Giám Hiệu';
                    const shiftName = item.ca?.ten_ca || 'Ca Hành Chính';
                    const firstPunch =
                      (tableFilter === 'qr_code'
                        ? item.luot_quet?.find((lq: any) => String(lq?.phuong_thuc || '').toLowerCase().includes('qr'))
                        : tableFilter === 'GPS'
                          ? item.luot_quet?.find((lq: any) => String(lq?.phuong_thuc || '').toLowerCase().includes('gps'))
                          : tableFilter === 'face_ai'
                            ? item.luot_quet?.find((lq: any) => String(lq?.phuong_thuc || '').toLowerCase().includes('face'))
                            : null) || item.luot_quet?.[0];
                    const conf = firstPunch?.do_tin_cay_ai;
                    const distMeters = firstPunch?.khoang_cach_met;
                    const rawMethod = String(firstPunch?.phuong_thuc || '').toLowerCase();
                    const hasCheckedIn = Boolean(item.thoi_gian_vao);
                    const hasCheckedOut = Boolean(item.thoi_gian_ra);
                    const isAbsent = item.trang_thai === 'absent' || (!hasCheckedIn && !hasCheckedOut);
                    const roleLabel = getRoleLabel(userObj?.vai_tro_chinh);

                    return (
                      <tr key={item.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        {/* Cán bộ (Thu nhỏ khoảng không gian gọn gàng) */}
                        <td className="py-2.5 px-2.5 sm:px-3 overflow-hidden">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              user={userObj}
                              size="sm"
                              className="scale-90 origin-left"
                            />
                            <div className="flex flex-col min-w-0 overflow-hidden">
                              <span className="font-bold text-slate-900 dark:text-white truncate text-xs block" title={userObj?.ho_ten || 'Cán bộ'}>
                                {userObj?.ho_ten || 'Cán bộ'}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 truncate block">
                                {userObj?.ma_can_bo || 'NTU'} • {roleLabel}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Khoa / Đơn vị */}
                        <td className="py-2.5 px-2 text-slate-600 dark:text-slate-400 font-medium overflow-hidden">
                          <span className="truncate block text-xs" title={deptName}>
                            {deptName}
                          </span>
                        </td>

                        {/* Ca làm việc */}
                        <td className="py-2.5 px-2 overflow-hidden">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md inline-block truncate max-w-full" title={shiftName}>
                            {shiftName}
                          </span>
                        </td>

                        {/* Thời Gian (Vào - Ra) */}
                        <td className="py-2.5 px-2 font-mono overflow-hidden">
                          <div className="flex flex-col text-[11px] leading-tight">
                            {tableDateScope === '7days' && item.ngay_cong && (
                              <span className="text-[10px] font-semibold text-slate-400 mb-0.5">
                                {formatShortDateDDMM(item.ngay_cong)}
                              </span>
                            )}
                            <div className="flex items-center gap-1 truncate">
                              <span className="text-[10px] font-bold text-slate-400 uppercase w-5 shrink-0">Vào</span>
                              <span className={hasCheckedIn ? 'font-bold text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                                {hasCheckedIn ? formatTimeVN(item.thoi_gian_vao) : '--:--:--'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 truncate mt-0.5">
                              <span className="text-[10px] font-bold text-slate-400 uppercase w-5 shrink-0">Ra</span>
                              <span className={hasCheckedOut ? 'font-medium text-slate-700 dark:text-slate-300' : 'text-slate-400'}>
                                {hasCheckedOut ? formatTimeVN(item.thoi_gian_ra) : '--:--:--'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Trạng thái */}
                        <td className="py-2.5 px-2 overflow-hidden">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold truncate max-w-full ${statusInfo.badgeCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dotCls}`}></span>
                            <span className="truncate">{statusInfo.label}</span>
                          </span>
                        </td>

                        {/* Thiết bị / Phương thức */}
                        <td className="py-2.5 px-2 overflow-hidden">
                          {isAbsent ? (
                            <span className="text-slate-400 dark:text-slate-500 text-[11px] font-mono">—</span>
                          ) : rawMethod.includes('gps') ? (
                            <div
                              className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 truncate"
                              title={distMeters != null ? `Mobile GPS (${Math.round(Number(distMeters))}m)` : 'Mobile GPS'}
                            >
                              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {distMeters != null ? `GPS (${Math.round(Number(distMeters))}m)` : 'Mobile GPS'}
                              </span>
                            </div>
                          ) : rawMethod.includes('qr') ? (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 truncate" title="Mã QR động">
                              <QrCode className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span className="truncate">Mã QR</span>
                            </div>
                          ) : rawMethod.includes('thu_cong') || rawMethod.includes('manual') ? (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate" title="Thủ công (Admin)">
                              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="truncate">Thủ công</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 truncate" title={`Face AI Kiosk${conf ? ` (${conf.toFixed(2)} cos)` : ''}`}>
                              <Camera className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span className="truncate">Face AI{conf ? ` (${conf.toFixed(2)})` : ''}</span>
                            </div>
                          )}
                        </td>

                        {/* Thao tác */}
                        <td className="py-2.5 px-2 text-right">
                          <button
                            onClick={() => navigate(isPersonalView ? '/cham-cong-ca-nhan' : '/quan-ly-cham-cong')}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                            type="button"
                            title="Xem chi tiết"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table Footer */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Hiển thị <b>{filteredPunches.length}</b> lượt điểm danh {tableDateScope === 'today' ? 'hôm nay' : 'trong 7 ngày qua'}
          </span>
          <button
            onClick={() => navigate(isPersonalView ? '/cham-cong-ca-nhan' : '/quan-ly-cham-cong')}
            className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{isPersonalView ? 'Xem lịch sử chấm công cá nhân' : 'Xem toàn bộ dữ liệu chấm công chi tiết'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* =====================================================================
          5. BOTTOM SCHEDULE & EXECUTIVE APPROVAL SHORTCUTS (2-COLUMN GRID)
      ===================================================================== */}
      <TongQuanBottomSection
        user={user}
        isPersonalView={isPersonalView}
        currentDateStr={currentDateStr}
        todaySchedules={todaySchedules}
        pendingLeaveList={pendingLeaveList}
        pendingLeaveCount={pendingLeaveCount}
        allUsersList={allUsersList}
        isApprovingId={isApprovingId}
        onQuickApproveLeave={handleQuickApproveLeave}
        onNavigateSchedules={() => navigate('/lich-trinh')}
        onNavigateLeaveRequests={() => navigate('/don-nghi-phep')}
      />

      {/* =====================================================================
          6. FACE ATTENDANCE SCANNER MODAL
      ===================================================================== */}
      {scannerMode && (
        <FaceAttendanceScannerModal
          isOpen={!!scannerMode}
          mode={scannerMode}
          onClose={() => setScannerMode(null)}
          onSuccess={() => {
            setScannerMode(null);
            fetchDashboardData({ silent: true });
            toast.success('Điểm danh thành công!');
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
