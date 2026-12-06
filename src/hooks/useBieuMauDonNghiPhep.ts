import React, { useState, useMemo, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { leaveRequestApi, CreateLeavePayload } from '@/services/donNghiPhep.api';
import {
  CreateLeaveFormState,
  calculateWorkingDays,
} from '@/pages/donNghiPhep/components/donNghiPhep.helpers';

interface UseBieuMauDonNghiPhepParams {
  isAdmin: boolean;
  schedules: Array<{ id?: string }>;
  holidayDateSet: Set<string>;
  onCreatedSuccess: () => void;
}

const createInitialFormState = (defaultScheduleId = ''): CreateLeaveFormState => {
  const todayIso = new Date().toISOString().split('T')[0];
  return {
    loai_don: 'nghi_phep',
    ngay_bat_dau: todayIso,
    ngay_ket_thuc: todayIso,
    nua_ngay: false,
    so_tiet_nghi: '',
    lich_trinh_id: defaultScheduleId,
    ca_thay_the_id: '',
    giang_vien_day_thay_id: '',
    ngay_day_bu: '',
    file: null,
  };
};

// Hook quản lý biểu mẫu tạo đơn nghỉ phép / dạy bù / đổi ca (validation, tính ngày làm việc, gửi đơn)
export function useBieuMauDonNghiPhep({
  isAdmin,
  schedules,
  holidayDateSet,
  onCreatedSuccess,
}: UseBieuMauDonNghiPhepParams) {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [createFormData, setCreateFormData] = useState<CreateLeaveFormState>(() => createInitialFormState());
  const [createSubmitting, setCreateSubmitting] = useState<boolean>(false);
  const createReasonRef = useRef<HTMLTextAreaElement>(null);

  const calculatedFormDays = useMemo(() => {
    return calculateWorkingDays(
      createFormData.ngay_bat_dau,
      createFormData.ngay_ket_thuc,
      createFormData.nua_ngay,
      holidayDateSet
    );
  }, [createFormData.ngay_bat_dau, createFormData.ngay_ket_thuc, createFormData.nua_ngay, holidayDateSet]);

  const openCreateModal = useCallback(() => {
    if (isAdmin) {
      toast.error(
        'Quản trị viên (Admin) chỉ có thẩm quyền quản trị và xét duyệt đơn, không nộp đơn xin nghỉ phép cá nhân.'
      );
      return;
    }
    setCreateFormData(createInitialFormState(schedules[0]?.id || ''));
    if (createReasonRef.current) {
      createReasonRef.current.value = '';
    }
    setIsCreateModalOpen(true);
  }, [isAdmin, schedules]);

  const handleCreateSubmit = useCallback(
    async (e: React.FormEvent) => {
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
        onCreatedSuccess();
        window.dispatchEvent(new Event('leave-requests:changed'));
      } catch (err: any) {
        console.error('Error creating leave request:', err);
        toast.error(err.response?.data?.message || 'Không thể gửi đơn xin nghỉ phép');
      } finally {
        setCreateSubmitting(false);
      }
    },
    [createFormData, onCreatedSuccess]
  );

  return {
    isCreateModalOpen,
    setIsCreateModalOpen,
    createReasonRef,
    createFormData,
    setCreateFormData,
    createSubmitting,
    calculatedFormDays,
    openCreateModal,
    handleCreateSubmit,
  };
}
