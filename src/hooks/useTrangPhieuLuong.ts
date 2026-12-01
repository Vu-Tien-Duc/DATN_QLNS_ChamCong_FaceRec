import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { useAuthStore } from '../stores/useXacThucStore';
import { departmentApi } from '../services/phongBan.api';
import { DepartmentItem } from '../components/chung/ChonDonVi';
import {
  payrollApi,
  PayrollRecord,
  PayrollSummaryData,
  GeneratePayrollPayload,
} from '../services/phieuLuong.api';
import { hasRole, isAdmin } from '../utils/phanQuyen';
import {
  buildPrintablePayslipHtml,
  printHtmlViaHiddenIframe,
} from '../pages/tienLuong/components/taoHtmlInPhieuLuong';
import {
  STATUS_CONFIG,
  isSystemAdminUser,
} from '../pages/tienLuong/components/phieuLuong.helpers';

export function useTrangPhieuLuong() {
  const { user } = useAuthStore();

  const isSystemAdmin = useMemo(() => isAdmin(user), [user]);
  const hasNoPersonalPayslip = useMemo(
    () => isSystemAdmin || hasRole(user, ['bgh']),
    [isSystemAdmin, user]
  );

  const canManagePayroll = useMemo(() => {
    return hasRole(user, [
      'admin',
      'bgh',
      'ke_toan',
      'truong_khoa',
      'pho_khoa',
      'truong_bo_mon',
      'pho_bo_mon',
      'truong_phong',
      'pho_phong',
    ]);
  }, [user]);

  const canGeneratePayroll = useMemo(() => {
    return hasRole(user, ['admin', 'ke_toan']);
  }, [user]);

  const canLockOrUnlock = useMemo(() => {
    return hasRole(user, ['admin', 'bgh', 'ke_toan']);
  }, [user]);

  const today = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());

  const [activeTab, setActiveTab] = useState<'all-payrolls' | 'my-payroll'>(
    hasNoPersonalPayslip || canManagePayroll ? 'all-payrolls' : 'my-payroll'
  );

  useEffect(() => {
    if (hasNoPersonalPayslip && activeTab === 'my-payroll') {
      setActiveTab('all-payrolls');
    }
  }, [hasNoPersonalPayslip, activeTab]);

  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [myPayroll, setMyPayroll] = useState<PayrollRecord | null>(null);
  const [summary, setSummary] = useState<PayrollSummaryData | null>(null);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [selectedPayrollDetail, setSelectedPayrollDetail] = useState<PayrollRecord | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState<boolean>(false);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState<boolean>(false);
  const [unlockReason, setUnlockReason] = useState<string>('');
  const [unlockTargetPayroll, setUnlockTargetPayroll] = useState<{
    id: string;
    thang: number;
    nam: number;
    staffName: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    const fetchDepts = async () => {
      try {
        const res = await departmentApi.getDepartmentsFlat();
        const list = Array.isArray(res.data) ? res.data : [];
        setDepartments(list);
      } catch {
        // ignore
      }
    };
    fetchDepts();
  }, []);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      if (canManagePayroll && activeTab === 'all-payrolls') {
        const [records, sum] = await Promise.all([
          payrollApi.getPayrolls({
            thang: selectedMonth,
            nam: selectedYear,
            don_vi_id: selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
            trang_thai: selectedStatus !== 'ALL' ? selectedStatus : undefined,
          }),
          payrollApi.getPayrollSummary(
            selectedMonth,
            selectedYear,
            selectedDepartment !== 'ALL' ? selectedDepartment : undefined
          ),
        ]);
        setPayrolls(records);
        setSummary(sum);
      }

      if (activeTab === 'my-payroll') {
        const mine = await payrollApi.getMyPayroll(selectedMonth, selectedYear);
        setMyPayroll(mine);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải bảng lương:', err);
      toast.error(err.response?.data?.message || 'Không thể tải bảng lương.');
    } finally {
      setIsLoading(false);
    }
  }, [canManagePayroll, activeTab, selectedMonth, selectedYear, selectedDepartment, selectedStatus]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredPayrolls = useMemo(() => {
    const nonAdminPayrolls = payrolls.filter((p) => {
      const u = p.nguoi_dung;
      return !isSystemAdminUser(u);
    });
    if (!searchKeyword.trim()) return nonAdminPayrolls;
    const kw = searchKeyword.toLowerCase();
    return nonAdminPayrolls.filter((p) => {
      const u = p.nguoi_dung;
      if (!u) return false;
      const name = (u.ho_ten || '').toLowerCase();
      const code = (u.ma_can_bo || '').toLowerCase();
      const email = (u.email || '').toLowerCase();
      return name.includes(kw) || code.includes(kw) || email.includes(kw);
    });
  }, [payrolls, searchKeyword]);

  const totalPages = Math.ceil(filteredPayrolls.length / pageSize) || 1;
  const paginatedPayrolls = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPayrolls.slice(start, start + pageSize);
  }, [filteredPayrolls, currentPage, pageSize]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
    setCurrentPage(1);
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
    setCurrentPage(1);
  };

  const handleCurrentMonth = () => {
    setSelectedMonth(today.getMonth() + 1);
    setSelectedYear(today.getFullYear());
    setCurrentPage(1);
  };

  const handleExportExcel = async () => {
    try {
      const exportData = await payrollApi.exportExcel(
        selectedMonth,
        selectedYear,
        selectedDepartment !== 'ALL' ? selectedDepartment : undefined
      );
      const rawRows = Array.isArray(exportData?.rows) ? exportData.rows : [];
      const kw = searchKeyword.trim().toLowerCase();
      const filteredRows = kw
        ? rawRows.filter(
            (row) =>
              String(row.ho_ten || '').toLowerCase().includes(kw) ||
              String(row.ma_can_bo || '').toLowerCase().includes(kw)
          )
        : rawRows;

      if (filteredRows.length === 0) {
        toast.error('Không có dữ liệu bảng lương để xuất file Excel.');
        return;
      }

      const headers = Array.isArray(exportData?.headers) ? exportData.headers : [];
      const dataRows = filteredRows.map((row, idx) => {
        const sheetRow: Record<string, any> = {};
        headers.forEach((h) => {
          if (h.key === 'stt') {
            sheetRow[h.label] = idx + 1;
          } else if (h.key === 'trang_thai') {
            const st = String(row.trang_thai || 'nhap');
            sheetRow[h.label] = STATUS_CONFIG[st]?.label || st;
          } else {
            sheetRow[h.label] = row[h.key] ?? '';
          }
        });
        return sheetRow;
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = headers.map((h) => ({
        wch:
          h.key === 'stt'
            ? 6
            : ['ho_ten', 'ten_phong_ban', 'tong_thu_nhap_gross', 'thuc_linh_net'].includes(h.key)
              ? 24
              : 16,
      }));

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Bảng Lương T${selectedMonth}_${selectedYear}`);

      const fileName = `Bang_Luong_NTU_T${selectedMonth}_${selectedYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Bảng lương (.xlsx) thành công!');
    } catch (err: any) {
      console.error('Lỗi khi xuất bảng lương Excel:', err);
      toast.error(err.response?.data?.message || 'Lỗi khi đóng gói tệp Excel.');
    }
  };

  const handlePrintPayslip = async (payroll?: PayrollRecord | null) => {
    const targetPayroll = payroll || selectedPayrollDetail || myPayroll;
    if (!targetPayroll?.id) {
      toast.error('Không tìm thấy dữ liệu phiếu lương để in.');
      return;
    }

    let pdfData: any = null;
    try {
      pdfData = await payrollApi.exportPdf(targetPayroll.id);
    } catch {
      // Fallback vẫn in bằng dữ liệu phiếu lương hiện có nếu API gặp lỗi mạng tạm thời
    }

    const html = buildPrintablePayslipHtml(targetPayroll, pdfData);
    printHtmlViaHiddenIframe(html);
  };

  const handleGeneratePayroll = async () => {
    setIsSubmitting(true);
    try {
      const payload: GeneratePayrollPayload = {
        thang: selectedMonth,
        nam: selectedYear,
        don_vi_id: selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
      };
      await payrollApi.generatePayroll(payload);
      toast.success(
        `Đã khởi tạo và tính toán bảng lương Tháng ${selectedMonth}/${selectedYear} thành công!`
      );
      setIsGenerateModalOpen(false);
      await fetchData();
    } catch (err: any) {
      console.error('Lỗi khởi tạo lương:', err);
      toast.error(err.response?.data?.message || 'Không thể khởi tạo bảng lương.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleLockPayroll = async () => {
    if (!summary) return;

    if (summary.da_khoa) {
      setUnlockTargetPayroll(null);
      setUnlockReason('');
      setIsUnlockModalOpen(true);
    } else {
      if (
        !window.confirm(
          `Bạn có chắc chắn muốn KHÓA SỔ bảng lương Tháng ${selectedMonth}/${selectedYear}? Dữ liệu sau khi khóa sẽ không thể tự ý sửa đổi.`
        )
      ) {
        return;
      }

      setIsSubmitting(true);
      try {
        await payrollApi.lockPayroll({
          thang: selectedMonth,
          nam: selectedYear,
          don_vi_id: selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
        });
        toast.success(`Đã khóa sổ bảng lương Tháng ${selectedMonth}/${selectedYear} thành công!`);
        await fetchData();
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Không thể khóa sổ bảng lương.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleLockSinglePayroll = async (payroll: PayrollRecord) => {
    const staffName = payroll.nguoi_dung?.ho_ten || 'cán bộ này';
    if (
      !window.confirm(
        `Xác nhận KHÓA SỔ phiếu lương Tháng ${payroll.thang}/${payroll.nam} cho ${staffName}? Chỉ dữ liệu công tháng này của ${staffName} được chốt.`
      )
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      await payrollApi.lockPayroll({
        id: payroll.id,
        thang: payroll.thang,
        nam: payroll.nam,
      });
      toast.success(`Đã khóa sổ phiếu lương của ${staffName}!`);
      if (selectedPayrollDetail?.id === payroll.id) {
        setSelectedPayrollDetail((prev) => (prev ? { ...prev, trang_thai: 'da_duyet' } : null));
      }
      await fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể khóa sổ phiếu lương này.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenUnlockSinglePayroll = (payroll: PayrollRecord) => {
    setUnlockTargetPayroll({
      id: payroll.id,
      thang: payroll.thang,
      nam: payroll.nam,
      staffName: payroll.nguoi_dung?.ho_ten || 'cán bộ',
    });
    setUnlockReason('');
    setIsUnlockModalOpen(true);
  };

  const handleRecalculateSinglePayroll = async (payroll: PayrollRecord) => {
    const staffName = payroll.nguoi_dung?.ho_ten || 'cán bộ này';
    if (!payroll.nguoi_dung_id) return;
    setIsSubmitting(true);
    try {
      const res = await payrollApi.generatePayroll({
        thang: payroll.thang,
        nam: payroll.nam,
        nguoi_dung_id: payroll.nguoi_dung_id,
      });
      toast.success(`Đã tính lại phiếu lương Tháng ${payroll.thang}/${payroll.nam} cho ${staffName}!`);
      const updated = Array.isArray(res?.phieu_luong) ? res.phieu_luong[0] : null;
      if (updated && selectedPayrollDetail?.id === payroll.id) {
        setSelectedPayrollDetail(updated);
      }
      await fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể tính lại phiếu lương cá nhân.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmUnlock = async () => {
    if (!unlockReason.trim()) {
      toast.error('Vui lòng nhập lý do mở khóa sổ bảng lương');
      return;
    }

    setIsSubmitting(true);
    try {
      await payrollApi.unlockPayroll({
        id: unlockTargetPayroll?.id,
        thang: unlockTargetPayroll?.thang ?? selectedMonth,
        nam: unlockTargetPayroll?.nam ?? selectedYear,
        don_vi_id: !unlockTargetPayroll && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
        ly_do: unlockReason.trim(),
      });
      toast.success(
        unlockTargetPayroll
          ? `Đã mở khóa phiếu lương của ${unlockTargetPayroll.staffName}!`
          : `Đã mở khóa sổ bảng lương Tháng ${selectedMonth}/${selectedYear}!`
      );
      if (unlockTargetPayroll && selectedPayrollDetail?.id === unlockTargetPayroll.id) {
        setSelectedPayrollDetail((prev) => (prev ? { ...prev, trang_thai: 'nhap' } : null));
      }
      setIsUnlockModalOpen(false);
      setUnlockReason('');
      setUnlockTargetPayroll(null);
      await fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể mở khóa sổ bảng lương.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkPayrollPaid = async (payrollId?: string) => {
    const confirmMsg = payrollId
      ? 'Xác nhận đánh dấu ĐÃ CHI TRẢ cho phiếu lương này? Sau khi chi trả, phiếu lương không thể mở khóa lại.'
      : `Xác nhận đánh dấu ĐÃ CHI TRẢ cho các phiếu lương đã khóa sổ Tháng ${selectedMonth}/${selectedYear}?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await payrollApi.markPayrollPaid({
        id: payrollId,
        thang: selectedMonth,
        nam: selectedYear,
        don_vi_id: !payrollId && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
      });
      toast.success(res?.thong_bao || 'Đã đánh dấu chi trả phiếu lương thành công!');
      if (payrollId && selectedPayrollDetail?.id === payrollId) {
        setSelectedPayrollDetail((prev) => (prev ? { ...prev, trang_thai: 'da_chi_tra' } : null));
      }
      await fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể đánh dấu chi trả bảng lương.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasApprovedPayrolls = useMemo(
    () => payrolls.some((p) => p.trang_thai === 'da_duyet'),
    [payrolls]
  );

  const totalNet =
    summary?.tong_thuc_linh ??
    payrolls.reduce((sum, p) => sum + (p.thuc_linh_net ?? p.thuc_linh ?? 0), 0);
  const totalGross =
    summary?.tong_thu_nhap ??
    payrolls.reduce((sum, p) => sum + (p.tong_thu_nhap_gross ?? 0), 0);
  const totalOvertime =
    summary?.tong_vuot_gio ??
    payrolls.reduce((sum, p) => sum + (p.gio_giang?.thu_lao_vuot_gio ?? p.tien_vuot_gio ?? 0), 0);
  const totalDeductions = (summary?.tong_thue_tncn ?? 0) + (summary?.tong_bao_hiem ?? 0);

  return {
    hasNoPersonalPayslip,
    canManagePayroll,
    canGeneratePayroll,
    canLockOrUnlock,
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
    activeTab,
    setActiveTab,
    selectedDepartment,
    setSelectedDepartment,
    selectedStatus,
    setSelectedStatus,
    searchKeyword,
    setSearchKeyword,
    payrolls,
    myPayroll,
    summary,
    departments,
    isLoading,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    selectedPayrollDetail,
    setSelectedPayrollDetail,
    isGenerateModalOpen,
    setIsGenerateModalOpen,
    isUnlockModalOpen,
    setIsUnlockModalOpen,
    unlockReason,
    setUnlockReason,
    unlockTargetPayroll,
    setUnlockTargetPayroll,
    isSubmitting,
    filteredPayrolls,
    totalPages,
    paginatedPayrolls,
    hasApprovedPayrolls,
    totalNet,
    totalGross,
    totalOvertime,
    totalDeductions,
    fetchData,
    handlePrevMonth,
    handleNextMonth,
    handleCurrentMonth,
    handleExportExcel,
    handlePrintPayslip,
    handleGeneratePayroll,
    handleToggleLockPayroll,
    handleLockSinglePayroll,
    handleOpenUnlockSinglePayroll,
    handleRecalculateSinglePayroll,
    handleConfirmUnlock,
    handleMarkPayrollPaid,
  };
}
