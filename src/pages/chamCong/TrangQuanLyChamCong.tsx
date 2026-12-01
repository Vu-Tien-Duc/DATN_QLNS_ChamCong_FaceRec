import React from 'react';
import {
  RefreshCw,
  Filter,
  ShieldAlert,
  ChevronRight,
  PlayCircle,
  FilePlus,
  FileSpreadsheet,
} from 'lucide-react';
import { DepartmentSelect } from '@/components/chung/ChonDonVi';
import { Button } from '@/components/chung/NutBam';
import { SearchInput } from '@/components/chung/OTimKiem';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { hasRole } from '@/utils/phanQuyen';
import { useTrangQuanLyChamCong } from '@/hooks/useTrangQuanLyChamCong';
import { ModalChiTietDoiSoatChamCong } from './components/quanLyChamCong/ModalChiTietDoiSoatChamCong';
import { ModalHieuChinhBanGhi } from './components/quanLyChamCong/ModalHieuChinhBanGhi';
import { ModalQuetVangTuDong } from './components/quanLyChamCong/ModalQuetVangTuDong';
import { ModalDiemDanhBoSung } from './components/quanLyChamCong/ModalDiemDanhBoSung';
import { BangNhatKyChamCongToanTruong } from './components/quanLyChamCong/BangNhatKyChamCongToanTruong';

export const AttendanceManage: React.FC = () => {
  const {
    user,
    isLoading,
    totalCount,
    currentPage,
    setCurrentPage,
    limit,
    setLimit,
    totalPages,
    departments,
    userList,
    showAdvancedFilters,
    setShowAdvancedFilters,
    searchKeyword,
    setSearchKeyword,
    selectedDeptId,
    setSelectedDeptId,
    selectedStatus,
    setSelectedStatus,
    selectedMethod,
    setSelectedMethod,
    onlyFraud,
    setOnlyFraud,
    dateRangePreset,
    setDateRangePreset,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    selectedDetailLog,
    setSelectedDetailLog,
    adjustingLog,
    setAdjustingLog,
    isAbsentCronModalOpen,
    setIsAbsentCronModalOpen,
    isManualPunchModalOpen,
    setIsManualPunchModalOpen,
    brokenEvidence,
    setBrokenEvidence,
    adjustStatus,
    setAdjustStatus,
    adjustCheckIn,
    setAdjustCheckIn,
    adjustCheckOut,
    setAdjustCheckOut,
    adjustNote,
    setAdjustNote,
    adjustIsFraud,
    setAdjustIsFraud,
    adjustFraudReason,
    setAdjustFraudReason,
    isSubmittingAdjust,
    cronDate,
    setCronDate,
    cronResult,
    setCronResult,
    isRunningCron,
    manualUserId,
    setManualUserId,
    manualPunchType,
    setManualPunchType,
    isSubmittingManual,
    fetchAttendanceList,
    filteredRecords,
    stats,
    handleExportExcel,
    handleOpenAdjustModal,
    handleSaveAdjust,
    handleRunAbsentCron,
    handleManualSubmit,
  } = useTrangQuanLyChamCong();

  return (
    <div className="flex flex-col w-full space-y-4 pb-12 animate-fade-in">
      {/* 1. PAGE HEADER + ACTION BUTTONS */}
      <PageHeader
        title="Nhật Ký Điểm Danh Toàn Trường"
        subtitle="Theo dõi nhật ký điểm danh, đối soát ca làm việc và tổng hợp công nhật."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={fetchAttendanceList}
              disabled={isLoading}
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
              title="Làm mới dữ liệu"
            >
              Làm mới
            </Button>

            <Button
              onClick={handleExportExcel}
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất dữ liệu điểm danh ra file Excel (.xlsx)"
            >
              Xuất Excel
            </Button>

            {hasRole(user, ['admin', 'bgh']) && (
              <Button
                onClick={() => {
                  setCronResult(null);
                  setIsAbsentCronModalOpen(true);
                }}
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<PlayCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
              >
                Quét vắng
              </Button>
            )}

            {hasRole(user, ['admin', 'bgh', 'truong_khoa']) && (
              <Button
                onClick={() => setIsManualPunchModalOpen(true)}
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<FilePlus className="w-3.5 h-3.5" />}
              >
                Điểm danh bổ sung
              </Button>
            )}
          </div>
        }
      />

      {/* 2. HÀNG 4 THẺ KPI */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng lượt chấm',
            value: stats.total,
            subtext: 'bản ghi theo bộ lọc',
            tone: 'neutral',
            onClick: () => {
              setSelectedStatus('');
              setCurrentPage(1);
            },
          },
          {
            label: 'Đúng giờ',
            value: stats.onTime,
            badge: `${stats.onTimeRate}%`,
            progress: stats.onTimeRate,
            tone: 'success',
            onClick: () => {
              setSelectedStatus('on_time');
              setCurrentPage(1);
            },
          },
          {
            label: 'Đi muộn / Về sớm',
            value: stats.late + stats.early,
            subtext: `${stats.late} muộn · ${stats.early} về sớm`,
            tone: 'warning',
            onClick: () => {
              setSelectedStatus('late');
              setCurrentPage(1);
            },
          },
          {
            label: 'Vắng mặt',
            value: stats.absent,
            badge: stats.fraudCount > 0 ? `${stats.fraudCount} nghi vấn` : undefined,
            subtext: stats.absent > 0 ? 'cần đối soát' : 'đầy đủ nhân sự',
            tone: 'danger',
            onClick: () => {
              setSelectedStatus('absent');
              setCurrentPage(1);
            },
          },
        ]}
      />

      {/* 3. MAIN DATA TABLE WORKSPACE CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col w-full">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={searchKeyword}
              onChange={setSearchKeyword}
              debounceMs={180}
              placeholder="Tìm theo họ tên, mã CB, email, ca học..."
              className="relative flex-1 min-w-[200px]"
              iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />

            <div className="relative h-9">
              <select
                value={dateRangePreset}
                onChange={(e) => {
                  setDateRangePreset(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="h-9 appearance-none pl-3 pr-7 rounded-xl bg-slate-100/70 dark:bg-slate-800/70 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium outline-none focus:border-brand-500 cursor-pointer transition-all"
                aria-label="Khoảng thời gian"
              >
                <option value="all">Tất cả ngày</option>
                <option value="today">Hôm nay</option>
                <option value="yesterday">Hôm qua</option>
                <option value="week">Tuần này</option>
                <option value="month">Tháng này</option>
                <option value="custom">Tùy chọn ngày...</option>
              </select>
              <ChevronRight className="w-3 h-3 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative h-9">
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 appearance-none pl-3 pr-7 rounded-xl bg-slate-100/70 dark:bg-slate-800/70 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium outline-none focus:border-brand-500 cursor-pointer transition-all"
                aria-label="Trạng thái điểm danh"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="on_time">Đúng giờ</option>
                <option value="late">Đi muộn</option>
                <option value="early_leave">Về sớm</option>
                <option value="thieu_check_out">Thiếu check-out</option>
                <option value="excused_absence">Nghỉ có phép</option>
                <option value="absent">Vắng mặt</option>
              </select>
              <ChevronRight className="w-3 h-3 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {(() => {
              const extraCount = (selectedDeptId ? 1 : 0) + (selectedMethod ? 1 : 0) + (onlyFraud ? 1 : 0);
              const isOpen = showAdvancedFilters || dateRangePreset === 'custom';
              return (
                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((prev) => !prev)}
                  className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    isOpen || extraCount > 0
                      ? 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-800'
                      : 'bg-slate-100/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-transparent hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Bộ lọc</span>
                  {extraCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {extraCount}
                    </span>
                  )}
                </button>
              );
            })()}

            <div className="flex items-center gap-2 ml-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-medium whitespace-nowrap">
                {filteredRecords.length} / {totalCount} bản ghi
              </span>
            </div>
          </div>

          {(showAdvancedFilters || dateRangePreset === 'custom') && (
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5 text-xs animate-fade-in">
              <div className="w-full sm:w-56">
                <DepartmentSelect
                  departments={departments}
                  value={selectedDeptId}
                  onChange={(deptId) => {
                    setSelectedDeptId(deptId);
                    setCurrentPage(1);
                  }}
                  allowAll={true}
                  allLabel="-- Tất cả Khoa / Đơn vị --"
                  placeholder="Chọn Khoa / Đơn vị..."
                  size="sm"
                />
              </div>

              <div className="relative w-full sm:w-48">
                <select
                  value={selectedMethod}
                  onChange={(e) => {
                    setSelectedMethod(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full h-9 appearance-none px-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs outline-none focus:border-brand-500 cursor-pointer"
                >
                  <option value="">-- Tất cả phương thức --</option>
                  <option value="face_ai">Face ID AI</option>
                  <option value="system_auto">Hệ thống Tự động</option>
                  <option value="qr_code">Mã QR Động</option>
                  <option value="gps_mobile">Mobile GPS</option>
                  <option value="thu_cong_admin">Thủ công / Quản trị</option>
                </select>
                <ChevronRight className="w-3.5 h-3.5 rotate-90 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <label
                htmlFor="fraud-filter"
                className="h-9 inline-flex items-center gap-2 px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer select-none"
              >
                <input
                  id="fraud-filter"
                  type="checkbox"
                  checked={onlyFraud}
                  onChange={(e) => {
                    setOnlyFraud(e.target.checked);
                    setCurrentPage(1);
                  }}
                  className="w-3.5 h-3.5 rounded text-rose-600 focus:ring-0 cursor-pointer accent-rose-600"
                />
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="text-slate-700 dark:text-slate-200 font-medium">Nghi vấn gian lận</span>
              </label>

              {dateRangePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-xs"
                  />
                  <span className="text-slate-400">→</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-xs"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCurrentPage(1);
                      fetchAttendanceList();
                    }}
                    className="h-9 text-xs"
                  >
                    Áp dụng
                  </Button>
                </div>
              )}

              {(selectedDeptId || selectedStatus || selectedMethod || onlyFraud || dateRangePreset !== 'all' || searchKeyword) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('');
                    setSelectedDeptId('');
                    setSelectedStatus('');
                    setSelectedMethod('');
                    setOnlyFraud(false);
                    setDateRangePreset('all');
                    setCurrentPage(1);
                  }}
                  className="h-9 px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline ml-auto"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          )}
        </div>

        <BangNhatKyChamCongToanTruong
          user={user}
          isLoading={isLoading}
          filteredRecords={filteredRecords}
          brokenEvidence={brokenEvidence}
          onMarkEvidenceBroken={(id) => setBrokenEvidence((prev) => ({ ...prev, [id]: true }))}
          onSelectDetail={setSelectedDetailLog}
          onOpenAdjust={handleOpenAdjustModal}
          currentPage={currentPage}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setCurrentPage}
          onPageSizeChange={setLimit}
        />
      </div>

      {/* MODALS */}
      <ModalChiTietDoiSoatChamCong
        selectedDetailLog={selectedDetailLog}
        onClose={() => setSelectedDetailLog(null)}
      />

      <ModalHieuChinhBanGhi
        adjustingLog={adjustingLog}
        adjustStatus={adjustStatus}
        setAdjustStatus={setAdjustStatus}
        adjustCheckIn={adjustCheckIn}
        setAdjustCheckIn={setAdjustCheckIn}
        adjustCheckOut={adjustCheckOut}
        setAdjustCheckOut={setAdjustCheckOut}
        adjustNote={adjustNote}
        setAdjustNote={setAdjustNote}
        adjustIsFraud={adjustIsFraud}
        setAdjustIsFraud={setAdjustIsFraud}
        adjustFraudReason={adjustFraudReason}
        setAdjustFraudReason={setAdjustFraudReason}
        isSubmittingAdjust={isSubmittingAdjust}
        onClose={() => setAdjustingLog(null)}
        onSave={handleSaveAdjust}
      />

      <ModalQuetVangTuDong
        isOpen={isAbsentCronModalOpen}
        cronDate={cronDate}
        setCronDate={setCronDate}
        cronResult={cronResult}
        isRunningCron={isRunningCron}
        onClose={() => setIsAbsentCronModalOpen(false)}
        onRun={handleRunAbsentCron}
      />

      <ModalDiemDanhBoSung
        isOpen={isManualPunchModalOpen}
        userList={userList}
        manualUserId={manualUserId}
        setManualUserId={setManualUserId}
        manualPunchType={manualPunchType}
        setManualPunchType={setManualPunchType}
        isSubmittingManual={isSubmittingManual}
        onClose={() => setIsManualPunchModalOpen(false)}
        onSubmit={handleManualSubmit}
      />
    </div>
  );
};
