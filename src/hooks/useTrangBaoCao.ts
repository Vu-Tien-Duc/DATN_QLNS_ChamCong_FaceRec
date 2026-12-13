import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import { departmentApi } from '@/services/phongBan.api';
import type { DepartmentItem } from '@/types/index';
import { hasRole, normalizeRoleKey } from '@/utils/phanQuyen';
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';
import {
  reportApi,
  AttendanceReportSummary,
  MonthlyReportResponse,
  ExportReportDataResponse,
} from '@/services/baoCao.api';
import {
  REPORT_CHART_COLORS,
  isSystemAdminUser,
  exportFullReportExcel,
} from '@/pages/baoCao/components/xuatBaoCaoExcel';

export function useTrangBaoCao() {
  const { user } = useAuthStore();

  // Filter States
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'staff-summary' | 'dept-comparison'>('staff-summary');

  // Loading & Data States (SWR: hiện ngay dữ liệu cũ nếu đã từng xem bộ lọc này)
  const initialReportKey = `bao-cao:${now.getMonth() + 1}:${now.getFullYear()}:ALL`;
  const initialExportSnap = getPageCache<ExportReportDataResponse>(initialReportKey);
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialExportSnap);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const [summaryData] = useState<AttendanceReportSummary | null>(null);
  const [monthlyData] = useState<MonthlyReportResponse | null>(null);
  const [exportData, setExportData] = useState<ExportReportDataResponse | null>(() => initialExportSnap);

  // Search keyword in table
  const [tableSearchKeyword, setTableSearchKeyword] = useState<string>('');
  const [previewSheet, setPreviewSheet] = useState<'attendance' | 'leaves' | 'staff' | 'daily'>('staff');

  useEffect(() => {
    const fetchDepts = async () => {
      try {
        const res = await departmentApi.getDepartmentsFlat();
        const depts = res.data || [];
        setDepartments(Array.isArray(depts) ? depts : []);
      } catch (err) {
        console.error('Lỗi khi tải danh sách phòng ban:', err);
      }
    };
    fetchDepts();
  }, []);

  const canViewAllDepts = useMemo(() => {
    if (!user) return false;
    const perms = Array.isArray((user as any).quyen_han) ? (user as any).quyen_han : [];
    return (
      perms.includes('CONG:XEM_TOAN_TRUONG') ||
      hasRole(user, ['admin', 'bgh', 'tccb', 'ke_toan'])
    );
  }, [user]);

  const scopedDepartments = useMemo(() => {
    if (canViewAllDepts || !user || departments.length === 0) return departments;

    const normUuid = (val: unknown): string => String(val || '').trim().toLowerCase();
    const leaderRoleSet = new Set([
      'truong_khoa',
      'pho_khoa',
      'truong_bo_mon',
      'pho_bo_mon',
      'truong_phong',
      'pho_phong',
    ]);
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const seedIds = new Set<string>();

    const primaryRole = normalizeRoleKey(user.vai_tro_chinh);
    const primaryDeptId = normUuid(
      typeof user.don_vi_chinh_id === 'object' && user.don_vi_chinh_id !== null
        ? (user.don_vi_chinh_id as any).id
        : user.don_vi_chinh_id
    );
    if (leaderRoleSet.has(primaryRole) && primaryDeptId) {
      seedIds.add(primaryDeptId);
    }

    if (Array.isArray(user.danh_sach_vai_tro)) {
      user.danh_sach_vai_tro.forEach((r: any) => {
        if (!r) return;
        const code = normalizeRoleKey(r.ma_vai_tro);
        if (!leaderRoleSet.has(code)) return;
        const tuNgay = r.tu_ngay ? String(r.tu_ngay).slice(0, 10) : '';
        const denNgay = r.den_ngay ? String(r.den_ngay).slice(0, 10) : '';
        if (tuNgay && tuNgay > todayIso) return;
        if (denNgay && denNgay < todayIso) return;
        const deptId = normUuid(
          typeof r.don_vi_id === 'object' && r.don_vi_id !== null
            ? r.don_vi_id.id
            : r.don_vi_id
        ) || primaryDeptId;
        if (deptId) seedIds.add(deptId);
      });
    }

    if (seedIds.size === 0 && primaryDeptId) {
      seedIds.add(primaryDeptId);
    }
    if (seedIds.size === 0) return [];

    // Mở rộng đệ quy toàn bộ bộ môn con thuộc các đơn vị quản lý
    const allowedIds = new Set<string>(seedIds);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const d of departments) {
        const deptKey = normUuid(d.id);
        const parentId = normUuid(
          typeof d.don_vi_cha_id === 'object' && d.don_vi_cha_id !== null
            ? (d.don_vi_cha_id as any).id
            : d.don_vi_cha_id
        );
        if (parentId && allowedIds.has(parentId) && deptKey && !allowedIds.has(deptKey)) {
          allowedIds.add(deptKey);
          expanded = true;
        }
      }
    }

    return departments.filter((d) => allowedIds.has(normUuid(d.id)));
  }, [canViewAllDepts, user, departments]);

  const fetchReports = useCallback(async () => {
    const deptKey = selectedDeptId && selectedDeptId !== 'ALL' ? selectedDeptId : 'ALL';
    const reportCacheKey = `bao-cao:${selectedMonth}:${selectedYear}:${deptKey}`;
    const cachedReport = getPageCache<ExportReportDataResponse>(reportCacheKey);
    if (cachedReport) {
      setExportData(cachedReport);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    try {
      const deptParam = selectedDeptId && selectedDeptId !== 'ALL' ? selectedDeptId : undefined;
      const exportResult = await reportApi.getExportReportData({
        thang: selectedMonth,
        nam: selectedYear,
        don_vi_id: deptParam,
      });
      setExportData(exportResult);
      setPageCache(reportCacheKey, exportResult);
    } catch (err: any) {
      console.error('Lỗi khi tải dữ liệu báo cáo:', err);
      if (!cachedReport) {
        toast.error(err.response?.data?.message || 'Không thể tải dữ liệu báo cáo thống kê.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [selectedMonth, selectedYear, selectedDeptId]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const kpis = useMemo(() => {
    if (exportData?.tong_quan) {
      const overview = exportData.tong_quan;
      const totalShifts = Number(overview.tong_so_ca || 0);
      const onTimeCount = Number(overview.so_lan_dung_gio || 0);
      const lateCount = Number(overview.so_lan_di_muon || 0);
      const earlyLeaveCount = Number(overview.so_lan_ve_som || 0);
      const absentCount = Number(overview.so_lan_vang_mat || 0);
      const excusedAbsenceCount = Number(overview.so_lan_co_phep || 0);
      const thieuCheckOutCount = Number(overview.so_lan_thieu_check_out || 0);
      const attendanceRate = totalShifts > 0
        ? Math.min(100, Math.max(0, Math.round(((onTimeCount + excusedAbsenceCount) / totalShifts) * 100)))
        : 0;
      const lateRate = totalShifts > 0
        ? Math.min(100, Math.max(0, Math.round(((lateCount + earlyLeaveCount) / totalShifts) * 100)))
        : 0;

      return {
        totalShifts,
        onTimeCount,
        lateCount,
        earlyLeaveCount,
        absentCount,
        excusedAbsenceCount,
        thieuCheckOutCount,
        approvedLeaveDays: Number(overview.so_ngay_nghi_phep_da_duyet || 0),
        attendanceRate,
        lateRate,
      };
    }

    if (!summaryData) {
      return {
        totalShifts: 0,
        onTimeCount: 0,
        lateCount: 0,
        earlyLeaveCount: 0,
        absentCount: 0,
        excusedAbsenceCount: 0,
        thieuCheckOutCount: 0,
        approvedLeaveDays: 0,
        attendanceRate: 0,
        lateRate: 0,
      };
    }

    const {
      totalRecords: totalShifts,
      onTimeCount,
      lateCount,
      earlyLeaveCount,
      absentCount,
      excusedAbsenceCount,
      thieuCheckOutCount = 0,
      approvedLeaveDays,
    } = summaryData;

    const valid = onTimeCount + excusedAbsenceCount;
    const attendanceRate = totalShifts > 0 ? Math.round((valid / totalShifts) * 100) : 0;
    const lateRate = totalShifts > 0 ? Math.round(((lateCount + earlyLeaveCount) / totalShifts) * 100) : 0;

    return {
      totalShifts,
      onTimeCount,
      lateCount,
      earlyLeaveCount,
      absentCount,
      excusedAbsenceCount,
      thieuCheckOutCount,
      approvedLeaveDays,
      attendanceRate,
      lateRate,
    };
  }, [summaryData, exportData]);

  const pieData = useMemo(() => {
    if (exportData?.tong_quan) {
      const overview = exportData.tong_quan;
      return [
        { name: 'Đúng Giờ', value: Number(overview.so_lan_dung_gio || 0), color: REPORT_CHART_COLORS.onTime },
        { name: 'Đi Muộn', value: Number(overview.so_lan_di_muon || 0), color: REPORT_CHART_COLORS.late },
        { name: 'Về Sớm', value: Number(overview.so_lan_ve_som || 0), color: REPORT_CHART_COLORS.early },
        { name: 'Nghỉ Có Phép', value: Number(overview.so_lan_co_phep || 0), color: REPORT_CHART_COLORS.excused },
        { name: 'Vắng Mặt', value: Number(overview.so_lan_vang_mat || 0), color: REPORT_CHART_COLORS.absent },
        { name: 'Thiếu Check-out', value: Number(overview.so_lan_thieu_check_out || 0), color: REPORT_CHART_COLORS.missingCheckout },
      ].filter((item) => item.value > 0);
    }

    if (!summaryData) return [];
    return [
      { name: 'Đúng Giờ', value: summaryData.onTimeCount, color: REPORT_CHART_COLORS.onTime },
      { name: 'Đi Muộn', value: summaryData.lateCount, color: REPORT_CHART_COLORS.late },
      { name: 'Về Sớm', value: summaryData.earlyLeaveCount, color: REPORT_CHART_COLORS.early },
      { name: 'Nghỉ Có Phép', value: summaryData.excusedAbsenceCount, color: REPORT_CHART_COLORS.excused },
      { name: 'Vắng Mặt', value: summaryData.absentCount, color: REPORT_CHART_COLORS.absent },
      { name: 'Thiếu Check-out', value: summaryData.thieuCheckOutCount || 0, color: REPORT_CHART_COLORS.missingCheckout },
    ].filter((item) => item.value > 0);
  }, [summaryData, exportData]);

  const weeklyChartData = useMemo(() => {
    if (exportData?.thong_ke_theo_ngay?.length) {
      const buckets = [
        { name: 'Tuần 1', total: 0, onTime: 0, excused: 0, late: 0 },
        { name: 'Tuần 2', total: 0, onTime: 0, excused: 0, late: 0 },
        { name: 'Tuần 3', total: 0, onTime: 0, excused: 0, late: 0 },
        { name: 'Tuần 4', total: 0, onTime: 0, excused: 0, late: 0 },
        { name: 'Tuần 5', total: 0, onTime: 0, excused: 0, late: 0 },
      ];

      exportData.thong_ke_theo_ngay.forEach((day: any) => {
        const parts = String(day.ngay || '').split('/');
        const dayNumber = Number(parts[0]);
        const bucketIndex = Number.isFinite(dayNumber) && dayNumber > 0
          ? Math.min(4, Math.floor((dayNumber - 1) / 7))
          : 0;
        buckets[bucketIndex].total += Number(day.tong_so_ca || 0);
        buckets[bucketIndex].onTime += Number(day.so_lan_dung_gio || 0);
        buckets[bucketIndex].excused += Number(day.so_lan_co_phep || 0);
        buckets[bucketIndex].late += Number(day.so_lan_di_muon || 0);
      });

      return buckets
        .filter((bucket) => bucket.total > 0)
        .map((bucket) => ({
          name: bucket.name,
          subLabel: '',
          'Tỷ Lệ Chuyên Cần (%)': bucket.total > 0
            ? Math.round(((bucket.onTime + bucket.excused) / bucket.total) * 100)
            : 0,
          'Đi Muộn (%)': bucket.total > 0 ? Math.round((bucket.late / bucket.total) * 100) : 0,
          'Tổng Số Lượt': bucket.total,
        }));
    }

    if (!summaryData?.weeklyTrend || summaryData.weeklyTrend.length === 0) {
      return [];
    }
    return summaryData.weeklyTrend.map((w) => ({
      name: w.label,
      subLabel: w.subLabel,
      'Tỷ Lệ Chuyên Cần (%)': w.rate,
      'Đi Muộn (%)': w.lateRate || 0,
      'Tổng Số Lượt': w.total,
    }));
  }, [summaryData, exportData]);

  const filteredStaffList = useMemo(() => {
    const rawList = monthlyData?.report || exportData?.thong_ke_nhan_su || [];
    const nonAdminList = rawList.filter((item: any) => !isSystemAdminUser(item));
    if (!tableSearchKeyword.trim()) return nonAdminList;
    const kw = tableSearchKeyword.toLowerCase();
    return nonAdminList.filter((item: any) => {
      const name = (item.ho_ten || '').toLowerCase();
      const email = (item.email || '').toLowerCase();
      const code = (item.ma_can_bo || '').toLowerCase();
      const dept = (item.ten_phong_ban || '').toLowerCase();
      return name.includes(kw) || email.includes(kw) || code.includes(kw) || dept.includes(kw);
    });
  }, [monthlyData, exportData, tableSearchKeyword]);

  const departmentStats = useMemo(() => {
    const rawStaff = exportData?.thong_ke_nhan_su || [];
    const staff = rawStaff.filter((s: any) => !isSystemAdminUser(s));
    const deptMap: Record<string, { totalShifts: number; onTime: number; late: number; count: number }> = {};

    staff.forEach((s) => {
      const dName = s.ten_phong_ban || 'Chưa phân bổ';
      if (!deptMap[dName]) {
        deptMap[dName] = { totalShifts: 0, onTime: 0, late: 0, count: 0 };
      }
      deptMap[dName].totalShifts += s.tong_so_ca || 0;
      deptMap[dName].onTime += (s.so_lan_dung_gio || 0) + (s.so_lan_co_phep || 0);
      deptMap[dName].late += (s.so_lan_di_muon || 0) + (s.so_lan_ve_som || 0);
      deptMap[dName].count += 1;
    });

    return Object.entries(deptMap)
      .map(([deptName, val]) => {
        const calculatedRate = val.totalShifts > 0 ? Math.round((val.onTime / val.totalShifts) * 100) : 0;
        const rate = Number.isFinite(calculatedRate)
          ? Math.min(100, Math.max(0, calculatedRate))
          : 0;
        return {
          name: deptName,
          totalStaff: val.count,
          totalShifts: val.totalShifts,
          onTimeRate: rate,
          lateShifts: val.late,
        };
      })
      .sort((a, b) => b.onTimeRate - a.onTimeRate);
  }, [exportData]);

  const handleExportFullExcel = () =>
    exportFullReportExcel({
      exportData,
      selectedMonth,
      selectedYear,
      setIsExporting,
    });

  return {
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
    selectedDeptId,
    setSelectedDeptId,
    activeTab,
    setActiveTab,
    isLoading,
    isExporting,
    exportData,
    tableSearchKeyword,
    setTableSearchKeyword,
    previewSheet,
    setPreviewSheet,
    canViewAllDepts,
    scopedDepartments,
    fetchReports,
    kpis,
    pieData,
    weeklyChartData,
    filteredStaffList,
    departmentStats,
    handleExportFullExcel,
  };
}
