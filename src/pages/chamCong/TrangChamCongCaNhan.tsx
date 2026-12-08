import React from 'react';
import {
  Calendar,
  RefreshCw,
  ScanFace,
  QrCode,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Printer,
  Laptop,
  CalendarDays,
  CalendarRange,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '@/components/chung/OTimKiem';
import { getRoleLabel } from '@/utils/phanQuyen';
import { FaceAttendanceScannerModal } from '@/components/sinhTracHoc/ModalQuetChamCong';
import { useTrangChamCongCaNhan } from '@/hooks/useTrangChamCongCaNhan';
import { formatDateVN } from './components/chamCongCaNhan/chamCongCaNhan.helpers';
import { ModalChiTietChamCong } from './components/chamCongCaNhan/ModalChiTietChamCong';
import { ModalDiemDanhWebGps } from './components/chamCongCaNhan/ModalDiemDanhWebGps';
import { ModalQuetQrTotp } from './components/chamCongCaNhan/ModalQuetQrTotp';
import { ModalAnhMinhChung } from './components/chamCongCaNhan/ModalAnhMinhChung';
import { ModalGiaiTrinhThieuCheckOut } from './components/chamCongCaNhan/ModalGiaiTrinhThieuCheckOut';
import { BangVaLichChamCongCaNhan } from './components/chamCongCaNhan/BangVaLichChamCongCaNhan';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
// =============================================================================
// MAIN COMPONENT: ATTENDANCE ME
// =============================================================================

export const AttendanceMe: React.FC = () => {
  const {
    user,
    today,
    selectedMonth,
    selectedYear,
    viewMode,
    setViewMode,
    statusFilter,
    setStatusFilter,
    methodFilter,
    setMethodFilter,
    searchKeyword,
    setSearchKeyword,
    records,
    isLoading,
    liveClock,
    scannerMode,
    setScannerMode,
    selectedLog,
    setSelectedLog,
    previewImage,
    setPreviewImage,
    isManualModalOpen,
    setIsManualModalOpen,
    manualAction,
    setManualAction,
    isQrModalOpen,
    setIsQrModalOpen,
    qrInputToken,
    setQrInputToken,
    isSubmittingManual,
    coords,
    campusDistance,
    campusName,
    giaiTrinhModal,
    setGiaiTrinhModal,
    giaiTrinhLyDo,
    setGiaiTrinhLyDo,
    isSubmittingGiaiTrinh,
    explanationStatusByLogId,
    fetchMyAttendance,
    handlePrevMonth,
    handleNextMonth,
    handleResetToCurrentMonth,
    filteredRecords,
    stats,
    handleManualPunch,
    handleScanQrSubmit,
    handleSubmitGiaiTrinh,
    handlePrint,
    calendarDays,
  } = useTrangChamCongCaNhan();

  return (
    <div className="space-y-5 pb-24">
      {/* =====================================================================
          1. PERSONAL ATTENDANCE HEADER + QUICK PUNCH ACTIONS
      ===================================================================== */}
      <div className="pb-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar user={user} size="lg" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <span className="truncate">{user?.ho_ten || 'Cán Bộ Giảng Viên'}</span>
              {user?.ma_can_bo && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-mono font-medium shrink-0">
                  {user.ma_can_bo}
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
              <span>
                {user?.ten_phong_ban || (user as any)?.don_vi_chinh?.ten_phong_ban || 'Khoa / Đơn vị công tác'}
              </span>
              <span>•</span>
              <span className="text-brand-600 dark:text-brand-400 font-semibold">
                {getRoleLabel(user?.vai_tro_chinh)}
              </span>
              {campusDistance !== null && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <MapPin className="w-3 h-3" />
                    Cách trường ~{campusDistance}m
                  </span>
                </>
              )}
              <span>•</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">
                {liveClock} ({formatDateVN(today)})
              </span>
            </p>
          </div>
        </div>

        {/* Cụm nút hành động điểm danh nhanh */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setScannerMode('check-in')}
            className="h-9 inline-flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs px-3.5 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <ScanFace className="w-3.5 h-3.5" />
            <span>Vào ca (FaceID)</span>
          </button>

          <button
            onClick={() => setScannerMode('check-out')}
            className="h-9 inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold text-xs px-3.5 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <ScanFace className="w-3.5 h-3.5 text-cyan-300" />
            <span>Tan ca (FaceID)</span>
          </button>

          <button
            onClick={() => {
              setManualAction('check-in');
              setIsManualModalOpen(true);
            }}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            title="Điểm danh Web / GPS"
          >
            <Laptop className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Cổng Web</span>
          </button>

          <button
            onClick={() => setIsQrModalOpen(true)}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            title="Quét mã QR TOTP động"
          >
            <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Quét QR</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          2. HÀNG 4 THẺ KPI CHUẨN FACE ID
      ===================================================================== */}
      <CompactStatsBar
        items={[
          {
            label: 'Tỷ lệ chuyên cần',
            value: `${stats.attendanceRate}%`,
            badge: `${stats.totalAttended}/${stats.totalAttended + stats.absentCount} ngày`,
            progress: stats.attendanceRate,
            tone: 'success',
          },
          {
            label: 'Đi muộn / Về sớm',
            value: stats.lateCount,
            badge: `${stats.totalLateMinutes}p trễ`,
            subtext: 'tổng lượt đi muộn trong tháng',
            tone: 'warning',
          },
          {
            label: 'Giờ công tích lũy',
            value: stats.totalWorkHours,
            unit: 'giờ',
            badge: `${stats.totalTeachingPeriods} tiết`,
            subtext: 'công chuẩn & giờ giảng',
            tone: 'brand',
          },
          {
            label: 'Vắng / Nghỉ phép',
            value: stats.absentCount,
            badge: `${stats.excusedCount} có phép`,
            subtext: stats.absentCount > 0 ? 'cần đối soát công' : 'không có buổi vắng',
            tone: stats.fraudCount > 0 ? 'danger' : 'neutral',
          },
        ]}
      />

      {/* =====================================================================
          3. MAIN PERSONAL ATTENDANCE CARD (CHUẨN FACE ID)
      ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Hàng 1: Điều hướng tháng + Chuyển chế độ hiển thị + Xuất/In/Làm mới */}
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            <div className="flex items-center bg-slate-100/80 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200/80 dark:border-slate-700 h-9">
              <button
                onClick={handlePrevMonth}
                className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                title="Tháng trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Tháng {selectedMonth} / {selectedYear}</span>
              </div>
              <button
                onClick={handleNextMonth}
                className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                title="Tháng sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleResetToCurrentMonth}
              className="h-9 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Hôm nay
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            {/* Switcher chế độ hiển thị: Bảng vs Lịch */}
            <div className="flex items-center bg-slate-100/80 dark:bg-slate-800 p-1 rounded-xl h-9 gap-0.5">
              <button
                onClick={() => setViewMode('table')}
                className={`h-7 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Danh sách</span>
              </button>
              <button
                onClick={() => setViewMode('calendar')}
                className={`h-7 px-3 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Lịch tháng</span>
              </button>
            </div>

            <button
              onClick={handlePrint}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              title="In bảng công"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={fetchMyAttendance}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              title="Làm mới"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-500' : ''}`} />
            </button>
          </div>
        </div>

        {/* Hàng 2: Thanh tìm kiếm & bộ lọc trạng thái / phương thức */}
        <div className="px-3 sm:px-4 py-2.5 bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 flex-1 min-w-0">
            <SearchInput
              value={searchKeyword}
              onChange={setSearchKeyword}
              debounceMs={180}
              placeholder="Tìm ca, phòng, môn..."
              className="relative w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs"
              iconClassName="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            <CustomSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer shrink-0"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="on_time">Đúng giờ</option>
              <option value="late">Đi muộn</option>
              <option value="early_leave">Về sớm</option>
              <option value="thieu_check_out">Thiếu check-out</option>
              <option value="excused_absence">Nghỉ có phép</option>
              <option value="absent">Vắng mặt</option>
            </CustomSelect>

            <CustomSelect
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer shrink-0"
            >
              <option value="ALL">Tất cả phương thức</option>
              <option value="face_ai">FaceID</option>
              <option value="qr_code">Mã QR</option>
              <option value="gps_mobile">GPS Mobile</option>
              <option value="thu_cong_admin">Thủ công / Quản trị</option>
              <option value="system_auto">Hệ thống tự động</option>
            </CustomSelect>

            {(statusFilter !== 'ALL' || methodFilter !== 'ALL' || searchKeyword.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setMethodFilter('ALL');
                  setSearchKeyword('');
                }}
                className="h-9 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl border border-rose-200/80 dark:border-rose-800/70 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                Xóa lọc
              </button>
            )}
            </div>
          </div>

          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            Hiển thị <strong className="text-slate-800 dark:text-slate-200">{filteredRecords.length}</strong> / {records.length} bản ghi
          </span>
        </div>

        <BangVaLichChamCongCaNhan
          viewMode={viewMode}
          isLoading={isLoading}
          today={today}
          filteredRecords={filteredRecords}
          calendarDays={calendarDays}
          onSelectLog={setSelectedLog}
          onPreviewImage={setPreviewImage}
        />
      </div>

      {/* Modals */}
      <ModalChiTietChamCong
        selectedLog={selectedLog}
        explanationStatusByLogId={explanationStatusByLogId}
        onClose={() => setSelectedLog(null)}
        onOpenGiaiTrinh={(log) => {
          if (!log.id) return;
          setGiaiTrinhLyDo('');
          setGiaiTrinhModal({
            open: true,
            nhat_ky_id: String(log.id),
            ngay: String(log.ngay_cong || ''),
          });
        }}
        onPreviewImage={(url) => setPreviewImage(url)}
      />

      <ModalDiemDanhWebGps
        isOpen={isManualModalOpen}
        manualAction={manualAction}
        setManualAction={setManualAction}
        coords={coords}
        campusDistance={campusDistance}
        campusName={campusName}
        isSubmittingManual={isSubmittingManual}
        onClose={() => setIsManualModalOpen(false)}
        onConfirm={handleManualPunch}
      />

      <ModalQuetQrTotp
        isOpen={isQrModalOpen}
        qrInputToken={qrInputToken}
        setQrInputToken={setQrInputToken}
        isSubmittingManual={isSubmittingManual}
        onClose={() => setIsQrModalOpen(false)}
        onSubmit={handleScanQrSubmit}
      />

      <ModalAnhMinhChung
        previewImage={previewImage}
        onClose={() => setPreviewImage(null)}
      />

      {scannerMode && (
        <FaceAttendanceScannerModal
          isOpen={!!scannerMode}
          mode={scannerMode}
          onClose={() => setScannerMode(null)}
          onSuccess={() => {
            setScannerMode(null);
            fetchMyAttendance();
            toast.success('Chấm công khuôn mặt thành công!');
          }}
        />
      )}

      <ModalGiaiTrinhThieuCheckOut
        isOpen={giaiTrinhModal.open}
        ngay={giaiTrinhModal.ngay}
        giaiTrinhLyDo={giaiTrinhLyDo}
        setGiaiTrinhLyDo={setGiaiTrinhLyDo}
        isSubmittingGiaiTrinh={isSubmittingGiaiTrinh}
        onClose={() => setGiaiTrinhModal({ open: false, nhat_ky_id: '', ngay: '' })}
        onSubmit={handleSubmitGiaiTrinh}
      />
    </div>
  );
};
