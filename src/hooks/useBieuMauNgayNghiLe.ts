import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  holidayApi,
  HolidayItem,
  CreateHolidayPayload,
} from '@/services/ngayNghiLe.api';

export interface HolidayFormState {
  ten_ngay_le: string;
  ngay_bat_dau: string;
  ngay_ket_thuc: string;
  huong_luong: boolean;
  mo_ta: string;
}

const createEmptyHolidayForm = (): HolidayFormState => ({
  ten_ngay_le: '',
  ngay_bat_dau: '',
  ngay_ket_thuc: '',
  huong_luong: true,
  mo_ta: '',
});

export function useBieuMauNgayNghiLe(fetchHolidays: () => Promise<void>) {
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [activeHoliday, setActiveHoliday] = useState<HolidayItem | null>(null);

  const [formData, setFormData] = useState<HolidayFormState>(() => createEmptyHolidayForm());
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const openAddModal = () => {
    setFormData(createEmptyHolidayForm());
    setIsAddModalOpen(true);
  };

  const openEditModal = (holiday: HolidayItem) => {
    setActiveHoliday(holiday);
    setFormData({
      ten_ngay_le: holiday.ten_ngay_le,
      ngay_bat_dau: holiday.ngay_bat_dau,
      ngay_ket_thuc: holiday.ngay_ket_thuc,
      huong_luong: holiday.huong_luong,
      mo_ta: holiday.mo_ta || '',
    });
    setIsEditModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.ten_ngay_le.trim()) {
      toast.error('Vui lòng nhập tên kỳ nghỉ lễ');
      return;
    }
    if (!formData.ngay_bat_dau) {
      toast.error('Vui lòng chọn ngày bắt đầu');
      return;
    }
    if (!formData.ngay_ket_thuc) {
      toast.error('Vui lòng chọn ngày kết thúc');
      return;
    }
    if (formData.ngay_bat_dau > formData.ngay_ket_thuc) {
      toast.error('Ngày bắt đầu không được lớn hơn ngày kết thúc');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateHolidayPayload = {
        ten_ngay_le: formData.ten_ngay_le.trim(),
        ngay_bat_dau: formData.ngay_bat_dau,
        ngay_ket_thuc: formData.ngay_ket_thuc,
        huong_luong: formData.huong_luong,
        mo_ta: formData.mo_ta.trim() || undefined,
      };

      if (isEditModalOpen && activeHoliday) {
        await holidayApi.updateHoliday(activeHoliday.id, payload);
        toast.success('Cập nhật ngày nghỉ lễ thành công!');
        setIsEditModalOpen(false);
      } else {
        await holidayApi.createHoliday(payload);
        toast.success('Thêm mới ngày nghỉ lễ thành công!');
        setIsAddModalOpen(false);
      }

      await fetchHolidays();
    } catch (err: any) {
      console.error('Lỗi khi lưu ngày nghỉ lễ:', err);
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi lưu ngày nghỉ lễ.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteHoliday = async () => {
    if (!activeHoliday) return;
    setIsSubmitting(true);
    try {
      await holidayApi.deleteHoliday(activeHoliday.id);
      toast.success('Đã xóa ngày nghỉ lễ thành công!');
      setIsDeleteModalOpen(false);
      setActiveHoliday(null);
      await fetchHolidays();
    } catch (err: any) {
      console.error('Lỗi khi xóa ngày nghỉ lễ:', err);
      toast.error(err.response?.data?.message || 'Không thể xóa ngày nghỉ lễ này.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    isAddModalOpen,
    setIsAddModalOpen,
    isEditModalOpen,
    setIsEditModalOpen,
    isViewModalOpen,
    setIsViewModalOpen,
    isDeleteModalOpen,
    setIsDeleteModalOpen,
    activeHoliday,
    setActiveHoliday,
    formData,
    setFormData,
    isSubmitting,
    openAddModal,
    openEditModal,
    handleFormSubmit,
    handleDeleteHoliday,
  };
}
