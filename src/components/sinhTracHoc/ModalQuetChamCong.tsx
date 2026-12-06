import React from 'react';
import {
  ScanFace,
  AlertCircle,
  Loader2,
  Sparkles,
  X,
  LogIn,
  LogOut,
  Zap,
  RefreshCw,
} from 'lucide-react';
import { isSuperAdmin } from '@/utils/phanQuyen';
import { useQuetChamCong } from '@/hooks/useQuetChamCong';
import { Portal } from '../chung/CongDichChuyen';
import { PopupXacNhanChamCong } from './quetChamCong/HopThoaiXacNhanChamCong';

export type { AttendanceSuccessInfo } from './quetChamCong/veKhungHudQuetChamCong';

export interface FaceAttendanceScannerModalProps {
  isOpen: boolean;
  mode?: 'check-in' | 'check-out';
  onClose: () => void;
  onSuccess?: () => void;
}

export const FaceAttendanceScannerModal: React.FC<FaceAttendanceScannerModalProps> = ({
  isOpen,
  mode: initialMode = 'check-in',
  onClose,
  onSuccess,
}) => {
  const {
    authUser,
    activeMode,
    setActiveMode,
    videoRef,
    overlayCanvasRef,
    isCameraActive,
    cameraLoading,
    submitting,
    faceDetected,
    statusText,
    errorMsg,
    showMesh,
    setShowMesh,
    checkingRegistration,
    isNotRegistered,
    isFaceMismatch,
    mismatchMessage,
    successInfo,
    countdown,
    confirming,
    startCamera,
    handleCancelPopup,
    handleConfirmAttendance,
    handleRetryScan,
    executeAttendanceVerification,
  } = useQuetChamCong({
    isOpen,
    initialMode,
    onClose,
    onSuccess,
  });

  if (!isOpen) return null;

  const isCheckIn = activeMode === 'check-in';

  return (
    <Portal>
      <div
        data-camera-modal="true"
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
      >
        {successInfo ? (
          <PopupXacNhanChamCong
            successInfo={successInfo}
            isCheckIn={isCheckIn}
            confirming={confirming}
            countdown={countdown}
            onCancel={handleCancelPopup}
            onConfirm={handleConfirmAttendance}
          />
        ) : (
          /* ══════════════════════════════════════════════════════════════
              GIAO DIỆN QUÉT CAMERA (HUD 3D MESH & LASER SCAN)
             ══════════════════════════════════════════════════════════════ */
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-3xl p-6 text-white shadow-2xl shadow-black/60 ring-1 ring-white/10 max-w-xl w-full relative overflow-hidden flex flex-col gap-4 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-indigo-500/20 relative z-10">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-inner border ${
                    isCheckIn
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                  }`}
                >
                  <ScanFace className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black tracking-tight text-white">
                      {isCheckIn ? 'Quét Khuôn Mặt Vào Ca (Check-in)' : 'Quét Khuôn Mặt Tan Ca (Check-out)'}
                    </h2>
                  </div>
                  <p className="text-xs text-indigo-200/70 mt-0.5">
                    Nhìn thẳng vào camera, AI tự động quét và xác thực danh tính
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowMesh(!showMesh)}
                  className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    showMesh
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                  }`}
                  title="Bật/Tắt lưới 3D FaceLandmarks"
                >
                  <Sparkles className="w-4 h-4" />
                </button>

                <button
                  onClick={onClose}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white transition-all cursor-pointer"
                  title="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Chuyển đổi nhanh Chế độ Vào Ca / Tan Ca */}
            <div className="flex rounded-xl bg-white/5 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setActiveMode('check-in')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  isCheckIn
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Vào Ca (Check-in)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('check-out')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  !isCheckIn
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Tan Ca (Check-out)</span>
              </button>
            </div>

            {/* Khung Camera hoặc Màn hình Chưa đăng ký */}
            {checkingRegistration ? (
              <div className="aspect-[4/3] min-h-[320px] w-full rounded-2xl bg-black/60 border-2 border-indigo-500/30 flex flex-col items-center justify-center gap-3 p-8 text-center">
                <Loader2 className="w-10 h-10 animate-spin text-indigo-400" />
                <p className="text-sm font-bold text-slate-200">Đang kiểm tra dữ liệu Face ID...</p>
              </div>
            ) : isNotRegistered ? (
              <div className="aspect-[4/3] min-h-[320px] w-full rounded-2xl bg-gradient-to-b from-amber-950/40 via-slate-900 to-black border-2 border-amber-500/40 flex flex-col items-center justify-center gap-4 p-8 text-center shadow-2xl relative overflow-hidden">
                <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border-2 border-amber-400/50 flex items-center justify-center text-amber-300 shadow-xl shadow-amber-500/20 animate-bounce">
                  <AlertCircle className="w-8 h-8" />
                </div>
                <div className="space-y-1.5 max-w-sm">
                  <h3 className="text-base font-black text-white">Chưa có dữ liệu Face ID</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Tài khoản của bạn ({authUser?.ho_ten}) chưa được đăng ký mẫu khuôn mặt 5 góc trên hệ thống.
                  </p>
                  {isSuperAdmin(authUser) ? (
                    <p className="text-[11px] text-cyan-200 font-medium bg-cyan-500/10 p-2 rounded-xl border border-cyan-500/20">
                      👉 Bạn có quyền Quản trị viên: Vui lòng truy cập trang "Đăng Ký Face ID" để thu thập mẫu khuôn mặt 5 góc.
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-200 font-medium bg-amber-500/10 p-2 rounded-xl border border-amber-500/20">
                      👉 Cán bộ / Giảng viên không thể tự đăng ký. Vui lòng liên hệ Quản trị viên (Admin) hoặc Ban Giám Hiệu để được đăng ký mẫu khuôn mặt trước khi điểm danh.
                    </p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-all cursor-pointer shadow-lg"
                >
                  Đã Hiểu & Đóng Lại
                </button>
              </div>
            ) : (
              <div className="relative aspect-[4/3] min-h-[320px] w-full rounded-2xl overflow-hidden bg-black border-2 border-indigo-500/40 flex items-center justify-center shadow-2xl">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover -scale-x-100 ${isCameraActive ? 'block' : 'hidden'}`}
                />

                <canvas
                  ref={overlayCanvasRef}
                  className={`absolute inset-0 w-full h-full pointer-events-none ${isCameraActive ? 'block' : 'hidden'}`}
                />

                {isCameraActive && (
                  <div className="absolute top-3 left-4 right-4 z-10 pointer-events-none flex items-center justify-between">
                    <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2">
                      <Zap className={`w-3.5 h-3.5 animate-pulse ${isCheckIn ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <span className="text-xs font-bold text-white">{statusText}</span>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                        faceDetected
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-500/20 text-slate-400 border-white/10'
                      }`}
                    >
                      {faceDetected ? 'Face Locked' : 'Searching...'}
                    </span>
                  </div>
                )}

                {cameraLoading && (
                  <div className="flex flex-col items-center justify-center gap-3 text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                    <p className="text-xs font-medium">Đang khởi động webcam...</p>
                  </div>
                )}

                {!cameraLoading && !isCameraActive && errorMsg && (
                  <div className="flex flex-col items-center justify-center gap-3 text-center px-6">
                    <AlertCircle className="w-9 h-9 text-rose-400" />
                    <p className="text-xs font-semibold text-rose-200 max-w-xs leading-relaxed">
                      {errorMsg}
                    </p>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử mở lại Camera</span>
                    </button>
                  </div>
                )}

                {submitting && (
                  <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center gap-3 text-white z-20 px-4 text-center">
                    <Loader2 className="w-10 h-10 animate-spin text-cyan-400" />
                    <p className="text-xs font-black tracking-wider uppercase text-cyan-200">
                      {statusText || 'Đang quét & nhận diện khuôn mặt...'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Cảnh báo không khớp khuôn mặt */}
            {isFaceMismatch && !isNotRegistered && (
              <div className="p-3 bg-rose-500/15 border-2 border-rose-500/40 rounded-2xl flex items-center justify-between gap-3 text-rose-200 animate-fadeIn">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  <div className="text-xs leading-tight">
                    <strong className="block text-rose-300">
                      {/liveness|tư thế|thử thách|nhìn thẳng/i.test(mismatchMessage)
                        ? 'Xác thực người thật chưa hoàn tất'
                        : 'Khuôn mặt không khớp!'}
                    </strong>
                    <span>{mismatchMessage || 'Vui lòng đúng chủ tài khoản điểm danh.'}</span>
                  </div>
                </div>
                <button
                  onClick={handleRetryScan}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử lại</span>
                </button>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-indigo-500/20">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
              >
                Đóng
              </button>

              <button
                onClick={() => executeAttendanceVerification()}
                disabled={submitting || !isCameraActive}
                className={`px-5 py-2.5 rounded-xl font-black text-xs transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50 ${
                  isCheckIn
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
                    : 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/30'
                }`}
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isCheckIn ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>Chụp & Xác Nhận Ngay</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Portal>
  );
};
