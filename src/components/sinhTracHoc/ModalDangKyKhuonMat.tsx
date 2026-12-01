import React from 'react';
import {
  Camera,
  CheckCircle,
  AlertCircle,
  Sparkles,
  Upload,
  X,
  Trash2,
  Loader2,
  ShieldCheck,
  RotateCcw,
  ScanFace,
  Zap,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { Portal } from '@/components/chung/CongDichChuyen';
import { useDangKyKhuonMat } from '@/hooks/useDangKyKhuonMat';
import { ANGLES_CONFIG } from './dangKyKhuonMat/huongDanKhuonMat.helpers';
import { KhungTaiAnhThuCong } from './dangKyKhuonMat/KhungTaiAnhThuCong';
import { BangHuongDanVaMauDaChup } from './dangKyKhuonMat/BangHuongDanVaMauDaChup';
import { BangKetQuaKiemThuAi } from './dangKyKhuonMat/BangKetQuaKiemThuAi';

export interface FaceRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: any;
  employee?: any;
  initialMode?: 'enroll' | 'test';
  onSuccess?: () => void;
}

export const FaceRegistrationModal: React.FC<FaceRegistrationModalProps> = ({
  isOpen,
  onClose,
  user,
  employee,
  initialMode = 'enroll',
  onSuccess,
}) => {
  const currentEmployee = user || employee;

  const {
    videoRef,
    canvasRef,
    overlayCanvasRef,
    authUser,
    canTestRecognition,
    activeStep,
    currentAngleObj,
    capturedImages,
    capturedCount,
    allAnglesDone,
    isCurrentAngleCaptured,
    stepSuccessFlash,
    initialWarmupSeconds,
    isCameraActive,
    currentDetectedPose,
    faceInFrame,
    autoScanEnabled,
    setAutoScanEnabled,
    submitting,
    deleting,
    errorMsg,
    duplicateConflict,
    tabMode,
    setTabMode,
    consentAgreed,
    setConsentAgreed,
    mainMode,
    testResult,
    isTestingRecognition,
    telemetry,
    executeTestRecognition,
    handleRetryTest,
    triggerCaptureCurrentAngle,
    handleSelectStep,
    handleRetakeCurrentAngle,
    handleRetakeSpecificAngle,
    handleRetakeAllAngles,
    handleManualUpload,
    handleRemoveAngle,
    handleSaveAllAngles,
    handleDeleteFace,
    switchToTestMode,
    switchToEnrollMode,
  } = useDangKyKhuonMat({
    isOpen,
    initialMode,
    currentEmployee,
    onClose,
    onSuccess,
  });

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        data-camera-modal="true"
        onClick={onClose}
        className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
      >
        <canvas ref={canvasRef} className="hidden" />

        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        >
          {/* ── HEADER GỌN SÁNG ĐỒNG BỘ ─────────────────────────────────── */}
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200/60 dark:border-brand-800/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                {mainMode === 'enroll' ? (
                  <ScanFace className="w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                    {mainMode === 'enroll'
                      ? 'Đăng ký khuôn mặt 5 góc'
                      : 'Kiểm thử nhận diện AI'}
                  </h2>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                    {mainMode === 'enroll' ? 'ArcFace 512D' : 'FAISS Realtime'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {currentEmployee?.ho_ten || 'Nhân sự'}
                  </span>
                  {currentEmployee?.ma_can_bo && (
                    <>
                      {' · '}
                      <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
                        {currentEmployee.ma_can_bo}
                      </span>
                    </>
                  )}
                  {(currentEmployee?.ten_phong_ban || currentEmployee?.don_vi_chinh?.ten_phong_ban) && (
                    <> · {currentEmployee.ten_phong_ban || currentEmployee.don_vi_chinh?.ten_phong_ban}</>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800 p-0.5">
                <button
                  type="button"
                  onClick={switchToEnrollMode}
                  className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                    mainMode === 'enroll'
                      ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Đăng ký</span>
                </button>
                {canTestRecognition && (
                  <button
                    type="button"
                    onClick={switchToTestMode}
                    className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      mainMode === 'test'
                        ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <ScanFace className="w-3.5 h-3.5" />
                    <span>Kiểm thử</span>
                  </button>
                )}
              </div>

              {mainMode === 'enroll' && (
                <div className="hidden sm:flex items-center gap-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTabMode('camera')}
                    className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1 cursor-pointer ${
                      tabMode === 'camera'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                    title="Chụp qua Webcam"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Webcam</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTabMode('upload')}
                    className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1 cursor-pointer ${
                      tabMode === 'upload'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                    title="Tải ảnh 5 góc"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Tải ảnh</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── BODY CUỘN GỌN ──────────────────────────────────────────── */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4 custom-scrollbar">
            {mainMode === 'enroll' ? (
              <div className="grid grid-cols-5 gap-1.5">
                {ANGLES_CONFIG.map((ang, idx) => {
                  const isCaptured = Boolean(capturedImages[ang.key]);
                  const isCurrent = activeStep === idx && tabMode === 'camera';
                  const IconComponent = ang.icon;

                  return (
                    <button
                      key={ang.key}
                      type="button"
                      onClick={() => handleSelectStep(idx)}
                      className={`h-8 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                        isCurrent
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 shadow-2xs'
                          : isCaptured
                          ? 'border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isCaptured ? (
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <IconComponent className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{ang.label.split('. ')[1]}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-brand-50/70 dark:bg-brand-950/30 border border-brand-200/70 dark:border-brand-800/50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ScanFace className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                  <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
                    <strong className="font-semibold text-slate-900 dark:text-white">Kiểm thử nhận diện:</strong> Đưa khuôn mặt vào khung hình để đối soát trực tiếp trên FAISS.
                  </p>
                </div>
                <span className="hidden sm:inline-block text-[11px] font-mono font-semibold text-brand-700 dark:text-brand-300 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-brand-200/70 dark:border-brand-800 shrink-0">
                  Cosine ≥ 0.45
                </span>
              </div>
            )}

            {mainMode === 'enroll' && tabMode === 'upload' ? (
              <KhungTaiAnhThuCong
                capturedImages={capturedImages}
                onManualUpload={handleManualUpload}
                onRemoveAngle={handleRemoveAngle}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center">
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

                    {mainMode === 'enroll' && initialWarmupSeconds > 0 && isCameraActive && (
                      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-20 pointer-events-none">
                        <span className="text-5xl font-black text-white animate-pulse">{initialWarmupSeconds}</span>
                        <span className="text-xs font-semibold text-slate-200">Chuẩn bị nhìn thẳng vào camera...</span>
                      </div>
                    )}

                    {mainMode === 'enroll' && stepSuccessFlash && (
                      <div className="absolute inset-0 bg-emerald-600/25 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-20 pointer-events-none animate-fadeIn">
                        <div className="w-14 h-14 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xl">
                          <CheckCircle className="w-8 h-8" />
                        </div>
                        <span className="text-sm font-bold text-white drop-shadow">Đã chụp {stepSuccessFlash}!</span>
                      </div>
                    )}

                    {!isCameraActive && (
                      <div className="flex flex-col items-center justify-center p-8 text-center gap-2.5">
                        <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
                        <p className="text-xs text-slate-300 font-medium">Đang khởi động webcam...</p>
                      </div>
                    )}
                  </div>

                  {mainMode === 'enroll' ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex-wrap">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            allAnglesDone || isCurrentAngleCaptured
                              ? 'bg-emerald-500'
                              : isCameraActive
                              ? 'bg-brand-500 animate-pulse'
                              : 'bg-slate-400'
                          }`}
                        />
                        {allAnglesDone ? (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                            Đã đủ 5/5 góc
                          </span>
                        ) : isCurrentAngleCaptured ? (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                            Đã hoàn thành góc này
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                            {currentDetectedPose}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAutoScanEnabled(!autoScanEnabled)}
                          className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            autoScanEnabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          Tự động: {autoScanEnabled ? 'BẬT' : 'TẮT'}
                        </button>

                        {isCurrentAngleCaptured ? (
                          <button
                            type="button"
                            onClick={handleRetakeCurrentAngle}
                            className="h-8 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold text-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Chụp lại góc này</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={triggerCaptureCurrentAngle}
                            disabled={!isCameraActive}
                            className="h-8 px-3.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs transition-colors shadow-2xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Chụp góc này</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">Trạng thái:</span>
                        <span className="text-xs font-semibold text-brand-600 dark:text-brand-400 truncate">
                          {isTestingRecognition
                            ? 'Đang đối soát AI...'
                            : testResult
                            ? (testResult.khop_khuon_mat ? 'Đã nhận diện thành công' : 'Chưa trùng khớp')
                            : faceInFrame
                            ? 'Đã phát hiện khuôn mặt'
                            : 'Chờ khuôn mặt vào khung...'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={testResult ? handleRetryTest : executeTestRecognition}
                        disabled={!isCameraActive || isTestingRecognition}
                        className="h-8 px-3.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs transition-colors shadow-2xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                      >
                        {isTestingRecognition ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang quét...</span>
                          </>
                        ) : testResult ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Quét lại</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5" />
                            <span>Quét ngay</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-3">
                  {mainMode === 'enroll' ? (
                    <BangHuongDanVaMauDaChup
                      activeStep={activeStep}
                      currentAngleObj={currentAngleObj}
                      isCurrentAngleCaptured={isCurrentAngleCaptured}
                      allAnglesDone={allAnglesDone}
                      capturedCount={capturedCount}
                      capturedImages={capturedImages}
                      telemetry={telemetry}
                      onSelectStep={handleSelectStep}
                      onRetakeCurrentAngle={handleRetakeCurrentAngle}
                      onRetakeAllAngles={handleRetakeAllAngles}
                      onRetakeSpecificAngle={handleRetakeSpecificAngle}
                      onRemoveAngle={handleRemoveAngle}
                    />
                  ) : (
                    <BangKetQuaKiemThuAi
                      isTestingRecognition={isTestingRecognition}
                      testResult={testResult}
                      currentEmployee={currentEmployee}
                      isCameraActive={isCameraActive}
                      onRetryTest={handleRetryTest}
                      onExecuteTestRecognition={executeTestRecognition}
                      onSwitchToEnroll={switchToEnrollMode}
                    />
                  )}
                </div>
              </div>
            )}

            {mainMode === 'enroll' && (
              <label className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 cursor-pointer text-[11.5px] text-slate-600 dark:text-slate-300 select-none leading-relaxed">
                <input
                  type="checkbox"
                  checked={consentAgreed}
                  onChange={(e) => setConsentAgreed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-brand-600 focus:ring-brand-500 cursor-pointer"
                />
                <span>
                  <strong className="font-semibold text-slate-800 dark:text-slate-100">
                    Cam kết Nghị định 13/2023/NĐ-CP:
                  </strong>{' '}
                  Đồng ý cho phép Nhà trường thu thập, trích xuất vector 512D và mã hóa AES-256 dữ liệu sinh trắc học phục vụ nhận diện &amp; chấm công, không chia sẻ cho bên thứ ba.
                </span>
              </label>
            )}

            {duplicateConflict && mainMode === 'enroll' && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    {duplicateConflict.message} Nếu chắc chắn đúng người cần cập nhật đè, vui lòng bấm xác nhận.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSaveAllAngles(true)}
                  className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Xác nhận ghi đè
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* ── FOOTER CỐ ĐỊNH ─────────────────────────────────────────── */}
          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-between gap-3 shrink-0">
            {mainMode === 'enroll' ? (
              <>
                <div>
                  {currentEmployee?.id &&
                    currentEmployee?.da_dang_ky_face &&
                    String(currentEmployee.id) !== String(authUser?.id) && (
                    <button
                      type="button"
                      onClick={handleDeleteFace}
                      disabled={deleting || submitting}
                      className="h-9 px-3 rounded-xl border border-rose-200/90 dark:border-rose-800/60 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                      title="Xóa toàn bộ dữ liệu khuôn mặt theo NĐ 13/2023"
                    >
                      {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      <span>Xóa mẫu Face ID</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Hủy bỏ
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveAllAngles(false)}
                    disabled={submitting || capturedCount === 0 || !consentAgreed}
                    className="h-9 px-5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs transition-colors shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang lưu mẫu...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Lưu {capturedCount}/5 góc mẫu</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={switchToEnrollMode}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                  <span>Quay lại đăng ký 5 góc</span>
                </button>

                <div className="flex items-center gap-2">
                  {testResult && (
                    <button
                      type="button"
                      onClick={handleRetryTest}
                      className="h-9 px-3.5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử lại</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
};
