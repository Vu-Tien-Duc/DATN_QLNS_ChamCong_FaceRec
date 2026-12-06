import React from 'react';
import { AlertTriangle, Laptop, MapPin, Navigation, RefreshCw, X } from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import type { GpsPermissionState } from '../../../../utils/attendanceGps';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalDiemDanhWebGpsProps {
  isOpen: boolean;
  manualAction: 'check-in' | 'check-out';
  setManualAction: (v: 'check-in' | 'check-out') => void;
  coords: { lat: number; lng: number } | null;
  gpsLoading?: boolean;
  gpsError?: string;
  gpsPermission?: GpsPermissionState;
  onRefreshLocation?: () => void;
  campusDistance: number | null;
  campusName: string;
  isSubmittingManual: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalDiemDanhWebGps: React.FC<ModalDiemDanhWebGpsProps> = ({
  isOpen,
  manualAction,
  setManualAction,
  coords,
  gpsLoading = false,
  gpsError = '',
  gpsPermission = 'unknown',
  onRefreshLocation,
  campusDistance,
  campusName,
  isSubmittingManual,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;
  const isGpsReady = Boolean(coords) && !gpsError;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 space-y-5 animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Laptop className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Điểm Danh Cổng Web
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Chọn hành động Check-in hay Check-out */}
        <div>
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-2">
            Hành Động Điểm Danh
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setManualAction('check-in')}
              className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                manualAction === 'check-in'
                  ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600'
              }`}
            >
              Vào Ca (Check-In)
            </button>
            <button
              type="button"
              onClick={() => setManualAction('check-out')}
              className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                manualAction === 'check-out'
                  ? 'bg-cyan-50 border-cyan-500 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600'
              }`}
            >
              Tan Ca (Check-Out)
            </button>
          </div>
        </div>

        {/* Tọa độ Geolocation */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300 font-semibold">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-indigo-500" />
              Vị trí GPS Hiện Tại:
            </span>
            {coords && !gpsError ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </span>
            ) : (
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {gpsLoading ? 'Đang lấy tọa độ...' : 'Chưa bật GPS'}
              </span>
            )}
          </div>

          {(gpsError || !coords) && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 space-y-2">
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div className="space-y-1">
                  <div className="font-bold">Yêu cầu mở GPS để chấm công</div>
                  <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                    {gpsError ||
                      (gpsPermission === 'prompt'
                        ? 'Vui lòng chọn "Cho phép / Allow" trên trình duyệt và bật GPS trên thiết bị.'
                        : 'Cần xác định tọa độ GPS hợp lệ trước khi xác nhận điểm danh.')}
                  </p>
                </div>
              </div>
              {onRefreshLocation && (
                <button
                  type="button"
                  onClick={onRefreshLocation}
                  disabled={gpsLoading}
                  className="w-full h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {gpsLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Navigation className="w-3.5 h-3.5" />
                  )}
                  <span>{gpsLoading ? 'Đang yêu cầu mở GPS...' : 'Bật GPS & Định vị lại'}</span>
                </button>
              )}
            </div>
          )}

          {campusDistance !== null && !gpsError && (
            <p className="text-[11px] text-slate-400">
              Khoảng cách tới {campusName}: ~{campusDistance} mét
            </p>
          )}
        </div>

        <p className="text-xs text-slate-400">
          * Hệ thống bắt buộc định vị GPS và tự động đối soát ca làm việc trong ngày hôm nay.
        </p>

        <div className="pt-2 flex justify-end gap-2.5">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmittingManual}
          >
            Hủy
          </Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            isLoading={isSubmittingManual}
            disabled={gpsLoading || !isGpsReady}
          >
            {isGpsReady ? 'Xác Nhận Điểm Danh' : 'Cần Bật GPS Để Điểm Danh'}
          </Button>
        </div>
      </div>
    </div>
    </Portal>
  );
};
