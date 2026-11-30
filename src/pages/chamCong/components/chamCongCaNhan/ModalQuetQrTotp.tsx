import React from 'react';
import { QrCode, X } from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalQuetQrTotpProps {
  isOpen: boolean;
  qrInputToken: string;
  setQrInputToken: (v: string) => void;
  isSubmittingManual: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalQuetQrTotp: React.FC<ModalQuetQrTotpProps> = ({
  isOpen,
  qrInputToken,
  setQrInputToken,
  isSubmittingManual,
  onClose,
  onSubmit,
}) => {
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 space-y-5 animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Quét Mã QR Động
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nhập mã Token từ mã QR động hiển thị trên máy chiếu giảng đường hoặc màn hình thiết bị chấm công (hiệu lực 20 giây):
          </p>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
              QR Token TOTP
            </label>
            <input
              type="text"
              value={qrInputToken}
              onChange={(e) => setQrInputToken(e.target.value)}
              placeholder="Dán mã QR token vào đây..."
              className="form-input text-sm font-mono rounded-xl"
            />
          </div>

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
              onClick={onSubmit}
              isLoading={isSubmittingManual}
            >
              Xác Nhận Quét QR
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
