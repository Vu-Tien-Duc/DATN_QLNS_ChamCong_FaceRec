import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import { holidayApi, HolidayItem } from '@/services/ngayNghiLe.api';
import { hasRole } from '@/utils/phanQuyen';
import {
  formatDateVN,
  calculateDayCount,
  getTimingStatus,
  getTodayLocalStr,
} from '@/pages/chamCong/components/ngayNghiLe/ngayNghiLe.helpers';
import { useBieuMauNgayNghiLe, HolidayFormState } from './useBieuMauNgayNghiLe';

export type { HolidayFormState };

export function useTrangNgayNghiLe() {
  const { user } = useAuthStore();

  // Data States (tải toàn bộ danh mục ngày lễ để giữ đủ danh sách năm lọc khi chuyển qua lại giữa các năm)
  const [allHolidays, setAllHolidays] = useState<HolidayItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filter States
  const currentYearStr = String(new Date().getFullYear());
  const [selectedYear, setSelectedYear] = useState<string>(currentYearStr);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedPaid, setSelectedPaid] = useState<string>(''); // 'true', 'false', ''
  const [selectedTiming, setSelectedTiming] = useState<string>(''); // 'upcoming', 'ongoing', 'passed', ''
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Role Permissions
  const canManage = useMemo(() => {
    return hasRole(user, ['admin', 'bgh']);
  }, [user]);

  const fetchHolidays = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await holidayApi.getHolidays();
      setAllHolidays(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách ngày nghỉ lễ:', err);
      toast.error(err.response?.data?.message || 'Không thể tải danh sách ngày nghỉ lễ.');
      setAllHolidays([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHolidays();
  }, [fetchHolidays]);

  const holidayForm = useBieuMauNgayNghiLe(fetchHolidays);

  const normalizedAllHolidays = useMemo<HolidayItem[]>(() => {
    const fallbackYear = new Date().getFullYear();
    return allHolidays.map((h: any) => {
      const start = h.ngay_bat_dau ? String(h.ngay_bat_dau).slice(0, 10) : '';
      const end = h.ngay_ket_thuc ? String(h.ngay_ket_thuc).slice(0, 10) : '';
      return {
        ...h,
        ten_ngay_le: h.ten_ngay_le || '',
        ngay_bat_dau: start,
        ngay_ket_thuc: end,
        nam: h.nam || (start ? parseInt(start.slice(0, 4), 10) : fallbackYear),
        huong_luong: h.huong_luong !== undefined ? Boolean(h.huong_luong) : true,
        mo_ta: h.mo_ta !== undefined ? h.mo_ta : '',
      };
    });
  }, [allHolidays]);

  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>();
    yearsSet.add(2026);
    yearsSet.add(2025);
    yearsSet.add(new Date().getFullYear());
    if (selectedYear !== 'all') {
      const selectedNum = Number(selectedYear);
      if (Number.isInteger(selectedNum)) yearsSet.add(selectedNum);
    }
    normalizedAllHolidays.forEach((h) => {
      const startYear = h.ngay_bat_dau ? parseInt(h.ngay_bat_dau.slice(0, 4), 10) : h.nam;
      const endYear = h.ngay_ket_thuc ? parseInt(h.ngay_ket_thuc.slice(0, 4), 10) : startYear;
      if (Number.isInteger(startYear) && Number.isInteger(endYear) && endYear >= startYear) {
        for (let yr = startYear; yr <= endYear; yr += 1) {
          yearsSet.add(yr);
        }
      } else if (h.nam) {
        yearsSet.add(h.nam);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [normalizedAllHolidays, selectedYear]);

  // Lọc theo năm (khớp logic backend: bao gồm kỳ nghỉ vắt qua 2 năm)
  const holidays = useMemo<HolidayItem[]>(() => {
    if (selectedYear === 'all') return normalizedAllHolidays;
    const yearStart = `${selectedYear}-01-01`;
    const yearEnd = `${selectedYear}-12-31`;
    return normalizedAllHolidays.filter((h) => {
      if (!h.ngay_bat_dau || !h.ngay_ket_thuc) return String(h.nam) === selectedYear;
      return h.ngay_bat_dau <= yearEnd && h.ngay_ket_thuc >= yearStart;
    });
  }, [normalizedAllHolidays, selectedYear]);

  const filteredHolidays = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    return holidays.filter((h) => {
      if (kw) {
        const matchName = h.ten_ngay_le.toLowerCase().includes(kw);
        const matchDesc = (h.mo_ta || '').toLowerCase().includes(kw);
        if (!matchName && !matchDesc) return false;
      }

      if (selectedPaid !== '') {
        const isPaidBool = selectedPaid === 'true';
        if (h.huong_luong !== isPaidBool) return false;
      }

      if (selectedTiming !== '') {
        const timing = getTimingStatus(h.ngay_bat_dau, h.ngay_ket_thuc);
        if (timing.status !== selectedTiming) return false;
      }

      return true;
    });
  }, [holidays, searchKeyword, selectedPaid, selectedTiming]);

  const totalPages = Math.ceil(filteredHolidays.length / pageSize) || 1;
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedHolidays = useMemo(() => {
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredHolidays.slice(start, start + pageSize);
  }, [filteredHolidays, currentPage, pageSize, totalPages]);

  const kpis = useMemo(() => {
    const totalHolidays = holidays.length;
    let totalDays = 0;
    let paidDays = 0;

    holidays.forEach((h) => {
      const days = calculateDayCount(h.ngay_bat_dau, h.ngay_ket_thuc);
      totalDays += days;
      if (h.huong_luong) {
        paidDays += days;
      }
    });

    const avgDays = totalHolidays > 0 ? (totalDays / totalHolidays).toFixed(1) : '0';
    const paidPercentage = totalDays > 0 ? Math.round((paidDays / totalDays) * 100) : 100;

    const todayStr = getTodayLocalStr();
    const upcomingList = holidays
      .filter((h) => (h.ngay_bat_dau || '') >= todayStr)
      .sort((a, b) => (a.ngay_bat_dau || '').localeCompare(b.ngay_bat_dau || ''));

    const nextHoliday = upcomingList.length > 0 ? upcomingList[0] : null;
    let daysUntilNext = 0;
    if (nextHoliday) {
      const s = new Date(nextHoliday.ngay_bat_dau);
      const t = new Date(todayStr);
      daysUntilNext = Math.ceil((s.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));
    }

    return {
      totalHolidays,
      totalDays,
      paidDays,
      avgDays,
      paidPercentage,
      nextHoliday,
      daysUntilNext,
    };
  }, [holidays]);

  const handleExportCSV = () => {
    if (filteredHolidays.length === 0) {
      toast.error('Không có dữ liệu ngày nghỉ lễ để xuất');
      return;
    }

    try {
      const headers = ['Tên kỳ nghỉ lễ', 'Năm', 'Ngày bắt đầu', 'Ngày kết thúc', 'Số ngày', 'Chế độ lương', 'Trạng thái', 'Mô tả / Căn cứ'];
      const rows = filteredHolidays.map((h) => {
        const days = calculateDayCount(h.ngay_bat_dau, h.ngay_ket_thuc);
        const timing = getTimingStatus(h.ngay_bat_dau, h.ngay_ket_thuc);
        return [
          `"${h.ten_ngay_le.replace(/"/g, '""')}"`,
          h.nam || '',
          formatDateVN(h.ngay_bat_dau),
          formatDateVN(h.ngay_ket_thuc),
          days,
          h.huong_luong ? '100% Lương' : 'Không hưởng lương',
          timing.label,
          `"${(h.mo_ta || '').replace(/"/g, '""')}"`,
        ];
      });

      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Lich_Nghi_Le_${selectedYear}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Đã xuất file lịch nghỉ lễ thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất file:', err);
      toast.error('Không thể xuất file lịch nghỉ lễ');
    }
  };

  const hasActiveFilters = useMemo(() => {
    return (
      selectedYear !== currentYearStr ||
      selectedPaid !== '' ||
      selectedTiming !== '' ||
      searchKeyword.trim() !== ''
    );
  }, [selectedYear, currentYearStr, selectedPaid, selectedTiming, searchKeyword]);

  const handleResetFilters = () => {
    setSearchKeyword('');
    setSelectedPaid('');
    setSelectedTiming('');
    setSelectedYear(currentYearStr);
    setCurrentPage(1);
    toast.success('Đã đặt lại tất cả bộ lọc');
  };

  return {
    holidays,
    isLoading,
    selectedYear,
    setSelectedYear,
    searchKeyword,
    setSearchKeyword,
    selectedPaid,
    setSelectedPaid,
    selectedTiming,
    setSelectedTiming,
    viewMode,
    setViewMode,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    ...holidayForm,
    canManage,
    fetchHolidays,
    availableYears,
    filteredHolidays,
    totalPages,
    paginatedHolidays,
    kpis,
    handleExportCSV,
    hasActiveFilters,
    handleResetFilters,
  };
}
