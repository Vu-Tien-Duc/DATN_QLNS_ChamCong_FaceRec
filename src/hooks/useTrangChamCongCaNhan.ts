import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import { attendanceApi, AttendanceHistoryItem } from '@/services/chamCong.api';
import { leaveRequestApi } from '@/services/donNghiPhep.api';
import { STATUS_CONFIG } from '@/pages/chamCong/components/chamCongCaNhan/chamCongCaNhan.helpers';
import {
  getReliableAttendanceLocation,
  checkAttendanceGpsPermission,
  type AttendanceGpsResult,
  type GpsPermissionState,
} from '@/utils/attendanceGps';

export function useTrangChamCongCaNhan() {
  const { user } = useAuthStore();

  // Current selected month & year (mặc định tháng & năm hiện tại)
  const today = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());

  // View mode: 'table' (bảng danh sách) | 'calendar' (lịch tháng trực quan)
  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // Data states
  const [records, setRecords] = useState<AttendanceHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [liveClock, setLiveClock] = useState<string>(new Date().toLocaleTimeString('vi-VN'));

  // Modals state
  const [scannerMode, setScannerMode] = useState<'check-in' | 'check-out' | null>(null);
  const [selectedLog, setSelectedLog] = useState<AttendanceHistoryItem | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState<boolean>(false);
  const [manualAction, setManualAction] = useState<'check-in' | 'check-out'>('check-in');
  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);
  const [qrInputToken, setQrInputToken] = useState<string>('');
  const [isSubmittingManual, setIsSubmittingManual] = useState<boolean>(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string>('');
  const [gpsPermission, setGpsPermission] = useState<GpsPermissionState>('unknown');
  const [campusDistance, setCampusDistance] = useState<number | null>(null);
  const [campusName, setCampusName] = useState<string>('Cơ sở chấm công');
  const campusTargetRef = useRef<{ lat: number; lng: number }>({ lat: 20.9752, lng: 105.7628 });

  // State modal giải trình thiếu check-out
  const [giaiTrinhModal, setGiaiTrinhModal] = useState<{ open: boolean; nhat_ky_id: string; ngay: string }>({
    open: false,
    nhat_ky_id: '',
    ngay: '',
  });
  const [giaiTrinhLyDo, setGiaiTrinhLyDo] = useState('');
  const [isSubmittingGiaiTrinh, setIsSubmittingGiaiTrinh] = useState(false);
  const [explanationStatusByLogId, setExplanationStatusByLogId] = useState<Record<string, string>>({});

  // Đồng hồ thời gian thực
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveClock(new Date().toLocaleTimeString('vi-VN'));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshGpsLocation = useCallback(async (): Promise<AttendanceGpsResult> => {
    const initialPerm = await checkAttendanceGpsPermission();
    setGpsPermission(initialPerm);
    setGpsLoading(true);
    setGpsError('');
    try {
      const result = await getReliableAttendanceLocation();
      if (result.permissionState) {
        setGpsPermission(result.permissionState);
      }
      if (result.location) {
        const { lat, lng } = result.location;
        setCoords({ lat, lng });

        const targetLat = campusTargetRef.current.lat;
        const targetLng = campusTargetRef.current.lng;
        const R = 6371e3;
        const phi1 = (lat * Math.PI) / 180;
        const phi2 = (targetLat * Math.PI) / 180;
        const dPhi = ((targetLat - lat) * Math.PI) / 180;
        const dLambda = ((targetLng - lng) * Math.PI) / 180;
        const a =
          Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
          Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        setCampusDistance(Math.round(R * c));
      } else {
        setCoords(null);
        setCampusDistance(null);
      }
      setGpsError(result.error || '');
      return result;
    } finally {
      setGpsLoading(false);
    }
  }, []);

  // Tự động lấy cấu hình khuôn viên & tọa độ GPS của trình duyệt
  useEffect(() => {
    let active = true;
    const initLocation = async () => {
      try {
        const cfg = await attendanceApi.getCampusConfig();
        if (cfg && active) {
          const cfgLat = cfg.lat ?? cfg.vi_do;
          const cfgLng = cfg.lng ?? cfg.kinh_do;
          const cfgName = cfg.name || cfg.ten_co_so;
          if (typeof cfgLat === 'number' && typeof cfgLng === 'number') {
            campusTargetRef.current = { lat: cfgLat, lng: cfgLng };
          }
          if (cfgName) setCampusName(cfgName);
        }
      } catch {
        // Fallback sang tọa độ mặc định GEOFENCE_TRUONG
      }

      if (active) {
        await refreshGpsLocation();
      }
    };
    initLocation();
    return () => {
      active = false;
    };
  }, [refreshGpsLocation]);

  useEffect(() => {
    if ((isManualModalOpen || isQrModalOpen) && (!coords || gpsError)) {
      void refreshGpsLocation();
    }
  }, [isManualModalOpen, isQrModalOpen, coords, gpsError, refreshGpsLocation]);

  // Tính toán khoảng ngày đầu tháng - cuối tháng
  const dateRange = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const startStr = `${selectedYear}-${pad(selectedMonth)}-01`;
    const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
    const endStr = `${selectedYear}-${pad(selectedMonth)}-${pad(lastDay)}`;
    return { from: startStr, to: endStr };
  }, [selectedMonth, selectedYear]);

  // Tải lịch sử chấm công từ Backend API (Bảo đảm 100% chỉ tải dữ liệu của chính bản thân)
  const fetchMyAttendance = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentUserId = user?.id;
      const [res, explanationRes] = await Promise.all([
        attendanceApi.getMyAttendanceHistory({
          tu_ngay: dateRange.from,
          den_ngay: dateRange.to,
          gioi_han: 100,
        }),
        leaveRequestApi
          .getLeaveRequests({
            loai_don: 'giai_trinh_thieu_check_out',
            ...(currentUserId ? { nguoi_dung_id: String(currentUserId) } : {}),
          })
          .catch(() => null),
      ]);
      // Đảm bảo lọc sạch 100% chỉ giữ bản ghi thuộc về chính bản thân người dùng hiện tại
      const myRecords = (res.records || []).filter((r: any) => {
        if (!currentUserId) return true;
        const recUid = r.nguoi_dung_id || r.nguoi_dung?.id;
        return !recUid || String(recUid) === String(currentUserId);
      });
      setRecords(myRecords);

      const rawRequests = Array.isArray(explanationRes?.data)
        ? explanationRes.data
        : Array.isArray(explanationRes?.data?.requests)
          ? explanationRes.data.requests
          : Array.isArray(explanationRes)
            ? explanationRes
            : [];
      const activeStatuses = new Set(['pending', 'pending_dean', 'pending_bgh', 'approved']);
      const nextExplanationMap: Record<string, string> = {};
      rawRequests.forEach((req: any) => {
        const logId = req?.nhat_ky_id ? String(req.nhat_ky_id).trim().toLowerCase() : '';
        const st = String(req?.trang_thai || '').toLowerCase();
        if (logId && activeStatuses.has(st)) {
          nextExplanationMap[logId] = st;
        }
      });
      setExplanationStatusByLogId(nextExplanationMap);
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Không thể tải lịch sử chấm công.';
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [dateRange, user]);

  useEffect(() => {
    fetchMyAttendance();
  }, [fetchMyAttendance]);

  // Điều hướng tháng
  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleResetToCurrentMonth = () => {
    setSelectedMonth(today.getMonth() + 1);
    setSelectedYear(today.getFullYear());
  };

  // Lọc dữ liệu hiển thị trên Client
  const filteredRecords = useMemo(() => {
    const seenAbsentKeys = new Set<string>();

    return records.filter((r) => {
      if (!r.thoi_gian_vao && r.trang_thai === 'absent') {
        const key = `${r.ngay_cong}_${r.ca?.id || r.ca?.ten_ca || r.ca_id || ''}`;
        if (seenAbsentKeys.has(key)) {
          return false;
        }
        seenAbsentKeys.add(key);
      }

      if (statusFilter !== 'ALL' && r.trang_thai !== statusFilter) {
        return false;
      }
      if (methodFilter !== 'ALL') {
        const m = String(r.phuong_thuc || r.luot_quet?.[0]?.phuong_thuc || '');
        if (m !== methodFilter) return false;
      }
      if (searchKeyword.trim()) {
        const kw = searchKeyword.toLowerCase();
        const dateMatch = (r.ngay_cong || '').toLowerCase().includes(kw);
        const shiftMatch = (r.ca?.ten_ca || '').toLowerCase().includes(kw);
        const roomMatch = (r.lich_trinh?.phong_hoc || '').toLowerCase().includes(kw);
        const subjectMatch = (r.lich_trinh?.mon_hoc?.ten_mon || '').toLowerCase().includes(kw);
        const statusMatch = (STATUS_CONFIG[r.trang_thai || '']?.label || '').toLowerCase().includes(kw);
        if (!dateMatch && !shiftMatch && !roomMatch && !subjectMatch && !statusMatch) {
          return false;
        }
      }
      return true;
    });
  }, [records, statusFilter, methodFilter, searchKeyword]);

  // ===========================================================================
  // EXECUTIVE KPI CALCULATIONS
  // ===========================================================================
  const stats = useMemo(() => {
    const totalRecords = records.length;
    let onTimeCount = 0;
    let lateCount = 0;
    let earlyLeaveCount = 0;
    let absentCount = 0;
    let excusedCount = 0;
    let totalLateMinutes = 0;
    let totalWorkHours = 0;
    let totalTeachingPeriods = 0;
    let fraudCount = 0;

    records.forEach((r) => {
      if (r.trang_thai === 'on_time') onTimeCount++;
      else if (r.trang_thai === 'late') {
        lateCount++;
        totalLateMinutes += r.di_muon_phut || 0;
      } else if (r.trang_thai === 'early_leave') earlyLeaveCount++;
      else if (r.trang_thai === 'excused_absence') excusedCount++;
      else if (r.trang_thai === 'absent') absentCount++;

      if (r.co_gian_lan) fraudCount++;

      if (r.thoi_luong_lam_viec_phut) totalWorkHours += r.thoi_luong_lam_viec_phut / 60;

      if (r.so_tiet_thuc_day) totalTeachingPeriods += r.so_tiet_thuc_day;
    });

    const totalAttended = onTimeCount + lateCount + earlyLeaveCount;
    const requiredDays = totalAttended + absentCount || 1;
    const attendanceRate = Math.min(100, Math.round((totalAttended / requiredDays) * 100));

    return {
      totalRecords,
      totalAttended,
      onTimeCount,
      lateCount,
      earlyLeaveCount,
      absentCount,
      excusedCount,
      totalLateMinutes,
      totalWorkHours: Math.round(totalWorkHours * 10) / 10,
      totalTeachingPeriods,
      attendanceRate,
      fraudCount,
    };
  }, [records]);

  // ===========================================================================
  // HANDLERS: MANUAL CHECK-IN & CHECK-OUT & QR SCAN
  // ===========================================================================
  const handleManualPunch = async () => {
    setIsSubmittingManual(true);
    try {
      const gpsResult = await refreshGpsLocation();
      if (!gpsResult.location || gpsResult.error) {
        toast.error(
          gpsResult.error || 'Chấm công trực tuyến bắt buộc phải bật GPS và cấp quyền vị trí.'
        );
        return;
      }

      const payload = {
        phuong_thuc: 'gps_mobile',
        thiet_bi_id: 'WEB_PORTAL',
        vi_do: gpsResult.location.lat,
        kinh_do: gpsResult.location.lng,
        do_chinh_xac: gpsResult.location.accuracy,
        toa_do: {
          vi_do: gpsResult.location.lat,
          kinh_do: gpsResult.location.lng,
          do_chinh_xac: gpsResult.location.accuracy,
        },
      };

      if (manualAction === 'check-in') {
        const res = await attendanceApi.manualCheckIn(payload);
        toast.success(res.message || 'Check-in thành công!');
      } else {
        const res = await attendanceApi.manualCheckOut(payload);
        toast.success(res.message || 'Check-out thành công!');
      }
      setIsManualModalOpen(false);
      fetchMyAttendance();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Điểm danh không thành công.';
      toast.error(msg);
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const handleScanQrSubmit = async () => {
    if (!qrInputToken.trim()) {
      toast.error('Vui lòng nhập hoặc dán mã QR Token.');
      return;
    }
    setIsSubmittingManual(true);
    try {
      const gpsResult = await refreshGpsLocation();
      if (!gpsResult.location || gpsResult.error) {
        toast.error(
          gpsResult.error || 'Quét QR điểm danh bắt buộc phải bật GPS và cấp quyền vị trí.'
        );
        return;
      }

      const payload = {
        ma_qr: qrInputToken.trim(),
        thiet_bi_id: 'WEB_SCANNER',
        toa_do: {
          vi_do: gpsResult.location.lat,
          kinh_do: gpsResult.location.lng,
          do_chinh_xac: gpsResult.location.accuracy,
        },
      };
      const res = await attendanceApi.scanQRCode(payload);
      toast.success(res.message || 'Điểm danh bằng mã QR thành công!');
      setIsQrModalOpen(false);
      setQrInputToken('');
      fetchMyAttendance();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Mã QR không hợp lệ hoặc đã hết hạn.';
      toast.error(msg);
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const handleSubmitGiaiTrinh = async () => {
    if (giaiTrinhLyDo.trim().length < 10) {
      toast.error('Lý do phải có ít nhất 10 ký tự.');
      return;
    }
    setIsSubmittingGiaiTrinh(true);
    try {
      await leaveRequestApi.createLeaveRequest({
        loai_don: 'giai_trinh_thieu_check_out',
        ly_do: giaiTrinhLyDo.trim(),
        ngay_bat_dau: giaiTrinhModal.ngay,
        ngay_ket_thuc: giaiTrinhModal.ngay,
        nhat_ky_id: giaiTrinhModal.nhat_ky_id,
      });
      toast.success('Gửi đơn giải trình thành công! Chờ cấp trên phê duyệt.');
      setExplanationStatusByLogId((prev) => ({
        ...prev,
        [String(giaiTrinhModal.nhat_ky_id).trim().toLowerCase()]: 'pending',
      }));
      setGiaiTrinhModal({ open: false, nhat_ky_id: '', ngay: '' });
      setSelectedLog(null);
      fetchMyAttendance();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Gửi đơn thất bại.';
      toast.error(msg);
    } finally {
      setIsSubmittingGiaiTrinh(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // ===========================================================================
  // CALENDAR GENERATION (Chế độ xem Lịch Tháng)
  // ===========================================================================
  const calendarDays = useMemo(() => {
    const year = selectedYear;
    const month = selectedMonth;

    const firstDay = new Date(year, month - 1, 1).getDay();
    const startDayIndex = firstDay === 0 ? 6 : firstDay - 1;

    const totalDaysInMonth = new Date(year, month, 0).getDate();
    const totalDaysInPrevMonth = new Date(year, month - 1, 0).getDate();

    const recordMap = new Map<string, AttendanceHistoryItem[]>();
    records.forEach((r) => {
      const key = r.ngay_cong || '';
      if (!key) return;
      if (!recordMap.has(key)) {
        recordMap.set(key, []);
      }
      recordMap.get(key)!.push(r);
    });

    const days: Array<{
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSunday: boolean;
      records: AttendanceHistoryItem[];
    }> = [];

    for (let i = startDayIndex - 1; i >= 0; i--) {
      const dayNum = totalDaysInPrevMonth - i;
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      const dateStr = `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        isToday: false,
        isSunday: false,
        records: [],
      });
    }

    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayOfWeek = new Date(year, month - 1, d).getDay();
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        isSunday: dayOfWeek === 0,
        records: recordMap.get(dateStr) || [],
      });
    }

    const totalCells = days.length <= 35 ? 35 : 42;
    const remaining = totalCells - days.length;
    for (let d = 1; d <= remaining; d++) {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      const dateStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: false,
        isToday: false,
        isSunday: false,
        records: [],
      });
    }

    return days;
  }, [selectedYear, selectedMonth, records, today]);

  return {
    user,
    today,
    selectedMonth,
    selectedYear,
    viewMode,
    setViewMode,
    statusFilter,
    setStatusFilter,
    methodFilter,
    setMethodFilter,
    searchKeyword,
    setSearchKeyword,
    records,
    isLoading,
    liveClock,
    scannerMode,
    setScannerMode,
    selectedLog,
    setSelectedLog,
    previewImage,
    setPreviewImage,
    isManualModalOpen,
    setIsManualModalOpen,
    manualAction,
    setManualAction,
    isQrModalOpen,
    setIsQrModalOpen,
    qrInputToken,
    setQrInputToken,
    isSubmittingManual,
    coords,
    gpsLoading,
    gpsError,
    gpsPermission,
    refreshGpsLocation,
    campusDistance,
    campusName,
    giaiTrinhModal,
    setGiaiTrinhModal,
    giaiTrinhLyDo,
    setGiaiTrinhLyDo,
    isSubmittingGiaiTrinh,
    explanationStatusByLogId,
    fetchMyAttendance,
    handlePrevMonth,
    handleNextMonth,
    handleResetToCurrentMonth,
    filteredRecords,
    stats,
    handleManualPunch,
    handleScanQrSubmit,
    handleSubmitGiaiTrinh,
    handlePrint,
    calendarDays,
  };
}
