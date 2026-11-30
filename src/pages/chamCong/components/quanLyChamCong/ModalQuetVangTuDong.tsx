import React from 'react';
import { PlayCircle, X } from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalQuetVangTuDongProps {
  isOpen: boolean;
  cronDate: string;
  setCronDate: (v: string) => void;
  cronResult: any;
  isRunningCron: boolean;
  onClose: () => void;
  onRun: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalQuetVangTuDong: React.FC<ModalQuetVangTuDongProps> = ({
  isOpen,
  cronDate,
  setCronDate,
  cronResult,
  isRunningCron,
  onClose,
  onRun,
}) => {
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 space-y-4 animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 flex items-center justify-center">
                <PlayCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Kích Hoạt Quét Vắng Tự Động
                </h3>
                <p className="text-xs text-slate-500">
                  Tự động tạo bản ghi Vắng mặt cho các ca không check-in
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Chọn Ngày Cần Quét Vắng:
              </label>
              <input
                type="date"
                value={cronDate}
                onChange={(e) => setCronDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>

            {cronResult && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
                <div className="font-bold">Kết quả quét vắng:</div>
                <div>{cronResult.message || 'Đã hoàn tất quá trình quét vắng tự động.'}</div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isRunningCron}
            >
              Đóng
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={onRun}
              disabled={isRunningCron}
              className="bg-amber-600 hover:bg-amber-500 text-white"
            >
              {isRunningCron ? 'Đang chạy...' : 'Chạy Quét Vắng'}
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
