import React from 'react';
import {
  RefreshCw,
  CheckCircle2,
  QrCode,
  Camera,
  CameraOff,
  Copy,
  Check,
  KeyRound,
  Sparkles,
  Upload,
  Maximize2,
  Minimize2,
  Building2,
} from 'lucide-react';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface KhungQuetQrDongProps {
  qrVideoRef: React.RefObject<HTMLVideoElement | null>;
  qrCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  isQrCamActive: boolean;
  qrCamLoading: boolean;
  qrTokenInput: string;
  setQrTokenInput: (val: string) => void;
  isSubmitting: boolean;
  onStartQrCamera: () => void;
  onSubmitQrToken: (raw: string) => void;
}

export const KhungQuetQrDong: React.FC<KhungQuetQrDongProps> = ({
  qrVideoRef,
  qrCanvasRef,
  isQrCamActive,
  qrCamLoading,
  qrTokenInput,
  setQrTokenInput,
  isSubmitting,
  onStartQrCamera,
  onSubmitQrToken,
}) => (
  <div className="space-y-4">
    <div className="relative w-full aspect-[4/3] max-h-[340px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
      <video
        ref={qrVideoRef}
        playsInline
        muted
        className={`w-full h-full object-cover ${isQrCamActive ? 'block' : 'hidden'}`}
      />
      <canvas ref={qrCanvasRef} className="hidden" />

      {isQrCamActive ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-52 h-52 relative">
            <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
            <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
            <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
            <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
          </div>
          <div className="absolute bottom-3 px-3 py-1 rounded-full bg-slate-900/80 text-white text-[11px] font-medium border border-white/10">
            Đưa mã QR động vào chính giữa khung quét
          </div>
        </div>
      ) : (
        <div className="text-center p-6 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-800 text-brand-400 flex items-center justify-center mx-auto">
            <QrCode className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">Camera quét mã QR đang tắt</p>
            <p className="text-xs text-slate-400 max-w-xs mx-auto">
              Bấm &quot;Mở Camera Quét QR&quot; để quét trực tiếp mã QR động tại giảng đường, hoặc dán mã Token bên dưới.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartQrCamera}
            disabled={qrCamLoading}
            className="h-9 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{qrCamLoading ? 'Đang mở camera...' : 'Bắt đầu quét QR'}</span>
          </button>
        </div>
      )}
    </div>

    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
        <KeyRound className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
        <span>Hoặc dán / nhập mã QR Token thủ công</span>
      </label>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={qrTokenInput}
          onChange={(e) => setQrTokenInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSubmitQrToken(qrTokenInput);
          }}
          placeholder="Dán chuỗi mã QR động (eyJ...)"
          className="flex-1 h-9 px-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
        />
        <button
          type="button"
          onClick={() => onSubmitQrToken(qrTokenInput)}
          disabled={isSubmitting || !qrTokenInput.trim()}
          className="h-9 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          {isSubmitting ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
          <span>Điểm danh QR</span>
        </button>
      </div>
    </div>
  </div>
);

interface KhungPhatQrKioskProps {
  selectedRoom: string;
  setSelectedRoom: (val: string) => void;
  availableRooms: string[];
  dynamicQrData: { qrToken: string; dataUrl: string; expiresIn: number; room: string } | null;
  loadingDynamicQr: boolean;
  qrCountdown: number;
  copiedToken: boolean;
  isKioskFullscreen: boolean;
  setIsKioskFullscreen: (val: boolean) => void;
  onReloadDynamicQr: () => void;
  onCopyToken: () => void;
}

export const KhungPhatQrKiosk: React.FC<KhungPhatQrKioskProps> = ({
  selectedRoom,
  setSelectedRoom,
  availableRooms,
  dynamicQrData,
  loadingDynamicQr,
  qrCountdown,
  copiedToken,
  isKioskFullscreen,
  setIsKioskFullscreen,
  onReloadDynamicQr,
  onCopyToken,
}) => (
  <div className="flex flex-col items-center text-center py-3 space-y-4">
    <div className="w-full max-w-xs space-y-1.5 text-left">
      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
        <Building2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
        <span>Chọn phòng học / vị trí đặt trạm QR</span>
      </label>
      <CustomSelect
        value={selectedRoom}
        onChange={(e) => setSelectedRoom(e.target.value)}
        disabled={loadingDynamicQr}
        className="w-full h-9 px-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
      >
        <option value="">Trạm điểm danh chung (Sảnh chính)</option>
        {availableRooms.map((room) => (
          <option key={room} value={room}>
            {room}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 border border-brand-200/70 dark:border-brand-800/60 text-[11px] font-semibold">
      <Sparkles className="w-3.5 h-3.5" />
      <span>
        {dynamicQrData?.room && dynamicQrData.room !== 'MAY_CHAM_CONG'
          ? `Phòng: ${dynamicQrData.room} • Tự làm mới mỗi 20s`
          : 'Trạm chung • Tự làm mới mỗi 20 giây'}
      </span>
    </div>

    <div className="p-4 rounded-2xl bg-white border-2 border-slate-200/90 shadow-sm relative">
      {loadingDynamicQr && !dynamicQrData ? (
        <div className="w-[220px] h-[220px] flex items-center justify-center text-slate-400">
          <RefreshCw className="w-7 h-7 animate-spin" />
        </div>
      ) : dynamicQrData?.dataUrl ? (
        <img
          src={dynamicQrData.dataUrl}
          alt="Mã QR điểm danh động"
          className="w-[220px] h-[220px] object-contain"
        />
      ) : (
        <div className="w-[220px] h-[220px] flex items-center justify-center text-xs text-slate-400">
          Không thể tải mã QR
        </div>
      )}
    </div>

    <div className="w-full max-w-xs space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-medium">Hiệu lực còn lại</span>
        <span
          className={`font-mono font-bold tabular-nums ${
            qrCountdown <= 5 ? 'text-rose-600 dark:text-rose-400' : 'text-brand-600 dark:text-brand-400'
          }`}
        >
          {qrCountdown}s
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-1000 ${
            qrCountdown <= 5 ? 'bg-rose-500' : 'bg-brand-600'
          }`}
          style={{
            width: `${Math.max(0, Math.min(100, (qrCountdown / (dynamicQrData?.expiresIn || 20)) * 100))}%`,
          }}
        />
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={onReloadDynamicQr}
        disabled={loadingDynamicQr}
        className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${loadingDynamicQr ? 'animate-spin' : ''}`} />
        <span>Tạo mã mới</span>
      </button>
      <button
        type="button"
        onClick={onCopyToken}
        disabled={!dynamicQrData?.qrToken}
        className="h-9 px-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
      >
        {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        <span>{copiedToken ? 'Đã sao chép' : 'Sao chép Token'}</span>
      </button>
      <button
        type="button"
        onClick={() => setIsKioskFullscreen(true)}
        disabled={!dynamicQrData?.dataUrl}
        className="h-9 px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>Phóng to Kiosk</span>
      </button>
    </div>

    {isKioskFullscreen && dynamicQrData?.dataUrl && (
      <div className="fixed inset-0 z-[110] bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-white">
        <button
          type="button"
          onClick={() => setIsKioskFullscreen(false)}
          className="absolute top-5 right-5 h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Minimize2 className="w-4 h-4" />
          <span>Thu nhỏ</span>
        </button>

        <div className="max-w-md w-full flex flex-col items-center text-center gap-5">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
            <QrCode className="w-4 h-4" />
            <span>
              TRẠM ĐIỂM DANH QR •{' '}
              {dynamicQrData.room === 'MAY_CHAM_CONG' ? 'SẢNH CHÍNH (CHUNG)' : dynamicQrData.room}
            </span>
          </div>

          <div className="p-6 rounded-3xl bg-white shadow-2xl">
            <img
              src={dynamicQrData.dataUrl}
              alt="Mã QR điểm danh Kiosk"
              className="w-[300px] h-[300px] object-contain"
            />
          </div>

          <div className="w-full max-w-xs space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300 font-medium">Tự làm mới sau</span>
              <span
                className={`font-mono font-black text-lg ${
                  qrCountdown <= 5 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {qrCountdown}s
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${
                  qrCountdown <= 5 ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
                style={{
                  width: `${Math.max(0, Math.min(100, (qrCountdown / (dynamicQrData.expiresIn || 20)) * 100))}%`,
                }}
              />
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Giảng viên mở mục <b className="text-white">Điểm Danh AI & QR → Quét mã QR động</b> trên thiết bị cá nhân để quét mã này.
          </p>
        </div>
      </div>
    )}
  </div>
);

interface KhungQrDongKioskProps {
  embedded: boolean;
  allowPersonalCheckIn: boolean;
  allowKioskQrDisplay: boolean;
  qrSubMode: 'scan' | 'display';
  setQrSubMode: (mode: 'scan' | 'display') => void;
  qrFileInputRef: React.RefObject<HTMLInputElement | null>;
  isSubmitting: boolean;
  isQrCamActive: boolean;
  qrCamLoading: boolean;
  qrVideoRef: React.RefObject<HTMLVideoElement | null>;
  qrCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  qrTokenInput: string;
  setQrTokenInput: (val: string) => void;
  selectedRoom: string;
  setSelectedRoom: (val: string) => void;
  availableRooms: string[];
  dynamicQrData: { qrToken: string; dataUrl: string; expiresIn: number; room: string } | null;
  loadingDynamicQr: boolean;
  qrCountdown: number;
  copiedToken: boolean;
  isKioskFullscreen: boolean;
  setIsKioskFullscreen: (val: boolean) => void;
  onQrImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onStartQrCamera: () => void;
  onStopQrCamera: () => void;
  onSubmitQrToken: (raw: string) => void;
  onReloadDynamicQr: () => void;
  onCopyToken: () => void;
}

export const KhungQrDongKiosk: React.FC<KhungQrDongKioskProps> = ({
  embedded,
  allowPersonalCheckIn,
  allowKioskQrDisplay,
  qrSubMode,
  setQrSubMode,
  qrFileInputRef,
  isSubmitting,
  isQrCamActive,
  qrCamLoading,
  qrVideoRef,
  qrCanvasRef,
  qrTokenInput,
  setQrTokenInput,
  selectedRoom,
  setSelectedRoom,
  availableRooms,
  dynamicQrData,
  loadingDynamicQr,
  qrCountdown,
  copiedToken,
  isKioskFullscreen,
  setIsKioskFullscreen,
  onQrImageUpload,
  onStartQrCamera,
  onStopQrCamera,
  onSubmitQrToken,
  onReloadDynamicQr,
  onCopyToken,
}) => (
  <div
    className={
      embedded
        ? 'space-y-4'
        : 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4'
    }
  >
    {(allowPersonalCheckIn || qrSubMode === 'scan') && (
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
          {allowPersonalCheckIn && (
            <button
              type="button"
              onClick={() => setQrSubMode('scan')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                qrSubMode === 'scan'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Quét mã QR</span>
            </button>
          )}
          {allowKioskQrDisplay && (
            <button
              type="button"
              onClick={() => setQrSubMode('display')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                qrSubMode === 'display'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Hiển thị mã QR động (20s)</span>
            </button>
          )}
        </div>

        {qrSubMode === 'scan' && (
          <div className="flex items-center gap-2">
            <input
              ref={qrFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onQrImageUpload}
            />
            <button
              type="button"
              onClick={() => qrFileInputRef.current?.click()}
              disabled={isSubmitting}
              className="h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              title="Tải ảnh chứa mã QR để điểm danh"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Tải ảnh QR</span>
            </button>
            <button
              type="button"
              onClick={isQrCamActive ? onStopQrCamera : onStartQrCamera}
              disabled={qrCamLoading}
              className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                isQrCamActive
                  ? 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800'
                  : 'bg-brand-600 text-white border-brand-600 hover:bg-brand-700'
              }`}
            >
              {isQrCamActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              <span>{isQrCamActive ? 'Tắt Camera QR' : 'Mở Camera Quét QR'}</span>
            </button>
          </div>
        )}
      </div>
    )}

    {qrSubMode === 'scan' ? (
      <KhungQuetQrDong
        qrVideoRef={qrVideoRef}
        qrCanvasRef={qrCanvasRef}
        isQrCamActive={isQrCamActive}
        qrCamLoading={qrCamLoading}
        qrTokenInput={qrTokenInput}
        setQrTokenInput={setQrTokenInput}
        isSubmitting={isSubmitting}
        onStartQrCamera={onStartQrCamera}
        onSubmitQrToken={onSubmitQrToken}
      />
    ) : (
      <KhungPhatQrKiosk
        selectedRoom={selectedRoom}
        setSelectedRoom={setSelectedRoom}
        availableRooms={availableRooms}
        dynamicQrData={dynamicQrData}
        loadingDynamicQr={loadingDynamicQr}
        qrCountdown={qrCountdown}
        copiedToken={copiedToken}
        isKioskFullscreen={isKioskFullscreen}
        setIsKioskFullscreen={setIsKioskFullscreen}
        onReloadDynamicQr={onReloadDynamicQr}
        onCopyToken={onCopyToken}
      />
    )}
  </div>
);
