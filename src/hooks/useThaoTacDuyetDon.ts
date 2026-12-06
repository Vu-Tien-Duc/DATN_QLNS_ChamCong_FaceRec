import React, { useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  leaveRequestApi,
  LeaveRequestData,
  LeaveBalanceData,
} from '@/services/donNghiPhep.api';
import { apiClient } from '@/services/ketNoiApi';
import { canApproveLeaveRequest } from '@/utils/phanQuyen';
import type { ApprovalModalSubmitPayload } from '@/pages/donNghiPhep/components/ModalPheDuyetDon';
import { toLocalIsoDate } from '@/pages/donNghiPhep/components/donNghiPhep.helpers';

type ApproverActor = Parameters<typeof canApproveLeaveRequest>[0];

interface UseThaoTacDuyetDonParams {
  user: ApproverActor;
  setLeaveRequests: React.Dispatch<React.SetStateAction<LeaveRequestData[]>>;
  onMutatedSuccess: () => void;
}

// Hook quản lý thao tác duyệt / từ chối / hủy đơn, xem chi tiết, số dư người nộp và xem tệp minh chứng an toàn
export function useThaoTacDuyetDon({
  user,
  setLeaveRequests,
  onMutatedSuccess,
}: UseThaoTacDuyetDonParams) {
  const currentUserId = user?.id;

  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState<boolean>(false);
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequestData | null>(null);
  const [approvalAction, setApprovalAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [actionSubmitting, setActionSubmitting] = useState<boolean>(false);
  const [selectedApplicantBalance, setSelectedApplicantBalance] = useState<LeaveBalanceData | null>(null);
  const [loadingApplicantBalance, setLoadingApplicantBalance] = useState<boolean>(false);

  const isValidAttachmentUrl = useCallback((url?: string | null): boolean => {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
    if (
      trimmed.endsWith('/undefined') ||
      trimmed.endsWith('/null') ||
      trimmed.includes('/uploads/undefined') ||
      trimmed.includes('/api/uploads/undefined')
    ) {
      return false;
    }
    return true;
  }, []);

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
    return (
      clean.endsWith('.png') ||
      clean.endsWith('.jpg') ||
      clean.endsWith('.jpeg') ||
      clean.endsWith('.webp') ||
      clean.endsWith('.gif')
    );
  }, []);

  const getAttachmentFileName = useCallback((url?: string | null): string => {
    if (!url) return 'minh-chung.png';
    return url.split('?')[0].split('/').pop() || 'minh-chung.png';
  }, []);

  const handleOpenAttachment = useCallback(
    async (url?: string | null, download = false) => {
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
    },
    [getAttachmentFullUrl, getAttachmentFileName]
  );

  const canApproveRequest = useCallback(
    (req: LeaveRequestData): boolean => canApproveLeaveRequest(user, req),
    [user]
  );

  const canCancelRequest = useCallback(
    (req: LeaveRequestData): boolean => {
      const applicant = req.nguoi_dung;
      const applicantId = applicant?.id || req.nguoi_dung_id;
      const isOwner = Boolean(
        currentUserId && applicantId && String(applicantId).toLowerCase() === String(currentUserId).toLowerCase()
      );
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

  const openDetailModal = useCallback(async (req: LeaveRequestData) => {
    setSelectedRequest(req);
    setIsDetailModalOpen(true);
    setSelectedApplicantBalance(null);

    const applicantId = req.nguoi_dung?.id || req.nguoi_dung_id;
    if (applicantId) {
      setLoadingApplicantBalance(true);
      try {
        const bal = await leaveRequestApi.getLeaveBalance(applicantId);
        setSelectedApplicantBalance(bal);
      } catch {
        setSelectedApplicantBalance(null);
      } finally {
        setLoadingApplicantBalance(false);
      }
    }
  }, []);

  const openApprovalModal = useCallback((req: LeaveRequestData, action: 'APPROVE' | 'REJECT') => {
    setSelectedRequest(req);
    setApprovalAction(action);
    setIsApprovalModalOpen(true);
  }, []);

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

  const handleApprovalSubmit = useCallback(
    async (payload: ApprovalModalSubmitPayload) => {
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
            setLeaveRequests((prev) =>
              prev.map((r) => (String(r.id) === String(updatedDoc.id) ? { ...r, ...updatedDoc } : r))
            );
          }
          toast.success('Phê duyệt đơn xin nghỉ phép thành công');
        } else {
          const res = await leaveRequestApi.rejectLeaveRequest(targetId, trimmedReason, expectedVersion);
          const updatedDoc = (res as any)?.data || res;
          if (updatedDoc?.id) {
            setLeaveRequests((prev) =>
              prev.map((r) => (String(r.id) === String(updatedDoc.id) ? { ...r, ...updatedDoc } : r))
            );
          }
          toast.success('Đã từ chối đơn xin nghỉ phép');
        }

        setIsApprovalModalOpen(false);
        setIsDetailModalOpen(false);
        onMutatedSuccess();
        window.dispatchEvent(new Event('leave-requests:changed'));
      } catch (err: any) {
        console.error('Error updating approval status:', err);
        toast.error(err.response?.data?.message || 'Thao tác xét duyệt thất bại');
      } finally {
        setActionSubmitting(false);
      }
    },
    [selectedRequest, approvalAction, getExpectedVersion, setLeaveRequests, onMutatedSuccess]
  );

  const handleCancelRequest = useCallback(
    async (requestId: string, expectedVersion?: number) => {
      if (!window.confirm('Bạn có chắc chắn muốn hủy đơn này không? Đơn sau khi hủy sẽ không thể hoàn tác.')) {
        return;
      }
      setActionSubmitting(true);
      try {
        await leaveRequestApi.cancelLeaveRequest(requestId, expectedVersion);
        toast.success('Hủy đơn xin nghỉ phép thành công');
        setIsDetailModalOpen(false);
        onMutatedSuccess();
        window.dispatchEvent(new Event('leave-requests:changed'));
      } catch (err: any) {
        console.error('Error cancelling leave request:', err);
        toast.error(err.response?.data?.message || 'Hủy đơn thất bại');
      } finally {
        setActionSubmitting(false);
      }
    },
    [onMutatedSuccess]
  );

  return {
    isDetailModalOpen,
    setIsDetailModalOpen,
    isApprovalModalOpen,
    selectedRequest,
    approvalAction,
    actionSubmitting,
    isValidAttachmentUrl,
    getAttachmentFullUrl,
    isImageAttachment,
    getAttachmentFileName,
    handleOpenAttachment,
    canApproveRequest,
    canCancelRequest,
    getLatestApprovalNote,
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
  };
}
