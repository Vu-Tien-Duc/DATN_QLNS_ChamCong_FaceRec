import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, AlertCircle, Loader2, X, MapPin } from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { scheduleApi, RegisteredRoomGps } from '../../../../services/lichTrinh.api';
import { ShiftItem, SubjectItem, UserProfile } from '../../../../types/index';
import {
  ScheduleType,
  ScheduleFormData,
  WEEKDAYS,
  computeSingleOccurrenceIso,
  isAdminShiftName,
  extractPeriodRangeFromShiftName,
  getDefaultAcademicContext,
} from './lichTrinh.helpers';
import {
  ChonNhanSuLichTrinh,
  ChonMonHocLichTrinh,
} from './ChonNhanSuVaMonHocLichTrinh';
import { KhungGpsVaThoiGianLichTrinh } from './KhungGpsVaThoiGianLichTrinh';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface DeptOption {
  id: string;
  label: string;
}

interface FilteredSubjectOption {
  sub: SubjectItem;
  sameDept: boolean;
}

interface ModalFormLichTrinhProps {
  isOpen: boolean;
  isEditing: boolean;
  formData: ScheduleFormData;
  setFormData: React.Dispatch<React.SetStateAction<ScheduleFormData>>;
  formValidationErrors: string[];
  conflictError: string | null;
  formSubmitting: boolean;
  isLocatingGps: boolean;
  onLocateGps: () => void;
  isFormLecturerOpen: boolean;
  setIsFormLecturerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  formLecturerSearch: string;
  setFormLecturerSearch: React.Dispatch<React.SetStateAction<string>>;
  formLecturerDeptFilter: string;
  setFormLecturerDeptFilter: React.Dispatch<React.SetStateAction<string>>;
  isFormSubjectOpen: boolean;
  setIsFormSubjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
  formSubjectSearch: string;
  setFormSubjectSearch: React.Dispatch<React.SetStateAction<string>>;
  formSubjectDeptFilter: string;
  setFormSubjectDeptFilter: React.Dispatch<React.SetStateAction<string>>;
  lecturers: UserProfile[];
  filteredFormLecturers: UserProfile[];
  shifts: ShiftItem[];
  sortedShifts: ShiftItem[];
  subjects: SubjectItem[];
  filteredFormSubjects: FilteredSubjectOption[];
  hierarchicalDeptOptions: DeptOption[];
  selectedLecturerDeptId: string;
  isSubjectRequired: boolean;
  isAdministrativeScheduleForm: boolean;
  getUserDepartmentName: (u: any) => string;
  getSubjectDeptName: (sub: SubjectItem) => string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const normalizeRoomCode = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/^(phong|p\.?|giang\s*duong|gd\.?)\s+/i, '')
    .replace(/[^a-z0-9]/g, '');

export const ModalFormLichTrinh: React.FC<ModalFormLichTrinhProps> = ({
  isOpen,
  isEditing,
  formData,
  setFormData,
  formValidationErrors,
  conflictError,
  formSubmitting,
  isLocatingGps,
  onLocateGps,
  isFormLecturerOpen,
  setIsFormLecturerOpen,
  formLecturerSearch,
  setFormLecturerSearch,
  formLecturerDeptFilter,
  setFormLecturerDeptFilter,
  isFormSubjectOpen,
  setIsFormSubjectOpen,
  formSubjectSearch,
  setFormSubjectSearch,
  formSubjectDeptFilter,
  setFormSubjectDeptFilter,
  lecturers,
  filteredFormLecturers,
  shifts,
  sortedShifts,
  subjects,
  filteredFormSubjects,
  hierarchicalDeptOptions,
  selectedLecturerDeptId,
  isSubjectRequired,
  isAdministrativeScheduleForm,
  getUserDepartmentName,
  getSubjectDeptName,
  onClose,
  onSubmit,
}) => {
  const [registeredRooms, setRegisteredRooms] = useState<RegisteredRoomGps[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    scheduleApi
      .getRegisteredRooms()
      .then((res) => {
        if (active && Array.isArray(res?.data)) {
          setRegisteredRooms(res.data);
        }
      })
      .catch(() => {
        // Bỏ qua lỗi mạng nhẹ khi tải gợi ý danh mục phòng học
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const matchedRegisteredRoom = useMemo(() => {
    const key = normalizeRoomCode(formData.phong_hoc);
    if (!key) return null;
    return registeredRooms.find((r) => normalizeRoomCode(r.ma_phong) === key) || null;
  }, [formData.phong_hoc, registeredRooms]);

  // Tự động đồng bộ GPS chuẩn khi khớp phòng đã đăng ký trong Cài đặt hệ thống
  useEffect(() => {
    if (!isOpen || formData.la_truc_tuyen || !matchedRegisteredRoom) return;
    const targetLat = Number(matchedRegisteredRoom.toa_do[1]);
    const targetLng = Number(matchedRegisteredRoom.toa_do[0]);
    const targetRadius = Number(matchedRegisteredRoom.ban_kinh_met) || 50;
    if (
      Number(formData.vi_do) !== targetLat ||
      Number(formData.kinh_do) !== targetLng ||
      Number(formData.ban_kinh_met) !== targetRadius
    ) {
      setFormData((prev) => ({
        ...prev,
        vi_do: targetLat,
        kinh_do: targetLng,
        ban_kinh_met: targetRadius,
      }));
    }
  }, [
    isOpen,
    formData.la_truc_tuyen,
    formData.vi_do,
    formData.kinh_do,
    formData.ban_kinh_met,
    matchedRegisteredRoom,
    setFormData,
  ]);

  const applyRegisteredRoomGps = (room: RegisteredRoomGps, overwriteName = true) => {
    setFormData((prev) => ({
      ...prev,
      phong_hoc: overwriteName ? room.ma_phong : prev.phong_hoc,
      vi_do: Number(room.toa_do[1]),
      kinh_do: Number(room.toa_do[0]),
      ban_kinh_met: Number(room.ban_kinh_met) || prev.ban_kinh_met,
    }));
  };

  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-2xl overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-blue-600" />
                {isEditing ? 'Cập Nhật Lịch Phân Công' : 'Thêm Lịch Phân Công Mới'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Điền thông tin nhân sự, môn học, ca làm việc và phòng học giảng dạy.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form noValidate onSubmit={onSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
            {formValidationErrors.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <strong className="font-bold">Vui lòng kiểm tra và điền đầy đủ thông tin bắt buộc:</strong>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5">
                    {formValidationErrors.map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            {conflictError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <strong className="font-bold">Xung đột lịch học:</strong> {conflictError}
                </div>
              </div>
            )}

            <ChonNhanSuLichTrinh
              formData={formData}
              setFormData={setFormData}
              lecturers={lecturers}
              filteredFormLecturers={filteredFormLecturers}
              hierarchicalDeptOptions={hierarchicalDeptOptions}
              isFormLecturerOpen={isFormLecturerOpen}
              setIsFormLecturerOpen={setIsFormLecturerOpen}
              formLecturerSearch={formLecturerSearch}
              setFormLecturerSearch={setFormLecturerSearch}
              formLecturerDeptFilter={formLecturerDeptFilter}
              setFormLecturerDeptFilter={setFormLecturerDeptFilter}
              getUserDepartmentName={getUserDepartmentName}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ca làm việc <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={formData.ca_id}
                  onChange={(e) => {
                    const sh = shifts.find((s) => s.id === e.target.value);
                    const isAdm = Boolean(sh && isAdminShiftName(sh.ten_ca));
                    const periodRange = !isAdm ? extractPeriodRangeFromShiftName(sh?.ten_ca) : null;
                    const academic = getDefaultAcademicContext();
                    setFormData({
                      ...formData,
                      ca_id: e.target.value,
                      mon_hoc_id: isAdm ? '' : formData.mon_hoc_id,
                      la_truc_tuyen: isAdm ? false : formData.la_truc_tuyen,
                      tiet_bat_dau: isAdm
                        ? ''
                        : periodRange
                          ? periodRange.tiet_bat_dau
                          : formData.tiet_bat_dau,
                      so_tiet: isAdm
                        ? ''
                        : periodRange
                          ? periodRange.so_tiet
                          : formData.so_tiet,
                      nam_hoc: formData.nam_hoc || academic.nam_hoc,
                      hoc_ky: formData.hoc_ky || academic.hoc_ky,
                      gio_bat_dau: sh?.gio_bat_dau || formData.gio_bat_dau,
                      gio_ket_thuc: sh?.gio_ket_thuc || formData.gio_ket_thuc,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="">-- Chọn ca làm việc --</option>
                  {sortedShifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.ten_ca} ({s.gio_bat_dau} - {s.gio_ket_thuc})
                    </option>
                  ))}
                </CustomSelect>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Thứ trong tuần <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={formData.thu_trong_tuan}
                  onChange={(e) => {
                    const nextWd = e.target.value === '' ? '' : Number(e.target.value);
                    setFormData((prev) => ({
                      ...prev,
                      thu_trong_tuan: nextWd,
                      ngay_ket_thuc:
                        prev.loai_lich !== 'day_bu' &&
                        !prev.lap_lai_hang_tuan &&
                        prev.ngay_bat_dau
                          ? computeSingleOccurrenceIso(prev.ngay_bat_dau, nextWd)
                          : prev.ngay_ket_thuc,
                    }));
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="">-- Chọn thứ trong tuần --</option>
                  {WEEKDAYS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label} ({w.shortLabel})
                    </option>
                  ))}
                </CustomSelect>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Phòng học / Địa điểm <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="registered-room-gps-options"
                  value={formData.phong_hoc}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    const key = normalizeRoomCode(nextValue);
                    const matched = key
                      ? registeredRooms.find((r) => normalizeRoomCode(r.ma_phong) === key) || null
                      : null;
                    if (matched && !formData.la_truc_tuyen) {
                      setFormData((prev) => ({
                        ...prev,
                        phong_hoc: nextValue,
                        vi_do: Number(matched.toa_do[1]),
                        kinh_do: Number(matched.toa_do[0]),
                        ban_kinh_met: Number(matched.ban_kinh_met) || prev.ban_kinh_met,
                      }));
                    } else {
                      setFormData((prev) => ({ ...prev, phong_hoc: nextValue }));
                    }
                  }}
                  placeholder="Ví dụ: A101, B202, 205, Giảng đường CNTT"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                />
                {registeredRooms.length > 0 && (
                  <datalist id="registered-room-gps-options">
                    {registeredRooms.map((room) => (
                      <option key={room.ma_phong} value={room.ma_phong}>
                        {`${room.ma_phong} (${room.ban_kinh_met}m)`}
                      </option>
                    ))}
                  </datalist>
                )}
                {!formData.la_truc_tuyen && registeredRooms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[10px] text-slate-400 mr-0.5">Phòng đã có GPS:</span>
                    {registeredRooms.slice(0, 8).map((room) => {
                      const isActive = matchedRegisteredRoom?.ma_phong === room.ma_phong;
                      return (
                        <button
                          key={room.ma_phong}
                          type="button"
                          onClick={() => applyRegisteredRoomGps(room, true)}
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {room.ma_phong}
                        </button>
                      );
                    })}
                  </div>
                )}
                {!formData.la_truc_tuyen && formData.phong_hoc.trim() && (
                  matchedRegisteredRoom ? (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        Đang dùng GPS chuẩn phòng <strong>{matchedRegisteredRoom.ma_phong}</strong> (bán kính{' '}
                        {matchedRegisteredRoom.ban_kinh_met}m) — sửa tọa độ tại Cài đặt hệ thống.
                      </span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-indigo-600 dark:text-indigo-400">
                      Phòng mới — sẽ tự động lưu tọa độ GPS vào Cài đặt hệ thống khi lưu lịch.
                    </p>
                  )
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Cơ sở (dùng để gom ca liền nhau khi chấm công)
                </label>
                <input
                  type="text"
                  value={formData.co_so}
                  onChange={(e) => setFormData({ ...formData, co_so: e.target.value })}
                  placeholder="Ví dụ: Gia Lâm, Láng (để trống nếu chỉ có một cơ sở)"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                />
              </div>

              {!isAdministrativeScheduleForm && (
                <ChonMonHocLichTrinh
                  formData={formData}
                  setFormData={setFormData}
                  subjects={subjects}
                  filteredFormSubjects={filteredFormSubjects}
                  hierarchicalDeptOptions={hierarchicalDeptOptions}
                  selectedLecturerDeptId={selectedLecturerDeptId}
                  isSubjectRequired={isSubjectRequired}
                  isFormSubjectOpen={isFormSubjectOpen}
                  setIsFormSubjectOpen={setIsFormSubjectOpen}
                  setIsFormLecturerOpen={setIsFormLecturerOpen}
                  formSubjectSearch={formSubjectSearch}
                  setFormSubjectSearch={setFormSubjectSearch}
                  formSubjectDeptFilter={formSubjectDeptFilter}
                  setFormSubjectDeptFilter={setFormSubjectDeptFilter}
                  getSubjectDeptName={getSubjectDeptName}
                />
              )}
            </div>

            <KhungGpsVaThoiGianLichTrinh
              formData={formData}
              setFormData={setFormData}
              isLocatingGps={isLocatingGps}
              isAdministrativeScheduleForm={isAdministrativeScheduleForm}
              selectedShift={shifts.find((s) => s.id === formData.ca_id) || null}
              lockedRoomGps={!formData.la_truc_tuyen ? matchedRegisteredRoom : null}
              onLocateGps={onLocateGps}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Loại phân công <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={formData.loai_lich}
                  onChange={(e) => {
                    const nextType = e.target.value as ScheduleType;
                    setFormData((prev) => {
                      if (nextType === 'day_bu') {
                        return {
                          ...prev,
                          loai_lich: nextType,
                          lap_lai_hang_tuan: false,
                          ngay_bat_dau: prev.ngay_day_bu || prev.ngay_bat_dau,
                          ngay_ket_thuc: prev.ngay_day_bu || prev.ngay_bat_dau,
                        };
                      }
                      return {
                        ...prev,
                        loai_lich: nextType,
                        ngay_ket_thuc:
                          !prev.lap_lai_hang_tuan && prev.ngay_bat_dau
                            ? computeSingleOccurrenceIso(prev.ngay_bat_dau, prev.thu_trong_tuan)
                            : prev.ngay_ket_thuc,
                      };
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="chinh_khoa">Lịch chính khóa (Hàng tuần)</option>
                  <option value="day_bu">Lịch dạy bù (Một ngày cụ thể)</option>
                </CustomSelect>
              </div>

              {formData.loai_lich === 'day_bu' ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Ngày dạy bù <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.ngay_day_bu}
                    onChange={(e) => {
                      const mDate = e.target.value;
                      const d = new Date(mDate);
                      const wd = !isNaN(d.getTime()) ? d.getDay() : formData.thu_trong_tuan;
                      setFormData({
                        ...formData,
                        ngay_day_bu: mDate,
                        thu_trong_tuan: wd,
                        ngay_bat_dau: mDate,
                        ngay_ket_thuc: mDate,
                      });
                    }}
                    required
                    className="w-full px-3 py-2 text-xs rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>
              ) : (
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={formData.lap_lai_hang_tuan}
                      onChange={(e) => {
                        const nextRecurring = e.target.checked;
                        setFormData((prev) => ({
                          ...prev,
                          lap_lai_hang_tuan: nextRecurring,
                          ngay_ket_thuc:
                            !nextRecurring && prev.ngay_bat_dau
                              ? computeSingleOccurrenceIso(prev.ngay_bat_dau, prev.thu_trong_tuan)
                              : prev.ngay_ket_thuc,
                        }));
                      }}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>Lặp lại hàng tuần theo thứ đã chọn</span>
                  </label>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {formData.lap_lai_hang_tuan && formData.loai_lich !== 'day_bu'
                      ? 'Hiệu lực từ ngày'
                      : 'Ngày áp dụng / từ ngày'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.ngay_bat_dau}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        ngay_bat_dau: nextStart,
                        ngay_ket_thuc:
                          prev.loai_lich !== 'day_bu' && !prev.lap_lai_hang_tuan && nextStart
                            ? computeSingleOccurrenceIso(nextStart, prev.thu_trong_tuan)
                            : prev.ngay_ket_thuc,
                      }));
                    }}
                    required
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Đến hết ngày <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.ngay_ket_thuc}
                    onChange={(e) => setFormData({ ...formData, ngay_ket_thuc: e.target.value })}
                    disabled={formData.loai_lich === 'day_bu' || !formData.lap_lai_hang_tuan}
                    required
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
              {formData.loai_lich !== 'day_bu' && !formData.lap_lai_hang_tuan && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Đang tắt lặp lại hàng tuần: lịch chỉ diễn ra <strong>duy nhất 1 buổi</strong>
                  {formData.ngay_bat_dau
                    ? ` vào ngày ${
                        computeSingleOccurrenceIso(formData.ngay_bat_dau, formData.thu_trong_tuan) ||
                        formData.ngay_bat_dau
                      }`
                    : ''}{' '}
                  và không lặp sang các tuần sau.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={formSubmitting}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {formSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isEditing ? 'Lưu Thay Đổi' : 'Tạo Phân Công'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </Portal>
  );
};
