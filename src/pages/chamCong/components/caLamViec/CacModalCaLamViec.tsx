import React from 'react';
import { Clock, X, Timer, AlertTriangle } from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { ShiftItem } from '../../../../services/caLamViec.api';
import { ShiftFormState } from '../../../../hooks/useTrangCaLamViec';
import { calculateDuration } from './caLamViec.helpers';

interface CacModalCaLamViecProps {
  isCreateModalOpen: boolean;
  editingShift: ShiftItem | null;
  viewingShift: ShiftItem | null;
  deletingShift: ShiftItem | null;
  formData: ShiftFormState;
  setFormData: React.Dispatch<React.SetStateAction<ShiftFormState>>;
  isSubmitting: boolean;
  onCloseFormModal: () => void;
  onCloseViewModal: () => void;
  onCloseDeleteModal: () => void;
  onSubmitForm: (e: React.FormEvent) => void;
  onConfirmDelete: () => void;
}

export const CacModalCaLamViec: React.FC<CacModalCaLamViecProps> = ({
  isCreateModalOpen,
  editingShift,
  viewingShift,
  deletingShift,
  formData,
  setFormData,
  isSubmitting,
  onCloseFormModal,
  onCloseViewModal,
  onCloseDeleteModal,
  onSubmitForm,
  onConfirmDelete,
}) => (
  <>
    {/* MODAL: THÊM MỚI / CHỈNH SỬA CA LÀM VIỆC */}
    {(isCreateModalOpen || editingShift) && (
      <Portal>
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {editingShift ? 'Chỉnh Sửa Ca Làm Việc' : 'Thêm Ca Làm Mới'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Cấu hình khung giờ điểm danh và thời gian ân hạn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseFormModal}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSubmitForm} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên ca làm việc <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.ten_ca}
                  onChange={(e) => setFormData({ ...formData, ten_ca: e.target.value })}
                  placeholder="VD: Ca Sáng (Tiết 1 - 4)"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Giờ vào (Check-in) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.gio_bat_dau}
                    onChange={(e) => setFormData({ ...formData, gio_bat_dau: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Giờ ra (Check-out) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.gio_ket_thuc}
                    onChange={(e) => setFormData({ ...formData, gio_ket_thuc: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                </div>
              </div>

              {formData.gio_bat_dau && formData.gio_ket_thuc && (
                <div className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-900 flex items-center justify-between">
                  <span>Thời lượng ca dự kiến:</span>
                  <span className="font-bold">
                    {calculateDuration(formData.gio_bat_dau, formData.gio_ket_thuc)}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thời gian ân hạn đi muộn (Phút)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    value={formData.nguong_di_muon_phut}
                    onChange={(e) =>
                      setFormData({ ...formData, nguong_di_muon_phut: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    phút
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Sau thời gian này, hệ thống sẽ tự động gắn cờ đi muộn khi cán bộ quẹt thẻ/điểm danh AI.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái ca</label>
                <div className="flex items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="isActive"
                      checked={formData.kich_hoat === true}
                      onChange={() => setFormData({ ...formData, kich_hoat: true })}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-xs text-slate-700 font-medium">Đang áp dụng (Active)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="isActive"
                      checked={formData.kich_hoat === false}
                      onChange={() => setFormData({ ...formData, kich_hoat: false })}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-xs text-slate-700 font-medium">Tạm ngưng (Pause)</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onCloseFormModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang lưu...' : editingShift ? 'Lưu Thay Đổi' : 'Thêm Ca Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Portal>
    )}

    {/* MODAL: XEM CHI TIẾT CA LÀM VIỆC */}
    {viewingShift && (
      <Portal>
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Chi Tiết Ca Làm Việc</h3>
                  <span className="text-[11px] font-mono text-slate-400">ID: {viewingShift.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseViewModal}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Tên ca làm việc
                </span>
                <p className="text-base font-bold text-slate-900">{viewingShift.ten_ca}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 py-2 border-y border-slate-100">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Giờ vào (Check-in)
                  </span>
                  <span className="inline-block px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-mono text-xs font-bold border border-emerald-200/60">
                    {viewingShift.gio_bat_dau}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Giờ ra (Check-out)
                  </span>
                  <span className="inline-block px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 font-mono text-xs font-bold border border-indigo-200/60">
                    {viewingShift.gio_ket_thuc}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Thời lượng ca
                  </span>
                  <p className="text-xs font-bold text-slate-800">
                    {calculateDuration(viewingShift.gio_bat_dau, viewingShift.gio_ket_thuc)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Ân hạn đi muộn
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    <Timer className="w-3.5 h-3.5" />
                    {viewingShift.nguong_di_muon_phut ?? 15} phút
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Trạng thái
                </span>
                {viewingShift.kich_hoat ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Đang áp dụng trong toàn trường
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                    Tạm ngưng sử dụng
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Ngày tạo
                  </span>
                  <span className="font-mono text-slate-700">
                    {(viewingShift as any).tao_luc
                      ? new Date((viewingShift as any).tao_luc).toLocaleString('vi-VN')
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Cập nhật gần nhất
                  </span>
                  <span className="font-mono text-slate-700">
                    {(viewingShift as any).cap_nhat_luc
                      ? new Date((viewingShift as any).cap_nhat_luc).toLocaleString('vi-VN')
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="button"
                  onClick={onCloseViewModal}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      </Portal>
    )}

    {/* MODAL: XÁC NHẬN XÓA CA LÀM VIỆC */}
    {deletingShift && (
      <Portal>
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Xác Nhận Xóa Ca Làm Việc</h3>
              <p className="text-xs text-slate-500">
                Bạn có chắc chắn muốn xóa ca làm việc{' '}
                <b className="text-slate-800 font-semibold">{deletingShift.ten_ca}</b> (
                {deletingShift.gio_bat_dau} - {deletingShift.gio_ket_thuc})?
              </p>
              <p className="text-[11px] text-rose-500 bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 font-medium">
                Hệ thống sẽ từ chối xóa nếu ca này đang được gắn vào thời khóa biểu hoặc lịch giảng dạy hoạt động.
              </p>
              <div className="pt-3 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onCloseDeleteModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onConfirmDelete}
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang xóa...' : 'Xóa Ca'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </Portal>
    )}
  </>
);
