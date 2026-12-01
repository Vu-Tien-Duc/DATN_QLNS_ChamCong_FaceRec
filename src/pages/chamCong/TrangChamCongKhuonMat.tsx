import React from 'react';
import {
  Camera,
  CameraOff,
  ScanFace,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Volume2,
  VolumeX,
  LogIn,
  LogOut,
  Zap,
  Sparkles,
  Maximize2,
  ShieldCheck,
  QrCode,
  Globe,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { audioFeedback } from '@/utils/amThanh';
import { useAuthStore } from '@/stores/useXacThucStore';
import { FaceAttendanceScannerModal } from '@/components/sinhTracHoc/ModalQuetChamCong';
import { FaceRegistrationModal } from '@/components/sinhTracHoc/ModalDangKyKhuonMat';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { useTrangChamCongKhuonMat } from '@/hooks/useTrangChamCongKhuonMat';
import { KhungDiemDanhTrucTuyenVaQr } from './components/KhungDiemDanhTrucTuyenVaQr';
import { KhungKetQuaVaLichSuKhuonMat } from './components/KhungKetQuaVaLichSuKhuonMat';

export const FaceAttendance: React.FC = () => {
  const {
    authUser,
    isScannerModalOpen,
    setIsScannerModalOpen,
    isEnrollModalOpen,
    setIsEnrollModalOpen,
    videoRef,
    isCameraActive,
    cameraLoading,
    isProcessing,
    allowPersonalCheckIn,
    allowKioskQrDisplay,
    attendanceMethod,
    setAttendanceMethod,
    actionType,
    setActionType,
    isAutoScan,
    setIsAutoScan,
    cooldownRemaining,
    isMuted,
    setIsMuted,
    lastResult,
    setLastResult,
    capturedPreview,
    setCapturedPreview,
    recentPunches,
    serviceHealth,
    khoiHomNay,
    scanStatus,
    loadKhoiHomNay,
    loadAiHealth,
    loadRecentHistory,
    startCamera,
    stopCamera,
    executePunch,
  } = useTrangChamCongKhuonMat();

  return (
    <div className="w-full space-y-5 pb-12 animate-fade-in">
      {/* =====================================================================
          1. HEADER CARD: TIÊU ĐỀ CHUẨN PAGEHEADER & THANH CÔNG CỤ TINH TẾ
      ===================================================================== */}
      <PageHeader
        title={allowPersonalCheckIn ? 'Điểm Danh Trực Tuyến & Sinh Trắc Học' : 'Trạm Phát Mã QR Cửa Phòng'}
        subtitle={
          allowPersonalCheckIn
            ? 'Hỗ trợ nhận diện khuôn mặt AI 512D, điểm danh trực tuyến kèm định vị GPS và quét mã QR động TOTP.'
            : 'Mô phỏng màn hình mã QR động đổi mỗi 20 giây đặt tại cửa phòng học / giảng đường để giảng viên quét điểm danh.'
        }
        icon={allowPersonalCheckIn ? <ScanFace className="w-5 h-5" /> : <QrCode className="w-5 h-5" />}
        badge={allowPersonalCheckIn ? 'Đa phương thức' : 'QR Kiosk 20s'}
        badgeVariant="brand"
        actions={
          <>
            <button
              type="button"
              onClick={loadAiHealth}
              title="Nhấn để kiểm tra lại kết nối máy chủ Face AI"
              className="h-9 flex items-center gap-1.5 px-3 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700/80 transition-colors cursor-pointer"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  serviceHealth?.status === 'ok' && serviceHealth?.ready !== false
                    ? 'bg-emerald-500 animate-pulse'
                    : serviceHealth?.status === 'ok'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-rose-500'
                }`}
              />
              <span className="text-slate-600 dark:text-slate-300">
                {serviceHealth?.status === 'ok' && serviceHealth?.ready !== false
                  ? 'AI Sẵn sàng'
                  : serviceHealth?.status === 'ok'
                    ? 'AI đang khởi tạo'
                    : 'Chưa kết nối AI'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsAutoScan(!isAutoScan)}
              className={`h-9 flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                isAutoScan
                  ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
              title="Bật hoặc tắt chế độ tự động quét khuôn mặt mỗi 2 giây"
            >
              <span className={`w-2 h-2 rounded-full ${isAutoScan ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              <Zap className="w-3.5 h-3.5" />
              <span>Tự động quét: {isAutoScan ? 'BẬT' : 'TẮT'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextMuted = !isMuted;
                setIsMuted(nextMuted);
                audioFeedback.setMuted(nextMuted);
              }}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title={isMuted ? 'Bật âm thanh phản hồi' : 'Tắt âm thanh phản hồi'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
            </button>

            <button
              type="button"
              onClick={() => {
                stopCamera();
                setIsScannerModalOpen(true);
              }}
              className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold transition-all cursor-pointer"
              title="Mở trình quét AI Face ID toàn màn hình với hiệu ứng Laser"
            >
              <Maximize2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              <span>Trình Quét HUD</span>
            </button>

            {['admin', 'bgh', 'tccb'].includes(authUser?.vai_tro_chinh || '') && (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setIsEnrollModalOpen(true);
                }}
                className="h-9 flex items-center gap-1.5 px-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                title="Đăng ký mẫu khuôn mặt 5 góc"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Đăng Ký 5 Góc</span>
              </button>
            )}
          </>
        }
      />

      {/* C1. BANNER KHỐI CA HÔM NAY */}
      {allowPersonalCheckIn && khoiHomNay && (
        <div
          className={`flex items-start gap-3 px-4 py-3 rounded-2xl border text-xs font-medium shadow-xs transition-all ${
            khoiHomNay.co_the_check_in
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : khoiHomNay.trang_thai === 'TOO_EARLY'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                : khoiHomNay.trang_thai === 'ALREADY_CHECKED_IN'
                  ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <span
            className={`mt-0.5 w-2.5 h-2.5 rounded-full shrink-0 ${
              khoiHomNay.co_the_check_in
                ? 'bg-emerald-500 animate-pulse'
                : khoiHomNay.trang_thai === 'TOO_EARLY'
                  ? 'bg-amber-400 animate-pulse'
                  : khoiHomNay.trang_thai === 'ALREADY_CHECKED_IN'
                    ? 'bg-sky-400'
                    : 'bg-slate-400'
            }`}
          />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {khoiHomNay.ca && (
                <span className="font-bold">🎯 {khoiHomNay.ca.ten_ca}</span>
              )}
              {khoiHomNay.ca && (
                <span className="opacity-80">
                  {khoiHomNay.ca.gio_bat_dau} – {khoiHomNay.ca.gio_ket_thuc}
                </span>
              )}
              {khoiHomNay.khoi && khoiHomNay.khoi.gio_bat_dau !== khoiHomNay.ca?.gio_bat_dau && (
                <span className="opacity-70">
                  (Khối: {khoiHomNay.khoi.gio_bat_dau} – {khoiHomNay.khoi.gio_ket_thuc})
                </span>
              )}
              {khoiHomNay.khoi && khoiHomNay.khoi.ds_lich_trinh_id.length > 1 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/60 dark:bg-black/20 font-semibold">
                  {khoiHomNay.khoi.ds_lich_trinh_id.length} ca liên tục
                </span>
              )}
              {khoiHomNay.khoi?.co_so && (
                <span className="opacity-70">📍 {khoiHomNay.khoi.co_so}</span>
              )}
              <span className="ml-auto font-semibold">
                {khoiHomNay.co_the_check_in
                  ? '✅ Có thể điểm danh'
                  : khoiHomNay.trang_thai === 'TOO_EARLY'
                    ? '⏳ Chưa đến giờ'
                    : khoiHomNay.trang_thai === 'ALREADY_CHECKED_IN'
                      ? '✔ Đã vào ca'
                      : khoiHomNay.thong_bao || khoiHomNay.trang_thai}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 1.5. CHỌN PHƯƠNG THỨC ĐIỂM DANH */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          {allowPersonalCheckIn && (
            <button
              type="button"
              onClick={() => setAttendanceMethod('face')}
              className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer ${
                attendanceMethod === 'face'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <ScanFace className="w-4 h-4" />
              <span>Face ID (AI 512D)</span>
            </button>
          )}

          {allowPersonalCheckIn && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setAttendanceMethod('online');
              }}
              className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer ${
                attendanceMethod === 'online'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>Điểm danh Trực tuyến (GPS)</span>
            </button>
          )}

          {(allowPersonalCheckIn || allowKioskQrDisplay) && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setAttendanceMethod('qr');
              }}
              className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer ${
                attendanceMethod === 'qr'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>{allowPersonalCheckIn ? 'Quét mã QR động (TOTP)' : 'Phát mã QR động (Kiosk 20s)'}</span>
            </button>
          )}
        </div>

        {!allowPersonalCheckIn && allowKioskQrDisplay && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Tài khoản Quản trị chỉ vận hành trạm Kiosk, không tự chấm công cá nhân</span>
          </span>
        )}
      </div>

      {/* 2. MAIN WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-5 lg:grid-cols-2 gap-6 items-start">
        <div className="xl:col-span-3 lg:col-span-1 space-y-4 min-w-0">
          {attendanceMethod !== 'face' ? (
            <KhungDiemDanhTrucTuyenVaQr
              mode={attendanceMethod}
              actionType={actionType}
              allowPersonalCheckIn={allowPersonalCheckIn}
              allowKioskQrDisplay={allowKioskQrDisplay}
              onChangeActionType={setActionType}
              onSuccess={(res) => {
                setLastResult(res);
                setCapturedPreview(null);
                loadRecentHistory();
                loadKhoiHomNay();
              }}
            />
          ) : allowPersonalCheckIn ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs flex flex-col items-center text-center gap-5">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80">
                <button
                  type="button"
                  onClick={() => setActionType('check_in')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    actionType === 'check_in'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Vào Ca (Check-in)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActionType('check_out')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    actionType === 'check_out'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Tan Ca (Check-out)</span>
                </button>
              </div>

              <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <ScanFace className="w-8 h-8" />
              </div>

              <div className="space-y-1.5 max-w-md">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Chấm Công Khuôn Mặt AI Face ID
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Mở trình quét Face ID nhanh với nhận diện 512D, kiểm tra thực thể sống (Liveness) và đối chiếu thông tin trước khi ghi nhận công.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsScannerModalOpen(true)}
                className="h-11 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md shadow-indigo-500/20 inline-flex items-center gap-2 transition-all cursor-pointer active:scale-95"
              >
                <Camera className="w-4 h-4" />
                <span>Điểm danh Face ID</span>
              </button>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => setActionType('check_in')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      actionType === 'check_in'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Vào Ca (Check-in)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionType('check_out')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      actionType === 'check_out'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Tan Ca (Check-out)</span>
                  </button>
                </div>

                {isCameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors cursor-pointer"
                    title="Tạm thời tắt Webcam"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    <span>Tắt Cam</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-semibold transition-colors cursor-pointer"
                    title="Bật Webcam để tiếp tục quét"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Mở Cam</span>
                  </button>
                )}
              </div>

              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover transform -scale-x-100 transition-opacity duration-300 ${
                    isCameraActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {isCameraActive && (
                  <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
                    <div className="relative w-52 h-64 sm:w-60 sm:h-72 transition-all duration-300">
                      <div
                        className={`absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 rounded-tl-xl transition-colors duration-300 ${
                          scanStatus.type === 'scanning'
                            ? 'border-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.8)]'
                            : scanStatus.type === 'success'
                            ? 'border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]'
                            : scanStatus.type === 'error'
                            ? 'border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.8)]'
                            : cooldownRemaining > 0
                            ? 'border-amber-400'
                            : 'border-white/50'
                        }`}
                      />
                      <div
                        className={`absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 rounded-tr-xl transition-colors duration-300 ${
                          scanStatus.type === 'scanning'
                            ? 'border-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.8)]'
                            : scanStatus.type === 'success'
                            ? 'border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]'
                            : scanStatus.type === 'error'
                            ? 'border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.8)]'
                            : cooldownRemaining > 0
                            ? 'border-amber-400'
                            : 'border-white/50'
                        }`}
                      />
                      <div
                        className={`absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 rounded-bl-xl transition-colors duration-300 ${
                          scanStatus.type === 'scanning'
                            ? 'border-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.8)]'
                            : scanStatus.type === 'success'
                            ? 'border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]'
                            : scanStatus.type === 'error'
                            ? 'border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.8)]'
                            : cooldownRemaining > 0
                            ? 'border-amber-400'
                            : 'border-white/50'
                        }`}
                      />
                      <div
                        className={`absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 rounded-br-xl transition-colors duration-300 ${
                          scanStatus.type === 'scanning'
                            ? 'border-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.8)]'
                            : scanStatus.type === 'success'
                            ? 'border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]'
                            : scanStatus.type === 'error'
                            ? 'border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.8)]'
                            : cooldownRemaining > 0
                            ? 'border-amber-400'
                            : 'border-white/50'
                        }`}
                      />

                      {scanStatus.type === 'scanning' && (
                        <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-indigo-400 to-transparent shadow-[0_0_12px_rgba(99,102,241,1)] animate-pulse" />
                      )}
                    </div>

                    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 max-w-[90%]">
                      <div
                        className={`px-4 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md border shadow-lg flex items-center gap-2 whitespace-nowrap transition-all ${
                          scanStatus.type === 'scanning'
                            ? 'bg-indigo-950/80 text-indigo-200 border-indigo-700/50'
                            : scanStatus.type === 'success'
                            ? 'bg-emerald-950/80 text-emerald-200 border-emerald-700/50'
                            : scanStatus.type === 'error'
                            ? 'bg-rose-950/80 text-rose-200 border-rose-700/50'
                            : cooldownRemaining > 0
                            ? 'bg-amber-950/80 text-amber-200 border-amber-700/50'
                            : 'bg-slate-900/80 text-slate-200 border-white/10'
                        }`}
                      >
                        {scanStatus.type === 'scanning' && <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-400 shrink-0" />}
                        {scanStatus.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        {scanStatus.type === 'error' && <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                        {scanStatus.type === 'idle' && cooldownRemaining === 0 && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                        )}
                        <span className="truncate">
                          {scanStatus.type === 'scanning'
                            ? 'Đang so khớp khuôn mặt...'
                            : cooldownRemaining > 0
                            ? `Chờ ${cooldownRemaining}s cho lượt tiếp theo`
                            : scanStatus.type === 'success'
                            ? scanStatus.message
                            : scanStatus.type === 'error'
                            ? scanStatus.message
                            : isAutoScan
                            ? 'Nhìn thẳng vào khung hình để điểm danh'
                            : 'Nhấn nút Điểm Danh hoặc phím Space'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {!isCameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950">
                    <div className="absolute inset-0 opacity-10 pointer-events-none">
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full border border-indigo-400/30" />
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border border-indigo-400/50" />
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-indigo-400/70" />
                    </div>
                    <div className="relative flex flex-col items-center gap-3">
                      <div className={`w-16 h-16 rounded-full flex items-center justify-center ${cameraLoading ? 'bg-brand-500/20 border border-brand-500/40' : 'bg-slate-700/60 border border-slate-600/60'}`}>
                        {cameraLoading ? (
                          <RefreshCw className="w-7 h-7 animate-spin text-brand-400" />
                        ) : (
                          <CameraOff className="w-7 h-7 text-slate-400" />
                        )}
                      </div>
                      <div className="text-center space-y-1">
                        <p className="font-bold text-sm text-white">
                          {cameraLoading ? 'Đang khởi động Camera...' : 'Camera chưa được bật'}
                        </p>
                        <p className="text-xs text-slate-400">
                          {cameraLoading ? 'Vui lòng chờ trong giây lát' : 'Nhấn nút bên dưới để bắt đầu nhận diện khuôn mặt'}
                        </p>
                      </div>
                      {!cameraLoading && (
                        <button
                          type="button"
                          onClick={startCamera}
                          disabled={cameraLoading}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-lg shadow-brand-900/40 transition-all cursor-pointer active:scale-95"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Bật Camera</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => executePunch(false)}
                  disabled={!isCameraActive || isProcessing || cooldownRemaining > 0}
                  className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  {isProcessing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <span>
                    {isProcessing
                      ? 'Đang Nhận Diện...'
                      : actionType === 'check_in'
                      ? 'Điểm Danh Ngay (Phím Space)'
                      : 'Tan Ca Ngay (Phím Space)'}
                  </span>
                </button>

                <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500 px-1">
                  <span>
                    {isAutoScan ? '● Chế độ tự động chụp khi có người' : 'Nhấn nút hoặc bấm phím Space để chụp'}
                  </span>
                  {['admin', 'bgh', 'tccb'].includes(authUser?.vai_tro_chinh || '') && (
                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        setIsEnrollModalOpen(true);
                      }}
                      className="text-brand-600 dark:text-brand-400 hover:underline font-medium cursor-pointer"
                    >
                      Đăng ký khuôn mặt mới
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <KhungKetQuaVaLichSuKhuonMat
          authUser={authUser}
          lastResult={lastResult}
          capturedPreview={capturedPreview}
          recentPunches={recentPunches}
          onRefreshHistory={loadRecentHistory}
        />
      </div>

      {/* Modal Trình Quét AI Face ID */}
      <FaceAttendanceScannerModal
        isOpen={isScannerModalOpen}
        mode={actionType === 'check_in' ? 'check-in' : 'check-out'}
        onClose={() => {
          setIsScannerModalOpen(false);
          if (!allowPersonalCheckIn) {
            startCamera();
          }
        }}
        onSuccess={() => {
          loadRecentHistory();
          loadKhoiHomNay();
        }}
      />

      {/* Modal Đăng Ký Khuôn Mặt 5 Góc */}
      <FaceRegistrationModal
        isOpen={isEnrollModalOpen}
        user={authUser}
        onClose={() => {
          setIsEnrollModalOpen(false);
          startCamera();
        }}
        onSuccess={() => {
          toast.success('Đã lưu mẫu khuôn mặt 5 góc thành công!');
          useAuthStore.getState().fetchMe?.();
        }}
      />
    </div>
  );
};

export default FaceAttendance;
