import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  RotateCcw,
  Play,
  Lock,
  Unlock,
  Eye,
  CheckCircle2,
  X,
  FileSpreadsheet,
  FileText,
  CreditCard,
  Receipt,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/useXacThucStore';
import { departmentApi } from '../../api/phongBan.api';
import * as XLSX from 'xlsx';
import { DepartmentSelect, DepartmentItem } from '../../components/chung/ChonDonVi';
import { Button } from '../../components/chung/NutBam';
import {
  payrollApi,
  PayrollRecord,
  PayrollSummaryData,
  GeneratePayrollPayload,
} from '../../api/phieuLuong.api';
import { hasRole, isAdmin } from '../../utils/phanQuyen';
import { UserAvatar } from '../../components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '../../components/chung/OTimKiem';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '../../components/chung/ThanhPhanTrang';
import { ModalKhoiTaoLuong, ModalMoKhoaLuong } from './components/ModalKhoiTaoVaMoKhoaLuong';
import {
  buildPrintablePayslipHtml,
  printHtmlViaHiddenIframe,
} from './components/taoHtmlInPhieuLuong';
import { formatVND } from '../../utils/dinhDang';
import {
  STATUS_CONFIG,
  getAllowanceRows,
  getInsuranceDetail,
  getTaxAmount,
  isSystemAdminUser,
} from './components/phieuLuong.helpers';
import { TabPhieuLuongCaNhan } from './components/TabPhieuLuongCaNhan';
import { ModalChiTietPhieuLuong } from './components/ModalChiTietPhieuLuong';

export const Payroll: React.FC = () => {
  const { user } = useAuthStore();

  // Role permissions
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

  // Month & Year selection
  const today = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());

  // Tabs: 'all-payrolls' (Toàn trường) | 'my-payroll' (Phiếu lương của tôi)
  const [activeTab, setActiveTab] = useState<'all-payrolls' | 'my-payroll'>(
    hasNoPersonalPayslip || canManagePayroll ? 'all-payrolls' : 'my-payroll'
  );

  useEffect(() => {
    if (hasNoPersonalPayslip && activeTab === 'my-payroll') {
      setActiveTab('all-payrolls');
    }
  }, [hasNoPersonalPayslip, activeTab]);

  // Filters
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // Data states
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [myPayroll, setMyPayroll] = useState<PayrollRecord | null>(null);
  const [summary, setSummary] = useState<PayrollSummaryData | null>(null);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modals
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

  // Fetch departments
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

  // Fetch Payroll Data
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

  // Filtered Payroll Records for Client Search (loại trừ hoàn toàn tài khoản Admin IT)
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

  // Paginated records
  const totalPages = Math.ceil(filteredPayrolls.length / pageSize) || 1;
  const paginatedPayrolls = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPayrolls.slice(start, start + pageSize);
  }, [filteredPayrolls, currentPage, pageSize]);

  // Month navigation helpers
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

  // Xuất file Excel (.xlsx) bảng lương thông qua dữ liệu đã chuẩn hóa & khử công thức từ Backend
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
        ? rawRows.filter((row) =>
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
        wch: h.key === 'stt' ? 6 : ['ho_ten', 'ten_phong_ban', 'tong_thu_nhap_gross', 'thuc_linh_net'].includes(h.key) ? 24 : 16,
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

  // In phiếu lương chuẩn A4 (kèm chữ ký & công thức chi tiết) thông qua dữ liệu Backend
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

  // Generate Payroll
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

  // Lock / Unlock Payroll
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

  // Computed display stats
  const totalNet = summary?.tong_thuc_linh ?? payrolls.reduce((sum, p) => sum + (p.thuc_linh_net ?? p.thuc_linh ?? 0), 0);
  const totalGross = summary?.tong_thu_nhap ?? payrolls.reduce((sum, p) => sum + (p.tong_thu_nhap_gross ?? 0), 0);
  const totalOvertime = summary?.tong_vuot_gio ?? payrolls.reduce((sum, p) => sum + (p.gio_giang?.thu_lao_vuot_gio ?? p.tien_vuot_gio ?? 0), 0);
  const totalDeductions = (summary?.tong_thue_tncn ?? 0) + (summary?.tong_bao_hiem ?? 0);

  return (
    <div className="space-y-4" data-purpose="payroll-management-dashboard">
      {/* =========================================================================
          PAGE HEADER (Chuẩn hóa Typography & Bố cục CSDL v2.5)
         ========================================================================= */}
      <PageHeader
        title="Bảng Lương & Phiếu Lương Cán Bộ"
        subtitle="Tính toán lương ngạch bậc theo cấu hình hệ thống • Thù lao vượt giờ chuẩn & thuế TNCN lũy tiến."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full border text-xs font-semibold ${
                summary?.da_khoa
                  ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  : summary?.da_khoa_mot_phan
                    ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200/80 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                    : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              }`}
            >
              {summary?.da_khoa ? <Lock className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
              <span>
                {summary?.da_khoa
                  ? 'Đã khóa sổ'
                  : summary?.da_khoa_mot_phan
                    ? `Khóa một phần (${summary.so_phieu_da_khoa ?? 0}/${summary.tong_ban_ghi ?? 0})`
                    : 'Sổ dự thảo'}
              </span>
            </span>

            {activeTab === 'all-payrolls' && (
              <>
                <Button
                  onClick={handleExportExcel}
                  variant="outline"
                  size="sm"
                  leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                  title="Xuất bảng lương toàn trường ra file Excel (.xlsx)"
                  type="button"
                >
                  Xuất Excel
                </Button>

                {canLockOrUnlock && (
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={handleToggleLockPayroll}
                      variant="outline"
                      size="sm"
                      leftIcon={summary?.da_khoa ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      type="button"
                    >
                      {summary?.da_khoa ? 'Mở khóa sổ' : 'Khóa sổ'}
                    </Button>
                    {summary?.da_khoa_mot_phan && (
                      <Button
                        onClick={() => setIsUnlockModalOpen(true)}
                        variant="outline"
                        size="sm"
                        leftIcon={<Unlock className="w-3.5 h-3.5" />}
                        type="button"
                      >
                        Mở khóa phần đã chốt
                      </Button>
                    )}
                    {hasApprovedPayrolls && (
                      <Button
                        onClick={() => handleMarkPayrollPaid()}
                        variant="outline"
                        size="sm"
                        disabled={isSubmitting}
                        leftIcon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                        type="button"
                      >
                        Đánh dấu đã chi trả
                      </Button>
                    )}
                  </div>
                )}

                {canGeneratePayroll && (
                  <Button
                    onClick={() => setIsGenerateModalOpen(true)}
                    variant="primary"
                    size="sm"
                    leftIcon={<Play className="w-3.5 h-3.5" />}
                    type="button"
                  >
                    Khởi tạo lương
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      {/* =========================================================================
          UNIFIED PAYROLL WORKSPACE CARD (KPI STRIP + TABS + TOOLBAR + TABLE)
         ========================================================================= */}
      <CompactStatsBar
        items={[
          { label: 'Thực chi (NET)', value: formatVND(totalNet), badge: `${payrolls.length} CB`, subtext: 'Sau khấu trừ thuế & BH', tone: 'success' },
          { label: 'Tổng GROSS', value: formatVND(totalGross), badge: `T${selectedMonth}/${selectedYear}`, subtext: 'Tổng thu nhập trước thuế', tone: 'brand' },
          { label: 'Vượt giờ dạy', value: formatVND(totalOvertime), unit: 'Giờ chuẩn', subtext: 'Phụ cấp vượt định mức', tone: 'warning' },
          { label: 'Thuế & BHXH', value: formatVND(totalDeductions), subtext: 'BHXH, BHYT, BHTN, TNCN', tone: 'neutral' },
        ]}
      />

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
        {canManagePayroll && !hasNoPersonalPayslip && (
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 bg-slate-50/50 dark:bg-slate-850/40">
            <button
              onClick={() => setActiveTab('all-payrolls')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'all-payrolls'
                  ? 'bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              type="button"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Bảng lương toàn trường</span>
              <span className="px-1.5 py-0.2 rounded-full bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                {payrolls.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('my-payroll')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'my-payroll'
                  ? 'bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              type="button"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Phiếu lương cá nhân</span>
            </button>
          </div>
        )}

      {/* =========================================================================
          TAB 1: BẢNG LƯƠNG TOÀN TRƯỜNG / KHOA (PRIMARY)
         ========================================================================= */}
      {activeTab === 'all-payrolls' && (
        <div className="flex flex-col">
          {/* Compact 1-Row Filter Toolbar */}
          <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-2 flex-wrap">
            {/* Month Navigator */}
            <div className="flex items-center bg-slate-50/80 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-200/80 dark:border-slate-700 h-9">
              <button
                onClick={handlePrevMonth}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                type="button"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap">
                <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>
                  T{selectedMonth}/{selectedYear}
                </span>
              </div>
              <button
                onClick={handleNextMonth}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                type="button"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleCurrentMonth}
              className="px-3 h-9 rounded-xl bg-slate-50/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors border border-slate-200/80 dark:border-slate-700 cursor-pointer"
              type="button"
            >
              Tháng này
            </button>

            {/* Personnel Search Input */}
            <SearchInput
              value={searchKeyword}
              onChange={(next) => {
                setSearchKeyword(next);
                setCurrentPage(1);
              }}
              debounceMs={180}
              placeholder="Tìm tên, mã nhân viên..."
              className="relative flex-1 min-w-[180px]"
            />

            {/* Faculty / Department Select Dropdown Phân Cấp */}
            <div className="w-full sm:w-52 shrink-0">
              <DepartmentSelect
                departments={departments}
                value={selectedDepartment}
                onChange={(deptId) => {
                  setSelectedDepartment(deptId);
                  setCurrentPage(1);
                }}
                allowAll={true}
                allLabel="Tất cả đơn vị / khoa"
                placeholder="Chọn đơn vị / khoa..."
                size="sm"
              />
            </div>

            {/* Status Select Dropdown */}
            <div className="relative shrink-0">
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 rounded-xl text-slate-700 dark:text-slate-200 text-xs font-medium appearance-none border border-slate-200/80 dark:border-slate-700 focus:outline-none focus:border-brand-500 cursor-pointer"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="nhap">Bản nháp</option>
                <option value="cho_duyet">Chờ duyệt</option>
                <option value="da_duyet">Đã duyệt / Khóa sổ</option>
                <option value="da_chi_tra">Đã chi trả</option>
              </select>
              <ChevronRight className="w-3.5 h-3.5 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Refresh Button */}
            <button
              onClick={fetchData}
              className="w-9 h-9 rounded-xl bg-slate-50/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
              title="Làm mới dữ liệu"
              type="button"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Main Data Table Container */}
          <div className="flex flex-col">
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[1040px] table-fixed text-left border-collapse">
                <colgroup>
                  <col style={{ width: '3%' }} />
                  <col style={{ width: '17%' }} />
                  <col style={{ width: '11.5%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '11.5%' }} />
                  <col style={{ width: '10.5%' }} />
                  <col style={{ width: '11.5%' }} />
                  <col style={{ width: '9.5%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '7.5%' }} />
                </colgroup>
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider select-none border-b border-slate-200/70 dark:border-slate-800 whitespace-nowrap">
                    <th className="py-3 px-1.5 text-center">#</th>
                    <th className="py-2.5 px-2.5">Cán bộ / Giảng viên</th>
                    <th className="py-2.5 px-2.5">Lương chính</th>
                    <th className="py-2.5 px-2.5">Phụ cấp</th>
                    <th className="py-2.5 px-2.5">Vượt giờ</th>
                    <th className="py-2.5 px-2.5">Thu nhập Gross</th>
                    <th className="py-2.5 px-2.5">BH &amp; Thuế</th>
                    <th className="py-2.5 px-2.5">Thực lĩnh</th>
                    <th className="py-3 px-2 text-center">Trạng thái</th>
                    <th className="py-3 px-1.5 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {isLoading ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-xs text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
                          <span>Đang tải bảng lương...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedPayrolls.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <FileText className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Không có dữ liệu bảng lương trong Tháng {selectedMonth}/{selectedYear}
                          </span>
                          <p className="text-xs text-slate-400">
                            Hãy nhấn nút &quot;Khởi tạo lương&quot; để hệ thống tự động tính toán bảng lương cho tháng này.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedPayrolls.map((p, idx) => {
                      const u = p.nguoi_dung || ({} as any);
                      const deptName = u.don_vi_chinh?.ten_phong_ban || '—';
                      const stt = (currentPage - 1) * pageSize + idx + 1;
                      const ins = getInsuranceDetail(p);
                      const tax = getTaxAmount(p);
                      const primarySalary = p.luong_chinh ?? Math.max(0, Math.round((p.luong_co_ban || 0) * (p.he_so_luong ?? 1)) - (p.tong_giam_tru || 0));
                      const overtimePay = p.gio_giang?.thu_lao_vuot_gio ?? p.tien_vuot_gio ?? 0;
                      const overtimeHours = p.gio_giang?.gio_vuot_dinh_muc ?? p.so_tiet_vuot_gio ?? 0;
                      const accumulatedHours = p.gio_giang?.gio_quy_doi_tich_luy ?? p.so_tiet_thuc_day ?? 0;
                      const quotaHours = p.gio_giang?.dinh_muc_goc ?? p.so_tiet_nghia_vu ?? 0;
                      const grossIncome = p.tong_thu_nhap_gross ?? (primarySalary + (p.tong_phu_cap || 0) + overtimePay);
                      const netSalary = p.thuc_linh_net ?? p.thuc_linh ?? 0;
                      const computedAllowances = getAllowanceRows(p).reduce((sum, item) => sum + item.amount, 0);
                      const allowancesTotal = Number(p.tong_phu_cap || 0) || computedAllowances;
                      const statusInfo = STATUS_CONFIG[p.trang_thai || 'nhap'] || STATUS_CONFIG.nhap;

                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors whitespace-nowrap group"
                        >
                          {/* STT */}
                          <td className="py-3 px-1.5 text-center text-sm tabular-nums text-slate-400">
                            {stt}
                          </td>

                          {/* Cán Bộ / Giảng Viên */}
                          <td className="py-2.5 px-2.5 truncate">
                            <div className="flex items-center gap-2 min-w-0">
                              <UserAvatar
                                user={u}
                                name={u.ho_ten}
                                avatarUrl={u.anh_dai_dien}
                                staffCode={u.ma_can_bo || u.id}
                                size="sm"
                                shape="circle"
                              />
                              <div className="min-w-0 truncate leading-snug">
                                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate block">
                                  {u.ho_ten || '—'}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate" title={`${u.ma_can_bo || '—'} • ${deptName}`}>
                                  {u.ma_can_bo || '—'} • {deptName}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Lương Chính (Hệ Số) */}
                          <td className="py-2.5 px-2.5 truncate tabular-nums text-slate-800 dark:text-slate-200">
                            <span className="text-sm font-semibold block truncate">{formatVND(primarySalary)}</span>
                            <span className="text-slate-400 text-[11px] font-normal block truncate">
                              HS {p.he_so_luong ?? 0} • {p.so_cong_thuc_te ?? 0}/{p.so_cong_chuan ?? 22} công
                            </span>
                          </td>

                          {/* Tổng Phụ Cấp */}
                          <td className="py-2.5 px-2.5 truncate text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                            {formatVND(allowancesTotal)}
                          </td>

                          {/* Vượt Giờ Giảng Dạy */}
                          <td className="py-2.5 px-2.5 truncate tabular-nums text-amber-700 dark:text-amber-400">
                            <span className="text-sm font-semibold block truncate">+{formatVND(overtimePay)}</span>
                            <span className="text-slate-400 text-[11px] font-normal block truncate">
                              {accumulatedHours}/{quotaHours}h (+{overtimeHours}h vượt)
                            </span>
                          </td>

                          {/* Thu Nhập Gross */}
                          <td className="py-2.5 px-2.5 truncate text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatVND(grossIncome)}
                          </td>

                          {/* Bảo Hiểm & Thuế (xếp 2 dòng gọn, không bị cắt chữ) */}
                          <td className="py-2.5 px-2.5 truncate text-[11px] tabular-nums text-slate-500 dark:text-slate-400 leading-snug">
                            <span className="block truncate">BH: {formatVND(ins.total)}</span>
                            <span className="block truncate">Thuế: {formatVND(tax)}</span>
                          </td>

                          {/* Thực Lĩnh (Net) */}
                          <td className="py-2.5 px-2.5 truncate text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatVND(netSalary)}
                          </td>

                          {/* Trạng Thái */}
                          <td className="py-3 px-1.5 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${statusInfo.badgeCls}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dotColor}`}></span>
                              <span>{statusInfo.label}</span>
                            </span>
                          </td>

                          {/* Thao tác cá nhân */}
                          <td className="py-2.5 px-1.5 text-center">
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                onClick={() => setSelectedPayrollDetail(p)}
                                className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
                                title="Xem chi tiết phiếu lương"
                                type="button"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {canGeneratePayroll && p.trang_thai === 'nhap' && (
                                <button
                                  onClick={() => handleRecalculateSinglePayroll(p)}
                                  disabled={isSubmitting}
                                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/50 text-blue-600 dark:text-blue-400 transition-colors cursor-pointer disabled:opacity-40"
                                  title="Tính lại riêng phiếu lương này"
                                  type="button"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canLockOrUnlock && p.trang_thai === 'nhap' && (
                                <button
                                  onClick={() => handleLockSinglePayroll(p)}
                                  disabled={isSubmitting}
                                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 text-amber-600 dark:text-amber-400 transition-colors cursor-pointer disabled:opacity-40"
                                  title="Khóa sổ riêng phiếu lương này"
                                  type="button"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canLockOrUnlock && p.trang_thai === 'da_duyet' && (
                                <>
                                  <button
                                    onClick={() => handleOpenUnlockSinglePayroll(p)}
                                    disabled={isSubmitting}
                                    className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 text-amber-600 dark:text-amber-400 transition-colors cursor-pointer disabled:opacity-40"
                                    title="Mở khóa riêng phiếu lương này"
                                    type="button"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleMarkPayrollPaid(p.id)}
                                    disabled={isSubmitting}
                                    className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 transition-colors cursor-pointer disabled:opacity-40"
                                    title="Xác nhận đã chuyển lương cho người này"
                                    type="button"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Pagination & Counter Footer */}
            <ThanhPhanTrang
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredPayrolls.length}
              pageSize={pageSize}
              itemLabel="cán bộ giảng viên"
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: PHIẾU LƯƠNG CÁ NHÂN CỦA TÔI (Matching code.html)
         ========================================================================= */}
      {activeTab === 'my-payroll' && (
        <TabPhieuLuongCaNhan
          selectedMonth={selectedMonth}
          selectedYear={selectedYear}
          isLoading={isLoading}
          myPayroll={myPayroll}
          hasSelectedPayrollDetail={Boolean(selectedPayrollDetail)}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onCurrentMonth={handleCurrentMonth}
          onPrintPayslip={handlePrintPayslip}
          onRefresh={fetchData}
        />
      )}
      </div>

      {/* =========================================================================
          MODAL: XEM CHI TIẾT PHIẾU LƯƠNG CỦA CÁN BỘ (Matching code.html)
         ========================================================================= */}
      <ModalChiTietPhieuLuong
        selectedPayrollDetail={selectedPayrollDetail}
        canGeneratePayroll={canGeneratePayroll}
        canLockOrUnlock={canLockOrUnlock}
        isSubmitting={isSubmitting}
        onClose={() => setSelectedPayrollDetail(null)}
        onPrintPayslip={handlePrintPayslip}
        onRecalculateSingle={handleRecalculateSinglePayroll}
        onLockSingle={handleLockSinglePayroll}
        onOpenUnlockSingle={handleOpenUnlockSinglePayroll}
        onMarkPaid={handleMarkPayrollPaid}
      />

      <ModalKhoiTaoLuong
        isOpen={isGenerateModalOpen}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        selectedDepartment={selectedDepartment}
        departments={departments}
        isSubmitting={isSubmitting}
        onChangeMonth={setSelectedMonth}
        onChangeYear={setSelectedYear}
        onChangeDepartment={setSelectedDepartment}
        onClose={() => setIsGenerateModalOpen(false)}
        onSubmit={handleGeneratePayroll}
      />

      <ModalMoKhoaLuong
        isOpen={isUnlockModalOpen}
        selectedMonth={unlockTargetPayroll?.thang ?? selectedMonth}
        selectedYear={unlockTargetPayroll?.nam ?? selectedYear}
        targetLabel={
          unlockTargetPayroll
            ? `phiếu lương của ${unlockTargetPayroll.staffName} (Tháng ${unlockTargetPayroll.thang}/${unlockTargetPayroll.nam})`
            : undefined
        }
        unlockReason={unlockReason}
        isSubmitting={isSubmitting}
        onChangeReason={setUnlockReason}
        onClose={() => {
          setIsUnlockModalOpen(false);
          setUnlockReason('');
          setUnlockTargetPayroll(null);
        }}
        onSubmit={handleConfirmUnlock}
      />
    </div>
  );
};
