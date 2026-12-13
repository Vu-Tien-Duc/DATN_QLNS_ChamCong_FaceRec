import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import {
  leaveRequestApi,
  LeaveRequestData,
  LeaveBalanceData,
} from '@/services/donNghiPhep.api';
import { departmentApi } from '@/services/phongBan.api';
import { scheduleApi } from '@/services/lichTrinh.api';
import { shiftApi } from '@/services/caLamViec.api';
import { holidayApi, HolidayItem } from '@/services/ngayNghiLe.api';
import { extractArray } from '@/services/ketNoiApi';
import type { DepartmentItem, ShiftItem } from '@/types/index';
import { isAdmin as checkIsAdmin, hasRole } from '@/utils/phanQuyen';
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';
import { useSocketEvent } from '@/services/ketNoiSocket';
import { toLocalIsoDate } from '@/pages/donNghiPhep/components/donNghiPhep.helpers';
import { exportLeaveRequestsExcel } from '@/pages/donNghiPhep/components/xuatDonNghiPhepExcel';
import { useBieuMauDonNghiPhep } from './useBieuMauDonNghiPhep';
import { useThaoTacDuyetDon } from './useThaoTacDuyetDon';

// Hook điều phối dữ liệu, bộ lọc, KPI, phân trang và tích hợp biểu mẫu + thao tác duyệt đơn nghỉ phép
export function useTrangDonNghiPhep() {
  const { user } = useAuthStore();
  const currentUserId = user?.id;

  const isAdmin = useMemo(() => checkIsAdmin(user), [user]);
  const canCreateLeave = useMemo(() => !hasRole(user, ['admin', 'bgh']), [user]);
  const canUseTeachingLeaveTypes = useMemo(() => {
    if (!canCreateLeave || !user) return false;
    const staffType = String(
      (user as { loai_nhan_su?: string; ho_so?: { loai_nhan_su?: string } }).ho_so?.loai_nhan_su ||
        (user as { loai_nhan_su?: string }).loai_nhan_su ||
        ''
    ).toLowerCase();
    return (
      hasRole(user, ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']) ||
      staffType === 'giang_vien' ||
      staffType === 'thinh_giang'
    );
  }, [canCreateLeave, user]);

  // Trạng thái dữ liệu chính & phụ trợ (SWR: hiện ngay lần xem trước)
  const initialLeaveSnap = getPageCache<LeaveRequestData[]>('don-nghi-phep:list');
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestData[]>(() => initialLeaveSnap ?? []);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalanceData | null>(null);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [teachers, setTeachers] = useState<Array<{ id: string; ho_ten: string; ma_can_bo?: string }>>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState<boolean>(() => !initialLeaveSnap);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const requestsLoadingRef = useRef(false);
  const metadataLoadingRef = useRef(false);

  // Bộ lọc & phân trang
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'week' | 'month' | 'semester' | 'custom'>('month');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedWorkflowStatus, setSelectedWorkflowStatus] = useState<string>('all');
  const [onlyMyApproval, setOnlyMyApproval] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const holidayDateSet = useMemo(() => {
    const dates = new Set<string>();
    holidays.forEach((h) => {
      if (!h.ngay_bat_dau) return;
      const start = new Date(`${String(h.ngay_bat_dau).slice(0, 10)}T00:00:00`);
      const end = new Date(`${String(h.ngay_ket_thuc || h.ngay_bat_dau).slice(0, 10)}T00:00:00`);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) return;
      const cur = new Date(start);
      while (cur <= end) {
        dates.add(toLocalIsoDate(cur));
        cur.setDate(cur.getDate() + 1);
      }
    });
    return dates;
  }, [holidays]);

  const resolveDeptName = useCallback(
    (deptRef: any): string => {
      if (!deptRef) return 'Chưa xác định đơn vị';
      if (typeof deptRef === 'object' && deptRef !== null) {
        return deptRef.ten_phong_ban || 'Chưa xác định đơn vị';
      }
      const idStr = String(deptRef).trim();
      const matched = departments.find((d) => d.id === idStr);
      if (matched) return matched.ten_phong_ban;
      return 'Khoa / Đơn vị';
    },
    [departments]
  );

  // Tải danh sách đơn & dữ liệu phụ trợ
  const loadRequests = useCallback(async () => {
    if (requestsLoadingRef.current) return;
    requestsLoadingRef.current = true;
    const cached = getPageCache<LeaveRequestData[]>('don-nghi-phep:list');
    if (!cached) {
      setLoading(true);
    }
    try {
      const res = await leaveRequestApi.getLeaveRequests();
      const list = extractArray<LeaveRequestData>(res);
      setLeaveRequests(list);
      setPageCache('don-nghi-phep:list', list);
      setRequestsError(null);
    } catch (err: any) {
      console.error('Error loading leave requests:', err);
      if (!cached) {
        setRequestsError(
          'Không thể tải danh sách đơn xin nghỉ phép. Dữ liệu đã tải trước đó được giữ nguyên; hãy thử làm mới.'
        );
        toast.error('Không thể tải danh sách đơn xin nghỉ phép', { id: 'leave-requests-load-error' });
      }
    } finally {
      setLoading(false);
      requestsLoadingRef.current = false;
    }
  }, []);

  const loadMetadata = useCallback(async () => {
    if (metadataLoadingRef.current) return;
    metadataLoadingRef.current = true;
    try {
      const results = await Promise.allSettled([
        departmentApi.getDepartmentsFlat(),
        leaveRequestApi.getLeaveBalance(),
        canUseTeachingLeaveTypes && currentUserId
          ? scheduleApi.getSchedules({ nguoi_dung_id: currentUserId, gioi_han: 50 })
          : Promise.resolve({ data: { schedules: [] } }),
        canUseTeachingLeaveTypes ? shiftApi.getShifts() : Promise.resolve([]),
        canUseTeachingLeaveTypes ? leaveRequestApi.getSubstituteLecturers() : Promise.resolve([]),
        holidayApi.getHolidays({ nam: String(new Date().getFullYear()) }),
      ]);
      const [deptResult, balanceResult, scheduleResult, shiftResult, teachersResult, holidayResult] = results;
      let failed = false;

      if (deptResult.status === 'fulfilled') {
        setDepartments(Array.isArray(deptResult.value.data) ? deptResult.value.data : []);
      } else {
        failed = true;
        console.error('Error loading leave request departments:', deptResult.reason);
      }

      if (balanceResult.status === 'fulfilled') {
        if (balanceResult.value) setLeaveBalance(balanceResult.value);
      } else {
        failed = true;
        console.error('Error loading leave balance:', balanceResult.reason);
      }

      if (scheduleResult.status === 'fulfilled') {
        setSchedules(extractArray<any>(scheduleResult.value));
      } else {
        failed = true;
        console.error('Error loading leave request schedules:', scheduleResult.reason);
      }

      if (shiftResult.status === 'fulfilled') {
        setShifts(extractArray<ShiftItem>(shiftResult.value));
      } else {
        failed = true;
        console.error('Error loading leave request shifts:', shiftResult.reason);
      }

      if (teachersResult.status === 'fulfilled') {
        setTeachers(Array.isArray(teachersResult.value) ? teachersResult.value : []);
      } else {
        failed = true;
        console.error('Error loading substitute lecturers:', teachersResult.reason);
      }

      if (holidayResult.status === 'fulfilled') {
        setHolidays(Array.isArray(holidayResult.value) ? holidayResult.value : []);
      } else {
        failed = true;
        console.error('Error loading holidays:', holidayResult.reason);
      }

      if (failed) {
        toast.error('Một số dữ liệu phụ trợ chưa tải được. Dữ liệu đã tải trước đó được giữ nguyên.', {
          id: 'leave-metadata-load-error',
        });
      } else {
        toast.dismiss('leave-metadata-load-error');
      }
    } finally {
      metadataLoadingRef.current = false;
    }
  }, [canUseTeachingLeaveTypes, currentUserId]);

  const reloadAll = useCallback(() => {
    loadRequests();
    loadMetadata();
  }, [loadRequests, loadMetadata]);

  useEffect(() => {
    reloadAll();
  }, [reloadAll]);

  const refreshRequestsAndBalance = useCallback(() => {
    void loadRequests();
    void leaveRequestApi
      .getLeaveBalance()
      .then((bal) => {
        if (bal) setLeaveBalance(bal);
      })
      .catch(() => {});
  }, [loadRequests]);

  useSocketEvent('leave:status-changed', refreshRequestsAndBalance);

  // Tích hợp 2 hook con tách biệt ranh giới: biểu mẫu tạo đơn & thao tác duyệt/hủy
  const formHook = useBieuMauDonNghiPhep({
    isAdmin,
    schedules,
    holidayDateSet,
    onCreatedSuccess: reloadAll,
  });

  const actionHook = useThaoTacDuyetDon({
    user,
    setLeaveRequests,
    onMutatedSuccess: reloadAll,
  });

  // Thống kê KPI nhanh
  const metrics = useMemo(() => {
    const totalMonth = leaveRequests.length;
    const step1Count = leaveRequests.filter((r) => r.trang_thai === 'pending' || r.trang_thai === 'pending_dean').length;
    const step2Count = leaveRequests.filter((r) => r.trang_thai === 'pending_bgh').length;
    const approvedCount = leaveRequests.filter((r) => r.trang_thai === 'approved').length;
    const rejectedCount = leaveRequests.filter((r) => r.trang_thai === 'rejected').length;
    const approvalRate = totalMonth > 0 ? Math.round((approvedCount / totalMonth) * 100) : 0;

    return {
      totalMonth,
      step1Count,
      step2Count,
      approvedCount,
      rejectedCount,
      approvalRate,
    };
  }, [leaveRequests]);

  // Lọc danh sách đơn theo thời gian, đơn vị, loại đơn, luồng duyệt và từ khóa
  const filteredRequests = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const monthIdx = now.getMonth();
    const todayStr = toLocalIsoDate(now);
    let presetStart = '';
    let presetEnd = '';

    if (datePreset === 'today') {
      presetStart = todayStr;
      presetEnd = todayStr;
    } else if (datePreset === 'week') {
      const day = now.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      const mon = new Date(now);
      mon.setDate(now.getDate() + diffToMon);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      presetStart = toLocalIsoDate(mon);
      presetEnd = toLocalIsoDate(sun);
    } else if (datePreset === 'month') {
      const mStr = String(monthIdx + 1).padStart(2, '0');
      presetStart = `${year}-${mStr}-01`;
      presetEnd = toLocalIsoDate(new Date(year, monthIdx + 1, 0));
    } else if (datePreset === 'semester') {
      if (monthIdx >= 7) {
        presetStart = `${year}-08-01`;
        presetEnd = `${year}-12-31`;
      } else if (monthIdx <= 4) {
        presetStart = `${year}-01-01`;
        presetEnd = `${year}-05-31`;
      } else {
        presetStart = `${year}-06-01`;
        presetEnd = `${year}-07-31`;
      }
    }

    return leaveRequests.filter((req) => {
      const applicant = req.nguoi_dung;

      if (onlyMyApproval && !actionHook.canApproveRequest(req)) {
        return false;
      }

      if (presetStart && presetEnd) {
        const reqStart = String(req.ngay_bat_dau || req.tao_luc || '').slice(0, 10);
        const reqEnd = String(req.ngay_ket_thuc || reqStart || '').slice(0, 10);
        if (reqStart && reqEnd && (reqEnd < presetStart || reqStart > presetEnd)) {
          return false;
        }
      }

      if (selectedDeptId && selectedDeptId !== 'all') {
        const userDeptId = String(applicant?.don_vi_chinh_id || applicant?.don_vi_chinh?.id || '');
        if (userDeptId !== selectedDeptId) {
          const userDept = departments.find((d) => String(d.id) === userDeptId);
          const parentId = userDept?.don_vi_cha_id
            ? typeof userDept.don_vi_cha_id === 'object' && 'id' in userDept.don_vi_cha_id
              ? String(userDept.don_vi_cha_id.id)
              : String(userDept.don_vi_cha_id)
            : '';
          if (parentId !== selectedDeptId) {
            return false;
          }
        }
      }

      if (selectedType !== 'all') {
        const reqType = (req.loai_don || '').toLowerCase();
        if (reqType !== selectedType) return false;
      }

      if (selectedWorkflowStatus !== 'all') {
        const st = req.trang_thai || '';
        if (selectedWorkflowStatus === 'unprocessed' && !['pending', 'pending_dean', 'pending_bgh'].includes(st)) return false;
        if (selectedWorkflowStatus === 'processed' && !['approved', 'rejected', 'cancelled'].includes(st)) return false;
        if (selectedWorkflowStatus === 'step1' && st !== 'pending' && st !== 'pending_dean') return false;
        if (selectedWorkflowStatus === 'step2' && st !== 'pending_bgh') return false;
        if (selectedWorkflowStatus === 'approved' && st !== 'approved') return false;
        if (selectedWorkflowStatus === 'rejected' && st !== 'rejected') return false;
        if (selectedWorkflowStatus === 'cancelled' && st !== 'cancelled') return false;
      }

      if (searchKeyword.trim()) {
        const q = searchKeyword.trim().toLowerCase();
        const userName = (applicant?.ho_ten || '').toLowerCase();
        const staffCode = (applicant?.ma_can_bo || '').toLowerCase();
        const reason = (req.ly_do || '').toLowerCase();
        const deptName = (applicant?.don_vi_chinh?.ten_phong_ban || '').toLowerCase();

        const match = userName.includes(q) || staffCode.includes(q) || reason.includes(q) || deptName.includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [
    leaveRequests,
    onlyMyApproval,
    datePreset,
    selectedDeptId,
    selectedType,
    selectedWorkflowStatus,
    searchKeyword,
    departments,
    actionHook.canApproveRequest,
  ]);

  const totalPages = Math.ceil(filteredRequests.length / pageSize) || 1;
  const paginatedRequests = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRequests.slice(start, start + pageSize);
  }, [filteredRequests, currentPage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchKeyword, selectedDeptId, selectedType, selectedWorkflowStatus, onlyMyApproval, datePreset]);

  const handleExportExcel = () =>
    exportLeaveRequestsExcel({
      filteredRequests,
      resolveDeptName,
      getApproverDisplayName: actionHook.getApproverDisplayName,
      getLatestApprovalNote: actionHook.getLatestApprovalNote,
    });

  return {
    currentUserId,
    canCreateLeave,
    departments,
    leaveBalance,
    schedules,
    shifts,
    teachers,
    loading,
    showAdvancedFilters,
    setShowAdvancedFilters,
    searchKeyword,
    setSearchKeyword,
    datePreset,
    setDatePreset,
    selectedDeptId,
    setSelectedDeptId,
    selectedType,
    setSelectedType,
    selectedWorkflowStatus,
    setSelectedWorkflowStatus,
    onlyMyApproval,
    setOnlyMyApproval,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    resolveDeptName,
    loadRequests,
    loadMetadata,
    requestsError,
    metrics,
    filteredRequests,
    totalPages,
    paginatedRequests,
    handleExportExcel,
    ...formHook,
    ...actionHook,
  };
}
