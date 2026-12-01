import React from 'react';
import {
  PartyPopper,
  CheckCircle2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { Portal } from '@/components/chung/CongDichChuyen';
import type { HolidayItem } from '@/services/ngayNghiLe.api';
import type { HolidayFormState } from '@/hooks/useTrangNgayNghiLe';
import {
  formatDateVN,
  calculateDayCount,
  getTimingStatus,
} from './ngayNghiLe.helpers';

interface ModalNgayNghiLeProps {
  isAddModalOpen: boolean;
  isEditModalOpen: boolean;
  isViewModalOpen: boolean;
  isDeleteModalOpen: boolean;
  activeHoliday: HolidayItem | null;
  formData: HolidayFormState;
  setFormData: React.Dispatch<React.SetStateAction<HolidayFormState>>;
  isSubmitting: boolean;
  onCloseFormModal: () => void;
  onSubmitForm: (e: React.FormEvent) => void;
  onCloseViewModal: () => void;
  onCloseDeleteModal: () => void;
  onConfirmDelete: () => void;
}

export const ModalNgayNghiLe: React.FC<ModalNgayNghiLeProps> = ({
  isAddModalOpen,
  isEditModalOpen,
  isViewModalOpen,
  isDeleteModalOpen,
  activeHoliday,
  formData,
  setFormData,
  isSubmitting,
  onCloseFormModal,
  onSubmitForm,
  onCloseViewModal,
  onCloseDeleteModal,
  onConfirmDelete,
}) => {
  return (
    <>
      {/* MODAL: THÊM MỚI / CHỈNH SỬA KỲ NGHỈ LỄ */}
      {(isAddModalOpen || isEditModalOpen) && (
        <Portal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <PartyPopper className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">
                      {isEditModalOpen ? 'Chỉnh Sửa Kỳ Nghỉ Lễ' : 'Thêm Kỳ Nghỉ Lễ Mới'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Thiết lập ngày nghỉ toàn trường và chế độ chấm công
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
                    Tên kỳ nghỉ lễ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.ten_ngay_le}
                    onChange={(e) => setFormData({ ...formData, ten_ngay_le: e.target.value })}
                    placeholder="VD: Tết Nguyên Đán Bính Ngọ 2026"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ngày bắt đầu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.ngay_bat_dau}
                      onChange={(e) => setFormData({ ...formData, ngay_bat_dau: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ngày kết thúc <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.ngay_ket_thuc}
                      onChange={(e) => setFormData({ ...formData, ngay_ket_thuc: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
                    />
                  </div>
                </div>

                {formData.ngay_bat_dau && formData.ngay_ket_thuc && formData.ngay_bat_dau <= formData.ngay_ket_thuc && (
                  <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/60 text-xs text-amber-800 flex items-center justify-between">
                    <span>Tổng số ngày nghỉ dự kiến:</span>
                    <span className="font-bold">
                      {calculateDayCount(formData.ngay_bat_dau, formData.ngay_ket_thuc)} ngày
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Chế độ chấm công &amp; lương</label>
                  <div className="flex items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="isPaid"
                        checked={formData.huong_luong === true}
                        onChange={() => setFormData({ ...formData, huong_luong: true })}
                        className="text-rose-600 focus:ring-rose-500"
                      />
                      <span className="text-xs text-slate-700 font-medium">Hưởng 100% lương (Chuẩn Nhà nước)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="isPaid"
                        checked={formData.huong_luong === false}
                        onChange={() => setFormData({ ...formData, huong_luong: false })}
                        className="text-rose-600 focus:ring-rose-500"
                      />
                      <span className="text-xs text-slate-700 font-medium">Không hưởng lương</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả / Căn cứ pháp lý</label>
                  <textarea
                    rows={3}
                    value={formData.mo_ta}
                    onChange={(e) => setFormData({ ...formData, mo_ta: e.target.value })}
                    placeholder="Căn cứ thông báo số..., quy chế đào tạo NTU..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
                  ></textarea>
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
                    className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang lưu...' : isEditModalOpen ? 'Lưu Thay Đổi' : 'Thêm Kỳ Nghỉ'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </Portal>
      )}

      {/* MODAL: XEM CHI TIẾT KỲ NGHỈ LỄ */}
      {isViewModalOpen && activeHoliday && (
        <Portal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <PartyPopper className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Chi Tiết Kỳ Nghỉ Lễ</h3>
                    <span className="text-[11px] text-slate-400">Năm học {activeHoliday.nam}</span>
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
                    Tên kỳ nghỉ lễ
                  </span>
                  <p className="text-base font-bold text-slate-900">{activeHoliday.ten_ngay_le}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 py-2 border-y border-slate-100">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Khoảng thời gian
                    </span>
                    <p className="text-xs font-mono font-bold text-slate-800">
                      {formatDateVN(activeHoliday.ngay_bat_dau)} → {formatDateVN(activeHoliday.ngay_ket_thuc)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Tổng số ngày nghỉ
                    </span>
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/60 text-xs font-bold">
                      {calculateDayCount(activeHoliday.ngay_bat_dau, activeHoliday.ngay_ket_thuc)} ngày thực tế
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Chế độ lương
                    </span>
                    {activeHoliday.huong_luong ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        100% Lương
                      </span>
                    ) : (
                      <span className="text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Không hưởng lương
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Trạng thái hiện tại
                    </span>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-medium ${
                        getTimingStatus(activeHoliday.ngay_bat_dau, activeHoliday.ngay_ket_thuc).badgeClass
                      }`}
                    >
                      {getTimingStatus(activeHoliday.ngay_bat_dau, activeHoliday.ngay_ket_thuc).label}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Mô tả / Căn cứ
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                    {activeHoliday.mo_ta || 'Theo lịch và quy định của nhà trường.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Ngày tạo
                    </span>
                    <span className="font-mono text-slate-700">
                      {activeHoliday.tao_luc ? new Date(activeHoliday.tao_luc).toLocaleString('vi-VN') : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Cập nhật gần nhất
                    </span>
                    <span className="font-mono text-slate-700">
                      {activeHoliday.cap_nhat_luc ? new Date(activeHoliday.cap_nhat_luc).toLocaleString('vi-VN') : '—'}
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

      {/* MODAL: XÁC NHẬN XÓA KỲ NGHỈ LỄ */}
      {isDeleteModalOpen && activeHoliday && (
        <Portal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Xác Nhận Xóa Kỳ Nghỉ Lễ</h3>
                <p className="text-xs text-slate-500">
                  Bạn có chắc chắn muốn xóa kỳ nghỉ{' '}
                  <b className="text-slate-800 font-semibold">{activeHoliday.ten_ngay_le}</b> (Năm {activeHoliday.nam})?
                </p>
                <p className="text-[11px] text-rose-500 bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 font-medium">
                  Dữ liệu chấm công tự động trong các ngày này sẽ được tính lại theo quy chuẩn ngày làm việc thông thường.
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
                    {isSubmitting ? 'Đang xóa...' : 'Xóa Kỳ Nghỉ'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
};
