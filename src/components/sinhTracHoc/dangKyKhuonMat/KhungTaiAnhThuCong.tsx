import React from 'react';
import { Trash2, Upload } from 'lucide-react';
import { ANGLES_CONFIG } from './huongDanKhuonMat.helpers';
import { CapturedAngleItem } from './veKhungHudDangKy';

interface KhungTaiAnhThuCongProps {
  capturedImages: Record<string, CapturedAngleItem | null>;
  onManualUpload: (key: string, file: File | null) => void;
  onRemoveAngle: (key: string) => void;
}

export const KhungTaiAnhThuCong: React.FC<KhungTaiAnhThuCongProps> = ({
  capturedImages,
  onManualUpload,
  onRemoveAngle,
}) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
    {ANGLES_CONFIG.map((ang) => {
      const currentImage = capturedImages[ang.key];
      const IconComp = ang.icon;

      return (
        <div
          key={ang.key}
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3 flex flex-col items-center justify-between text-center gap-2.5 relative group hover:border-brand-400/70 transition-all"
        >
          <div className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-1 truncate">
              <IconComp className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="truncate">{ang.label.split('. ')[1]}</span>
            </span>
            {currentImage && (
              <button
                type="button"
                onClick={() => onRemoveAngle(ang.key)}
                className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                title="Xóa ảnh"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center">
            {currentImage?.previewUrl ? (
              <img
                src={currentImage.previewUrl}
                alt={ang.label}
                className="w-full h-full object-cover"
              />
            ) : (
              <label className="w-full h-full flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-slate-400 hover:text-brand-600 p-2">
                <Upload className="w-5 h-5" />
                <span className="text-[11px] font-medium text-center leading-tight">
                  Chọn ảnh
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onManualUpload(ang.key, file);
                  }}
                />
              </label>
            )}
          </div>

          <p className="text-[10.5px] text-slate-400 dark:text-slate-500 leading-tight">{ang.desc}</p>
        </div>
      );
    })}
  </div>
);
