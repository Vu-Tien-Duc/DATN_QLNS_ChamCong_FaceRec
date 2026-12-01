import React from 'react';
import { BookOpen, Building2, X, AlertTriangle } from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { DepartmentSelect } from '../../../../components/chung/ChonDonVi';
import { DepartmentItem } from '../../../../types/index';
import { SubjectItem, CreateSubjectPayload } from '../../../../services/monHoc.api';

interface CacModalMonHocProps {
  isCreateModalOpen: boolean;
  editingSubject: SubjectItem | null;
  viewingSubject: SubjectItem | null;
  deletingSubject: SubjectItem | null;
  formData: CreateSubjectPayload;
  setFormData: React.Dispatch<React.SetStateAction<CreateSubjectPayload>>;
  departments: DepartmentItem[];
  isSubmitting: boolean;
  getDepartmentName: (dept: any) => string;
  onCloseFormModal: () => void;
  onCloseViewModal: () => void;
  onCloseDeleteModal: () => void;
  onSubmitForm: (e: React.FormEvent) => void;
  onConfirmDelete: () => void;
}

export const CacModalMonHoc: React.FC<CacModalMonHocProps> = ({
  isCreateModalOpen,
  editingSubject,
  viewingSubject,
  deletingSubject,
  formData,
  setFormData,
  departments,
  isSubmitting,
  getDepartmentName,
  onCloseFormModal,
  onCloseViewModal,
  onCloseDeleteModal,
  onSubmitForm,
  onConfirmDelete,
}) => (
  <>
    {/* MODAL: THÊM MỚI / CHỈNH SỬA MÔN HỌC */}
    {(isCreateModalOpen || editingSubject) && (
      <Portal>
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {editingSubject ? 'Chỉnh Sửa Môn Học' : 'Thêm Môn Học Mới'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {editingSubject
                      ? `Cập nhật thông tin mã môn: ${editingSubject.ma_mon}`
                      : 'Khai báo học phần và định mức giảng dạy'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mã môn học <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.ma_mon}
                    onChange={(e) => setFormData({ ...formData, ma_mon: e.target.value.toUpperCase() })}
                    placeholder="VD: INT2204"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 dark:text-slate-100 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số tín chỉ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.so_tin_chi}
                    onChange={(e) => setFormData({ ...formData, so_tin_chi: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 dark:text-slate-100"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    ~{(Number(formData.so_tin_chi) || 0) * 15} tiết chuẩn giảng dạy
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên môn học <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.ten_mon}
                  onChange={(e) => setFormData({ ...formData, ten_mon: e.target.value })}
                  placeholder="VD: Cơ sở dữ liệu & Phân tích"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Khoa / Bộ môn phụ trách
                </label>
                <div className="w-full">
                  <DepartmentSelect
                    departments={departments}
                    value={formData.phong_ban_id || ''}
                    onChange={(deptId) => setFormData({ ...formData, phong_ban_id: deptId })}
                    allowAll={true}
                    allLabel="-- Chưa gán khoa / bộ môn --"
                    placeholder="Chọn Khoa / Bộ môn phụ trách..."
                    size="md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trạng thái giảng dạy
                </label>
                <div className="flex items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="isActive"
                      checked={formData.kich_hoat === true}
                      onChange={() => setFormData({ ...formData, kich_hoat: true })}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-xs text-slate-700 font-medium">Đang giảng dạy (Active)</span>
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mô tả học phần
                </label>
                <textarea
                  rows={3}
                  value={formData.mo_ta || ''}
                  onChange={(e) => setFormData({ ...formData, mo_ta: e.target.value })}
                  placeholder="Mục tiêu môn học, đề cương, chuẩn đầu ra..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 dark:text-slate-100"
                ></textarea>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onCloseFormModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang lưu...' : editingSubject ? 'Lưu Thay Đổi' : 'Thêm Môn Học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Portal>
    )}

    {/* MODAL: XEM CHI TIẾT MÔN HỌC */}
    {viewingSubject && (
      <Portal>
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Chi Tiết Học Phần Đào Tạo</h3>
                  <p className="text-[11px] text-slate-400 font-mono font-semibold text-indigo-600">
                    {viewingSubject.ma_mon}
                  </p>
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
                  Tên môn học
                </span>
                <p className="text-base font-bold text-slate-900">{viewingSubject.ten_mon}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 py-2 border-y border-slate-100">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Số tín chỉ
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200/60">
                    {viewingSubject.so_tin_chi || 3} Tín chỉ
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Định mức giờ chuẩn
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    {(Number(viewingSubject.so_tin_chi) || 3) * 15} tiết chuẩn
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Khoa / Bộ môn phụ trách
                </span>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <span>{getDepartmentName(viewingSubject.phong_ban_id)}</span>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Trạng thái
                </span>
                {viewingSubject.kich_hoat ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Đang giảng dạy trong chương trình
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                    Tạm ngưng mở lớp
                  </span>
                )}
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Mô tả học phần
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  {viewingSubject.mo_ta || 'Không có mô tả chi tiết cho môn học này.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Ngày tạo
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {(viewingSubject as any).tao_luc
                      ? new Date((viewingSubject as any).tao_luc).toLocaleString('vi-VN')
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Cập nhật gần nhất
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {(viewingSubject as any).cap_nhat_luc
                      ? new Date((viewingSubject as any).cap_nhat_luc).toLocaleString('vi-VN')
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
                <button
                  type="button"
                  onClick={onCloseViewModal}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      </Portal>
    )}

    {/* MODAL: XÁC NHẬN XÓA MÔN HỌC */}
    {deletingSubject && (
      <Portal>
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Xác Nhận Xóa Môn Học
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bạn có chắc chắn muốn xóa học phần{' '}
                <b className="text-slate-800 dark:text-slate-200 font-mono">
                  {deletingSubject.ma_mon}
                </b>{' '}
                - <b className="text-slate-800 dark:text-slate-200">{deletingSubject.ten_mon}</b> khỏi hệ thống?
              </p>
              <p className="text-[11px] text-rose-500 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/30 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900/50 font-medium">
                Hành động này sẽ không thể khôi phục và có thể ảnh hưởng đến các lớp học phần và thời khóa biểu liên quan.
              </p>
              <div className="pt-3 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onCloseDeleteModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onConfirmDelete}
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang xóa...' : 'Xóa Học Phần'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </Portal>
    )}
  </>
);
