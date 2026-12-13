import React, { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import { attendanceApi, AttendanceHistoryItem } from '@/services/chamCong.api';
import { departmentApi } from '@/services/phongBan.api';
import { userApi } from '@/services/nguoiDung.api';
import type { DepartmentItem, UserProfile } from '@/types/index';
import { useSocketEvent } from '@/services/ketNoiSocket';
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';
import { toLocalDatetimeInput } from '@/pages/chamCong/components/quanLyChamCong/quanLyChamCong.helpers';
import { exportAllAttendanceExcel } from '@/pages/chamCong/components/quanLyChamCong/xuatQuanLyChamCongExcel';

export function useTrangQuanLyChamCong() {
  const { user } = useAuthStore();

  // Danh sách dữ liệu & Phân trang (SWR: hiện ngay lần xem trước)
  const initialManageKey = 'quan-ly-cham-cong:1:20::::::false';
  const initialManageSnap = getPageCache<{
    records: AttendanceHistoryItem[];
    totalCount: number;
    totalPages: number;
  }>(initialManageKey);
  const initialMetaSnap = getPageCache<{
    departments: DepartmentItem[];
    userList: UserProfile[];
  }>('quan-ly-cham-cong:meta');

  const [records, setRecords] = useState<AttendanceHistoryItem[]>(() => initialManageSnap?.records ?? []);
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialManageSnap);
  const [totalCount, setTotalCount] = useState<number>(() => initialManageSnap?.totalCount ?? 0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);
  const [totalPages, setTotalPages] = useState<number>(() => initialManageSnap?.totalPages ?? 1);

  // Danh mục Khoa/Phòng ban và Danh sách Cán bộ
  const [departments, setDepartments] = useState<DepartmentItem[]>(() => initialMetaSnap?.departments ?? []);
  const [userList, setUserList] = useState<UserProfile[]>(() => initialMetaSnap?.userList ?? []);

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

  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [deptRes, usersRes] = await Promise.all([
          departmentApi.getDepartmentsFlat().catch(() => ({ data: [] })),
          userApi.getUsers({ gioi_han: 1000 }).catch(() => ({ data: [] })),
        ]);

        const rawDepts = deptRes.data || [];
        const nextDepts = Array.isArray(rawDepts) ? rawDepts : [];
        setDepartments(nextDepts);

        const rawUsers = (usersRes.data as any)?.users || usersRes.data || [];
        const nextUsers = Array.isArray(rawUsers) ? rawUsers : [];
        setUserList(nextUsers);
        setPageCache('quan-ly-cham-cong:meta', { departments: nextDepts, userList: nextUsers });
      } catch (err) {
        console.error('Lỗi khi tải metadata:', err);
      }
    };
    fetchMetadata();
  }, []);

  const fetchAttendanceList = useCallback(async () => {
    const listCacheKey = `quan-ly-cham-cong:${currentPage}:${limit}:${resolvedFrom}:${resolvedTo}:${selectedDeptId}:${selectedStatus}:${selectedMethod}:${onlyFraud}`;
    const cachedList = getPageCache<{
      records: AttendanceHistoryItem[];
      totalCount: number;
      totalPages: number;
    }>(listCacheKey);
    if (cachedList) {
      setRecords(cachedList.records);
      setTotalCount(cachedList.totalCount);
      setTotalPages(cachedList.totalPages);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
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

      const nextTotalCount = res.pagination ? res.pagination.total : rawRecords.length;
      const nextTotalPages = res.pagination ? res.pagination.totalPages || 1 : Math.ceil(rawRecords.length / limit) || 1;
      setTotalCount(nextTotalCount);
      setTotalPages(nextTotalPages);
      setPageCache(listCacheKey, {
        records: rawRecords,
        totalCount: nextTotalCount,
        totalPages: nextTotalPages,
      });
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách điểm danh:', err);
      if (!cachedList) {
        toast.error(err.response?.data?.message || 'Không thể tải lịch sử điểm danh toàn trường.');
        setRecords([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, limit, resolvedFrom, resolvedTo, selectedDeptId, selectedStatus, selectedMethod, onlyFraud]);

  useEffect(() => {
    fetchAttendanceList();
  }, [fetchAttendanceList]);

  useSocketEvent('attendance:new-punch', (punchData: any) => {
    const punchName = punchData?.ho_ten || 'Một cán bộ';
    toast(
      () => (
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

  const handleExportExcel = () =>
    exportAllAttendanceExcel({
      filteredRecords,
      resolvedFrom,
      resolvedTo,
    });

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

  return {
    user,
    isLoading,
    totalCount,
    currentPage,
    setCurrentPage,
    limit,
    setLimit,
    totalPages,
    departments,
    userList,
    showAdvancedFilters,
    setShowAdvancedFilters,
    searchKeyword,
    setSearchKeyword,
    selectedDeptId,
    setSelectedDeptId,
    selectedStatus,
    setSelectedStatus,
    selectedMethod,
    setSelectedMethod,
    onlyFraud,
    setOnlyFraud,
    dateRangePreset,
    setDateRangePreset,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    selectedDetailLog,
    setSelectedDetailLog,
    adjustingLog,
    setAdjustingLog,
    isAbsentCronModalOpen,
    setIsAbsentCronModalOpen,
    isManualPunchModalOpen,
    setIsManualPunchModalOpen,
    brokenEvidence,
    setBrokenEvidence,
    adjustStatus,
    setAdjustStatus,
    adjustCheckIn,
    setAdjustCheckIn,
    adjustCheckOut,
    setAdjustCheckOut,
    adjustNote,
    setAdjustNote,
    adjustIsFraud,
    setAdjustIsFraud,
    adjustFraudReason,
    setAdjustFraudReason,
    isSubmittingAdjust,
    cronDate,
    setCronDate,
    cronResult,
    setCronResult,
    isRunningCron,
    manualUserId,
    setManualUserId,
    manualPunchType,
    setManualPunchType,
    isSubmittingManual,
    fetchAttendanceList,
    filteredRecords,
    stats,
    handleExportExcel,
    handleOpenAdjustModal,
    handleSaveAdjust,
    handleRunAbsentCron,
    handleManualSubmit,
  };
}
