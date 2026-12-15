import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/useXacThucStore';
import { departmentApi } from '../services/phongBan.api';
import { DepartmentItem } from '../components/chung/ChonDonVi';
import {
  payrollApi,
  PayrollRecord,
  PayrollSummaryData,
} from '../services/phieuLuong.api';
import { hasRole, isAdmin } from '../utils/phanQuyen';
import { isSystemAdminUser } from '../pages/tienLuong/components/phieuLuong.helpers';
import { useThaoTacPhieuLuong } from './useThaoTacPhieuLuong';

// Hook điều phối tải bảng lương, chọn kỳ tháng/năm, lọc/phân trang, tổng hợp KPI và ghép hook thao tác lương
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

  const canGeneratePayroll = useMemo(() => hasRole(user, ['admin', 'ke_toan']), [user]);
  const canLockOrUnlock = useMemo(() => hasRole(user, ['admin', 'bgh', 'ke_toan']), [user]);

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

  useEffect(() => {
    const fetchDepts = async () => {
      try {
        const res = await departmentApi.getDepartmentsFlat();
        const list = Array.isArray(res.data) ? res.data : [];
        setDepartments(list);
      } catch {
        // Bỏ qua lỗi phụ tải danh mục đơn vị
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
            don_vi_id: selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined,
            trang_thai: selectedStatus !== 'ALL' ? selectedStatus : undefined,
          }),
          payrollApi.getPayrollSummary(
            selectedMonth,
            selectedYear,
            selectedDepartment && selectedDepartment !== 'ALL' ? selectedDepartment : undefined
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
    const nonAdminPayrolls = payrolls.filter((p) => !isSystemAdminUser(p.nguoi_dung));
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
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleCurrentMonth = () => {
    const now = new Date();
    setSelectedMonth(now.getMonth() + 1);
    setSelectedYear(now.getFullYear());
  };

  const actionHook = useThaoTacPhieuLuong({
    selectedMonth,
    selectedYear,
    selectedDepartment,
    searchKeyword,
    summary,
    myPayroll,
    onMutatedSuccess: fetchData,
  });

  const hasApprovedPayrolls = useMemo(
    () => payrolls.some((p) => p.trang_thai === 'da_duyet'),
    [payrolls]
  );

  const kpiSource = useMemo(() => {
    if (activeTab === 'my-payroll') {
      return myPayroll ? [myPayroll] : [];
    }
    return filteredPayrolls;
  }, [activeTab, myPayroll, filteredPayrolls]);

  const totalNet = useMemo(
    () => kpiSource.reduce((sum, p) => sum + Number(p.thuc_linh_net ?? p.thuc_linh ?? 0), 0),
    [kpiSource]
  );
  const totalGross = useMemo(
    () =>
      kpiSource.reduce(
        (sum, p) =>
          sum +
          Number(
            p.tong_thu_nhap_gross ??
              Number(p.luong_chinh ?? 0) +
                Number(p.tong_phu_cap ?? 0) +
                Number(p.gio_giang?.thu_lao_vuot_gio ?? p.tien_vuot_gio ?? 0)
          ),
        0
      ),
    [kpiSource]
  );
  const totalOvertime = useMemo(
    () =>
      kpiSource.reduce(
        (sum, p) => sum + Number(p.gio_giang?.thu_lao_vuot_gio ?? p.tien_vuot_gio ?? 0),
        0
      ),
    [kpiSource]
  );
  const totalOvertimeHours = useMemo(
    () =>
      kpiSource.reduce(
        (sum, p) => sum + Number(p.gio_giang?.gio_vuot_dinh_muc ?? p.so_tiet_vuot_gio ?? 0),
        0
      ),
    [kpiSource]
  );
  const totalDeductions = useMemo(
    () =>
      kpiSource.reduce(
        (sum, p) =>
          sum +
          Number(p.bao_hiem?.tong_bao_hiem ?? p.dong_bao_hiem ?? 0) +
          Number(p.thue_tncn?.tien_thue ?? p.thue_thu_nhap_ca_nhan ?? 0),
        0
      ),
    [kpiSource]
  );
  const kpiCount = kpiSource.length;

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
    filteredPayrolls,
    totalPages,
    paginatedPayrolls,
    hasApprovedPayrolls,
    kpiCount,
    totalNet,
    totalGross,
    totalOvertime,
    totalOvertimeHours,
    totalDeductions,
    fetchData,
    handlePrevMonth,
    handleNextMonth,
    handleCurrentMonth,
    ...actionHook,
  };
}
