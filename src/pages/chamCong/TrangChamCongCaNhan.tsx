import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  AlertCircle,
  RefreshCw,
  ScanFace,
  QrCode,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Printer,
  Eye,
  Laptop,
  Check,
  CalendarDays,
  CalendarRange,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/useXacThucStore';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { AnhBaoMat } from '../../components/chung/AnhBaoMat';
import { UserAvatar } from '../../components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '../../components/chung/OTimKiem';
import { getRoleLabel } from '../../utils/phanQuyen';
import {
  attendanceApi,
  AttendanceHistoryItem,
} from '../../api/chamCong.api';
import { FaceAttendanceScannerModal } from '../../components/sinhTracHoc/ModalQuetChamCong';
import { leaveRequestApi } from '../../api/donNghiPhep.api';
import {
  STATUS_CONFIG,
  METHOD_CONFIG,
  formatDateVN,
  formatTimeVN,
  formatShortTime,
  formatMinutes,
  formatWeekdayShort,
  formatDateOnlyVN,
  getWeekdayLongVN,
  cleanShiftName,
  resolveMediaUrl,
} from './components/chamCongCaNhan/chamCongCaNhan.helpers';
import { ModalChiTietChamCong } from './components/chamCongCaNhan/ModalChiTietChamCong';
import { ModalDiemDanhWebGps } from './components/chamCongCaNhan/ModalDiemDanhWebGps';
import { ModalQuetQrTotp } from './components/chamCongCaNhan/ModalQuetQrTotp';
import { ModalAnhMinhChung } from './components/chamCongCaNhan/ModalAnhMinhChung';
import { ModalGiaiTrinhThieuCheckOut } from './components/chamCongCaNhan/ModalGiaiTrinhThieuCheckOut';

// =============================================================================
// MAIN COMPONENT: ATTENDANCE ME
// =============================================================================

export const AttendanceMe: React.FC = () => {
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
  const [campusDistance, setCampusDistance] = useState<number | null>(null);
  const [campusName, setCampusName] = useState<string>('Trường Đại học Nguyễn Trãi (NTU)');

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

  // Tự động lấy cấu hình khuôn viên & tọa độ GPS của trình duyệt
  useEffect(() => {
    let active = true;
    const initLocation = async () => {
      let targetLat = 20.9752;
      let targetLng = 105.7628;
      try {
        const cfg = await attendanceApi.getCampusConfig();
        if (cfg && active) {
          const cfgLat = cfg.lat ?? cfg.vi_do;
          const cfgLng = cfg.lng ?? cfg.kinh_do;
          const cfgName = cfg.name || cfg.ten_co_so;
          if (typeof cfgLat === 'number') targetLat = cfgLat;
          if (typeof cfgLng === 'number') targetLng = cfgLng;
          if (cfgName) setCampusName(cfgName);
        }
      } catch {
        // Fallback sang tọa độ mặc định GEOFENCE_TRUONG
      }

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!active) return;
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            setCoords({ lat, lng });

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
          },
          () => {
            // Bỏ qua nếu từ chối quyền GPS
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      }
    };
    initLocation();
    return () => {
      active = false;
    };
  }, []);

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
    // 1. Khử trùng lặp các bản ghi vắng mặt spam cùng 1 ca / ngày
    const seenAbsentKeys = new Set<string>();

    return records.filter((r) => {
      // Nếu là bản ghi vắng mặt không có check-in, chỉ giữ 1 bản ghi duy nhất cho mỗi ca trong ngày
      if (!r.thoi_gian_vao && r.trang_thai === 'absent') {
        const key = `${r.ngay_cong}_${r.ca?.id || r.ca?.ten_ca || r.ca_id || ''}`;
        if (seenAbsentKeys.has(key)) {
          return false;
        }
        seenAbsentKeys.add(key);
      }

      // Lọc trạng thái
      if (statusFilter !== 'ALL' && r.trang_thai !== statusFilter) {
        return false;
      }
      // Lọc phương thức
      if (methodFilter !== 'ALL') {
        const m = String(r.phuong_thuc || r.luot_quet?.[0]?.phuong_thuc || '');
        if (m !== methodFilter) return false;
      }
      // Tìm kiếm từ khóa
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
      const payload: {
        phuong_thuc: string;
        thiet_bi_id: string;
        vi_do?: number;
        kinh_do?: number;
      } = {
        phuong_thuc: 'gps_mobile',
        thiet_bi_id: 'WEB_PORTAL',
      };
      if (coords) {
        payload.vi_do = coords.lat;
        payload.kinh_do = coords.lng;
      }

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
      const payload: any = {
        ma_qr: qrInputToken.trim(),
        thiet_bi_id: 'WEB_SCANNER',
      };
      if (coords) {
        payload.toa_do = { vi_do: coords.lat, kinh_do: coords.lng };
      }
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

  // Xuất file Excel (.xlsx) báo cáo bảng công cá nhân chuẩn hóa
  const handleExportExcel = () => {
    if (!records.length) {
      toast.error('Không có dữ liệu chấm công để xuất file.');
      return;
    }

    try {
      const dataRows = records.map((r, idx) => {
        const shiftName = r.ca?.ten_ca || '—';
        const room = r.lich_trinh?.phong_hoc || '—';
        const checkIn = r.thoi_gian_vao ? formatTimeVN(r.thoi_gian_vao) : '—';
        const checkOut = r.thoi_gian_ra ? formatTimeVN(r.thoi_gian_ra) : '—';
        const st = r.trang_thai || 'on_time';
        const statusLabel = STATUS_CONFIG[st]?.label || st;
        const mKey = r.phuong_thuc || r.luot_quet?.[0]?.phuong_thuc || '';
        const methodLabel = METHOD_CONFIG[mKey]?.label || mKey || '—';

        return {
          'STT': idx + 1,
          'Ngày Công': r.ngay_cong,
          'Thứ': formatWeekdayShort(r.ngay_cong || ''),
          'Ca Làm Việc': shiftName,
          'Giảng Đường / Phòng': room,
          'Giờ Vào (Check-In)': checkIn,
          'Giờ Ra (Check-Out)': checkOut,
          'Đi Muộn (Phút)': r.di_muon_phut || 0,
          'Về Sớm (Phút)': r.ve_som_phut || 0,
          'Số Giờ Công': r.thoi_luong_lam_viec_phut ? Number((r.thoi_luong_lam_viec_phut / 60).toFixed(2)) : 0,
          'Số Tiết Dạy': r.so_tiet_thuc_day || 0,
          'Trạng Thái': statusLabel,
          'Phương Thức': methodLabel,
          'Ghi Chú': r.co_gian_lan ? 'Phát hiện gian lận vị trí' : '',
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 8 },
        { wch: 22 },
        { wch: 20 },
        { wch: 18 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
        { wch: 12 },
        { wch: 12 },
        { wch: 16 },
        { wch: 16 },
        { wch: 24 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Tháng ${selectedMonth}-${selectedYear}`);

      const cleanUserName = (user?.ho_ten || 'Ca_Nhan').replace(/[^a-zA-Z0-9_À-ỹ]/g, '_');
      const fileName = `Bang_Cham_Cong_${cleanUserName}_T${selectedMonth}_${selectedYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Bảng công cá nhân (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất bảng công Excel:', err);
      toast.error('Lỗi khi đóng gói tệp Excel.');
    }
  };

  // In bảng công
  const handlePrint = () => {
    window.print();
  };

  // ===========================================================================
  // CALENDAR GENERATION (Chế độ xem Lịch Tháng)
  // ===========================================================================
  const calendarDays = useMemo(() => {
    const year = selectedYear;
    const month = selectedMonth; // 1-indexed

    // Ngày đầu tiên của tháng (0 = CN, 1 = T2, ...)
    const firstDay = new Date(year, month - 1, 1).getDay();
    // Chuyển về T2 là ngày bắt đầu tuần (0 = T2, ..., 6 = CN)
    const startDayIndex = firstDay === 0 ? 6 : firstDay - 1;

    // Tổng số ngày trong tháng hiện tại
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    // Tổng số ngày tháng trước
    const totalDaysInPrevMonth = new Date(year, month - 1, 0).getDate();

    // Map records theo ngay_cong (YYYY-MM-DD)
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

    // Các ngày đệm đầu tháng (tháng trước)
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

    // Các ngày trong tháng hiện tại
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

    // Các ngày đệm cuối tháng (tháng sau) để đủ lưới 35 hoặc 42 ô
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

  return (
    <div className="space-y-5 pb-24">
      {/* =====================================================================
          1. PERSONAL ATTENDANCE HEADER + QUICK PUNCH ACTIONS
      ===================================================================== */}
      <div className="pb-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar user={user} size="lg" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <span className="truncate">{user?.ho_ten || 'Cán Bộ Giảng Viên'}</span>
              {user?.ma_can_bo && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-mono font-medium shrink-0">
                  {user.ma_can_bo}
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
              <span>
                {user?.ten_phong_ban || (user as any)?.don_vi_chinh?.ten_phong_ban || 'Khoa / Đơn vị công tác'}
              </span>
              <span>•</span>
              <span className="text-brand-600 dark:text-brand-400 font-semibold">
                {getRoleLabel(user?.vai_tro_chinh)}
              </span>
              {campusDistance !== null && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <MapPin className="w-3 h-3" />
                    Cách trường ~{campusDistance}m
                  </span>
                </>
              )}
              <span>•</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">
                {liveClock} ({formatDateVN(today)})
              </span>
            </p>
          </div>
        </div>

        {/* Cụm nút hành động điểm danh nhanh */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setScannerMode('check-in')}
            className="h-9 inline-flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs px-3.5 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <ScanFace className="w-3.5 h-3.5" />
            <span>Vào ca (FaceID)</span>
          </button>

          <button
            onClick={() => setScannerMode('check-out')}
            className="h-9 inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold text-xs px-3.5 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <ScanFace className="w-3.5 h-3.5 text-cyan-300" />
            <span>Tan ca (FaceID)</span>
          </button>

          <button
            onClick={() => {
              setManualAction('check-in');
              setIsManualModalOpen(true);
            }}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            title="Điểm danh Web / GPS"
          >
            <Laptop className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Cổng Web</span>
          </button>

          <button
            onClick={() => setIsQrModalOpen(true)}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            title="Quét mã QR TOTP động"
          >
            <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Quét QR</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          2. HÀNG 4 THẺ KPI CHUẨN FACE ID
      ===================================================================== */}
      <CompactStatsBar
        items={[
          {
            label: 'Tỷ lệ chuyên cần',
            value: `${stats.attendanceRate}%`,
            badge: `${stats.totalAttended}/${stats.totalAttended + stats.absentCount} ngày`,
            progress: stats.attendanceRate,
            tone: 'success',
          },
          {
            label: 'Đi muộn / Về sớm',
            value: stats.lateCount,
            badge: `${stats.totalLateMinutes}p trễ`,
            subtext: 'tổng lượt đi muộn trong tháng',
            tone: 'warning',
          },
          {
            label: 'Giờ công tích lũy',
            value: stats.totalWorkHours,
            unit: 'giờ',
            badge: `${stats.totalTeachingPeriods} tiết`,
            subtext: 'công chuẩn & giờ giảng',
            tone: 'brand',
          },
          {
            label: 'Vắng / Nghỉ phép',
            value: stats.absentCount,
            badge: `${stats.excusedCount} có phép`,
            subtext: stats.absentCount > 0 ? 'cần đối soát công' : 'không có buổi vắng',
            tone: stats.fraudCount > 0 ? 'danger' : 'neutral',
          },
        ]}
      />

      {/* =====================================================================
          3. MAIN PERSONAL ATTENDANCE CARD (CHUẨN FACE ID)
      ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Hàng 1: Điều hướng tháng + Chuyển chế độ hiển thị + Xuất/In/Làm mới */}
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-slate-100/80 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200/80 dark:border-slate-700 h-9">
              <button
                onClick={handlePrevMonth}
                className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                title="Tháng trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Tháng {selectedMonth} / {selectedYear}</span>
              </div>
              <button
                onClick={handleNextMonth}
                className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                title="Tháng sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleResetToCurrentMonth}
              className="h-9 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Hôm nay
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Switcher chế độ hiển thị: Bảng vs Lịch */}
            <div className="flex items-center bg-slate-100/80 dark:bg-slate-800 p-1 rounded-xl h-9 gap-0.5">
              <button
                onClick={() => setViewMode('table')}
                className={`h-7 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Danh sách</span>
              </button>
              <button
                onClick={() => setViewMode('calendar')}
                className={`h-7 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Lịch tháng</span>
              </button>
            </div>

            {/* Nút xuất Excel & In & Làm mới */}
            <button
              onClick={handleExportExcel}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
              title="Xuất bảng công cá nhân ra file Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">Xuất Excel</span>
            </button>
            <button
              onClick={handlePrint}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              title="In bảng công"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={fetchMyAttendance}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              title="Làm mới"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-500' : ''}`} />
            </button>
          </div>
        </div>

        {/* Hàng 2: Thanh tìm kiếm & bộ lọc trạng thái / phương thức */}
        <div className="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Ô tìm kiếm từ khóa */}
            <SearchInput
              value={searchKeyword}
              onChange={setSearchKeyword}
              debounceMs={180}
              placeholder="Tìm ca, phòng, môn..."
              className="relative flex-1 min-w-[180px] max-w-xs"
              iconClassName="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />

            {/* Lọc Trạng thái */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="on_time">Đúng giờ</option>
              <option value="late">Đi muộn</option>
              <option value="early_leave">Về sớm</option>
              <option value="thieu_check_out">Thiếu check-out</option>
              <option value="excused_absence">Nghỉ có phép</option>
              <option value="absent">Vắng mặt</option>
            </select>

            {/* Lọc Phương thức */}
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer"
            >
              <option value="ALL">Tất cả phương thức</option>
              <option value="face_ai">FaceID</option>
              <option value="qr_code">Mã QR</option>
              <option value="gps_mobile">GPS Mobile</option>
              <option value="thu_cong_admin">Thủ công / Quản trị</option>
              <option value="system_auto">Hệ thống tự động</option>
            </select>

            {(statusFilter !== 'ALL' || methodFilter !== 'ALL' || searchKeyword.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setMethodFilter('ALL');
                  setSearchKeyword('');
                }}
                className="h-9 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl border border-rose-200/80 dark:border-rose-800/70 transition-colors cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>

          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            Hiển thị <strong className="text-slate-800 dark:text-slate-200">{filteredRecords.length}</strong> / {records.length} bản ghi
          </span>
        </div>

      {/* =====================================================================
          4. VIEW MODE 1: CHẾ ĐỘ BẢNG DỮ LIỆU CHI TIẾT (TABLE VIEW)
      ===================================================================== */}
      {viewMode === 'table' && (
        <div className="w-full overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse table-auto">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 backdrop-blur-xs text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-2.5 w-10 text-center">#</th>
                  <th className="py-2.5 px-3.5 w-[150px]">Ngày Điểm Danh</th>
                  <th className="py-2.5 px-3.5">Ca Làm Việc & Địa Điểm</th>
                  <th className="py-2.5 px-3.5 w-[95px] whitespace-nowrap">Giờ Vào</th>
                  <th className="py-2.5 px-3.5 w-[110px] whitespace-nowrap">Giờ Ra</th>
                  <th className="py-2.5 px-3.5 w-[85px] whitespace-nowrap">Thời Lượng</th>
                  <th className="py-2.5 px-3.5 w-[115px] whitespace-nowrap">Trạng Thái</th>
                  <th className="py-2.5 px-3.5 w-[125px] whitespace-nowrap">Phương Thức</th>
                  <th className="py-3 px-3 text-center w-[76px] whitespace-nowrap">Chi Tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <RefreshCw className="w-8 h-8 text-brand-500 animate-spin" />
                        <p className="text-xs font-medium text-slate-500">Đang tải lịch sử chấm công...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <AlertCircle className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                          Chưa có bản ghi chấm công nào phù hợp
                        </p>
                        <p className="text-xs text-slate-400 max-w-sm">
                          Thử đổi bộ lọc hoặc chọn tháng khác để xem lịch sử làm việc.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r, idx) => {
                    const statusKey = r.trang_thai || 'on_time';
                    const statusCfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG.on_time;
                    const methodKey =
                      r.luot_quet?.[0]?.phuong_thuc ||
                      r.phuong_thuc ||
                      (r.ghi_de_thu_cong ? 'thu_cong_admin' : 'system_auto');
                    const methodCfg = METHOD_CONFIG[methodKey] || METHOD_CONFIG.system_auto;
                    const logDate = r.ngay_cong;
                    const todayLocalStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    const isTodayRecord = logDate === todayLocalStr;
                    const checkInVal = r.thoi_gian_vao;
                    const checkOutVal = r.thoi_gian_ra;
                    const hasPunched = Boolean(checkInVal);
                    const shiftName = cleanShiftName(r.ca?.ten_ca);
                    const shiftStart = r.ca?.gio_bat_dau;
                    const shiftEnd = r.ca?.gio_ket_thuc;
                    const roomName = r.lich_trinh?.phong_hoc;
                    const subjectName = r.lich_trinh?.mon_hoc?.ten_mon;
                    const lateMins = r.di_muon_phut;
                    const earlyMins = r.ve_som_phut;
                    const durationMins = r.thoi_luong_lam_viec_phut;
                    const teachPeriods = r.so_tiet_thuc_day;
                    const capImg = r.anh_minh_chung;

                    return (
                      <tr
                        key={r.id || idx}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors text-xs ${
                          isTodayRecord ? 'bg-brand-50/25 dark:bg-brand-950/20 font-medium' : ''
                        }`}
                      >
                        {/* 1. STT */}
                        <td className="py-3 px-2.5 text-center font-mono text-[11px] text-slate-400">
                          {idx + 1}
                        </td>

                        {/* 2. Ngày Điểm Danh */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900 dark:text-slate-100 text-xs">
                                {formatDateOnlyVN(logDate)}
                              </span>
                              {isTodayRecord && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 border border-brand-200 dark:border-brand-800">
                                  <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" />
                                  Hôm nay
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium mt-0.5">
                              {getWeekdayLongVN(logDate)}
                            </span>
                          </div>
                        </td>

                        {/* 3. Ca Làm Việc & Địa Điểm */}
                        <td className="py-2.5 px-3.5">
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <span
                              className="font-semibold text-slate-800 dark:text-slate-200 text-xs truncate max-w-[200px] md:max-w-[260px] lg:max-w-[340px]"
                              title={shiftName}
                            >
                              {shiftName || 'Ca làm việc tiêu chuẩn'}
                            </span>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                              {roomName && (
                                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded text-[10px]">
                                  <MapPin className="w-2.5 h-2.5 text-brand-500" />
                                  {roomName}
                                </span>
                              )}
                              {shiftStart && (
                                <span className="font-mono text-slate-400 text-[10px]">
                                  {shiftStart} - {shiftEnd}
                                </span>
                              )}
                              {subjectName && (
                                <span
                                  className="text-slate-400 text-[10px] truncate max-w-[140px]"
                                  title={subjectName}
                                >
                                  • {subjectName}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 4. Giờ Vào */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          {checkInVal ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                                {formatShortTime(checkInVal)}
                              </span>
                              {lateMins && lateMins > 0 ? (
                                <span
                                  className="px-1 py-0.2 rounded text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                                  title={`Muộn ${lateMins} phút`}
                                >
                                  +{lateMins}p
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                          )}
                        </td>

                        {/* 5. Giờ Ra */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          {checkOutVal ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                                {formatShortTime(checkOutVal)}
                              </span>
                              {earlyMins && earlyMins > 0 ? (
                                <span
                                  className="px-1 py-0.2 rounded text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800"
                                  title={`Về sớm ${earlyMins} phút`}
                                >
                                  -{earlyMins}p
                                </span>
                              ) : null}
                            </div>
                          ) : checkInVal ? (
                            isTodayRecord ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                                Đang làm việc
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                Chưa check-out
                              </span>
                            )
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                          )}
                        </td>

                        {/* 6. Thời Lượng */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          {hasPunched && durationMins != null ? (
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                                {formatMinutes(durationMins)}
                              </span>
                              {teachPeriods ? (
                                <span className="text-[10px] text-brand-600 dark:text-brand-400 font-medium">
                                  {teachPeriods} tiết
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                          )}
                        </td>

                        {/* 7. Trạng Thái */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-0.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusCfg.badgeCls}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dotColor}`} />
                              {statusCfg.label}
                            </span>
                            {r.ghi_de_thu_cong && (
                              <span className="text-[10px] text-purple-600 dark:text-purple-400 font-medium">
                                Quản trị sửa
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 8. Phương Thức */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          {hasPunched ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${methodCfg.bg} ${methodCfg.color}`}
                              >
                                <methodCfg.icon className="w-3 h-3" />
                                {methodCfg.label}
                              </span>
                              {capImg && (
                                <button
                                  onClick={() => setPreviewImage(resolveMediaUrl(capImg))}
                                  className="w-6 h-6 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-brand-500 transition-all flex-shrink-0 relative group bg-slate-100 flex items-center justify-center shadow-2xs"
                                  title="Xem ảnh chụp đối soát"
                                >
                                  <AnhBaoMat
                                    src={resolveMediaUrl(capImg)}
                                    alt="Minh chứng"
                                    className="w-full h-full object-cover"
                                  />
                                  <Eye className="w-2.5 h-2.5 text-slate-400 absolute opacity-0 group-hover:opacity-100 transition-opacity" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                          )}
                        </td>

                        {/* 9. Thao Tác Chi Tiết */}
                        <td className="py-3 px-2 text-center whitespace-nowrap">
                          <button
                            onClick={() => setSelectedLog(r)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                            title="Xem chi tiết lượt chấm"
                          >
                            <Eye className="w-4 h-4" />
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
      )}

      {/* =====================================================================
          5. VIEW MODE 2: CHẾ ĐỘ LỊCH THÁNG TRỰC QUAN (CALENDAR VIEW)
      ===================================================================== */}
      {viewMode === 'calendar' && (
        <div className="p-5 space-y-4">
          {/* Tiêu đề thứ trong tuần */}
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>Thứ Hai</div>
            <div>Thứ Ba</div>
            <div>Thứ Tư</div>
            <div>Thứ Năm</div>
            <div>Thứ Sáu</div>
            <div>Thứ Bảy</div>
            <div className="text-rose-500">Chủ Nhật</div>
          </div>

          {/* Lưới các ô ngày trong tháng */}
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((cell, idx) => {
              const hasRecords = cell.records.length > 0;
              const primaryRecord = cell.records[0];
              const statusCfg = primaryRecord
                ? STATUS_CONFIG[primaryRecord.trang_thai || ''] || STATUS_CONFIG.on_time
                : null;
              const calCheckIn = primaryRecord?.thoi_gian_vao;
              const calCheckOut = primaryRecord?.thoi_gian_ra;
              const calDuration = primaryRecord?.thoi_luong_lam_viec_phut;

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (primaryRecord) setSelectedLog(primaryRecord);
                  }}
                  className={`min-h-[95px] p-2 rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                    cell.isCurrentMonth
                      ? cell.isToday
                        ? 'bg-indigo-50/50 border-indigo-400 dark:bg-indigo-950/30 dark:border-indigo-600 shadow-sm'
                        : cell.isSunday
                        ? 'bg-slate-50/50 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/60'
                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                      : 'bg-slate-100/40 dark:bg-slate-950/40 border-slate-100 dark:border-slate-900 opacity-40'
                  } ${hasRecords ? 'cursor-pointer hover:shadow-md' : ''}`}
                >
                  {/* Hàng trên: Số ngày & nhãn Hôm nay */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono font-bold ${
                        cell.isToday
                          ? 'w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs'
                          : cell.isSunday
                          ? 'text-rose-500'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {hasRecords && cell.records.length > 1 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {cell.records.length} ca
                      </span>
                    )}
                  </div>

                  {/* Phần thân: Chip trạng thái hoặc thông tin chấm công */}
                  {hasRecords && statusCfg ? (
                    <div className="space-y-1 my-1">
                      <div className={`px-2 py-1 rounded-xl text-[11px] font-bold border truncate ${statusCfg.badgeCls}`}>
                        {statusCfg.label}
                      </div>
                      <div className="text-[10px] font-mono text-slate-600 dark:text-slate-400 truncate flex items-center justify-between">
                        <span>Vào: {formatShortTime(calCheckIn)}</span>
                        <span>Ra: {formatShortTime(calCheckOut)}</span>
                      </div>
                    </div>
                  ) : cell.isSunday ? (
                    <span className="text-[10px] text-slate-400 italic">Nghỉ tuần</span>
                  ) : (
                    <div />
                  )}

                  {/* Hàng dưới: Số giờ công tích lũy */}
                  {hasRecords && calDuration != null ? (
                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 self-end">
                      {formatMinutes(calDuration)}
                    </span>
                  ) : (
                    <div />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>

      {/* =====================================================================
          6. MODAL 1: CHI TIẾT BẢN GHI CHẤM CÔNG & NHẬT KÝ QUẸT THẺ (PUNCH LOGS)
      ===================================================================== */}
      <ModalChiTietChamCong
        selectedLog={selectedLog}
        explanationStatusByLogId={explanationStatusByLogId}
        onClose={() => setSelectedLog(null)}
        onOpenGiaiTrinh={(log) => {
          if (!log.id) return;
          setGiaiTrinhLyDo('');
          setGiaiTrinhModal({
            open: true,
            nhat_ky_id: String(log.id),
            ngay: String(log.ngay_cong || ''),
          });
        }}
        onPreviewImage={(url) => setPreviewImage(url)}
      />

      {/* =====================================================================
          7. MODAL 2: ĐIỂM DANH THỦ CÔNG QUA WEB / GPS
      ===================================================================== */}
      <ModalDiemDanhWebGps
        isOpen={isManualModalOpen}
        manualAction={manualAction}
        setManualAction={setManualAction}
        coords={coords}
        campusDistance={campusDistance}
        campusName={campusName}
        isSubmittingManual={isSubmittingManual}
        onClose={() => setIsManualModalOpen(false)}
        onConfirm={handleManualPunch}
      />

      {/* =====================================================================
          8. MODAL 3: QUÉT MÃ QR TOTP ĐỘNG
      ===================================================================== */}
      <ModalQuetQrTotp
        isOpen={isQrModalOpen}
        qrInputToken={qrInputToken}
        setQrInputToken={setQrInputToken}
        isSubmittingManual={isSubmittingManual}
        onClose={() => setIsQrModalOpen(false)}
        onSubmit={handleScanQrSubmit}
      />

      {/* =====================================================================
          9. MODAL 4: PHÓNG TO ẢNH MINH CHỨNG (LIGHTBOX)
      ===================================================================== */}
      <ModalAnhMinhChung
        previewImage={previewImage}
        onClose={() => setPreviewImage(null)}
      />

      {/* =====================================================================
          10. SCANNER MODAL: CAMERA QUÉT KHUÔN MẶT REALTIME
      ===================================================================== */}
      {scannerMode && (
        <FaceAttendanceScannerModal
          isOpen={!!scannerMode}
          mode={scannerMode}
          onClose={() => setScannerMode(null)}
          onSuccess={() => {
            setScannerMode(null);
            fetchMyAttendance();
            toast.success('Chấm công khuôn mặt thành công!');
          }}
        />
      )}

      {/* =====================================================================
          MODAL GIẢI TRÌNH THIẾU CHECK-OUT
      ===================================================================== */}
      <ModalGiaiTrinhThieuCheckOut
        isOpen={giaiTrinhModal.open}
        ngay={giaiTrinhModal.ngay}
        giaiTrinhLyDo={giaiTrinhLyDo}
        setGiaiTrinhLyDo={setGiaiTrinhLyDo}
        isSubmittingGiaiTrinh={isSubmittingGiaiTrinh}
        onClose={() => setGiaiTrinhModal({ open: false, nhat_ky_id: '', ngay: '' })}
        onSubmit={handleSubmitGiaiTrinh}
      />

    </div>
  );
};
