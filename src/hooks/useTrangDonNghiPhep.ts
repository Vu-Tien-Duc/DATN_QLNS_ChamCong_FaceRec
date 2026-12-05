import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import {
  leaveRequestApi,
  LeaveRequestData,
  LeaveBalanceData,
  CreateLeavePayload,
} from '@/services/donNghiPhep.api';
import { departmentApi } from '@/services/phongBan.api';
import { scheduleApi } from '@/services/lichTrinh.api';
import { shiftApi } from '@/services/caLamViec.api';
import { holidayApi, HolidayItem } from '@/services/ngayNghiLe.api';
import { apiClient, extractArray } from '@/services/ketNoiApi';
import type { DepartmentItem, ShiftItem } from '@/types/index';
import { isAdmin as checkIsAdmin, hasRole, canApproveLeaveRequest } from '@/utils/phanQuyen';
import { useSocketEvent } from '@/services/ketNoiSocket';
import type { ApprovalModalSubmitPayload } from '@/pages/donNghiPhep/components/ModalPheDuyetDon';
import {
  CreateLeaveFormState,
  toLocalIsoDate,
  calculateWorkingDays,
} from '@/pages/donNghiPhep/components/donNghiPhep.helpers';
import { exportLeaveRequestsExcel } from '@/pages/donNghiPhep/components/xuatDonNghiPhepExcel';

export function useTrangDonNghiPhep() {
  const { user } = useAuthStore();
  const currentUserId = user?.id;

  // Quyền Admin IT, quyền nộp đơn (theo permissions.js: trừ admin và bgh, mọi nhân sự đều có thể gửi đơn/giải trình) & thẩm quyền xét duyệt
  const isAdmin = useMemo(() => checkIsAdmin(user), [user]);
  const canCreateLeave = useMemo(
    () => !hasRole(user, ['admin', 'bgh']),
    [user]
  );

  // Data States
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestData[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalanceData | null>(null);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [teachers, setTeachers] = useState<Array<{ id: string; ho_ten: string; ma_can_bo?: string }>>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const requestsLoadingRef = useRef(false);
  const metadataLoadingRef = useRef(false);

  // Filter States
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'week' | 'month' | 'semester' | 'custom'>('month');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedWorkflowStatus, setSelectedWorkflowStatus] = useState<string>('all');
  const [onlyMyApproval, setOnlyMyApproval] = useState<boolean>(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState<boolean>(false);
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequestData | null>(null);
  const [approvalAction, setApprovalAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [actionSubmitting, setActionSubmitting] = useState<boolean>(false);
  const createReasonRef = useRef<HTMLTextAreaElement>(null);

  // Helper kiểm tra URL minh chứng hợp lệ (loại bỏ chuỗi undefined, null từ đơn cũ)
  const isValidAttachmentUrl = useCallback((url?: string | null): boolean => {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
    if (trimmed.endsWith('/undefined') || trimmed.endsWith('/null') || trimmed.includes('/uploads/undefined') || trimmed.includes('/api/uploads/undefined')) return false;
    return true;
  }, []);

  // Helper hàm chuẩn hóa URL minh chứng đính kèm (tải qua apiClient có Authorization header)
  const getAttachmentFullUrl = useCallback((url?: string | null): string => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    if (url.startsWith('/api/tai-tep/tep/')) return url;
    const clean = url.split('/').pop()?.replace(/^\/+/, '') || '';
    return clean ? `/api/tai-tep/tep/${clean}` : '';
  }, []);

  const isImageAttachment = useCallback((url?: string | null): boolean => {
    if (!url) return false;
    const clean = url.split('?')[0].toLowerCase();
    return clean.endsWith('.png') || clean.endsWith('.jpg') || clean.endsWith('.jpeg') || clean.endsWith('.webp') || clean.endsWith('.gif');
  }, []);

  const getAttachmentFileName = useCallback((url?: string | null): string => {
    if (!url) return 'minh-chung.png';
    return url.split('?')[0].split('/').pop() || 'minh-chung.png';
  }, []);

  const handleOpenAttachment = useCallback(async (url?: string | null, download = false) => {
    const fullUrl = getAttachmentFullUrl(url);
    if (!fullUrl) return;
    const protectedMatch = fullUrl.match(/\/api\/tai-tep\/tep\/[^?#]+(?:\?[^#]*)?/i);
    if (!protectedMatch) {
      window.open(fullUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const endpoint = protectedMatch[0].replace(/^\/api/i, '');
    try {
      const res = await apiClient.get(endpoint, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data as Blob);
      if (download) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = getAttachmentFileName(url);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      toast.error('Không thể tải tệp minh chứng');
    }
  }, [getAttachmentFullUrl, getAttachmentFileName]);

  const canApproveRequest = useCallback(
    (req: LeaveRequestData): boolean => canApproveLeaveRequest(user, req),
    [user]
  );

  const canCancelRequest = useCallback(
    (req: LeaveRequestData): boolean => {
      const applicant = req.nguoi_dung;
      const applicantId = applicant?.id || req.nguoi_dung_id;
      const isOwner = Boolean(currentUserId && applicantId && String(applicantId).toLowerCase() === String(currentUserId).toLowerCase());
      if (!isOwner) return false;
      const st = req.trang_thai || '';
      if (['pending', 'pending_dean', 'pending_bgh'].includes(st)) return true;
      if (st === 'approved' && req.ngay_bat_dau) {
        return String(req.ngay_bat_dau).slice(0, 10) > toLocalIsoDate(new Date());
      }
      return false;
    },
    [currentUserId]
  );

  const getLatestApprovalNote = useCallback((req: LeaveRequestData): string => {
    const history = req.lich_su_duyet || [];
    for (let i = history.length - 1; i >= 0; i--) {
      const item = history[i];
      if (item?.hanh_dong === 'approved' && item.y_kien) {
        return String(item.y_kien);
      }
    }
    return '';
  }, []);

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

  // Helper hàm ánh xạ tên đơn vị / Khoa / Phòng ban an toàn
  const resolveDeptName = useCallback((deptRef: any): string => {
    if (!deptRef) return 'Chưa xác định đơn vị';
    if (typeof deptRef === 'object' && deptRef !== null) {
      return deptRef.ten_phong_ban || 'Chưa xác định đơn vị';
    }
    const idStr = String(deptRef).trim();
    const matched = departments.find((d) => d.id === idStr);
    if (matched) return matched.ten_phong_ban;
    return 'Khoa / Đơn vị';
  }, [departments]);

  // Form State for Creating Leave Request
  const [createFormData, setCreateFormData] = useState<CreateLeaveFormState>({
    loai_don: 'nghi_phep',
    ngay_bat_dau: new Date().toISOString().split('T')[0],
    ngay_ket_thuc: new Date().toISOString().split('T')[0],
    nua_ngay: false,
    so_tiet_nghi: '',
    lich_trinh_id: '',
    ca_thay_the_id: '',
    giang_vien_day_thay_id: '',
    ngay_day_bu: '',
    file: null,
  });
  const [createSubmitting, setCreateSubmitting] = useState<boolean>(false);

  // Calculated Days for form
  const calculatedFormDays = useMemo(() => {
    return calculateWorkingDays(
      createFormData.ngay_bat_dau,
      createFormData.ngay_ket_thuc,
      createFormData.nua_ngay,
      holidayDateSet
    );
  }, [createFormData.ngay_bat_dau, createFormData.ngay_ket_thuc, createFormData.nua_ngay, holidayDateSet]);

  // =============================================================================
  // DATA FETCHING
  // =============================================================================

  const loadRequests = useCallback(async () => {
    if (requestsLoadingRef.current) return;
    requestsLoadingRef.current = true;
    setLoading(true);
    try {
      const res = await leaveRequestApi.getLeaveRequests();
      const list = extractArray<LeaveRequestData>(res);
      setLeaveRequests(list);
      setRequestsError(null);
    } catch (err: any) {
      console.error('Error loading leave requests:', err);
      setRequestsError('Không thể tải danh sách đơn xin nghỉ phép. Dữ liệu đã tải trước đó được giữ nguyên; hãy thử làm mới.');
      toast.error('Không thể tải danh sách đơn xin nghỉ phép', { id: 'leave-requests-load-error' });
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
        scheduleApi.getSchedules({ gioi_han: 100 }),
        shiftApi.getShifts(),
        canCreateLeave ? leaveRequestApi.getSubstituteLecturers() : Promise.resolve([]),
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
  }, [canCreateLeave]);

  useEffect(() => {
    loadRequests();
    loadMetadata();
  }, [loadRequests, loadMetadata]);

  useSocketEvent('leave:status-changed', () => {
    loadRequests();
    loadMetadata();
  });

  // =============================================================================
  // KPI METRICS CALCULATION
  // =============================================================================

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

  // =============================================================================
  // FILTERING LOGIC
  // =============================================================================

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

      // 1. Chỉ xem đơn cần tôi duyệt
      if (onlyMyApproval && !canApproveRequest(req)) {
        return false;
      }

      // 1b. Lọc khoảng thời gian
      if (presetStart && presetEnd) {
        const reqStart = String(req.ngay_bat_dau || req.tao_luc || '').slice(0, 10);
        const reqEnd = String(req.ngay_ket_thuc || reqStart || '').slice(0, 10);
        if (reqStart && reqEnd && (reqEnd < presetStart || reqStart > presetEnd)) {
          return false;
        }
      }

      // 2. Lọc Khoa / Phòng Ban (Hỗ trợ phân cấp Khoa & Bộ môn con)
      if (selectedDeptId && selectedDeptId !== 'all') {
        const userDeptId = String(applicant?.don_vi_chinh_id || applicant?.don_vi_chinh?.id || '');
        if (userDeptId !== selectedDeptId) {
          const userDept = departments.find((d) => String(d.id) === userDeptId);
          const parentId = userDept?.don_vi_cha_id
            ? (typeof userDept.don_vi_cha_id === 'object' && 'id' in userDept.don_vi_cha_id
                ? String(userDept.don_vi_cha_id.id)
                : String(userDept.don_vi_cha_id))
            : '';
          if (parentId !== selectedDeptId) {
            return false;
          }
        }
      }

      // 3. Lọc Hình thức nghỉ phép
      if (selectedType !== 'all') {
        const reqType = (req.loai_don || '').toLowerCase();
        if (reqType !== selectedType) return false;
      }

      // 4. Lọc Trạng thái luồng duyệt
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

      // 5. Keyword search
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
  }, [leaveRequests, onlyMyApproval, datePreset, selectedDeptId, selectedType, selectedWorkflowStatus, searchKeyword, departments, canApproveRequest]);

  // Phân trang
  const totalPages = Math.ceil(filteredRequests.length / pageSize) || 1;
  const paginatedRequests = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRequests.slice(start, start + pageSize);
  }, [filteredRequests, currentPage, pageSize]);

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchKeyword, selectedDeptId, selectedType, selectedWorkflowStatus, onlyMyApproval, datePreset]);

  // =============================================================================
  // MODAL & ACTION HANDLERS
  // =============================================================================

  const openCreateModal = () => {
    if (isAdmin) {
      toast.error('Quản trị viên (Admin) chỉ có thẩm quyền quản trị và xét duyệt đơn, không nộp đơn xin nghỉ phép cá nhân.');
      return;
    }
    setCreateFormData({
      loai_don: 'nghi_phep',
      ngay_bat_dau: new Date().toISOString().split('T')[0],
      ngay_ket_thuc: new Date().toISOString().split('T')[0],
      nua_ngay: false,
      so_tiet_nghi: '',
      lich_trinh_id: schedules[0]?.id || '',
      ca_thay_the_id: '',
      giang_vien_day_thay_id: '',
      ngay_day_bu: '',
      file: null,
    });
    if (createReasonRef.current) {
      createReasonRef.current.value = '';
    }
    setIsCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const reasonText = (createReasonRef.current?.value || '').trim();
    if (!reasonText || reasonText.length < 5) {
      toast.error('Lý do xin nghỉ phép phải có ít nhất 5 ký tự');
      return;
    }

    if (new Date(createFormData.ngay_ket_thuc) < new Date(createFormData.ngay_bat_dau)) {
      toast.error('Ngày kết thúc không thể trước ngày bắt đầu');
      return;
    }

    if (
      createFormData.loai_don === 'day_bu' &&
      (!createFormData.lich_trinh_id || !createFormData.ngay_day_bu)
    ) {
      toast.error('Đơn dạy bù bắt buộc phải chọn lịch học và ngày dạy bù');
      return;
    }

    if (createFormData.loai_don === 'doi_ca' && !createFormData.lich_trinh_id) {
      toast.error('Đơn đổi ca bắt buộc phải chọn buổi giảng dạy liên quan');
      return;
    }

    if (
      createFormData.loai_don === 'doi_ca' &&
      !createFormData.ca_thay_the_id &&
      !createFormData.giang_vien_day_thay_id
    ) {
      toast.error('Đơn đổi ca cần chọn ít nhất ca thay thế hoặc giảng viên dạy thay');
      return;
    }

    setCreateSubmitting(true);
    try {
      const parsedPeriods = Number(createFormData.so_tiet_nghi);
      const payload: CreateLeavePayload = {
        loai_don: createFormData.loai_don,
        ly_do: reasonText,
        ngay_bat_dau: createFormData.ngay_bat_dau,
        ngay_ket_thuc: createFormData.ngay_ket_thuc,
        nua_ngay: createFormData.nua_ngay,
        so_tiet_nghi: parsedPeriods > 0 ? parsedPeriods : undefined,
        lich_trinh_id:
          createFormData.loai_don === 'day_bu' || createFormData.loai_don === 'doi_ca'
            ? createFormData.lich_trinh_id || undefined
            : undefined,
        ca_thay_the_id:
          createFormData.loai_don === 'doi_ca' && createFormData.ca_thay_the_id
            ? createFormData.ca_thay_the_id
            : undefined,
        giang_vien_day_thay_id:
          createFormData.loai_don === 'doi_ca' && createFormData.giang_vien_day_thay_id
            ? createFormData.giang_vien_day_thay_id
            : undefined,
        ngay_day_bu:
          createFormData.loai_don === 'day_bu' ||
          (createFormData.loai_don === 'doi_ca' && createFormData.ngay_day_bu)
            ? createFormData.ngay_day_bu
            : undefined,
        file: createFormData.file || undefined,
      };

      await leaveRequestApi.createLeaveRequest(payload);
      toast.success('Gửi đơn xin nghỉ phép thành công. Đơn đã được chuyển đến cấp xét duyệt.');
      setIsCreateModalOpen(false);
      loadRequests();
      loadMetadata();
      window.dispatchEvent(new Event('leave-requests:changed'));
    } catch (err: any) {
      console.error('Error creating leave request:', err);
      toast.error(err.response?.data?.message || 'Không thể gửi đơn xin nghỉ phép');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const [selectedApplicantBalance, setSelectedApplicantBalance] = useState<LeaveBalanceData | null>(null);
  const [loadingApplicantBalance, setLoadingApplicantBalance] = useState<boolean>(false);

  const getApproverDisplayName = useCallback((item: LeaveRequestData): string => {
    if (item.nguoi_duyet && typeof item.nguoi_duyet === 'object') {
      return item.nguoi_duyet.ho_ten || 'Lãnh đạo';
    }
    const history = item.lich_su_duyet || [];
    if (history.length > 0) {
      const last = history[history.length - 1];
      if (last.nguoi_duyet && typeof last.nguoi_duyet === 'object') {
        return last.nguoi_duyet.ho_ten || 'Lãnh đạo';
      }
    }
    return 'Lãnh đạo';
  }, []);

  const getStep1ApproverName = useCallback((item: LeaveRequestData): string => {
    const history = item.lich_su_duyet || [];
    if (history.length > 0) {
      const first = history[0];
      if (first.nguoi_duyet && typeof first.nguoi_duyet === 'object') {
        return first.nguoi_duyet.ho_ten || 'Trưởng khoa';
      }
    }
    return 'Trưởng khoa';
  }, []);

  const openDetailModal = async (req: LeaveRequestData) => {
    setSelectedRequest(req);
    setIsDetailModalOpen(true);
    setSelectedApplicantBalance(null);

    const applicantId = req.nguoi_dung?.id || req.nguoi_dung_id;
    if (applicantId) {
      setLoadingApplicantBalance(true);
      try {
        const bal = await leaveRequestApi.getLeaveBalance(applicantId);
        setSelectedApplicantBalance(bal);
      } catch (_) {
        setSelectedApplicantBalance(null);
      } finally {
        setLoadingApplicantBalance(false);
      }
    }
  };

  const openApprovalModal = (req: LeaveRequestData, action: 'APPROVE' | 'REJECT') => {
    setSelectedRequest(req);
    setApprovalAction(action);
    setIsApprovalModalOpen(true);
  };

  const getExpectedVersion = useCallback((req?: LeaveRequestData | null): number | undefined => {
    if (typeof req?.phien_ban === 'number' && Number.isFinite(req.phien_ban)) {
      return req.phien_ban;
    }
    const updated = req?.cap_nhat_luc;
    if (!updated) return undefined;
    const ts = new Date(updated).getTime();
    return Number.isFinite(ts) ? ts : undefined;
  }, []);

  const handleCloseApprovalModal = useCallback(() => {
    setIsApprovalModalOpen(false);
  }, []);

  const handleApprovalSubmit = useCallback(async (payload: ApprovalModalSubmitPayload) => {
    if (!selectedRequest) return;

    const trimmedReason = payload.rejectionReason.trim();
    if (approvalAction === 'REJECT' && (!trimmedReason || trimmedReason.length < 5)) {
      toast.error('Vui lòng nêu rõ lý do từ chối đơn (tối thiểu 5 ký tự)');
      return;
    }

    setActionSubmitting(true);
    try {
      const expectedVersion = getExpectedVersion(selectedRequest);
      const targetId = selectedRequest.id;
      if (!targetId) {
        toast.error('Không xác định được mã đơn cần xử lý.');
        return;
      }
      if (approvalAction === 'APPROVE') {
        const isGiaiTrinhThieuCheckOut = selectedRequest.loai_don === 'giai_trinh_thieu_check_out';
        const requiresConfirmedPeriods =
          isGiaiTrinhThieuCheckOut &&
          Boolean(selectedRequest.lich_trinh_id || selectedRequest.lich_trinh || selectedRequest.nhat_ky?.lich_trinh_id);
        const parsedConfirmedPeriods = payload.soTietXacNhan !== '' ? Number(payload.soTietXacNhan) : undefined;
        if (
          requiresConfirmedPeriods &&
          (parsedConfirmedPeriods === undefined ||
            !Number.isInteger(parsedConfirmedPeriods) ||
            parsedConfirmedPeriods < 1 ||
            parsedConfirmedPeriods > 15)
        ) {
          toast.error('Vui lòng nhập số tiết xác nhận hợp lệ (từ 1 đến 15 tiết).');
          setActionSubmitting(false);
          return;
        }
        const res = await leaveRequestApi.approveLeaveRequest(
          targetId,
          payload.approvalNote.trim(),
          expectedVersion,
          parsedConfirmedPeriods
        );
        const updatedDoc = (res as any)?.data || res;
        if (updatedDoc?.id) {
          setLeaveRequests((prev) => prev.map((r) => (String(r.id) === String(updatedDoc.id) ? { ...r, ...updatedDoc } : r)));
        }
        toast.success('Phê duyệt đơn xin nghỉ phép thành công');
      } else {
        const res = await leaveRequestApi.rejectLeaveRequest(targetId, trimmedReason, expectedVersion);
        const updatedDoc = (res as any)?.data || res;
        if (updatedDoc?.id) {
          setLeaveRequests((prev) => prev.map((r) => (String(r.id) === String(updatedDoc.id) ? { ...r, ...updatedDoc } : r)));
        }
        toast.success('Đã từ chối đơn xin nghỉ phép');
      }

      setIsApprovalModalOpen(false);
      setIsDetailModalOpen(false);
      loadRequests();
      loadMetadata();
      window.dispatchEvent(new Event('leave-requests:changed'));
    } catch (err: any) {
      console.error('Error updating approval status:', err);
      toast.error(err.response?.data?.message || 'Thao tác xét duyệt thất bại');
    } finally {
      setActionSubmitting(false);
    }
  }, [selectedRequest, approvalAction, getExpectedVersion, loadRequests, loadMetadata]);

  // Xử lý Hủy đơn trực tuyến (Chủ đơn hoặc Admin)
  const handleCancelRequest = async (requestId: string, expectedVersion?: number) => {
    if (!window.confirm('Bạn có chắc chắn muốn hủy đơn này không? Đơn sau khi hủy sẽ không thể hoàn tác.')) {
      return;
    }
    setActionSubmitting(true);
    try {
      await leaveRequestApi.cancelLeaveRequest(requestId, expectedVersion);
      toast.success('Hủy đơn xin nghỉ phép thành công');
      setIsDetailModalOpen(false);
      loadRequests();
      loadMetadata();
      window.dispatchEvent(new Event('leave-requests:changed'));
    } catch (err: any) {
      console.error('Error cancelling leave request:', err);
      toast.error(err.response?.data?.message || 'Hủy đơn thất bại');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Xuất file Excel chuẩn .xlsx
  const handleExportExcel = () =>
    exportLeaveRequestsExcel({
      filteredRequests,
      resolveDeptName,
      getApproverDisplayName,
      getLatestApprovalNote,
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
    isCreateModalOpen,
    setIsCreateModalOpen,
    isDetailModalOpen,
    setIsDetailModalOpen,
    isApprovalModalOpen,
    selectedRequest,
    approvalAction,
    actionSubmitting,
    createReasonRef,
    isValidAttachmentUrl,
    getAttachmentFullUrl,
    isImageAttachment,
    getAttachmentFileName,
    handleOpenAttachment,
    canApproveRequest,
    canCancelRequest,
    getLatestApprovalNote,
    resolveDeptName,
    createFormData,
    setCreateFormData,
    createSubmitting,
    calculatedFormDays,
    loadRequests,
    loadMetadata,
    requestsError,
    metrics,
    filteredRequests,
    totalPages,
    paginatedRequests,
    openCreateModal,
    handleCreateSubmit,
    selectedApplicantBalance,
    loadingApplicantBalance,
    getApproverDisplayName,
    getStep1ApproverName,
    openDetailModal,
    openApprovalModal,
    getExpectedVersion,
    handleCloseApprovalModal,
    handleApprovalSubmit,
    handleCancelRequest,
    handleExportExcel,
  };
}
