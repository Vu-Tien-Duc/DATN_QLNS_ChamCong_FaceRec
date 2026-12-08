import React, { useEffect } from 'react';
import {
  Plus,
  X,
  CalendarDays,
  AlertTriangle,
} from 'lucide-react';
import { Portal } from '../../../components/chung/CongDichChuyen';
import { Button } from '../../../components/chung/NutBam';
import { useAuthStore } from '../../../stores/useXacThucStore';
import { hasRole } from '../../../utils/phanQuyen';
import {
  LeaveBalanceData,
  BackendLeaveType,
} from '../../../services/donNghiPhep.api';
import { ShiftItem } from '../../../types/index';
import { formatDateVN } from '../../../utils/dinhDang';
import { CreateLeaveFormState } from './donNghiPhep.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface ModalTaoDonNghiPhepProps {
  isOpen: boolean;
  leaveBalance: LeaveBalanceData | null;
  createFormData: CreateLeaveFormState;
  setCreateFormData: React.Dispatch<React.SetStateAction<CreateLeaveFormState>>;
  calculatedFormDays: number;
  schedules: any[];
  shifts: ShiftItem[];
  teachers: any[];
  currentUserId?: string;
  createReasonRef: React.RefObject<HTMLTextAreaElement | null>;
  createSubmitting: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ModalTaoDonNghiPhep: React.FC<ModalTaoDonNghiPhepProps> = ({
  isOpen,
  leaveBalance,
  createFormData,
  setCreateFormData,
  calculatedFormDays,
  schedules,
  shifts,
  teachers,
  currentUserId,
  createReasonRef,
  createSubmitting,
  onClose,
  onSubmit,
}) => {
  const { user: authUser } = useAuthStore();
  const effectiveUserId = String(currentUserId || authUser?.id || '');
  const myOwnSchedules = (Array.isArray(schedules) ? schedules : []).filter(
    (s: any) => Boolean(effectiveUserId) && String(s?.nguoi_dung_id || s?.giang_vien?.id || '') === effectiveUserId
  );
  const staffType = String(
    (authUser as { loai_nhan_su?: string; ho_so?: { loai_nhan_su?: string } } | null)?.ho_so?.loai_nhan_su ||
      (authUser as { loai_nhan_su?: string } | null)?.loai_nhan_su ||
      ''
  ).toLowerCase();
  const canUseTeachingLeaveTypes =
    hasRole(authUser, ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']) ||
    staffType === 'giang_vien' ||
    staffType === 'thinh_giang' ||
    myOwnSchedules.length > 0;

  useEffect(() => {
    if (!isOpen || canUseTeachingLeaveTypes) return;
    if (createFormData.loai_don === 'day_bu' || createFormData.loai_don === 'doi_ca') {
      setCreateFormData((prev) => ({ ...prev, loai_don: 'nghi_phep' }));
    }
  }, [isOpen, canUseTeachingLeaveTypes, createFormData.loai_don, setCreateFormData]);

  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 animate-in zoom-in-95 duration-200">
          {/* Header: Cố định phía trên */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 flex items-center justify-center shrink-0">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Tạo Đơn Xin Nghỉ Phép Mới
                </h3>
                <p className="text-[11px] text-slate-500">
                  Gửi đến Trưởng Khoa / Phòng Ban thẩm định &amp; phê duyệt
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form: Thân cuộn mượt + Chân trang cố định */}
          <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3.5 text-xs">
              {/* Hạn mức ngày phép năm của bạn */}
              {leaveBalance && !leaveBalance.is_admin && (
                <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-100">
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      Quỹ Phép Năm Của Bạn ({leaveBalance.nam || new Date().getFullYear()}):
                    </span>
                    <span className="font-mono text-xs text-blue-700 dark:text-blue-300 font-bold bg-white/80 dark:bg-slate-900/80 px-2 py-0.5 rounded-full border border-blue-200/60 dark:border-blue-800">
                      Còn {leaveBalance.so_ngay_kha_dung} / {leaveBalance.han_muc_phep_nam} ngày khả dụng
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] pt-1.5 border-t border-blue-200/50 dark:border-blue-900/40">
                    <div className="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-blue-100 dark:border-blue-900/20">
                      <span className="text-slate-500 block text-[10px]">Được phép:</span>
                      <strong className="text-slate-800 dark:text-slate-200 font-mono text-xs">{leaveBalance.han_muc_phep_nam} ngày</strong>
                    </div>
                    <div className="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-blue-100 dark:border-blue-900/20">
                      <span className="text-slate-500 block text-[10px]">Đã nghỉ:</span>
                      <strong className="text-slate-800 dark:text-slate-200 font-mono text-xs">{leaveBalance.so_ngay_da_nghi} ngày</strong>
                    </div>
                    <div className="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-blue-100 dark:border-blue-900/20">
                      <span className="text-slate-500 block text-[10px]">Đang chờ duyệt:</span>
                      <strong className="text-amber-600 dark:text-amber-400 font-mono text-xs">{leaveBalance.so_ngay_cho_duyet} ngày</strong>
                    </div>
                  </div>
                  {createFormData.loai_don === 'nghi_phep' && calculatedFormDays > leaveBalance.so_ngay_kha_dung && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1 pt-1 border-t border-rose-200/60 dark:border-rose-900/40">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Số ngày xin nghỉ ({calculatedFormDays} ngày) vượt quá số ngày phép khả dụng ({leaveBalance.so_ngay_kha_dung} ngày)!
                    </div>
                  )}
                </div>
              )}

              {/* Loại nghỉ phép */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Hình thức nghỉ phép:
                </label>
                <CustomSelect
                  value={createFormData.loai_don}
                  onChange={(e) => setCreateFormData({ ...createFormData, loai_don: e.target.value as BackendLeaveType })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium"
                >
                  <option value="nghi_phep">Nghỉ phép thường niên (Trừ vào phép năm)</option>
                  {canUseTeachingLeaveTypes && (
                    <>
                      <option value="day_bu">Đăng ký dạy bù (Có chọn lịch học)</option>
                      <option value="doi_ca">Xin đổi ca dạy với giảng viên khác</option>
                    </>
                  )}
                  <option value="nghi_om">Nghỉ ốm đau / Y tế / Thai sản (Có xác nhận y tế)</option>
                  <option value="viec_rieng">Việc riêng không hưởng lương</option>
                  <option value="giai_trinh_cong">Giải trình chấm công (Quên quẹt thẻ / Bổ sung giờ dạy)</option>
                </CustomSelect>
              </div>

              {/* Ngày bắt đầu & Ngày kết thúc */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Từ ngày:
                  </label>
                  <input
                    type="date"
                    value={createFormData.ngay_bat_dau}
                    onChange={(e) => {
                      const newStart = e.target.value;
                      setCreateFormData((prev) => ({
                        ...prev,
                        ngay_bat_dau: newStart,
                        ngay_ket_thuc: prev.nua_ngay ? newStart : prev.ngay_ket_thuc,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                    <span>Đến ngày:</span>
                    {createFormData.nua_ngay && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">(Khóa trong ngày)</span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={createFormData.nua_ngay ? createFormData.ngay_bat_dau : createFormData.ngay_ket_thuc}
                    onChange={(e) => setCreateFormData({ ...createFormData, ngay_ket_thuc: e.target.value })}
                    disabled={createFormData.nua_ngay}
                    className={`w-full px-3 py-2 rounded-lg border font-mono transition-colors ${
                      createFormData.nua_ngay
                        ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed select-none'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                    }`}
                    required
                  />
                </div>
              </div>

              {/* Checkbox nửa ngày & Tính ngày */}
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={createFormData.nua_ngay}
                    onChange={(e) => {
                      const isChecked = e.target.checked;
                      setCreateFormData((prev) => ({
                        ...prev,
                        nua_ngay: isChecked,
                        ngay_ket_thuc: isChecked ? prev.ngay_bat_dau : prev.ngay_ket_thuc,
                      }));
                    }}
                    className="rounded text-brand-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Chỉ nghỉ nửa ngày (Buổi sáng / chiều)
                  </span>
                </label>
                <span className="font-mono font-bold text-brand-600 dark:text-brand-400">
                  {calculatedFormDays} ngày công
                </span>
              </div>

              {/* Số tiết nghỉ giảng dạy (chỉ hiện với khối giảng dạy) */}
              {canUseTeachingLeaveTypes && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Số tiết nghỉ giảng dạy <span className="font-normal text-slate-400">(không bắt buộc)</span>:
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={createFormData.so_tiet_nghi}
                    onChange={(e) => setCreateFormData({ ...createFormData, so_tiet_nghi: e.target.value })}
                    placeholder="Nhập số tiết nếu xin nghỉ/đổi theo tiết (VD: 2 hoặc 4)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              )}

              {/* Lịch học & Ngày dạy bù (nếu là day_bu) */}
              {createFormData.loai_don === 'day_bu' && (
                <div className="space-y-2 p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                  <div className="font-bold text-blue-700 dark:text-blue-300">
                    Thông tin lớp học cần dạy bù:
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Chọn lớp học:</label>
                    <CustomSelect
                      value={createFormData.lich_trinh_id}
                      onChange={(e) => setCreateFormData({ ...createFormData, lich_trinh_id: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Chọn buổi giảng dạy cần bù --</option>
                      {myOwnSchedules.map((s: any) => {
                        const sId = s.id;
                        return (
                          <option key={sId} value={sId}>
                            {s.mon_hoc?.ten_mon || 'Môn học'} - Phòng {s.phong_hoc || 'Online'} (
                            {s.thu_trong_tuan !== undefined && s.thu_trong_tuan !== null
                              ? Number(s.thu_trong_tuan) === 0
                                ? 'Chủ nhật'
                                : `Thứ ${Number(s.thu_trong_tuan) + 1}`
                              : formatDateVN(s.ngay_bat_dau)}
                            {s.gio_bat_dau ? ` ${s.gio_bat_dau}-${s.gio_ket_thuc}` : ''})
                          </option>
                        );
                      })}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Ngày dạy bù dự kiến:</label>
                    <input
                      type="date"
                      value={createFormData.ngay_day_bu}
                      onChange={(e) => setCreateFormData({ ...createFormData, ngay_day_bu: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              {/* Thông tin Đổi ca / Giảng viên dạy thay (nếu là doi_ca) */}
              {createFormData.loai_don === 'doi_ca' && (
                <div className="space-y-2.5 p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                  <div className="font-bold text-amber-800 dark:text-amber-300">
                    Thông tin đổi ca / phân công dạy thay:
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Buổi giảng dạy liên quan:</label>
                    <CustomSelect
                      value={createFormData.lich_trinh_id}
                      onChange={(e) => setCreateFormData({ ...createFormData, lich_trinh_id: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Chọn buổi học cần đổi --</option>
                      {myOwnSchedules.map((s: any) => {
                        const sId = s.id;
                        return (
                          <option key={sId} value={sId}>
                            {s.mon_hoc?.ten_mon || 'Môn học'} - Phòng {s.phong_hoc || 'Online'} (
                            {s.thu_trong_tuan !== undefined && s.thu_trong_tuan !== null
                              ? Number(s.thu_trong_tuan) === 0
                                ? 'Chủ nhật'
                                : `Thứ ${Number(s.thu_trong_tuan) + 1}`
                              : formatDateVN(s.ngay_bat_dau)}
                            {s.gio_bat_dau ? ` ${s.gio_bat_dau}-${s.gio_ket_thuc}` : ''})
                          </option>
                        );
                      })}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Ca làm việc thay thế:</label>
                    <CustomSelect
                      value={createFormData.ca_thay_the_id}
                      onChange={(e) => setCreateFormData({ ...createFormData, ca_thay_the_id: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Chọn ca thay thế --</option>
                      {shifts.map((sh) => {
                        const shId = sh.id;
                        return (
                          <option key={shId} value={shId}>
                            {sh.ten_ca} ({sh.gio_bat_dau} - {sh.gio_ket_thuc})
                          </option>
                        );
                      })}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Giảng viên dạy thay:</label>
                    <CustomSelect
                      value={createFormData.giang_vien_day_thay_id}
                      onChange={(e) => setCreateFormData({ ...createFormData, giang_vien_day_thay_id: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Chọn giảng viên dạy thay --</option>
                      {teachers
                        .filter((t) => t.id !== currentUserId)
                        .map((t) => {
                          const tId = t.id;
                          return (
                            <option key={tId} value={tId}>
                              {t.ho_ten} {t.ma_can_bo ? `(${t.ma_can_bo})` : ''}
                            </option>
                          );
                        })}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Ngày dạy bù / đổi sang (tùy chọn):</label>
                    <input
                      type="date"
                      value={createFormData.ngay_day_bu}
                      onChange={(e) => setCreateFormData({ ...createFormData, ngay_day_bu: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              {/* Lý do xin nghỉ */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Lý do xin nghỉ chi tiết:
                </label>
                <textarea
                  ref={createReasonRef}
                  defaultValue=""
                  placeholder="Ghi rõ lý do xin nghỉ phép, kế hoạch bàn giao công việc..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              {/* File đính kèm */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tệp minh chứng đính kèm (nếu có):
                </label>
                <input
                  type="file"
                  onChange={(e) => setCreateFormData({ ...createFormData, file: e.target.files?.[0] || null })}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 dark:file:bg-slate-800 dark:file:text-slate-300 cursor-pointer"
                />
              </div>
            </div>

            {/* Nút hành động modal cố định ở chân */}
            <div className="flex justify-end gap-2 px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={createSubmitting}
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={createSubmitting}
                className="bg-brand-600 hover:bg-brand-500 text-white"
              >
                {createSubmitting ? 'Đang gửi đơn...' : 'Gửi Đơn Xin Nghỉ'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Portal>
  );
};
