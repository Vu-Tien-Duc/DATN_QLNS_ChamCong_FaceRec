import React from 'react';
import {
  X,
  User,
  Clock,
  MapPin,
  CalendarDays,
  AlertTriangle,
  Trash2,
  Edit,
} from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { Button } from '../../../../components/chung/NutBam';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';
import {
  WEEKDAYS,
  toIsoDateString,
  toSafeIsoDateOnly,
  getScheduleLecturer,
  getScheduleShift,
  formatDateFull,
  resolveSubject,
  formatSemesterLabel,
  isAdministrativeScheduleRecord,
  getNoSubjectWorkLabel,
} from './lichTrinh.helpers';

interface ModalChiTietLichTrinhProps {
  isOpen: boolean;
  schedule: ScheduleItem | null;
  subjects: SubjectItem[];
  shifts: ShiftItem[];
  lecturers: UserProfile[];
  getUserDepartmentName: (u: any) => string;
  canModifyScheduleItem: (item: ScheduleItem) => boolean;
  onClose: () => void;
  onDelete: (id: string, e?: React.MouseEvent) => void;
  onOpenException: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenEdit: (item: ScheduleItem, e?: React.MouseEvent) => void;
}

export const ModalChiTietLichTrinh: React.FC<ModalChiTietLichTrinhProps> = ({
  isOpen,
  schedule,
  subjects,
  shifts,
  lecturers,
  getUserDepartmentName,
  canModifyScheduleItem,
  onClose,
  onDelete,
  onOpenException,
  onOpenEdit,
}) => {
  if (!isOpen || !schedule) return null;

  const subInfo = resolveSubject(schedule.mon_hoc || schedule.mon_hoc_id, subjects);
  const lec = getScheduleLecturer(schedule, lecturers);
  const sh = getScheduleShift(schedule, shifts);
  const wObj = WEEKDAYS.find((w) => w.value === (schedule.thu_trong_tuan ?? 1)) || WEEKDAYS[0];

  const startP = schedule.tiet_bat_dau || 1;
  const countP = schedule.so_tiet || 4;
  const endP = startP + countP - 1;

  const startDate = schedule.ngay_bat_dau;
  const endDate = schedule.ngay_ket_thuc;
  const isMakeup = schedule.loai_lich === 'day_bu';
  const isRecurring = schedule.lap_lai_hang_tuan ?? true;
  const exceptions = schedule.ngoai_le || [];

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-slate-50/60 dark:bg-slate-900/60">
            <div className="space-y-1.5 pr-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    isMakeup
                      ? 'bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                      : 'bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                  }`}
                >
                  {isMakeup ? 'Lịch Dạy Bù' : 'Lịch Chính Khóa'}
                </span>
                {sh && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                    {sh.ten_ca} ({sh.gio_bat_dau} - {sh.gio_ket_thuc})
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-700 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800">
                  {wObj.label}
                </span>
              </div>

              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                {subInfo?.name || getNoSubjectWorkLabel(schedule, shifts, lecturers)}
                {subInfo?.code && (
                  <span className="text-xs px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-mono font-semibold">
                    {subInfo.code}
                  </span>
                )}
              </h3>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar text-xs">
            {/* Giảng viên & Khung giờ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                  <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Cán bộ / Giảng viên</span>
                </div>
                <div className="space-y-1.5 pl-6 text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Họ và tên:</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">{lec?.ho_ten || 'Chưa phân công'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Mã cán bộ:</span>
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">{lec?.ma_can_bo || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Khoa / Phòng:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{getUserDepartmentName(lec)}</span>
                  </div>
                  {lec?.email && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Email:</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">{lec.email}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Thời gian & Ca học</span>
                </div>
                <div className="space-y-1.5 pl-6 text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Khung giờ:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {schedule.gio_bat_dau} - {schedule.gio_ket_thuc}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Tiết học:</span>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      Tiết {startP} - {endP} ({countP} tiết)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Ca phân công:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{sh?.ten_ca || 'Theo khung giờ'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Phòng học & Địa điểm GPS */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <MapPin className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Địa điểm & Phòng học</span>
              </div>
              <div className="space-y-1.5 pl-6 text-slate-600 dark:text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Phòng học:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">{schedule.phong_hoc || 'Chưa xếp phòng'}</span>
                </div>
                {!isAdministrativeScheduleRecord(schedule, shifts, lecturers) && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Số tín chỉ:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {subInfo?.credits ? `${subInfo.credits} Tín chỉ` : '—'}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-400">Tọa độ GPS Geofence:</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {schedule.vi_do ?? 20.9752}, {schedule.kinh_do ?? 105.7628} (R: {schedule.ban_kinh_met ?? 100}m)
                  </span>
                </div>
              </div>
            </div>

            {/* Khối Thời gian áp dụng & Chu kỳ */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
              <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Kế hoạch Giảng dạy & Hiệu lực</span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                  {isRecurring ? 'Lặp lại hàng tuần' : 'Một lần'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200/40 dark:border-slate-700/40 text-xs">
                <div>
                  <span className="text-slate-400">Hiệu lực từ ngày: </span>
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">{formatDateFull(startDate)}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Đến hết ngày: </span>
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">{formatDateFull(endDate)}</strong>
                </div>
                {!isAdministrativeScheduleRecord(schedule, shifts, lecturers) &&
                  (schedule.nam_hoc || schedule.hoc_ky) && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Năm học / Học kỳ: </span>
                      <strong className="text-slate-800 dark:text-slate-200 font-mono">
                        {schedule.nam_hoc || '—'}
                        {schedule.hoc_ky ? ` • ${formatSemesterLabel(schedule.hoc_ky)}` : ''}
                      </strong>
                    </div>
                  )}
                <div>
                  <span className="text-slate-400">Ngày tạo: </span>
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {schedule.tao_luc ? new Date(schedule.tao_luc).toLocaleString('vi-VN') : '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Cập nhật gần nhất: </span>
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {schedule.cap_nhat_luc ? new Date(schedule.cap_nhat_luc).toLocaleString('vi-VN') : '—'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Lịch Ngoại lệ */}
            {exceptions.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Lịch Ngoại lệ / Báo nghỉ / Dạy bù ({exceptions.length})</span>
                </div>
                <div className="space-y-1.5 pl-6">
                  {exceptions.map((ex: any, idx: number) => {
                    const exDate = ex.ngay;
                    const exStatus = String(ex.trang_thai || '').toLowerCase();
                    const exMakeupDate = ex.ngay_day_bu;
                    const exReason = ex.ly_do;
                    const subLecturerName =
                      ex.giang_vien_day_thay?.ho_ten ||
                      (ex.giang_vien_day_thay_id
                        ? lecturers.find((l) => String(l.id) === String(ex.giang_vien_day_thay_id))?.ho_ten
                        : null);
                    const repShiftName =
                      ex.ca_thay_the?.ten_ca ||
                      (ex.ca_thay_the_id
                        ? shifts.find((s) => String(s.id) === String(ex.ca_thay_the_id))?.ten_ca
                        : null);
                    const todayIso = toIsoDateString(new Date());
                    const effExcDate = toSafeIsoDateOnly(exMakeupDate) || toSafeIsoDateOnly(exDate);
                    const isPastException = Boolean(effExcDate && effExcDate < todayIso);
                    return (
                      <div
                        key={ex.id || idx}
                        className={`text-xs flex items-center justify-between gap-2 flex-wrap ${
                          isPastException
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <span>
                          Ngày {formatDateFull(exDate)}:{' '}
                          <strong>
                            {exStatus === 'nghi'
                              ? 'Nghỉ'
                              : exStatus === 'day_bu'
                                ? 'Dạy bù'
                                : exStatus === 'doi_ca'
                                  ? 'Đổi ca / Dạy thay'
                                  : exStatus === 'huy'
                                    ? 'Hủy buổi'
                                    : exStatus}
                          </strong>{' '}
                          {exMakeupDate
                            ? `→ ${exStatus === 'doi_ca' ? 'Đổi sang' : 'Bù ngày'} ${formatDateFull(exMakeupDate)} `
                            : ''}
                          {subLecturerName ? `• GV dạy thay: ${subLecturerName} ` : ''}
                          {repShiftName ? `• Ca mới: ${repShiftName} ` : ''}
                          {exReason ? `(${exReason})` : ''}
                          {isPastException && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                              Đã qua
                            </span>
                          )}
                        </span>
                        {ex.tao_luc && (
                          <span className="text-[10px] font-mono text-amber-700/80 dark:text-amber-300/80">
                            Ghi nhận: {new Date(ex.tao_luc).toLocaleDateString('vi-VN')}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Detail Footer */}
          <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-900/60">
            <div className="flex items-center gap-2">
              {canModifyScheduleItem(schedule) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => onDelete(schedule.id, e)}
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 dark:border-rose-900/60"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Xóa lịch
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canModifyScheduleItem(schedule) && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => onOpenException(schedule, e)}
                    className="text-amber-600 hover:text-amber-700 hover:bg-amber-50 border-amber-200 dark:border-amber-900/60"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                    Báo nghỉ / bù
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => onOpenEdit(schedule, e)}
                  >
                    <Edit className="w-3.5 h-3.5 mr-1" />
                    Chỉnh sửa
                  </Button>
                </>
              )}
              <Button
                size="sm"
                onClick={onClose}
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
              >
                Đóng
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
};
