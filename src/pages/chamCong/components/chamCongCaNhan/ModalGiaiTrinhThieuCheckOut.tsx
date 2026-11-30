import React from 'react';
import { RefreshCw, Send, X } from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalGiaiTrinhThieuCheckOutProps {
  isOpen: boolean;
  ngay: string;
  giaiTrinhLyDo: string;
  setGiaiTrinhLyDo: (v: string) => void;
  isSubmittingGiaiTrinh: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalGiaiTrinhThieuCheckOut: React.FC<ModalGiaiTrinhThieuCheckOutProps> = ({
  isOpen,
  ngay,
  giaiTrinhLyDo,
  setGiaiTrinhLyDo,
  isSubmittingGiaiTrinh,
  onClose,
  onSubmit,
}) => {
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Gửi đơn giải trình thiếu check-out</h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ngày công: <strong className="text-slate-700 dark:text-slate-200">{ngay || '—'}</strong>
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Lý do giải trình <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={giaiTrinhLyDo}
              onChange={(e) => setGiaiTrinhLyDo(e.target.value)}
              rows={4}
              placeholder="Mô tả lý do bạn không thể check-out (ví dụ: quên, hệ thống lỗi, ra muộn vì họp...)..."
              className="w-full text-sm border border-slate-300 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:ring-2 focus:ring-purple-500 outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">{giaiTrinhLyDo.length}/500 ký tự (tối thiểu 10)</p>
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmittingGiaiTrinh || giaiTrinhLyDo.trim().length < 10}
              onClick={onSubmit}
              className="px-4 py-2 text-sm rounded-xl bg-purple-600 text-white font-semibold hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
            >
              {isSubmittingGiaiTrinh ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Gửi đơn
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
