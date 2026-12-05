import React from 'react';
import {
  Plus,
  AlertCircle,
  Filter,
  RefreshCw,
  ChevronRight,
  Info,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/chung/NutBam';
import { DepartmentSelect } from '@/components/chung/ChonDonVi';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { SearchInput } from '@/components/chung/OTimKiem';
import { useTrangDonNghiPhep } from '@/hooks/useTrangDonNghiPhep';
import { ModalPheDuyetDon } from './components/ModalPheDuyetDon';
import { ModalTaoDonNghiPhep } from './components/ModalTaoDonNghiPhep';
import { ModalChiTietDonNghiPhep } from './components/ModalChiTietDonNghiPhep';
import { BangDanhSachDonNghiPhep } from './components/BangDanhSachDonNghiPhep';

// =============================================================================
// MAIN COMPONENT: LEAVE REQUESTS
// =============================================================================

export const LeaveRequests: React.FC = () => {
  const {
    currentUserId,
    canCreateLeave,
    departments,
    leaveBalance,
    schedules,
    shifts,
    teachers,
    loading,
    showAdvancedFilters,
    setShowAdvancedFilters,
    searchKeyword,
    setSearchKeyword,
    datePreset,
    setDatePreset,
    selectedDeptId,
    setSelectedDeptId,
    selectedType,
    setSelectedType,
    selectedWorkflowStatus,
    setSelectedWorkflowStatus,
    onlyMyApproval,
    setOnlyMyApproval,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    isCreateModalOpen,
    setIsCreateModalOpen,
    isDetailModalOpen,
    setIsDetailModalOpen,
    isApprovalModalOpen,
    selectedRequest,
    approvalAction,
    actionSubmitting,
    createReasonRef,
    isValidAttachmentUrl,
    getAttachmentFullUrl,
    isImageAttachment,
    getAttachmentFileName,
    handleOpenAttachment,
    canApproveRequest,
    canCancelRequest,
    getLatestApprovalNote,
    resolveDeptName,
    createFormData,
    setCreateFormData,
    createSubmitting,
    calculatedFormDays,
    loadRequests,
    loadMetadata,
    requestsError,
    metrics,
    filteredRequests,
    totalPages,
    paginatedRequests,
    openCreateModal,
    handleCreateSubmit,
    selectedApplicantBalance,
    loadingApplicantBalance,
    getApproverDisplayName,
    getStep1ApproverName,
    openDetailModal,
    openApprovalModal,
    getExpectedVersion,
    handleCloseApprovalModal,
    handleApprovalSubmit,
    handleCancelRequest,
    handleExportExcel,
  } = useTrangDonNghiPhep();

  return (
    <div className="flex flex-col w-full space-y-4 pb-24">
      {/* =========================================================================
          1. PAGE HEADER + ACTIONS
         ========================================================================= */}
      <PageHeader
        title="Quản Lý Đơn Xin Nghỉ Phép & Giải Trình"
        subtitle="Phê duyệt 2 cấp, theo dõi quỹ phép năm và đồng bộ lịch giảng dạy."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => {
                loadRequests();
                loadMetadata();
              }}
              disabled={loading}
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
              title="Làm mới bảng dữ liệu và số dư phép"
              type="button"
            >
              Làm mới
            </Button>
            <Button
              onClick={handleExportExcel}
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất dữ liệu Excel (.xlsx)"
              type="button"
            >
              Xuất Excel
            </Button>
            {canCreateLeave && (
              <Button
                onClick={openCreateModal}
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                type="button"
              >
                Tạo đơn phép
              </Button>
            )}
          </div>
        }
      />

      {/* =========================================================================
          2. FLUX SEPARATE STATS ROW
         ========================================================================= */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng đơn tháng',
            value: metrics.totalMonth,
            unit: 'đơn',
            subtext: 'Trong chu kỳ lọc',
            tone: 'neutral',
            active: selectedWorkflowStatus === 'all',
            onClick: () => setSelectedWorkflowStatus('all'),
          },
          {
            label: 'Chờ duyệt cấp 1',
            value: metrics.step1Count,
            unit: 'đơn',
            subtext: 'Trưởng đơn vị duyệt',
            tone: 'warning',
            active: selectedWorkflowStatus === 'step1',
            onClick: () => setSelectedWorkflowStatus((prev) => (prev === 'step1' ? 'all' : 'step1')),
          },
          {
            label: 'Chờ duyệt cấp 2',
            value: metrics.step2Count,
            unit: 'đơn',
            subtext: 'Ban Giám hiệu duyệt',
            tone: 'brand',
            active: selectedWorkflowStatus === 'step2',
            onClick: () => setSelectedWorkflowStatus((prev) => (prev === 'step2' ? 'all' : 'step2')),
          },
          {
            label: 'Đã phê duyệt',
            value: metrics.approvedCount,
            badge: `${metrics.approvalRate}%`,
            progress: metrics.approvalRate,
            tone: 'success',
            active: selectedWorkflowStatus === 'approved',
            onClick: () => setSelectedWorkflowStatus((prev) => (prev === 'approved' ? 'all' : 'approved')),
          },
          ...(leaveBalance && !leaveBalance.is_admin
            ? [
                {
                  label: `Phép năm ${leaveBalance.nam || new Date().getFullYear()}`,
                  value: `${leaveBalance.so_ngay_kha_dung ?? 0}/${leaveBalance.han_muc_phep_nam ?? 12}`,
                  unit: 'ngày',
                  subtext: 'Số ngày khả dụng',
                  tone: 'brand' as const,
                },
              ]
            : []),
        ]}
      />

      {/* =========================================================================
          3. MAIN LEAVE WORKSPACE CARD (FLUX STYLE)
         ========================================================================= */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
        {/* Compact Toolbar */}
        <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <SearchInput
              value={searchKeyword}
              onChange={setSearchKeyword}
              debounceMs={180}
              placeholder="Tìm theo tên, mã CB, môn học hoặc lý do..."
              className="relative flex-1 min-w-[200px]"
            />

            {/* Date Preset */}
            <div className="relative h-9 shrink-0">
              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as any)}
                className="h-9 appearance-none pl-3 pr-7 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium outline-none focus:border-brand-500 cursor-pointer"
                aria-label="Khoảng thời gian"
              >
                <option value="all">Tất cả thời gian</option>
                <option value="today">Hôm nay</option>
                <option value="week">Tuần này</option>
                <option value="month">Tháng này</option>
                <option value="semester">Học kỳ hiện tại</option>
              </select>
              <ChevronRight className="w-3.5 h-3.5 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Workflow Status */}
            <div className="relative h-9 shrink-0">
              <select
                value={selectedWorkflowStatus}
                onChange={(e) => setSelectedWorkflowStatus(e.target.value)}
                className="h-9 appearance-none pl-3 pr-7 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium outline-none focus:border-brand-500 cursor-pointer"
                aria-label="Trạng thái duyệt"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="unprocessed">Chưa xử lý (Chờ duyệt)</option>
                <option value="processed">Đã xử lý</option>
                <option value="step1">── Chờ duyệt Cấp 1</option>
                <option value="step2">── Chờ duyệt Cấp 2</option>
                <option value="approved">── Đã phê duyệt</option>
                <option value="rejected">── Từ chối</option>
                <option value="cancelled">── Đã hủy</option>
              </select>
              <ChevronRight className="w-3.5 h-3.5 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Expandable Advanced Filters Button */}
            {(() => {
              const extraCount =
                (selectedDeptId !== 'all' ? 1 : 0) +
                (selectedType !== 'all' ? 1 : 0) +
                (onlyMyApproval ? 1 : 0);
              return (
                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((prev) => !prev)}
                  className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium transition-colors shrink-0 ${
                    showAdvancedFilters || extraCount > 0
                      ? 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/50 dark:text-brand-300 dark:border-brand-800'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Bộ lọc</span>
                  {extraCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-brand-600 text-white text-[10px] font-semibold">
                      {extraCount}
                    </span>
                  )}
                </button>
              );
            })()}

            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-auto whitespace-nowrap">
              {filteredRequests.length} đơn
            </span>
          </div>

          {/* Expandable Secondary Filters Row */}
          {showAdvancedFilters && (
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5 text-xs animate-fade-in">
              <div className="w-full sm:w-56">
                <DepartmentSelect
                  departments={departments}
                  value={selectedDeptId === 'all' ? '' : selectedDeptId}
                  onChange={(val) => setSelectedDeptId(val || 'all')}
                  allowAll={true}
                  allLabel="-- Tất cả đơn vị --"
                  placeholder="Chọn Khoa / Đơn vị..."
                  size="sm"
                  className="w-full"
                />
              </div>

              <div className="relative w-full sm:w-56">
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full h-9 appearance-none px-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs outline-none focus:border-brand-500 cursor-pointer"
                >
                  <option value="all">-- Tất cả loại phép --</option>
                  <option value="nghi_phep">Nghỉ phép thường niên</option>
                  <option value="day_bu">Đăng ký dạy bù</option>
                  <option value="doi_ca">Đơn xin đổi ca dạy</option>
                  <option value="nghi_om">Nghỉ ốm / Thai sản</option>
                  <option value="viec_rieng">Việc riêng / Không lương</option>
                  <option value="giai_trinh_cong">Giải trình chấm công</option>
                  <option value="giai_trinh_thieu_check_out">Giải trình thiếu check-out</option>
                </select>
                <ChevronRight className="w-3.5 h-3.5 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <label className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyMyApproval}
                  onChange={(e) => setOnlyMyApproval(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-brand-600 focus:ring-0 cursor-pointer accent-brand-600"
                />
                <AlertCircle className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                <span className="text-slate-700 dark:text-slate-200 font-medium">Chỉ xem đơn cần tôi duyệt</span>
              </label>

              {(selectedDeptId !== 'all' || selectedType !== 'all' || selectedWorkflowStatus !== 'all' || onlyMyApproval || searchKeyword) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('');
                    setSelectedDeptId('all');
                    setSelectedType('all');
                    setSelectedWorkflowStatus('all');
                    setOnlyMyApproval(false);
                    setDatePreset('month');
                  }}
                  className="h-9 px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline ml-auto"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          )}
        </div>

        <BangDanhSachDonNghiPhep
          loading={loading}
          error={requestsError}
          onlyMyApproval={onlyMyApproval}
          filteredCount={filteredRequests.length}
          paginatedRequests={paginatedRequests}
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          resolveDeptName={resolveDeptName}
          isValidAttachmentUrl={isValidAttachmentUrl}
          canApproveRequest={canApproveRequest}
          canCancelRequest={canCancelRequest}
          getApproverDisplayName={getApproverDisplayName}
          getStep1ApproverName={getStep1ApproverName}
          getExpectedVersion={getExpectedVersion}
          onOpenDetail={openDetailModal}
          onOpenApproval={openApprovalModal}
          onCancelRequest={handleCancelRequest}
        />

        {/* Supplementary Policy Notice Footer inside Unified Card */}
        <div className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/40 px-4 py-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 shrink-0">
              <Info className="w-4 h-4" />
            </span>
            <div className="flex flex-col">
              <span className="text-xs text-slate-900 dark:text-slate-100 font-semibold">
                Quy định phê duyệt đơn nghỉ phép (Ban hành 2024)
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Đơn có thời gian nghỉ từ 3 ngày trở xuống do Trưởng đơn vị xét duyệt hoàn tất; đơn trên 3 ngày được trình Ban Giám hiệu phê chuẩn sau khi Trưởng đơn vị thông qua.
              </span>
            </div>
          </div>
          <button
            onClick={() => toast('Hệ thống đang tích hợp văn bản quy chế điện tử.', { icon: 'ℹ️' })}
            className="inline-flex items-center gap-1 text-xs text-brand-600 dark:text-brand-400 font-semibold hover:underline shrink-0 cursor-pointer"
            type="button"
          >
            <span>Xem toàn văn Quy chế</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <ModalTaoDonNghiPhep
        isOpen={isCreateModalOpen}
        leaveBalance={leaveBalance}
        createFormData={createFormData}
        setCreateFormData={setCreateFormData}
        calculatedFormDays={calculatedFormDays}
        schedules={schedules}
        shifts={shifts}
        teachers={teachers}
        currentUserId={currentUserId}
        createReasonRef={createReasonRef}
        createSubmitting={createSubmitting}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateSubmit}
      />

      <ModalChiTietDonNghiPhep
        isOpen={isDetailModalOpen}
        selectedRequest={selectedRequest}
        loadingApplicantBalance={loadingApplicantBalance}
        selectedApplicantBalance={selectedApplicantBalance}
        resolveDeptName={resolveDeptName}
        isValidAttachmentUrl={isValidAttachmentUrl}
        getAttachmentFullUrl={getAttachmentFullUrl}
        isImageAttachment={isImageAttachment}
        getAttachmentFileName={getAttachmentFileName}
        getApproverDisplayName={getApproverDisplayName}
        getLatestApprovalNote={getLatestApprovalNote}
        getExpectedVersion={getExpectedVersion}
        canApproveRequest={canApproveRequest}
        canCancelRequest={canCancelRequest}
        onClose={() => setIsDetailModalOpen(false)}
        onOpenAttachment={handleOpenAttachment}
        onOpenApproval={openApprovalModal}
        onCancelRequest={handleCancelRequest}
      />

      <ModalPheDuyetDon
        isOpen={isApprovalModalOpen}
        selectedRequest={selectedRequest}
        approvalAction={approvalAction}
        submitting={actionSubmitting}
        isValidAttachmentUrl={isValidAttachmentUrl}
        getAttachmentFullUrl={getAttachmentFullUrl}
        onOpenAttachment={handleOpenAttachment}
        onClose={handleCloseApprovalModal}
        onSubmit={handleApprovalSubmit}
      />
    </div>
  );
};
