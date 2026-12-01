import React from 'react';
import { CheckCircle, RotateCcw, Trash2 } from 'lucide-react';
import { ANGLES_CONFIG, AngleConfigItem } from './huongDanKhuonMat.helpers';
import { CapturedAngleItem, HudTelemetryState } from './veKhungHudDangKy';

interface BangHuongDanVaMauDaChupProps {
  activeStep: number;
  currentAngleObj: AngleConfigItem;
  isCurrentAngleCaptured: boolean;
  allAnglesDone: boolean;
  capturedCount: number;
  capturedImages: Record<string, CapturedAngleItem | null>;
  telemetry: HudTelemetryState;
  onSelectStep: (idx: number) => void;
  onRetakeCurrentAngle: () => void;
  onRetakeAllAngles: () => void;
  onRetakeSpecificAngle: (key: string) => void;
  onRemoveAngle: (key: string) => void;
}

export const BangHuongDanVaMauDaChup: React.FC<BangHuongDanVaMauDaChupProps> = ({
  activeStep,
  currentAngleObj,
  isCurrentAngleCaptured,
  allAnglesDone,
  capturedCount,
  capturedImages,
  telemetry,
  onSelectStep,
  onRetakeCurrentAngle,
  onRetakeAllAngles,
  onRetakeSpecificAngle,
  onRemoveAngle,
}) => (
  <>
    {/* Card Hướng Dẫn Góc Hiện Tại */}
    <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-brand-600 dark:text-brand-400 font-bold text-[11px] uppercase tracking-wider">
          {React.createElement(currentAngleObj.icon, { className: 'w-3.5 h-3.5' })}
          <span>Góc {activeStep + 1}/5 · {currentAngleObj.label.split('. ')[1]}</span>
        </div>
        <span
          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
            telemetry.isTargetMet
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
          }`}
        >
          {telemetry.isTargetMet ? '✓ Đạt chuẩn' : 'Đang căn chỉnh'}
        </span>
      </div>

      <div>
        <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
          {currentAngleObj.instruction}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
          {currentAngleObj.tip}
        </p>
      </div>

      {isCurrentAngleCaptured ? (
        <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <CheckCircle className="w-3.5 h-3.5" />
            Đã chụp xong góc này
          </span>
          <button
            type="button"
            onClick={onRetakeCurrentAngle}
            className="text-amber-700 dark:text-amber-400 hover:underline font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Chụp lại
          </button>
        </div>
      ) : (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {telemetry.isTargetMet ? 'Đang lấy mẫu 512D...' : 'Độ ổn định góc mặt'}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                telemetry.isTargetMet
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-brand-600 dark:text-brand-400'
              }`}
            >
              {telemetry.progress}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 rounded-full ${
                telemetry.isTargetMet ? 'bg-emerald-500' : 'bg-brand-600'
              }`}
              style={{ width: `${telemetry.progress}%` }}
            />
          </div>
        </div>
      )}
    </div>

    {/* Mini Gallery: 5 Góc Mẫu Khuôn Mặt */}
    <div className="p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
          <span>Mẫu đã chụp</span>
          <span className="text-slate-400 font-mono tabular-nums">({capturedCount}/5)</span>
          {allAnglesDone && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Đủ 5 góc
            </span>
          )}
        </div>
        {capturedCount > 0 && (
          <button
            type="button"
            onClick={onRetakeAllAngles}
            className="text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
            title="Xóa tất cả 5 ảnh và chụp lại từ đầu"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Chụp lại tất cả</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-5 gap-2">
        {ANGLES_CONFIG.map((ang, idx) => {
          const imgItem = capturedImages[ang.key];
          const isCurrent = activeStep === idx;
          const AngleIcon = ang.icon;

          return (
            <div
              key={ang.key}
              onClick={() => onSelectStep(idx)}
              className={`relative aspect-square rounded-xl overflow-hidden border cursor-pointer transition-all flex flex-col items-center justify-center p-1 group ${
                isCurrent
                  ? 'border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/40 dark:bg-brand-950/30'
                  : imgItem
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
              title={`Góc: ${ang.label}`}
            >
              {imgItem?.previewUrl ? (
                <>
                  <img
                    src={imgItem.previewUrl}
                    alt={ang.label}
                    className="w-full h-full object-cover rounded-lg"
                  />
                  <div className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs pointer-events-none">
                    <CheckCircle className="w-2.5 h-2.5" />
                  </div>
                  <div className="absolute inset-0 bg-slate-950/70 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 transition-opacity rounded-lg">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRetakeSpecificAngle(ang.key);
                      }}
                      className="p-1 rounded-md bg-white text-slate-800 hover:bg-amber-400 transition-colors cursor-pointer"
                      title={`Chụp lại góc ${ang.label}`}
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveAngle(ang.key);
                      }}
                      className="p-1 rounded-md bg-rose-500 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                      title="Xóa góc này"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300 text-center">
                  <AngleIcon className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-semibold leading-tight">
                    {ang.label.split('. ')[1]}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </>
);
