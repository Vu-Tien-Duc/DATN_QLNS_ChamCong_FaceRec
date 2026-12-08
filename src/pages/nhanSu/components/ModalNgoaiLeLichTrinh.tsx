import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { Portal } from '../../../components/chung/CongDichChuyen';
import { Button } from '../../../components/chung/NutBam';
import { ShiftItem, UserProfile } from '../../../types';
import {
  ScheduleExceptionFormData,
  isTeachingCapableUser,
  isAdminShiftName,
} from './lichTrinh/lichTrinh.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface ModalNgoaiLeLichTrinhProps {
  isOpen: boolean;
  exceptionData: ScheduleExceptionFormData;
  submitting: boolean;
  lecturers?: UserProfile[];
  shifts?: ShiftItem[];
  currentLecturerId?: string;
  isTeachingSchedule?: boolean;
  onChange: (next: ScheduleExceptionFormData) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ModalNgoaiLeLichTrinh: React.FC<ModalNgoaiLeLichTrinhProps> = ({
  isOpen,
  exceptionData,
  submitting,
  lecturers = [],
  shifts = [],
  currentLecturerId = '',
  isTeachingSchedule = true,
  onChange,
  onClose,
  onSubmit,
}) => {
  if (!isOpen) return null;

  const normalizedStatus = String(exceptionData.trang_thai || '').toLowerCase();
  const isMakeup = normalizedStatus === 'day_bu';
  const isShiftSwap = normalizedStatus === 'doi_ca';

  const substituteCandidates = lecturers.filter(
    (u) =>
      String(u.id) !== String(currentLecturerId || '') &&
      u.kich_hoat !== false &&
      isTeachingCapableUser(u)
  );
  const activeShifts = shifts.filter(
    (s) => s.kich_hoat !== false && (!isTeachingSchedule || !isAdminShiftName(s.ten_ca))
  );

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 animate-in zoom-in-95 duration-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Ghi Nhận Báo Nghỉ / Bù / Đổi Ca
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Ngày áp dụng <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={exceptionData.ngay}
                onChange={(e) => onChange({ ...exceptionData, ngay: e.target.value })}
                required
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Trạng thái ngoại lệ
              </label>
              <CustomSelect
                value={exceptionData.trang_thai}
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  onChange({
                    ...exceptionData,
                    trang_thai: nextStatus,
                    ...(nextStatus !== 'day_bu' && nextStatus !== 'doi_ca' ? { ngay_day_bu: '' } : {}),
                    ...(nextStatus !== 'doi_ca'
                      ? { giang_vien_day_thay_id: '', ca_thay_the_id: '' }
                      : {}),
                  });
                }}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value="nghi">Báo Nghỉ (Tạm hoãn buổi học)</option>
                <option value="day_bu">Xếp Lịch Học Bù</option>
                <option value="doi_ca">Đổi Ca / Dạy Thay</option>
                <option value="huy">Hủy Bỏ Buổi Học Này</option>
              </CustomSelect>
            </div>

            {isMakeup && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ngày học bù dự kiến <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={exceptionData.ngay_day_bu}
                  onChange={(e) => onChange({ ...exceptionData, ngay_day_bu: e.target.value })}
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                />
              </div>
            )}

            {isShiftSwap && (
              <div className="space-y-3 p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Giảng viên dạy thay
                  </label>
                  <CustomSelect
                    aria-label="Giảng viên dạy thay"
                    value={exceptionData.giang_vien_day_thay_id}
                    onChange={(e) => onChange({ ...exceptionData, giang_vien_day_thay_id: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">-- Giữ nguyên giảng viên chính --</option>
                    {substituteCandidates.map((lec) => (
                      <option key={lec.id} value={lec.id}>
                        {lec.ho_ten}
                        {lec.ma_can_bo ? ` (${lec.ma_can_bo})` : ''}
                      </option>
                    ))}
                  </CustomSelect>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ca thay thế (tùy chọn)
                  </label>
                  <CustomSelect
                    aria-label="Ca thay thế"
                    value={exceptionData.ca_thay_the_id}
                    onChange={(e) => onChange({ ...exceptionData, ca_thay_the_id: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">-- Giữ nguyên ca hiện tại --</option>
                    {activeShifts.map((shift) => (
                      <option key={shift.id} value={shift.id}>
                        {shift.ten_ca} ({shift.gio_bat_dau} - {shift.gio_ket_thuc})
                      </option>
                    ))}
                  </CustomSelect>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ngày đổi ca (tùy chọn, nếu dời sang ngày khác)
                  </label>
                  <input
                    type="date"
                    value={exceptionData.ngay_day_bu}
                    onChange={(e) => onChange({ ...exceptionData, ngay_day_bu: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>

                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  Chọn ít nhất 1 thay đổi: Giảng viên dạy thay, Ca thay thế hoặc Ngày đổi ca.
                </p>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Lý do ghi nhận
              </label>
              <textarea
                value={exceptionData.ly_do}
                onChange={(e) => onChange({ ...exceptionData, ly_do: e.target.value })}
                rows={2}
                placeholder={
                  isShiftSwap
                    ? 'Nhập lý do đổi ca / phân công giảng viên dạy thay...'
                    : 'Nhập lý do giảng viên bận công tác / lịch bù...'
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Hủy
              </Button>
              <Button type="submit" isLoading={submitting} className="bg-amber-600 hover:bg-amber-700 text-white">
                <CheckCircle2 className="w-4 h-4 mr-1.5" />
                Xác nhận
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Portal>
  );
};
