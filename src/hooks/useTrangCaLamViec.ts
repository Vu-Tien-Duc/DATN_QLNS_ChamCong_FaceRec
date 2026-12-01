import React, { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/useXacThucStore';
import { shiftApi, ShiftItem, CreateShiftPayload } from '../services/caLamViec.api';
import { hasRole } from '../utils/phanQuyen';
import {
  getShiftPeriodType,
  exportShiftsToExcel,
} from '../pages/chamCong/components/caLamViec/caLamViec.helpers';

export interface ShiftFormState {
  ten_ca: string;
  gio_bat_dau: string;
  gio_ket_thuc: string;
  nguong_di_muon_phut: number;
  kich_hoat: boolean;
}

export function useTrangCaLamViec() {
  const { user } = useAuthStore();

  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [editingShift, setEditingShift] = useState<ShiftItem | null>(null);
  const [viewingShift, setViewingShift] = useState<ShiftItem | null>(null);
  const [deletingShift, setDeletingShift] = useState<ShiftItem | null>(null);

  const [formData, setFormData] = useState<ShiftFormState>({
    ten_ca: '',
    gio_bat_dau: '07:00',
    gio_ket_thuc: '11:30',
    nguong_di_muon_phut: 15,
    kich_hoat: true,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const canManage = useMemo(() => {
    return hasRole(user, ['admin', 'bgh', 'dao_tao']);
  }, [user]);

  const fetchShifts = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await shiftApi.getShifts();
      setShifts(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách ca làm việc:', err);
      toast.error(err.response?.data?.message || 'Không thể tải danh sách ca làm việc.');
      setShifts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (searchKeyword.trim()) {
        const kw = searchKeyword.toLowerCase();
        const matchName = s.ten_ca.toLowerCase().includes(kw);
        const matchTime = `${s.gio_bat_dau} ${s.gio_ket_thuc}`.includes(kw);
        const matchId = (s.id || '').toLowerCase().includes(kw);
        if (!matchName && !matchTime && !matchId) return false;
      }

      if (selectedPeriod !== '') {
        const period = getShiftPeriodType(s.gio_bat_dau);
        if (period.key !== selectedPeriod) return false;
      }

      if (selectedStatus !== '') {
        const isActiveBool = selectedStatus === 'active';
        if (s.kich_hoat !== isActiveBool) return false;
      }

      return true;
    });
  }, [shifts, searchKeyword, selectedPeriod, selectedStatus]);

  const totalPages = Math.ceil(filteredShifts.length / pageSize) || 1;
  const paginatedShifts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredShifts.slice(start, start + pageSize);
  }, [filteredShifts, currentPage, pageSize]);

  const kpis = useMemo(() => {
    const totalShifts = shifts.length;
    const activeShifts = shifts.filter((s) => s.kich_hoat).length;

    let totalGrace = 0;
    shifts.forEach((s) => {
      totalGrace += s.nguong_di_muon_phut ?? 15;
    });
    const avgGracePeriod = totalShifts > 0 ? Math.round(totalGrace / totalShifts) : 15;

    let earliestTime = '07:00';
    let latestTime = '21:00';
    if (shifts.length > 0) {
      const sortedStart = [...shifts].sort((a, b) => a.gio_bat_dau.localeCompare(b.gio_bat_dau));
      const sortedEnd = [...shifts].sort((a, b) => b.gio_ket_thuc.localeCompare(a.gio_ket_thuc));
      earliestTime = sortedStart[0]?.gio_bat_dau || '07:00';
      latestTime = sortedEnd[0]?.gio_ket_thuc || '21:00';
    }

    return {
      totalShifts,
      activeShifts,
      avgGracePeriod,
      earliestTime,
      latestTime,
    };
  }, [shifts]);

  const handleResetFilters = () => {
    setSearchKeyword('');
    setSelectedPeriod('');
    setSelectedStatus('');
    setCurrentPage(1);
    toast.success('Đã làm mới bộ lọc');
  };

  const handleExportExcel = () => {
    exportShiftsToExcel(filteredShifts);
  };

  const openCreateModal = () => {
    setFormData({
      ten_ca: '',
      gio_bat_dau: '07:00',
      gio_ket_thuc: '11:30',
      nguong_di_muon_phut: 15,
      kich_hoat: true,
    });
    setIsCreateModalOpen(true);
  };

  const openEditModal = (shift: ShiftItem) => {
    setEditingShift(shift);
    setFormData({
      ten_ca: shift.ten_ca,
      gio_bat_dau: shift.gio_bat_dau,
      gio_ket_thuc: shift.gio_ket_thuc,
      nguong_di_muon_phut: shift.nguong_di_muon_phut ?? 15,
      kich_hoat: shift.kich_hoat ?? true,
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.ten_ca.trim()) {
      toast.error('Vui lòng nhập tên ca làm việc');
      return;
    }
    if (!formData.gio_bat_dau || !formData.gio_ket_thuc) {
      toast.error('Vui lòng chọn đầy đủ giờ vào và giờ ra');
      return;
    }
    if (formData.gio_bat_dau === formData.gio_ket_thuc) {
      toast.error('Giờ vào và giờ ra không được trùng nhau');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateShiftPayload = {
        ten_ca: formData.ten_ca.trim(),
        gio_bat_dau: formData.gio_bat_dau,
        gio_ket_thuc: formData.gio_ket_thuc,
        nguong_di_muon_phut: Number.isFinite(Number(formData.nguong_di_muon_phut))
          ? Math.max(0, Number(formData.nguong_di_muon_phut))
          : 15,
        kich_hoat: formData.kich_hoat,
      };

      if (editingShift) {
        await shiftApi.updateShift(editingShift.id, payload);
        toast.success('Cập nhật ca làm việc thành công!');
        setEditingShift(null);
      } else {
        await shiftApi.createShift(payload);
        toast.success('Thêm mới ca làm việc thành công!');
        setIsCreateModalOpen(false);
      }

      await fetchShifts();
    } catch (err: any) {
      console.error('Lỗi lưu ca làm việc:', err);
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi lưu ca làm việc.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteShift = async () => {
    if (!deletingShift) return;

    setIsSubmitting(true);
    try {
      await shiftApi.deleteShift(deletingShift.id);
      toast.success('Đã xóa ca làm việc thành công!');
      setDeletingShift(null);
      await fetchShifts();
    } catch (err: any) {
      console.error('Lỗi xóa ca làm việc:', err);
      toast.error(err.response?.data?.message || 'Không thể xóa ca làm việc (có thể đang có lịch sử dụng).');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (shift: ShiftItem) => {
    if (!canManage) return;
    setTogglingId(shift.id);
    const newStatus = !shift.kich_hoat;
    try {
      await shiftApi.updateShift(shift.id, {
        kich_hoat: newStatus,
      });
      toast.success(
        `Đã chuyển ca "${shift.ten_ca}" sang ${newStatus ? 'Đang áp dụng' : 'Tạm ngưng'}!`
      );
      setShifts((prev) =>
        prev.map((s) => (s.id === shift.id ? { ...s, kich_hoat: newStatus } : s))
      );
    } catch (err: any) {
      console.error('Lỗi đổi trạng thái ca:', err);
      toast.error(err.response?.data?.message || 'Không thể đổi trạng thái ca làm việc.');
    } finally {
      setTogglingId(null);
    }
  };

  return {
    shifts,
    isLoading,
    searchKeyword,
    setSearchKeyword,
    selectedPeriod,
    setSelectedPeriod,
    selectedStatus,
    setSelectedStatus,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingShift,
    setEditingShift,
    viewingShift,
    setViewingShift,
    deletingShift,
    setDeletingShift,
    formData,
    setFormData,
    isSubmitting,
    togglingId,
    canManage,
    filteredShifts,
    totalPages,
    paginatedShifts,
    kpis,
    fetchShifts,
    handleResetFilters,
    handleExportExcel,
    openCreateModal,
    openEditModal,
    handleFormSubmit,
    handleDeleteShift,
    handleToggleStatus,
  };
}
