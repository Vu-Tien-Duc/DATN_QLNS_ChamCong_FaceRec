import React from 'react';
import {
  Calendar as CalendarIcon,
  MapPin,
  Search,
  Check,
  ChevronDown,
  AlertCircle,
  Loader2,
  LocateFixed,
  X,
} from 'lucide-react';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import {
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';
import {
  ScheduleType,
  ScheduleFormData,
  WEEKDAYS,
  computeSingleOccurrenceIso,
  isAdminShiftName,
  toMinutesOfDay,
} from './lichTrinh.helpers';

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
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-2xl overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
          {/* Header */}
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

          {/* Form */}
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

            {/* Nhân sự / Giảng viên phụ trách (Searchable Combobox) */}
            <div className="space-y-1 relative">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nhân sự / Giảng viên phụ trách <span className="text-rose-500">*</span>
              </label>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormLecturerOpen((prev) => !prev);
                    setFormLecturerSearch('');
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 flex items-center justify-between text-left focus:ring-2 focus:ring-blue-500/20"
                >
                  <span>
                    {(() => {
                      const sel = lecturers.find((l) => l.id === formData.userId);
                      return sel
                        ? `${sel.ho_ten} (${sel.ma_can_bo || 'N/A'}) - ${getUserDepartmentName(sel)}`
                        : '-- Chọn nhân sự / giảng viên --';
                    })()}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {isFormLecturerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsFormLecturerOpen(false)}
                    />
                    <div className="absolute left-0 top-full mt-1 w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl z-40 p-2 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            autoFocus
                            value={formLecturerSearch}
                            onChange={(e) => setFormLecturerSearch(e.target.value)}
                            placeholder="Tìm tên, mã GV, email..."
                            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <select
                          value={formLecturerDeptFilter}
                          onChange={(e) => setFormLecturerDeptFilter(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="">-- Tất cả Khoa / Đơn vị --</option>
                          {hierarchicalDeptOptions.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar">
                        {filteredFormLecturers.length === 0 ? (
                          <div className="px-3 py-4 text-center text-xs text-slate-400">
                            Không tìm thấy nhân sự phù hợp.
                          </div>
                        ) : (
                          filteredFormLecturers.map((lec) => {
                            const isSelected = formData.userId === lec.id;
                            return (
                              <button
                                key={lec.id}
                                type="button"
                                onClick={() => {
                                  setFormData({ ...formData, userId: lec.id });
                                  setIsFormLecturerOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                  isSelected
                                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <div>
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                                    {lec.ho_ten}
                                    {lec.ma_can_bo && (
                                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
                                        {lec.ma_can_bo}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {getUserDepartmentName(lec)} {lec.email ? `• ${lec.email}` : ''}
                                  </div>
                                </div>
                                {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Ca làm việc & Thứ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ca làm việc <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.shiftId}
                  onChange={(e) => {
                    const sh = shifts.find((s) => s.id === e.target.value);
                    const isAdm = Boolean(sh && isAdminShiftName(sh.ten_ca));
                    setFormData({
                      ...formData,
                      shiftId: e.target.value,
                      subjectId: isAdm ? '' : formData.subjectId,
                      startTime: sh?.gio_bat_dau || formData.startTime,
                      endTime: sh?.gio_ket_thuc || formData.endTime,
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
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Thứ trong tuần <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.weekday}
                  onChange={(e) => {
                    const nextWd = e.target.value === '' ? '' : Number(e.target.value);
                    setFormData((prev) => ({
                      ...prev,
                      weekday: nextWd,
                      endDate:
                        prev.scheduleType !== 'day_bu' && !prev.isRecurring && prev.startDate
                          ? computeSingleOccurrenceIso(prev.startDate, nextWd)
                          : prev.endDate,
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
                </select>
              </div>
            </div>

            {/* Phòng học & Môn học */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Phòng học / Địa điểm <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.roomId}
                  onChange={(e) => setFormData({ ...formData, roomId: e.target.value })}
                  placeholder="Ví dụ: Giảng đường CNTT A2-301, Văn phòng Đào Tạo"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                />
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
                <div className="space-y-1 sm:col-span-2 relative">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isSubjectRequired ? (
                      <>
                        Môn học <span className="text-rose-500">*</span>
                      </>
                    ) : (
                      'Môn học (nếu có)'
                    )}
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsFormSubjectOpen((prev) => !prev);
                        setIsFormLecturerOpen(false);
                        setFormSubjectSearch('');
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2 text-left focus:ring-2 focus:ring-blue-500/20"
                    >
                      <span className="truncate">
                        {(() => {
                          if (!formData.subjectId) {
                            return isSubjectRequired
                              ? '-- Chọn môn học (bắt buộc cho Giảng viên) --'
                              : '-- Không gắn môn học (Hành chính / Sinh hoạt) --';
                          }
                          const selSub = subjects.find((s) => s.id === formData.subjectId);
                          if (!selSub) return '-- Môn học đã chọn --';
                          return `${selSub.ma_mon ? `[${selSub.ma_mon}] ` : ''}${selSub.ten_mon} (${selSub.so_tin_chi || 3} TC) • ${getSubjectDeptName(selSub)}`;
                        })()}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {!isSubjectRequired && formData.subjectId && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              setFormData({ ...formData, subjectId: '' });
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                                setFormData({ ...formData, subjectId: '' });
                              }
                            }}
                            className="p-0.5 text-slate-400 hover:text-rose-600 rounded"
                            title="Bỏ chọn môn học"
                          >
                            <X className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>

                    {isFormSubjectOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setIsFormSubjectOpen(false)}
                        />
                        <div className="absolute left-0 top-full mt-1 w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl z-40 p-2 space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                autoFocus
                                value={formSubjectSearch}
                                onChange={(e) => setFormSubjectSearch(e.target.value)}
                                placeholder="Tìm mã môn, tên môn, khoa..."
                                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              <select
                                value={formSubjectDeptFilter}
                                onChange={(e) => setFormSubjectDeptFilter(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              >
                                <option value="">-- Tất cả Khoa / Bộ môn --</option>
                                {hierarchicalDeptOptions.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                              {selectedLecturerDeptId && formSubjectDeptFilter !== selectedLecturerDeptId && (
                                <button
                                  type="button"
                                  onClick={() => setFormSubjectDeptFilter(selectedLecturerDeptId)}
                                  className="px-2 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold shrink-0 hover:bg-indigo-100"
                                  title="Lọc nhanh theo đơn vị của giảng viên đang chọn"
                                >
                                  Khoa GV
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="max-h-56 overflow-y-auto space-y-0.5 custom-scrollbar">
                            {!isSubjectRequired && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData({ ...formData, subjectId: '' });
                                  setIsFormSubjectOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                  !formData.subjectId
                                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <span>-- Không gắn môn học (Hành chính / Sinh hoạt) --</span>
                                {!formData.subjectId && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                              </button>
                            )}

                            {filteredFormSubjects.length === 0 ? (
                              <div className="px-3 py-4 text-center text-xs text-slate-400">
                                Không tìm thấy môn học phù hợp.
                              </div>
                            ) : (
                              filteredFormSubjects.map(({ sub, sameDept }) => {
                                const isSelected = formData.subjectId === sub.id;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => {
                                      setFormData({ ...formData, subjectId: sub.id });
                                      setIsFormSubjectOpen(false);
                                    }}
                                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                                      isSelected
                                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 flex-wrap">
                                        {sub.ma_mon && (
                                          <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400">
                                            {sub.ma_mon}
                                          </span>
                                        )}
                                        <span className="truncate">{sub.ten_mon || 'Môn học'}</span>
                                        {sameDept && (
                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                                            Cùng khoa GV
                                          </span>
                                        )}
                                        {sub.kich_hoat === false && (
                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300">
                                            Tạm ngưng
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                        {getSubjectDeptName(sub)} • {sub.so_tin_chi || 3} TC
                                      </div>
                                    </div>
                                    {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* A2: Cờ lịch trực tuyến */}
            <div className="flex items-center gap-2.5 py-1">
              <input
                type="checkbox"
                id="la_truc_tuyen_cb"
                checked={Boolean(formData.la_truc_tuyen)}
                onChange={(e) => setFormData({ ...formData, la_truc_tuyen: e.target.checked })}
                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
              />
              <label htmlFor="la_truc_tuyen_cb" className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                Lịch dạy trực tuyến (online) – bỏ qua kiểm tra GPS khi chấm công
              </label>
            </div>

            {/* Tọa độ GPS & Bán kính điểm danh (Geofence NTU) */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  <span>Tọa độ GPS & Bán kính điểm danh (Geofence NTU)</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">
                    Mặc định: 28A Lê Trọng Tấn, Hà Đông
                  </span>
                  <button
                    type="button"
                    onClick={onLocateGps}
                    disabled={isLocatingGps}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                    title="Lấy tọa độ GPS hiện tại của thiết bị điền vào Vĩ độ / Kinh độ"
                  >
                    {isLocatingGps ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3 h-3" />
                    )}
                    <span>{isLocatingGps ? 'Đang định vị...' : 'Đặt vị trí hiện tại'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">Vĩ độ (Lat):</span>
                  <input
                    type="number"
                    step="any"
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">Kinh độ (Lng):</span>
                  <input
                    type="number"
                    step="any"
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">Bán kính hợp lệ (mét):</span>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={formData.radiusMeters}
                    onChange={(e) => setFormData({ ...formData, radiusMeters: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>
            </div>

            {/* Giờ bắt đầu, Kết thúc & Tiết học */}
            <div className={`grid grid-cols-2 ${isAdministrativeScheduleForm ? 'sm:grid-cols-2' : 'sm:grid-cols-4'} gap-3`}>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Giờ bắt đầu <span className="text-rose-500">*</span>
                </label>
                <input
                  type="time"
                  value={formData.startTime}
                  onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Giờ kết thúc <span className="text-rose-500">*</span>
                </label>
                <input
                  type="time"
                  value={formData.endTime}
                  onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
                />
              </div>

              {!isAdministrativeScheduleForm && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Tiết bắt đầu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      placeholder="VD: 1"
                      value={formData.startPeriod}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          startPeriod: e.target.value === '' ? '' : Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Số tiết <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      placeholder="VD: 3"
                      value={formData.periodCount}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          periodCount: e.target.value === '' ? '' : Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
                    />
                  </div>
                </>
              )}
            </div>
            {isAdministrativeScheduleForm ? (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl px-3 py-2 -mt-1">
                Lịch Ca Hành chính / công tác chung không yêu cầu nhập Tiết học, Năm học hay Học kỳ.
              </div>
            ) : (
              formData.startPeriod !== '' &&
              formData.periodCount !== '' && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 -mt-2">
                  {(() => {
                    const sMin = toMinutesOfDay(formData.startTime);
                    const eMin = toMinutesOfDay(formData.endTime);
                    const mins = formData.startTime && formData.endTime && eMin > sMin ? eMin - sMin : 0;
                    const endPeriod = Number(formData.startPeriod) + Number(formData.periodCount) - 1;
                    return `Khung tiết: Tiết ${formData.startPeriod} – ${endPeriod} (${formData.periodCount} tiết)${mins > 0 ? ` • Thời lượng ca: ${mins} phút` : ''}`;
                  })()}
                </div>
              )
            )}

            {/* Năm học & Học kỳ (chỉ hiển thị với lịch giảng dạy) */}
            {!isAdministrativeScheduleForm && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Năm học <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.academicYear}
                    onChange={(e) => setFormData({ ...formData, academicYear: e.target.value })}
                    placeholder="VD: 2026-2027"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Học kỳ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.semester}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        semester: e.target.value === '' ? '' : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">-- Chọn học kỳ --</option>
                    <option value={1}>Học kỳ 1</option>
                    <option value={2}>Học kỳ 2</option>
                    <option value={3}>Học kỳ Hè</option>
                  </select>
                </div>
              </div>
            )}

            {/* Loại lịch & Ngày dạy bù (nếu có) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Loại phân công <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.scheduleType}
                  onChange={(e) => {
                    const nextType = e.target.value as ScheduleType;
                    setFormData((prev) => {
                      if (nextType === 'day_bu') {
                        return {
                          ...prev,
                          scheduleType: nextType,
                          isRecurring: false,
                          startDate: prev.makeupDate || prev.startDate,
                          endDate: prev.makeupDate || prev.startDate,
                        };
                      }
                      return {
                        ...prev,
                        scheduleType: nextType,
                        endDate:
                          !prev.isRecurring && prev.startDate
                            ? computeSingleOccurrenceIso(prev.startDate, prev.weekday)
                            : prev.endDate,
                      };
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="chinh_khoa">Lịch chính khóa (Hàng tuần)</option>
                  <option value="day_bu">Lịch dạy bù (Một ngày cụ thể)</option>
                </select>
              </div>

              {formData.scheduleType === 'day_bu' ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Ngày dạy bù <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.makeupDate}
                    onChange={(e) => {
                      const mDate = e.target.value;
                      const d = new Date(mDate);
                      const wd = !isNaN(d.getTime()) ? d.getDay() : formData.weekday;
                      setFormData({
                        ...formData,
                        makeupDate: mDate,
                        weekday: wd,
                        startDate: mDate,
                        endDate: mDate,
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
                      checked={formData.isRecurring}
                      onChange={(e) => {
                        const nextRecurring = e.target.checked;
                        setFormData((prev) => ({
                          ...prev,
                          isRecurring: nextRecurring,
                          endDate:
                            !nextRecurring && prev.startDate
                              ? computeSingleOccurrenceIso(prev.startDate, prev.weekday)
                              : prev.endDate,
                        }));
                      }}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>Lặp lại hàng tuần theo thứ đã chọn</span>
                  </label>
                </div>
              )}
            </div>

            {/* Hiệu lực ngày */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {formData.isRecurring && formData.scheduleType !== 'day_bu'
                      ? 'Hiệu lực từ ngày'
                      : 'Ngày áp dụng / từ ngày'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        startDate: nextStart,
                        endDate:
                          prev.scheduleType !== 'day_bu' && !prev.isRecurring && nextStart
                            ? computeSingleOccurrenceIso(nextStart, prev.weekday)
                            : prev.endDate,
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
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    disabled={formData.scheduleType === 'day_bu' || !formData.isRecurring}
                    required
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
              {formData.scheduleType !== 'day_bu' && !formData.isRecurring && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Đang tắt lặp lại hàng tuần: lịch chỉ diễn ra <strong>duy nhất 1 buổi</strong>
                  {formData.startDate
                    ? ` vào ngày ${computeSingleOccurrenceIso(formData.startDate, formData.weekday) || formData.startDate}`
                    : ''}{' '}
                  và không lặp sang các tuần sau.
                </p>
              )}
            </div>

            {/* Footer Buttons */}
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
