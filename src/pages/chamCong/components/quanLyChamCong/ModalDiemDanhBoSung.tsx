import React from 'react';
import { FilePlus, X } from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { UserProfile } from '../../../../types/index';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
// =============================================================================
// PROPS
// =============================================================================

export interface ModalDiemDanhBoSungProps {
  isOpen: boolean;
  userList: UserProfile[];
  manualUserId: string;
  setManualUserId: (v: string) => void;
  manualPunchType: 'check_in' | 'check_out';
  setManualPunchType: (v: 'check_in' | 'check_out') => void;
  isSubmittingManual: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalDiemDanhBoSung: React.FC<ModalDiemDanhBoSungProps> = ({
  isOpen,
  userList,
  manualUserId,
  setManualUserId,
  manualPunchType,
  setManualPunchType,
  isSubmittingManual,
  onClose,
  onSubmit,
}) => {
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <form
          onSubmit={onSubmit}
          className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 space-y-4 animate-in zoom-in-95 duration-200"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-400 flex items-center justify-center">
                <FilePlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Điểm Danh Bổ Sung
                </h3>
                <p className="text-xs text-slate-500">
                  Tạo lượt chấm công bù trực tiếp vào cơ sở dữ liệu
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Chọn Cán Bộ / Giảng Viên:
              </label>
              <CustomSelect
                value={manualUserId}
                onChange={(e) => setManualUserId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="">-- Chọn cán bộ cần điểm danh --</option>
                {userList
                  .filter((u) => !['admin', 'bgh'].includes(String(u.vai_tro_chinh || '').toLowerCase()))
                  .map((u) => {
                  const uId = u.id;
                  const uName = u.ho_ten;
                  const uCode = u.ma_can_bo || u.email;
                  return (
                    <option key={uId} value={uId}>
                      {uName} ({uCode})
                    </option>
                  );
                })}
              </CustomSelect>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Loại Chấm Công:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setManualPunchType('check_in')}
                  className={`py-2 rounded-lg font-semibold transition-all ${
                    manualPunchType === 'check_in'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Check-in (Vào ca)
                </button>
                <button
                  type="button"
                  onClick={() => setManualPunchType('check_out')}
                  className={`py-2 rounded-lg font-semibold transition-all ${
                    manualPunchType === 'check_out'
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Check-out (Tan ca)
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmittingManual}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmittingManual}
              className="bg-brand-600 hover:bg-brand-500 text-white"
            >
              {isSubmittingManual ? 'Đang gửi...' : 'Xác Nhận Điểm Danh'}
            </Button>
          </div>
        </form>
      </div>
    </Portal>
  );
};
