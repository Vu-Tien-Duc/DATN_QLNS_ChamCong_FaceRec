import React from 'react';
import {
  Play,
  Lock,
  Unlock,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  CreditCard,
  Receipt,
  Calculator,
} from 'lucide-react';
import { Button } from '../../components/chung/NutBam';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { formatVND } from '../../utils/dinhDang';
import { useTrangPhieuLuong } from '../../hooks/useTrangPhieuLuong';
import { ModalKhoiTaoLuong, ModalMoKhoaLuong } from './components/ModalKhoiTaoVaMoKhoaLuong';
import { TabPhieuLuongCaNhan } from './components/TabPhieuLuongCaNhan';
import { ModalChiTietPhieuLuong } from './components/ModalChiTietPhieuLuong';
import { BangLuongToanTruong } from './components/BangLuongToanTruong';
import { BangCongThucTinhLuongTongQuat } from './components/BangCongThucTinhLuong';

export const Payroll: React.FC = () => {
  const [showFormulaGuide, setShowFormulaGuide] = React.useState(false);
  const {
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
    handleExportExcel,
    handlePrintPayslip,
    handleGeneratePayroll,
    handleToggleLockPayroll,
    handleLockSinglePayroll,
    handleOpenUnlockSinglePayroll,
    handleRecalculateSinglePayroll,
    handleConfirmUnlock,
    handleMarkPayrollPaid,
  } = useTrangPhieuLuong();

  return (
    <div className="space-y-4" data-purpose="payroll-management-dashboard">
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

            <Button
              onClick={() => setShowFormulaGuide((prev) => !prev)}
              variant="outline"
              size="sm"
              leftIcon={<Calculator className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
              type="button"
            >
              {showFormulaGuide ? 'Ẩn công thức' : 'Công thức tính lương'}
            </Button>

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
                      leftIcon={
                        summary?.da_khoa ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />
                      }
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

      <CompactStatsBar
        items={[
          {
            label: 'Thực chi (NET)',
            value: formatVND(totalNet),
            badge: activeTab === 'my-payroll' ? 'Cá nhân' : `${kpiCount} CB`,
            subtext: 'Sau khấu trừ thuế & BH',
            tone: 'success',
          },
          {
            label: 'Tổng GROSS',
            value: formatVND(totalGross),
            badge: `T${selectedMonth}/${selectedYear}`,
            subtext: 'Tổng thu nhập trước thuế',
            tone: 'brand',
          },
          {
            label: 'Thù lao vượt giờ',
            value: formatVND(totalOvertime),
            subtext:
              totalOvertimeHours > 0
                ? `Tổng +${totalOvertimeHours} giờ chuẩn vượt`
                : 'Phụ cấp vượt định mức giảng dạy',
            tone: 'warning',
          },
          {
            label: 'Thuế & BHXH',
            value: formatVND(totalDeductions),
            subtext: 'BHXH (8%), BHYT (1.5%), BHTN (1%), TNCN',
            tone: 'neutral',
          },
        ]}
      />

      <BangCongThucTinhLuongTongQuat
        isOpen={showFormulaGuide}
        onToggle={() => setShowFormulaGuide((prev) => !prev)}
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

        {activeTab === 'all-payrolls' && (
          <BangLuongToanTruong
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            searchKeyword={searchKeyword}
            setSearchKeyword={setSearchKeyword}
            selectedDepartment={selectedDepartment}
            setSelectedDepartment={setSelectedDepartment}
            selectedStatus={selectedStatus}
            setSelectedStatus={setSelectedStatus}
            departments={departments}
            isLoading={isLoading}
            paginatedPayrolls={paginatedPayrolls}
            filteredCount={filteredPayrolls.length}
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            setCurrentPage={setCurrentPage}
            setPageSize={setPageSize}
            canGeneratePayroll={canGeneratePayroll}
            canLockOrUnlock={canLockOrUnlock}
            isSubmitting={isSubmitting}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onCurrentMonth={handleCurrentMonth}
            onRefresh={fetchData}
            onViewDetail={setSelectedPayrollDetail}
            onRecalculateSingle={handleRecalculateSinglePayroll}
            onLockSingle={handleLockSinglePayroll}
            onOpenUnlockSingle={handleOpenUnlockSinglePayroll}
            onMarkPaid={handleMarkPayrollPaid}
          />
        )}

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
