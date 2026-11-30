import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Search,
  Filter,
  Edit3,
  Eye,
  ShieldAlert,
  Check,
  ChevronRight,
  PlayCircle,
  FilePlus,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { DepartmentSelect } from '../../components/chung/ChonDonVi';
import { ModalChiTietDoiSoatChamCong } from './components/quanLyChamCong/ModalChiTietDoiSoatChamCong';
import { ModalHieuChinhBanGhi } from './components/quanLyChamCong/ModalHieuChinhBanGhi';
import { ModalQuetVangTuDong } from './components/quanLyChamCong/ModalQuetVangTuDong';
import { ModalDiemDanhBoSung } from './components/quanLyChamCong/ModalDiemDanhBoSung';
import {
  STATUS_CONFIG,
  METHOD_LABELS,
  formatDateVN,
  formatShortDate,
  formatTimeVN,
  formatShortTime,
  toLocalDatetimeInput,
  formatMinutes,
  resolveMediaUrl,
} from './components/quanLyChamCong/quanLyChamCong.helpers';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/useXacThucStore';
import { Button } from '../../components/chung/NutBam';
import { UserAvatar } from '../../components/chung/AnhDaiDienNguoiDung';
import { AnhBaoMat } from '../../components/chung/AnhBaoMat';
import { SearchInput } from '../../components/chung/OTimKiem';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '../../components/chung/ThanhPhanTrang';
import {
  attendanceApi,
  AttendanceHistoryItem,
} from '../../api/chamCong.api';
import { departmentApi } from '../../api/phongBan.api';
import { userApi } from '../../api/nguoiDung.api';
import { DepartmentItem, UserProfile } from '../../types/index';
import { useSocketEvent, useSocketStatus } from '../../api/socket';
import { hasRole } from '../../utils/phanQuyen';

// =============================================================================
// MAIN COMPONENT: AttendanceManage
// =============================================================================

export const AttendanceManage: React.FC = () => {
  const { user } = useAuthStore();
  const isSocketConnected = useSocketStatus();

  // Danh sách dữ liệu & Phân trang
  const [records, setRecords] = useState<AttendanceHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);
  const [totalPages, setTotalPages] = useState<number>(1);

  // Danh mục Khoa/Phòng ban và Danh sách Cán bộ
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [userList, setUserList] = useState<UserProfile[]>([]);

  // Bộ lọc
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedMethod, setSelectedMethod] = useState<string>('');
  const [onlyFraud, setOnlyFraud] = useState<boolean>(false);
  const [dateRangePreset, setDateRangePreset] = useState<'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [customTo, setCustomTo] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });

  // State các Modals
  const [selectedDetailLog, setSelectedDetailLog] = useState<AttendanceHistoryItem | null>(null);
  const [adjustingLog, setAdjustingLog] = useState<AttendanceHistoryItem | null>(null);
  const [isAbsentCronModalOpen, setIsAbsentCronModalOpen] = useState<boolean>(false);
  const [isManualPunchModalOpen, setIsManualPunchModalOpen] = useState<boolean>(false);

  // Tracking minh chứng không load được / không tồn tại
  const [brokenEvidence, setBrokenEvidence] = useState<Record<string, boolean>>({});

  // Form state cho Adjust Modal
  const [adjustStatus, setAdjustStatus] = useState<string>('on_time');
  const [adjustCheckIn, setAdjustCheckIn] = useState<string>('');
  const [adjustCheckOut, setAdjustCheckOut] = useState<string>('');
  const [adjustNote, setAdjustNote] = useState<string>('');
  const [adjustIsFraud, setAdjustIsFraud] = useState<boolean>(false);
  const [adjustFraudReason, setAdjustFraudReason] = useState<string>('');
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState<boolean>(false);

  // Form state cho Absent Cron Modal
  const [cronDate, setCronDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [cronResult, setCronResult] = useState<any>(null);
  const [isRunningCron, setIsRunningCron] = useState<boolean>(false);

  // Form state cho Manual Punch Modal
  const [manualUserId, setManualUserId] = useState<string>('');
  const [manualPunchType, setManualPunchType] = useState<'check_in' | 'check_out'>('check_in');
  const [isSubmittingManual, setIsSubmittingManual] = useState<boolean>(false);

  // ===========================================================================
  // DATE RANGE RESOLUTION
  // ===========================================================================

  const { resolvedFrom, resolvedTo } = useMemo(() => {
    if (dateRangePreset === 'all') {
      return { resolvedFrom: '', resolvedTo: '' };
    }
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (dateRangePreset === 'today') {
      const s = toIso(today);
      return { resolvedFrom: s, resolvedTo: s };
    }
    if (dateRangePreset === 'yesterday') {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      const s = toIso(y);
      return { resolvedFrom: s, resolvedTo: s };
    }
    if (dateRangePreset === 'week') {
      const start = new Date(today);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      return { resolvedFrom: toIso(start), resolvedTo: toIso(today) };
    }
    if (dateRangePreset === 'month') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { resolvedFrom: toIso(start), resolvedTo: toIso(today) };
    }
    return { resolvedFrom: customFrom, resolvedTo: customTo };
  }, [dateRangePreset, customFrom, customTo]);

  // ===========================================================================
  // LOAD DEPARTMENTS & USERS
  // ===========================================================================

  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [deptRes, usersRes] = await Promise.all([
          departmentApi.getDepartmentsFlat().catch(() => ({ data: [] })),
          userApi.getUsers({ gioi_han: 1000 }).catch(() => ({ data: [] })),
        ]);

        const rawDepts = deptRes.data || [];
        setDepartments(Array.isArray(rawDepts) ? rawDepts : []);

        const rawUsers = (usersRes.data as any)?.users || usersRes.data || [];
        setUserList(Array.isArray(rawUsers) ? rawUsers : []);
      } catch (err) {
        console.error('Lỗi khi tải metadata:', err);
      }
    };
    fetchMetadata();
  }, []);

  // ===========================================================================
  // FETCH ATTENDANCE RECORDS
  // ===========================================================================

  const fetchAttendanceList = useCallback(async () => {
    setIsLoading(true);
    try {
      const params: any = {
        trang: currentPage,
        gioi_han: limit,
      };
      if (resolvedFrom) params.tu_ngay = resolvedFrom;
      if (resolvedTo) params.den_ngay = resolvedTo;
      if (selectedDeptId) params.don_vi_id = selectedDeptId;
      if (selectedStatus) params.trang_thai = selectedStatus;
      if (selectedMethod) params.phuong_thuc = selectedMethod;
      if (onlyFraud) params.co_gian_lan = true;

      const res = await attendanceApi.getAttendanceHistory(params);
      const rawRecords = res.records || [];
      setRecords(rawRecords);

      if (res.pagination) {
        setTotalCount(res.pagination.total);
        setTotalPages(res.pagination.totalPages || 1);
      } else {
        setTotalCount(rawRecords.length);
        setTotalPages(Math.ceil(rawRecords.length / limit) || 1);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách điểm danh:', err);
      toast.error(err.response?.data?.message || 'Không thể tải lịch sử điểm danh toàn trường.');
      setRecords([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, limit, resolvedFrom, resolvedTo, selectedDeptId, selectedStatus, selectedMethod, onlyFraud]);

  useEffect(() => {
    fetchAttendanceList();
  }, [fetchAttendanceList]);

  // Realtime Socket events
  useSocketEvent('attendance:new-punch', (punchData: any) => {
    const punchName = punchData?.ho_ten || 'Một cán bộ';
    toast(
      (t) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold text-xs">
            ✓
          </div>
          <div className="text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-100">{punchName}</span> vừa điểm danh!
            <div className="text-[10px] text-slate-500">Cập nhật ngay vào bảng điều hành</div>
          </div>
        </div>
      ),
      { duration: 3000 }
    );
    fetchAttendanceList();
  });

  useSocketEvent('attendance:update', () => {
    fetchAttendanceList();
  });

  useSocketEvent('security:fraud-alert', (alertData: any) => {
    toast.error(
      `Cảnh báo an ninh: ${alertData?.message || 'Phát hiện lượt quẹt thẻ vi phạm GPS / giả mạo!'}`,
      { duration: 5000 }
    );
    fetchAttendanceList();
  });

  // Client-side search keyword
  const filteredRecords = useMemo(() => {
    if (!searchKeyword.trim()) return records;
    const kw = searchKeyword.toLowerCase();
    return records.filter((r) => {
      const name = (r.nguoi_dung?.ho_ten || '').toLowerCase();
      const email = (r.nguoi_dung?.email || '').toLowerCase();
      const code = (r.nguoi_dung?.ma_can_bo || '').toLowerCase();
      const dept = (r.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '').toLowerCase();
      const shift = (r.ca?.ten_ca || '').toLowerCase();
      return (
        name.includes(kw) ||
        email.includes(kw) ||
        code.includes(kw) ||
        dept.includes(kw) ||
        shift.includes(kw)
      );
    });
  }, [records, searchKeyword]);

  // Tính toán KPI Stats
  const stats = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let early = 0;
    let absent = 0;
    let excused = 0;
    let fraudCount = 0;
    let totalLateMinutes = 0;

    filteredRecords.forEach((r) => {
      const st = r.trang_thai;
      if (st === 'on_time') onTime++;
      else if (st === 'late') {
        late++;
        totalLateMinutes += (r.di_muon_phut ?? 0);
      } else if (st === 'early_leave') early++;
      else if (st === 'absent') absent++;
      else if (st === 'excused_absence') excused++;

      if (r.co_gian_lan) fraudCount++;
    });

    const total = filteredRecords.length;
    const onTimeRate = total > 0 ? Math.round((onTime / total) * 100) : 0;

    return {
      total,
      onTime,
      onTimeRate,
      late,
      early,
      absent,
      excused,
      fraudCount,
      totalLateMinutes,
    };
  }, [filteredRecords]);

  // Xuất file Excel (.xlsx) điểm danh toàn trường chuyên nghiệp
  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      toast.error('Không có dữ liệu điểm danh để xuất file Excel.');
      return;
    }

    try {
      const dataRows = filteredRecords.map((r, idx) => {
        const deptName = r.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '';
        const stKey = r.trang_thai || '';
        const statusLabel = STATUS_CONFIG[stKey]?.label || stKey || 'Chưa rõ';
        const methodKey = r.luot_quet?.[0]?.phuong_thuc || r.phuong_thuc || (r.ghi_de_thu_cong ? 'thu_cong_admin' : '');
        const methodLabel = METHOD_LABELS[methodKey]?.label || methodKey || 'Chưa rõ';
        const isFraudVal = Boolean(r.co_gian_lan);
        const isFraudText = isFraudVal ? 'Phát hiện nghi vấn' : 'Bình thường';

        return {
          'STT': idx + 1,
          'Mã Cán Bộ': r.nguoi_dung?.ma_can_bo || '--',
          'Họ Và Tên': r.nguoi_dung?.ho_ten || '--',
          'Email Công Vụ': r.nguoi_dung?.email || '--',
          'Khoa / Phòng Ban': deptName || '--',
          'Ngày Chấm Công': formatShortDate(r.ngay_cong),
          'Ca Làm Việc': r.ca?.ten_ca || 'Hành chính',
          'Giờ Check-in': formatShortTime(r.thoi_gian_vao),
          'Giờ Check-out': formatShortTime(r.thoi_gian_ra),
          'Đi Muộn (Phút)': r.di_muon_phut ?? 0,
          'Thời Lượng (Giờ)': r.thoi_luong_lam_viec_phut != null ? +(r.thoi_luong_lam_viec_phut / 60).toFixed(1) : 0,
          'Số Tiết Dạy': r.so_tiet_thuc_day ?? 0,
          'Trạng Thái': statusLabel,
          'Phương Thức Điểm Danh': methodLabel,
          'An Ninh / Gian Lận': isFraudText,
          'Lý Do / Chi Tiết': r.ly_do_gian_lan || r.ly_do_ghi_de || '',
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 26 },
        { wch: 28 },
        { wch: 26 },
        { wch: 16 },
        { wch: 20 },
        { wch: 15 },
        { wch: 15 },
        { wch: 15 },
        { wch: 16 },
        { wch: 14 },
        { wch: 18 },
        { wch: 22 },
        { wch: 20 },
        { wch: 30 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Dữ Liệu Điểm Danh');

      const dateTag = resolvedFrom || resolvedTo ? `_${resolvedFrom || 'Start'}_${resolvedTo || 'End'}` : `_${new Date().toISOString().slice(0, 10)}`;
      const fileName = `Bao_Cao_Diem_Danh_NTU${dateTag}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Báo cáo điểm danh (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất tệp Excel:', err);
      toast.error('Lỗi khi đóng gói tệp Excel.');
    }
  };

  // Adjust Handlers
  const handleOpenAdjustModal = (item: AttendanceHistoryItem) => {
    if (item.da_chot) {
      toast.error('Bản ghi chấm công đã chốt, không thể hiệu chỉnh.');
      return;
    }
    setAdjustingLog(item);
    setAdjustStatus(item.trang_thai || 'on_time');
    setAdjustCheckIn(toLocalDatetimeInput(item.thoi_gian_vao));
    setAdjustCheckOut(toLocalDatetimeInput(item.thoi_gian_ra));
    const isFraudVal = Boolean(item.co_gian_lan);
    const reasonVal = item.ly_do_gian_lan || item.ly_do_ghi_de || '';
    setAdjustNote(!isFraudVal && reasonVal ? reasonVal : '');
    setAdjustIsFraud(isFraudVal);
    setAdjustFraudReason(isFraudVal && reasonVal ? reasonVal : '');
  };

  const handleSaveAdjust = async () => {
    if (!adjustingLog) return;
    setIsSubmittingAdjust(true);
    try {
      const resolvedOverrideReason = adjustIsFraud
        ? adjustFraudReason.trim() || adjustNote.trim()
        : adjustNote.trim() || adjustFraudReason.trim();
      const targetId = adjustingLog.id;
      await attendanceApi.updateAttendance(targetId, {
        trang_thai: adjustStatus,
        thoi_gian_vao: adjustCheckIn ? new Date(adjustCheckIn).toISOString() : undefined,
        thoi_gian_ra: adjustCheckOut ? new Date(adjustCheckOut).toISOString() : undefined,
        co_gian_lan: adjustIsFraud,
        ly_do_ghi_de: resolvedOverrideReason || undefined,
      });
      toast.success('Hiệu chỉnh bản ghi điểm danh thành công!');
      setAdjustingLog(null);
      fetchAttendanceList();
    } catch (err: any) {
      console.error('Lỗi hiệu chỉnh bản ghi:', err);
      toast.error(err.response?.data?.message || 'Không thể hiệu chỉnh bản ghi.');
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  // Absent Cron Handler
  const handleRunAbsentCron = async () => {
    setIsRunningCron(true);
    try {
      const res = await attendanceApi.triggerAbsentCron(cronDate);
      setCronResult(res.data || res);
      toast.success('Quét vắng tự động hoàn tất!');
      fetchAttendanceList();
    } catch (err: any) {
      console.error('Lỗi quét vắng tự động:', err);
      toast.error(err.response?.data?.message || 'Quét vắng tự động thất bại.');
    } finally {
      setIsRunningCron(false);
    }
  };

  // Manual Punch Handler
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUserId) {
      toast.error('Vui lòng chọn cán bộ / giảng viên.');
      return;
    }
    setIsSubmittingManual(true);
    try {
      if (manualPunchType === 'check_in') {
        await attendanceApi.manualCheckIn({
          nguoi_dung_id: manualUserId,
          phuong_thuc: 'thu_cong_admin',
          thiet_bi_id: 'WEB_ADMIN_PORTAL',
        });
      } else {
        await attendanceApi.manualCheckOut({
          nguoi_dung_id: manualUserId,
          phuong_thuc: 'thu_cong_admin',
          thiet_bi_id: 'WEB_ADMIN_PORTAL',
        });
      }
      toast.success('Điểm danh bổ sung thành công!');
      setIsManualPunchModalOpen(false);
      setManualUserId('');
      fetchAttendanceList();
    } catch (err: any) {
      console.error('Lỗi điểm danh bổ sung:', err);
      toast.error(err.response?.data?.message || 'Không thể tạo bản ghi điểm danh.');
    } finally {
      setIsSubmittingManual(false);
    }
  };

  return (
    <div className="flex flex-col w-full space-y-4 pb-12 animate-fade-in">
      {/* =====================================================================
          1. PAGE HEADER + ACTION BUTTONS
      ===================================================================== */}
      <PageHeader
        title="Nhật Ký Điểm Danh Toàn Trường"
        subtitle="Theo dõi nhật ký điểm danh, đối soát ca làm việc và tổng hợp công nhật."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={fetchAttendanceList}
              disabled={isLoading}
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
              title="Làm mới dữ liệu"
            >
              Làm mới
            </Button>

            <Button
              onClick={handleExportExcel}
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất dữ liệu điểm danh ra file Excel (.xlsx)"
            >
              Xuất Excel
            </Button>

            {hasRole(user, ['admin', 'bgh']) && (
              <Button
                onClick={() => {
                  setCronResult(null);
                  setIsAbsentCronModalOpen(true);
                }}
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<PlayCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
              >
                Quét vắng
              </Button>
            )}

            {hasRole(user, ['admin', 'bgh', 'truong_khoa']) && (
              <Button
                onClick={() => setIsManualPunchModalOpen(true)}
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<FilePlus className="w-3.5 h-3.5" />}
              >
                Điểm danh bổ sung
              </Button>
            )}
          </div>
        }
      />

      {/* =====================================================================
          2. HÀNG 4 THẺ KPI CHUẨN FACE ID
      ===================================================================== */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng lượt chấm',
            value: stats.total,
            subtext: 'bản ghi theo bộ lọc',
            tone: 'neutral',
            onClick: () => {
              setSelectedStatus('');
              setCurrentPage(1);
            },
          },
          {
            label: 'Đúng giờ',
            value: stats.onTime,
            badge: `${stats.onTimeRate}%`,
            progress: stats.onTimeRate,
            tone: 'success',
            onClick: () => {
              setSelectedStatus('on_time');
              setCurrentPage(1);
            },
          },
          {
            label: 'Đi muộn / Về sớm',
            value: stats.late + stats.early,
            subtext: `${stats.late} muộn · ${stats.early} về sớm`,
            tone: 'warning',
            onClick: () => {
              setSelectedStatus('late');
              setCurrentPage(1);
            },
          },
          {
            label: 'Vắng mặt',
            value: stats.absent,
            badge: stats.fraudCount > 0 ? `${stats.fraudCount} nghi vấn` : undefined,
            subtext: stats.absent > 0 ? 'cần đối soát' : 'đầy đủ nhân sự',
            tone: 'danger',
            onClick: () => {
              setSelectedStatus('absent');
              setCurrentPage(1);
            },
          },
        ]}
      />

      {/* =====================================================================
          3. MAIN DATA TABLE WORKSPACE CARD (CHUẨN FACE ID)
      ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col w-full">
        {/* Compact 1-Row Table Toolbar */}
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <SearchInput
              value={searchKeyword}
              onChange={setSearchKeyword}
              debounceMs={180}
              placeholder="Tìm theo họ tên, mã CB, email, ca học..."
              className="relative flex-1 min-w-[200px]"
              iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />

            {/* Quick Date Preset */}
            <div className="relative h-9">
              <select
                value={dateRangePreset}
                onChange={(e) => {
                  setDateRangePreset(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="h-9 appearance-none pl-3 pr-7 rounded-xl bg-slate-100/70 dark:bg-slate-800/70 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium outline-none focus:border-brand-500 cursor-pointer transition-all"
                aria-label="Khoảng thời gian"
              >
                <option value="all">Tất cả ngày</option>
                <option value="today">Hôm nay</option>
                <option value="yesterday">Hôm qua</option>
                <option value="week">Tuần này</option>
                <option value="month">Tháng này</option>
                <option value="custom">Tùy chọn ngày...</option>
              </select>
              <ChevronRight className="w-3 h-3 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Quick Status Select */}
            <div className="relative h-9">
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 appearance-none pl-3 pr-7 rounded-xl bg-slate-100/70 dark:bg-slate-800/70 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium outline-none focus:border-brand-500 cursor-pointer transition-all"
                aria-label="Trạng thái điểm danh"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="on_time">Đúng giờ</option>
                <option value="late">Đi muộn</option>
                <option value="early_leave">Về sớm</option>
<option value="thieu_check_out">Thiếu check-out</option>
                <option value="excused_absence">Nghỉ có phép</option>
                <option value="absent">Vắng mặt</option>
              </select>
              <ChevronRight className="w-3 h-3 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Advanced Filters Toggle */}
            {(() => {
              const extraCount = (selectedDeptId ? 1 : 0) + (selectedMethod ? 1 : 0) + (onlyFraud ? 1 : 0);
              const isOpen = showAdvancedFilters || dateRangePreset === 'custom';
              return (
                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((prev) => !prev)}
                  className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    isOpen || extraCount > 0
                      ? 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-800'
                      : 'bg-slate-100/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-transparent hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Bộ lọc</span>
                  {extraCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {extraCount}
                    </span>
                  )}
                </button>
              );
            })()}

            {/* Right: Record Count */}
            <div className="flex items-center gap-2 ml-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-medium whitespace-nowrap">
                {filteredRecords.length} / {totalCount} bản ghi
              </span>
            </div>
          </div>

          {/* Expandable Secondary Filters */}
          {(showAdvancedFilters || dateRangePreset === 'custom') && (
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5 text-xs animate-fade-in">
              <div className="w-full sm:w-56">
                <DepartmentSelect
                  departments={departments}
                  value={selectedDeptId}
                  onChange={(deptId) => {
                    setSelectedDeptId(deptId);
                    setCurrentPage(1);
                  }}
                  allowAll={true}
                  allLabel="-- Tất cả Khoa / Đơn vị --"
                  placeholder="Chọn Khoa / Đơn vị..."
                  size="sm"
                />
              </div>

              <div className="relative w-full sm:w-48">
                <select
                  value={selectedMethod}
                  onChange={(e) => {
                    setSelectedMethod(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full h-9 appearance-none px-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs outline-none focus:border-brand-500 cursor-pointer"
                >
                  <option value="">-- Tất cả phương thức --</option>
                  <option value="face_ai">Face ID AI</option>
                  <option value="system_auto">Hệ thống Tự động</option>
                  <option value="qr_code">Mã QR Động</option>
                  <option value="gps_mobile">Mobile GPS</option>
                  <option value="thu_cong_admin">Thủ công / Quản trị</option>
                </select>
                <ChevronRight className="w-3.5 h-3.5 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <label
                htmlFor="fraud-filter"
                className="h-9 inline-flex items-center gap-2 px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer select-none"
              >
                <input
                  id="fraud-filter"
                  type="checkbox"
                  checked={onlyFraud}
                  onChange={(e) => {
                    setOnlyFraud(e.target.checked);
                    setCurrentPage(1);
                  }}
                  className="w-3.5 h-3.5 rounded text-rose-600 focus:ring-0 cursor-pointer accent-rose-600"
                />
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="text-slate-700 dark:text-slate-200 font-medium">Nghi vấn gian lận</span>
              </label>

              {dateRangePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-xs"
                  />
                  <span className="text-slate-400">→</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-xs"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCurrentPage(1);
                      fetchAttendanceList();
                    }}
                    className="h-9 text-xs"
                  >
                    Áp dụng
                  </Button>
                </div>
              )}

              {(selectedDeptId || selectedStatus || selectedMethod || onlyFraud || dateRangePreset !== 'all' || searchKeyword) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('');
                    setSelectedDeptId('');
                    setSelectedStatus('');
                    setSelectedMethod('');
                    setOnlyFraud(false);
                    setDateRangePreset('all');
                    setCurrentPage(1);
                  }}
                  className="h-9 px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline ml-auto"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          )}
        </div>

        {/* Fixed Width Zero-Scroll Table */}
        <div className="w-full overflow-hidden">
          <table className="w-full text-left table-fixed border-collapse">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[11%]" />
              <col className="w-[10%]" />
              <col className="w-[12%]" />
              <col className="w-[13%]" />
              <col className="w-[8%]" />
            </colgroup>
            <thead>
              <tr className="bg-slate-50/70 dark:bg-slate-850/60 text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 font-bold select-none">
                <th className="py-3.5 px-4 font-bold truncate">Cán Bộ / Giảng Viên</th>
                <th className="py-3.5 px-4 font-bold truncate">Ngày &amp; Ca Học</th>
                <th className="py-3.5 px-4 font-bold truncate">Giờ Vào (IN)</th>
                <th className="py-3.5 px-4 font-bold truncate">Giờ Ra (OUT)</th>
                <th className="py-3.5 px-4 font-bold truncate">Thời Lượng</th>
                <th className="py-3.5 px-4 font-bold truncate">Trạng Thái</th>
                <th className="py-3.5 px-4 font-bold truncate">Minh Chứng</th>
                <th className="py-3.5 px-4 text-center font-bold truncate">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    <RefreshCw className="w-6 h-6 mx-auto animate-spin mb-2 text-brand-600" />
                    Đang tải nhật ký điểm danh toàn trường từ cơ sở dữ liệu...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    <AlertCircle className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    Không tìm thấy bản ghi chấm công nào phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((item) => {
                  const statusKey = item.trang_thai || 'absent';
                  const statusObj = STATUS_CONFIG[statusKey] || STATUS_CONFIG.absent;
                  const methodKey =
                    item.luot_quet?.[0]?.phuong_thuc ||
                    item.phuong_thuc ||
                    (item.ghi_de_thu_cong ? 'thu_cong_admin' : '');
                  const methodObj =
                    METHOD_LABELS[methodKey] || {
                      label: methodKey || 'Chưa rõ',
                      icon: Clock,
                      cls: 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700',
                    };
                  const MethodIcon = methodObj.icon;
                  const isFraud = Boolean(item.co_gian_lan);
                  const deptName = item.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '';
                  const snapshot =
                    item.anh_minh_chung ||
                    (item.luot_quet && item.luot_quet[0]?.anh_minh_chung);
                  const userFullName = item.nguoi_dung?.ho_ten || 'Chưa định danh';
                  const userStaffCode = item.nguoi_dung?.ma_can_bo || '--';
                  const userAvatarUrl = item.nguoi_dung?.anh_dai_dien;
                  const checkInTimeVal = item.thoi_gian_vao;
                  const checkOutTimeVal = item.thoi_gian_ra;
                  const lateMins = item.di_muon_phut;
                  const earlyMins = item.ve_som_phut;
                  const durationMins = item.thoi_luong_lam_viec_phut;
                  const teachPeriods = item.so_tiet_thuc_day;
                  const isClosed = Boolean(item.da_chot);
                  const shiftName = item.ca?.ten_ca || 'Ca Hành Chính';
                  const roomStr = item.lich_trinh?.phong_hoc;
                  const subjectStr = item.lich_trinh?.mon_hoc?.ten_mon;
                  const hasOverride = Boolean(item.nguoi_ghi_de_id || item.ghi_de_thu_cong);
                  const hasLeaveReq = Boolean(item.don_tu_id || item.don_nghi_phep || item.don_tu);

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group ${
                        isFraud ? 'bg-rose-50/30 dark:bg-rose-950/20' : ''
                      }`}
                    >
                      {/* Cột 1: Cán bộ / Giảng viên (18%) */}
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={userFullName}
                            avatarUrl={userAvatarUrl}
                            staffCode={userStaffCode}
                            size="sm"
                            shape="circle"
                          />
                          <div className="flex flex-col min-w-0 leading-tight">
                            <span
                              className="text-xs text-slate-800 dark:text-slate-100 truncate font-semibold"
                              title={userFullName}
                            >
                              {userFullName}
                            </span>
                            <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                              <span className="font-mono text-brand-600 dark:text-brand-400 font-medium">
                                {userStaffCode}
                              </span>
                              <span>•</span>
                              <span className="truncate">{deptName || 'Nhân sự'}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Cột 2: Ngày & Ca Học (14%) */}
                      <td className="py-2.5 px-3.5">
                        <div className="flex flex-col leading-tight">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {formatDateVN(item.ngay_cong)}
                          </span>
                          <span className="text-[11px] text-brand-600 dark:text-brand-400 font-medium truncate mt-0.5">
                            {shiftName}
                          </span>
                          {(roomStr || subjectStr) && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                              {[subjectStr, roomStr].filter(Boolean).join(' • ')}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cột 3: Giờ Vào (IN) (14%) */}
                      <td className="py-2.5 px-3.5">
                        <div className="flex flex-col gap-1 items-start leading-tight">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`tabular-nums font-mono text-xs font-semibold ${
                                checkInTimeVal
                                  ? 'text-slate-800 dark:text-slate-200'
                                  : 'text-slate-400 font-normal'
                              }`}
                            >
                              {formatTimeVN(checkInTimeVal)}
                            </span>
                            {lateMins && lateMins > 0 ? (
                              <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold text-[10px] tabular-nums font-mono">
                                +{lateMins}p
                              </span>
                            ) : null}
                          </div>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-slate-100/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-medium">
                            <MethodIcon className="w-2.5 h-2.5" />
                            {methodObj.label}
                          </span>
                        </div>
                      </td>

                      {/* Cột 4: Giờ Ra (OUT) (11%) */}
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`tabular-nums font-mono text-xs whitespace-nowrap ${
                              checkOutTimeVal
                                ? 'font-semibold text-slate-800 dark:text-slate-200'
                                : 'text-slate-400 font-normal'
                            }`}
                          >
                            {formatTimeVN(checkOutTimeVal)}
                          </span>
                          {earlyMins && earlyMins > 0 ? (
                            <span className="px-1.5 py-0.2 rounded bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 font-semibold text-[10px] tabular-nums font-mono">
                              -{earlyMins}p
                            </span>
                          ) : null}
                        </div>
                      </td>

                      {/* Cột 5: Thời Lượng (10%) */}
                      <td className="py-2.5 px-3.5">
                        <div className="flex flex-col leading-tight">
                          <span className="text-xs text-slate-700 dark:text-slate-300 font-mono font-medium tabular-nums">
                            {durationMins != null ? formatMinutes(durationMins) : '--'}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {teachPeriods ? `${teachPeriods} tiết • ` : ''}
                            <span className={isClosed ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                              {isClosed ? 'Đã chốt' : 'Chưa chốt'}
                            </span>
                          </span>
                        </div>
                      </td>

                      {/* Cột 6: Trạng Thái (12%) */}
                      <td className="py-2.5 px-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${statusObj.badgeCls}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusObj.dotColor}`} />
                            {statusObj.label}
                          </span>
                          {(isFraud || hasOverride || hasLeaveReq) && (
                            <div className="flex flex-wrap gap-1">
                              {isFraud && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                  Nghi vấn
                                </span>
                              )}
                              {hasOverride && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  Ghi đè
                                </span>
                              )}
                              {hasLeaveReq && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  Có đơn
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Cột 7: Minh Chứng (13%) */}
                      <td className="py-2.5 px-3.5">
                        {snapshot && !brokenEvidence[item.id] ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div
                              onClick={() => setSelectedDetailLog(item)}
                              className="w-6 h-6 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 shadow-2xs border border-slate-200 dark:border-slate-700 cursor-pointer hover:ring-2 hover:ring-brand-500 transition-all flex items-center justify-center"
                              title="Xem ảnh chụp đối soát"
                            >
                              <AnhBaoMat
                                className="w-full h-full object-cover"
                                alt="Biometric camera snapshot"
                                src={resolveMediaUrl(snapshot)}
                                onError={() => {
                                  setBrokenEvidence((prev) => ({ ...prev, [item.id]: true }));
                                }}
                              />
                            </div>
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              Match
                            </span>
                          </div>
                        ) : statusKey === 'excused_absence' ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 truncate">
                            #NP-Đã duyệt
                          </span>
                        ) : methodKey === 'gps_mobile' ? (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                            Định vị GPS
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300 dark:text-slate-600 truncate">
                            --
                          </span>
                        )}
                      </td>

                      {/* Cột 8: Thao Tác (8%) */}
                      <td className="py-2.5 px-3.5 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            onClick={() => setSelectedDetailLog(item)}
                            className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-brand-600 transition-colors"
                            title="Xem chi tiết"
                            type="button"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {hasRole(user, ['admin', 'bgh', 'truong_khoa']) && (
                            <button
                              onClick={() => handleOpenAdjustModal(item)}
                              disabled={isClosed}
                              className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                                isClosed
                                  ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-50'
                                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-brand-600 cursor-pointer'
                              }`}
                              title={isClosed ? 'Bản ghi đã chốt công, không thể hiệu chỉnh' : 'Duyệt bù / Hiệu chỉnh'}
                              type="button"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer (Chuẩn Face ID) */}
        <ThanhPhanTrang
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          pageSize={limit}
          onPageChange={(p) => setCurrentPage(p)}
          onPageSizeChange={(size) => {
            setLimit(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel="bản ghi"
        />
      </div>

      {/* =====================================================================
          MODAL 1: CHI TIẾT BẢN GHI & ĐỐI SOÁT MINH CHỨNG
      ===================================================================== */}
      <ModalChiTietDoiSoatChamCong
        selectedDetailLog={selectedDetailLog}
        onClose={() => setSelectedDetailLog(null)}
      />

      {/* =====================================================================
          MODAL 2: HIỆU CHỈNH BẢN GHI (ADMIN OVERRIDE)
      ===================================================================== */}
      <ModalHieuChinhBanGhi
        adjustingLog={adjustingLog}
        adjustStatus={adjustStatus}
        setAdjustStatus={setAdjustStatus}
        adjustCheckIn={adjustCheckIn}
        setAdjustCheckIn={setAdjustCheckIn}
        adjustCheckOut={adjustCheckOut}
        setAdjustCheckOut={setAdjustCheckOut}
        adjustNote={adjustNote}
        setAdjustNote={setAdjustNote}
        adjustIsFraud={adjustIsFraud}
        setAdjustIsFraud={setAdjustIsFraud}
        adjustFraudReason={adjustFraudReason}
        setAdjustFraudReason={setAdjustFraudReason}
        isSubmittingAdjust={isSubmittingAdjust}
        onClose={() => setAdjustingLog(null)}
        onSave={handleSaveAdjust}
      />

      {/* =====================================================================
          MODAL 3: QUÉT VẮNG TỰ ĐỘNG (ABSENT CRON)
      ===================================================================== */}
      <ModalQuetVangTuDong
        isOpen={isAbsentCronModalOpen}
        cronDate={cronDate}
        setCronDate={setCronDate}
        cronResult={cronResult}
        isRunningCron={isRunningCron}
        onClose={() => setIsAbsentCronModalOpen(false)}
        onRun={handleRunAbsentCron}
      />

      {/* =====================================================================
          MODAL 4: ĐIỂM DANH BỔ SUNG (MANUAL PUNCH)
      ===================================================================== */}
      <ModalDiemDanhBoSung
        isOpen={isManualPunchModalOpen}
        userList={userList}
        manualUserId={manualUserId}
        setManualUserId={setManualUserId}
        manualPunchType={manualPunchType}
        setManualPunchType={setManualPunchType}
        isSubmittingManual={isSubmittingManual}
        onClose={() => setIsManualPunchModalOpen(false)}
        onSubmit={handleManualSubmit}
      />
    </div>
  );
};
