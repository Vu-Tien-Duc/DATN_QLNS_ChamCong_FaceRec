import { useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  payrollApi,
  PayrollRecord,
  PayrollSummaryData,
  GeneratePayrollPayload,
} from '../services/phieuLuong.api';
import {
  buildPrintablePayslipHtml,
  printHtmlViaHiddenIframe,
} from '../pages/tienLuong/components/taoHtmlInPhieuLuong';
import { STATUS_CONFIG } from '../pages/tienLuong/components/phieuLuong.helpers';

export interface UnlockTargetPayroll {
  id: string;
  thang: number;
  nam: number;
  staffName: string;
}

interface UseThaoTacPhieuLuongParams {
  selectedMonth: number;
  selectedYear: number;
  selectedDepartment: string;
  searchKeyword: string;
  summary: PayrollSummaryData | null;
  myPayroll: PayrollRecord | null;
  onMutatedSuccess: () => Promise<void> | void;
}

// Hook quản lý thao tác nghiệp vụ bảng lương: tính lương, khóa/mở khóa kỳ, đánh dấu đã chi trả, in phiếu và xuất Excel
export function useThaoTacPhieuLuong({
  selectedMonth,
  selectedYear,
  selectedDepartment,
  searchKeyword,
  summary,
  myPayroll,
  onMutatedSuccess,
}: UseThaoTacPhieuLuongParams) {
  const [selectedPayrollDetail, setSelectedPayrollDetail] = useState<PayrollRecord | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState<boolean>(false);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState<boolean>(false);
  const [unlockReason, setUnlockReason] = useState<string>('');
  const [unlockTargetPayroll, setUnlockTargetPayroll] = useState<UnlockTargetPayroll | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleExportExcel = useCallback(async () => {
    try {
      const exportData = await payrollApi.exportExcel(
        selectedMonth,
        selectedYear,
        selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined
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

      const fileName = `Bang_Luong_T${selectedMonth}_${selectedYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Bảng lương (.xlsx) thành công!');
    } catch (err: any) {
      console.error('Lỗi khi xuất bảng lương Excel:', err);
      toast.error(err.response?.data?.message || 'Lỗi khi đóng gói tệp Excel.');
    }
  }, [selectedMonth, selectedYear, selectedDepartment, searchKeyword]);

  const handlePrintPayslip = useCallback(
    async (payroll?: PayrollRecord | null) => {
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
    },
    [selectedPayrollDetail, myPayroll]
  );

  const handleGeneratePayroll = useCallback(async () => {
    setIsSubmitting(true);
    try {
      const payload: GeneratePayrollPayload = {
        thang: selectedMonth,
        nam: selectedYear,
        don_vi_id: selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
      };
      await payrollApi.generatePayroll(payload);
      toast.success(
        `Đã khởi tạo và tính toán bảng lương Tháng ${selectedMonth}/${selectedYear} thành công!`
      );
      setIsGenerateModalOpen(false);
      await onMutatedSuccess();
    } catch (err: any) {
      console.error('Lỗi khởi tạo lương:', err);
      toast.error(err.response?.data?.message || 'Không thể khởi tạo bảng lương.');
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedMonth, selectedYear, selectedDepartment, onMutatedSuccess]);

  const handleToggleLockPayroll = useCallback(async () => {
    if (!summary) return;

    if (summary.da_khoa) {
      setUnlockTargetPayroll(null);
      setUnlockReason('');
      setIsUnlockModalOpen(true);
      return;
    }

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
        don_vi_id: selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
      });
      toast.success(`Đã khóa sổ bảng lương Tháng ${selectedMonth}/${selectedYear} thành công!`);
      await onMutatedSuccess();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể khóa sổ bảng lương.');
    } finally {
      setIsSubmitting(false);
    }
  }, [summary, selectedMonth, selectedYear, selectedDepartment, onMutatedSuccess]);

  const handleLockSinglePayroll = useCallback(
    async (payroll: PayrollRecord) => {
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
        await onMutatedSuccess();
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Không thể khóa sổ phiếu lương này.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [selectedPayrollDetail, onMutatedSuccess]
  );

  const handleOpenUnlockSinglePayroll = useCallback((payroll: PayrollRecord) => {
    setUnlockTargetPayroll({
      id: payroll.id,
      thang: payroll.thang,
      nam: payroll.nam,
      staffName: payroll.nguoi_dung?.ho_ten || 'cán bộ',
    });
    setUnlockReason('');
    setIsUnlockModalOpen(true);
  }, []);

  const handleRecalculateSinglePayroll = useCallback(
    async (payroll: PayrollRecord) => {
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
        await onMutatedSuccess();
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Không thể tính lại phiếu lương cá nhân.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [selectedPayrollDetail, onMutatedSuccess]
  );

  const handleConfirmUnlock = useCallback(async () => {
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
        don_vi_id: !unlockTargetPayroll && selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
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
      await onMutatedSuccess();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể mở khóa sổ bảng lương.');
    } finally {
      setIsSubmitting(false);
    }
  }, [unlockReason, unlockTargetPayroll, selectedMonth, selectedYear, selectedDepartment, selectedPayrollDetail, onMutatedSuccess]);

  const handleMarkPayrollPaid = useCallback(
    async (payrollId?: string) => {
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
          don_vi_id: !payrollId && selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
        });
        toast.success(res?.thong_bao || 'Đã đánh dấu chi trả phiếu lương thành công!');
        if (payrollId && selectedPayrollDetail?.id === payrollId) {
          setSelectedPayrollDetail((prev) => (prev ? { ...prev, trang_thai: 'da_chi_tra' } : null));
        }
        await onMutatedSuccess();
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Không thể đánh dấu chi trả bảng lương.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [selectedMonth, selectedYear, selectedDepartment, selectedPayrollDetail, onMutatedSuccess]
  );

  return {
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
