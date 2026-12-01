import React from 'react';
import { RefreshCw, AlertTriangle, X, Code2, LocateFixed } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/chung/NutBam';
import { Portal } from '@/components/chung/CongDichChuyen';
import type { SystemConfigItem } from '@/services/cauHinhHeThong.api';

interface ModalSoanThaoJsonCauHinhProps {
  editingModalConfig: SystemConfigItem | null;
  jsonText: string;
  setJsonText: (v: string) => void;
  jsonError: string | null;
  setJsonError: (v: string | null) => void;
  locatingTarget: string | null;
  selectedRoomForModalGps: string;
  setSelectedRoomForModalGps: (v: string) => void;
  onUseCurrentCoordinates: (
    targetId: string,
    onSuccess: (lng: number, lat: number, accuracy?: number) => void
  ) => void;
  onClose: () => void;
  onSave: () => void;
}

export const ModalSoanThaoJsonCauHinh: React.FC<ModalSoanThaoJsonCauHinhProps> = ({
  editingModalConfig,
  jsonText,
  setJsonText,
  jsonError,
  setJsonError,
  locatingTarget,
  selectedRoomForModalGps,
  setSelectedRoomForModalGps,
  onUseCurrentCoordinates,
  onClose,
  onSave,
}) => {
  if (!editingModalConfig) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
          {/* Modal Header */}
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                <Code2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Trình Soạn Thảo JSON: <code className="font-mono text-indigo-600 dark:text-indigo-400">{editingModalConfig.khoa_cau_hinh}</code>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editingModalConfig.mo_ta}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-5 space-y-3 overflow-y-auto">
            {editingModalConfig.khoa_cau_hinh === 'DANH_SACH_PHONG_HOC' && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <LocateFixed className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-emerald-900 dark:text-emerald-200">
                    Đặt vị trí hiện tại cho phòng:
                  </span>
                  <input
                    type="text"
                    value={selectedRoomForModalGps}
                    onChange={(e) => setSelectedRoomForModalGps(e.target.value)}
                    placeholder="VD: A101 (để trống = copy tọa độ)"
                    className="px-2 py-1 text-xs font-mono rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-slate-800 dark:text-slate-100 w-44"
                  />
                </div>
                <button
                  type="button"
                  disabled={locatingTarget === 'MODAL_ROOM_GPS'}
                  onClick={() =>
                    onUseCurrentCoordinates('MODAL_ROOM_GPS', (lng, lat) => {
                      const targetCode = selectedRoomForModalGps.trim();
                      if (targetCode) {
                        try {
                          const parsed = JSON.parse(jsonText);
                          if (Array.isArray(parsed)) {
                            const idx = parsed.findIndex(
                              (r: any) =>
                                String(r?.ma_phong || '').trim().toLowerCase() === targetCode.toLowerCase()
                            );
                            if (idx >= 0) {
                              parsed[idx] = { ...parsed[idx], toa_do: [lng, lat] };
                            } else {
                              parsed.push({ ma_phong: targetCode, toa_do: [lng, lat], ban_kinh_met: 30 });
                            }
                            setJsonText(JSON.stringify(parsed, null, 2));
                            setJsonError(null);
                            toast.success(`Đã cập nhật tọa độ [${lng}, ${lat}] cho phòng ${targetCode}!`);
                            return;
                          }
                        } catch {
                          // fallback below
                        }
                      }
                      navigator.clipboard?.writeText(JSON.stringify([lng, lat])).catch(() => {});
                      toast.success(`Tọa độ [lng, lat]: [${lng}, ${lat}] (đã sao chép)`);
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {locatingTarget === 'MODAL_ROOM_GPS' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5" />
                  )}
                  <span>Lấy GPS hiện tại</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Chỉnh sửa cấu trúc JSON hợp lệ:</span>
              <button
                type="button"
                onClick={() => {
                  try {
                    const formatted = JSON.stringify(JSON.parse(jsonText), null, 2);
                    setJsonText(formatted);
                    setJsonError(null);
                  } catch (e: any) {
                    setJsonError(`Lỗi cú pháp: ${e.message}`);
                  }
                }}
                className="text-indigo-600 hover:text-indigo-700 font-semibold cursor-pointer"
              >
                Tự động căn chỉnh JSON
              </button>
            </div>

            <textarea
              rows={14}
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                try {
                  JSON.parse(e.target.value);
                  setJsonError(null);
                } catch (err: any) {
                  setJsonError(err.message);
                }
              }}
              className={`w-full p-3 font-mono text-xs rounded-xl bg-slate-900 text-slate-100 border focus:outline-none ${
                jsonError ? 'border-rose-500' : 'border-slate-800 focus:border-indigo-500'
              }`}
            />

            {jsonError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{jsonError}</span>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <Button variant="outline" onClick={onClose}>
              Hủy Bỏ
            </Button>
            <Button
              disabled={Boolean(jsonError)}
              onClick={onSave}
              className="bg-indigo-600 hover:bg-indigo-700 text-white min-w-[120px]"
            >
              Áp Dụng Thay Đổi
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
