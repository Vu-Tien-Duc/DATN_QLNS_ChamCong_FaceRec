import React from 'react';
import { Edit3, X } from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { AttendanceHistoryItem } from '../../../../services/chamCong.api';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
// =============================================================================
// PROPS
// =============================================================================

export interface ModalHieuChinhBanGhiProps {
  adjustingLog: AttendanceHistoryItem | null;
  adjustStatus: string;
  setAdjustStatus: (v: string) => void;
  adjustCheckIn: string;
  setAdjustCheckIn: (v: string) => void;
  adjustCheckOut: string;
  setAdjustCheckOut: (v: string) => void;
  adjustNote: string;
  setAdjustNote: (v: string) => void;
  adjustIsFraud: boolean;
  setAdjustIsFraud: (v: boolean) => void;
  adjustFraudReason: string;
  setAdjustFraudReason: (v: string) => void;
  isSubmittingAdjust: boolean;
  onClose: () => void;
  onSave: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalHieuChinhBanGhi: React.FC<ModalHieuChinhBanGhiProps> = ({
  adjustingLog,
  adjustStatus,
  setAdjustStatus,
  adjustCheckIn,
  setAdjustCheckIn,
  adjustCheckOut,
  setAdjustCheckOut,
  adjustNote,
  setAdjustNote,
  adjustIsFraud,
  setAdjustIsFraud,
  adjustFraudReason,
  setAdjustFraudReason,
  isSubmittingAdjust,
  onClose,
  onSave,
}) => {
  if (!adjustingLog) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 space-y-4 animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400 flex items-center justify-center">
                <Edit3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Hiệu Chỉnh Bản Ghi Điểm Danh
                </h3>
                <p className="text-xs text-slate-500">
                  Cán bộ: <span className="font-semibold text-slate-800 dark:text-slate-200">{adjustingLog.nguoi_dung?.ho_ten || 'Cán bộ'}</span>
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
                Trạng Thái Điểm Danh:
              </label>
              <CustomSelect
                value={adjustStatus}
                onChange={(e) => setAdjustStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="on_time">Đúng Giờ</option>
                <option value="late">Đi Muộn</option>
                <option value="early_leave">Về Sớm</option>
<option value="thieu_check_out">Thiếu Check-out</option>
                <option value="excused_absence">Nghỉ Có Phép</option>
                <option value="absent">Vắng Mặt</option>
              </CustomSelect>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Giờ Vào (Check-in):
                </label>
                <input
                  type="datetime-local"
                  value={adjustCheckIn}
                  onChange={(e) => setAdjustCheckIn(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Giờ Ra (Check-out):
                </label>
                <input
                  type="datetime-local"
                  value={adjustCheckOut}
                  onChange={(e) => setAdjustCheckOut(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Ghi Chú Điều Chỉnh (Bắt buộc để lưu vết kiểm toán):
              </label>
              <textarea
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="Nhập lý do hiệu chỉnh bản ghi..."
                rows={2}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adjustIsFraud}
                  onChange={(e) => setAdjustIsFraud(e.target.checked)}
                  className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500"
                />
                <span className="font-bold text-rose-600">Đánh dấu nghi vấn gian lận</span>
              </label>
              {adjustIsFraud && (
                <input
                  type="text"
                  value={adjustFraudReason}
                  onChange={(e) => setAdjustFraudReason(e.target.value)}
                  placeholder="Lý do đánh dấu nghi vấn gian lận..."
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 text-xs text-rose-700"
                />
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmittingAdjust}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={onSave}
              disabled={isSubmittingAdjust}
              className="bg-brand-600 hover:bg-brand-500 text-white"
            >
              {isSubmittingAdjust ? 'Đang lưu...' : 'Lưu Thay Đổi'}
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
