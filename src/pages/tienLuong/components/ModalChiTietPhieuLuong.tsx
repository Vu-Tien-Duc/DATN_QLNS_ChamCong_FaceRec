import React from 'react';
import {
  CreditCard,
  Lock,
  Printer,
  RotateCcw,
  Unlock,
  X,
} from 'lucide-react';
import { Portal } from '../../../components/chung/CongDichChuyen';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { PayrollRecord } from '../../../services/phieuLuong.api';
import { STATUS_CONFIG } from './phieuLuong.helpers';
import { ChiTietBangLuong } from './ChiTietBangLuong';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalChiTietPhieuLuongProps {
  selectedPayrollDetail: PayrollRecord | null;
  canGeneratePayroll: boolean;
  canLockOrUnlock: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onPrintPayslip: (payroll: PayrollRecord) => void;
  onRecalculateSingle: (payroll: PayrollRecord) => void;
  onLockSingle: (payroll: PayrollRecord) => void;
  onOpenUnlockSingle: (payroll: PayrollRecord) => void;
  onMarkPaid: (id: string) => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalChiTietPhieuLuong: React.FC<ModalChiTietPhieuLuongProps> = ({
  selectedPayrollDetail,
  canGeneratePayroll,
  canLockOrUnlock,
  isSubmitting,
  onClose,
  onPrintPayslip,
  onRecalculateSingle,
  onLockSingle,
  onOpenUnlockSingle,
  onMarkPaid,
}) => {
  if (!selectedPayrollDetail) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 w-full max-w-4xl rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-xs">
                NTU
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Chi Tiết Phiếu Lương Cán Bộ
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  Tháng {selectedPayrollDetail.thang} / {selectedPayrollDetail.nam}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content Body */}
          <div id="printable-payslip" className="p-6 space-y-4 overflow-y-auto text-xs">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  name={selectedPayrollDetail.nguoi_dung?.ho_ten}
                  avatarUrl={selectedPayrollDetail.nguoi_dung?.anh_dai_dien}
                  staffCode={selectedPayrollDetail.nguoi_dung?.ma_can_bo || selectedPayrollDetail.nguoi_dung?.id}
                  size="md"
                  shape="circle"
                />
                <div className="min-w-0">
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">Cán bộ / Giảng viên</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate block">
                    {selectedPayrollDetail.nguoi_dung?.ho_ten}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px] font-mono mt-0.5">
                    Mã: {selectedPayrollDetail.nguoi_dung?.ma_can_bo || '—'}
                  </span>
                </div>
              </div>
              <div className="text-right space-y-1">
                <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">Trạng thái</span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    (STATUS_CONFIG[selectedPayrollDetail.trang_thai || 'nhap'] || STATUS_CONFIG.nhap).badgeCls
                  }`}
                >
                  <span>{(STATUS_CONFIG[selectedPayrollDetail.trang_thai || 'nhap'] || STATUS_CONFIG.nhap).label}</span>
                </span>
                <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                  {selectedPayrollDetail.trang_thai === 'da_chi_tra'
                    ? 'Đã hoàn tất chuyển khoản (Khóa vĩnh viễn)'
                    : selectedPayrollDetail.trang_thai === 'da_duyet'
                      ? 'Đã khóa sổ — Chưa chi trả'
                      : 'Đang tạm tính (Có thể tính lại)'}
                </span>
              </div>
            </div>

            <ChiTietBangLuong payroll={selectedPayrollDetail} />
          </div>

          {/* Footer */}
          <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap bg-slate-50/50 dark:bg-slate-950/50 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onPrintPayslip(selectedPayrollDetail)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>In Phiếu Lương</span>
              </button>
              {canGeneratePayroll && selectedPayrollDetail.trang_thai === 'nhap' && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onRecalculateSingle(selectedPayrollDetail)}
                  className="px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Tính lại phiếu</span>
                </button>
              )}
              {canLockOrUnlock && selectedPayrollDetail.trang_thai === 'nhap' && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onLockSingle(selectedPayrollDetail)}
                  className="px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Khóa sổ phiếu này</span>
                </button>
              )}
              {canLockOrUnlock && selectedPayrollDetail.trang_thai === 'da_duyet' && (
                <>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onOpenUnlockSingle(selectedPayrollDetail)}
                    className="px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Mở khóa</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onMarkPaid(selectedPayrollDetail.id)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Xác nhận đã chuyển lương</span>
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-xl transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
