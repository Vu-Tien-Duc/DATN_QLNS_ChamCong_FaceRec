import React from 'react';
import {
  Printer,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { DepartmentSelect } from '@/components/chung/ChonDonVi';
import { useTrangBaoCao } from '@/hooks/useTrangBaoCao';
import { BieuDoBaoCao } from './components/BieuDoBaoCao';
import { CacTabDuLieuBaoCao } from './components/CacTabDuLieuBaoCao';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
export const Reports: React.FC = () => {
  const {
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
  } = useTrangBaoCao();

  return (
    <div className="w-full space-y-4 pb-12 animate-fade-in">
      {/* 1. PAGE HEADER + ACTIONS */}
      <PageHeader
        title="Báo Cáo & Thống Kê Chuyên Sâu"
        subtitle={`Tháng ${String(selectedMonth).padStart(2, '0')}/${selectedYear} • Tổng hợp chuyên cần, đi muộn, nghỉ phép và xuất Excel gồm 5 trang tính.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CustomSelect
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="h-9 px-3 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:border-brand-500 cursor-pointer"
              aria-label="Tháng báo cáo"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </CustomSelect>

            <CustomSelect
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-9 px-3 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:border-brand-500 cursor-pointer"
              aria-label="Năm báo cáo"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </CustomSelect>

            <div className="w-48 sm:w-56">
              <DepartmentSelect
                departments={scopedDepartments}
                value={selectedDeptId || 'ALL'}
                onChange={(val) => setSelectedDeptId(!val || val === 'ALL' ? '' : val)}
                placeholder="Chọn đơn vị..."
                allLabel={canViewAllDepts ? 'Toàn Trường (Tất cả)' : 'Tất cả đơn vị quản lý'}
                allowAll={true}
                size="sm"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchReports}
              disabled={isLoading}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              Làm mới
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              leftIcon={<Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
            >
              In báo cáo
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleExportFullExcel}
              disabled={isExporting || isLoading}
              leftIcon={<FileSpreadsheet className={`w-3.5 h-3.5 ${isExporting ? 'animate-bounce' : ''}`} />}
            >
              {isExporting ? 'Đang xuất Excel...' : 'Xuất Excel (5 trang tính)'}
            </Button>
          </div>
        }
      />

      {/* 2. FLUX SEPARATE STATS ROW */}
      <CompactStatsBar
        items={[
          {
            label: 'Tỷ lệ chuyên cần',
            value: `${kpis.attendanceRate}%`,
            badge: `${kpis.onTimeCount}/${kpis.totalShifts} đúng giờ`,
            progress: Number(kpis.attendanceRate) || 0,
            tone: 'success',
          },
          { label: 'Tổng số ca', value: kpis.totalShifts, unit: 'lượt', subtext: 'Trong kỳ báo cáo', tone: 'brand' },
          { label: 'Đi muộn / Về sớm', value: kpis.lateCount + kpis.earlyLeaveCount, badge: `${kpis.lateRate}%`, subtext: 'Cần lưu ý kỷ luật', tone: 'warning' },
          { label: 'Vắng không phép', value: kpis.absentCount, badge: `${kpis.approvedLeaveDays}d phép`, subtext: 'Không có đơn duyệt', tone: 'danger' },
        ]}
      />

      {/* 3. MAIN REPORTS CARD: CHARTS + DETAILED TABS (FLUX STYLE) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <BieuDoBaoCao
          isLoading={isLoading}
          weeklyChartData={weeklyChartData}
          pieData={pieData}
          kpis={kpis}
        />

        <CacTabDuLieuBaoCao
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          tableSearchKeyword={tableSearchKeyword}
          setTableSearchKeyword={setTableSearchKeyword}
          previewSheet={previewSheet}
          setPreviewSheet={setPreviewSheet}
          isLoading={isLoading}
          isExporting={isExporting}
          filteredStaffList={filteredStaffList}
          departmentStats={departmentStats}
          exportData={exportData}
          onExportFullExcel={handleExportFullExcel}
        />
      </div>
    </div>
  );
};

export default Reports;
