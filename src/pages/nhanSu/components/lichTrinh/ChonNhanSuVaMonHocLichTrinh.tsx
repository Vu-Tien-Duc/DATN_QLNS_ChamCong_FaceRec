import React from 'react';
import { Search, Check, ChevronDown, X } from 'lucide-react';
import { SubjectItem, UserProfile } from '../../../../types/index';
import { ScheduleFormData } from './lichTrinh.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface DeptOption {
  id: string;
  label: string;
}

interface FilteredSubjectOption {
  sub: SubjectItem;
  sameDept: boolean;
}

interface ChonNhanSuLichTrinhProps {
  formData: ScheduleFormData;
  setFormData: React.Dispatch<React.SetStateAction<ScheduleFormData>>;
  lecturers: UserProfile[];
  filteredFormLecturers: UserProfile[];
  hierarchicalDeptOptions: DeptOption[];
  isFormLecturerOpen: boolean;
  setIsFormLecturerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  formLecturerSearch: string;
  setFormLecturerSearch: React.Dispatch<React.SetStateAction<string>>;
  formLecturerDeptFilter: string;
  setFormLecturerDeptFilter: React.Dispatch<React.SetStateAction<string>>;
  getUserDepartmentName: (u: any) => string;
}

export const ChonNhanSuLichTrinh: React.FC<ChonNhanSuLichTrinhProps> = ({
  formData,
  setFormData,
  lecturers,
  filteredFormLecturers,
  hierarchicalDeptOptions,
  isFormLecturerOpen,
  setIsFormLecturerOpen,
  formLecturerSearch,
  setFormLecturerSearch,
  formLecturerDeptFilter,
  setFormLecturerDeptFilter,
  getUserDepartmentName,
}) => (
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
            const sel = lecturers.find((l) => l.id === formData.nguoi_dung_id);
            return sel
              ? `${sel.ho_ten} (${sel.ma_can_bo || 'N/A'}) - ${getUserDepartmentName(sel)}`
              : '-- Chọn nhân sự / giảng viên --';
          })()}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {isFormLecturerOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setIsFormLecturerOpen(false)} />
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
              <CustomSelect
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
              </CustomSelect>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar">
              {filteredFormLecturers.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  Không tìm thấy nhân sự phù hợp.
                </div>
              ) : (
                filteredFormLecturers.map((lec) => {
                  const isSelected = formData.nguoi_dung_id === lec.id;
                  return (
                    <button
                      key={lec.id}
                      type="button"
                      onClick={() => {
                        setFormData({ ...formData, nguoi_dung_id: lec.id });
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
);

interface ChonMonHocLichTrinhProps {
  formData: ScheduleFormData;
  setFormData: React.Dispatch<React.SetStateAction<ScheduleFormData>>;
  subjects: SubjectItem[];
  filteredFormSubjects: FilteredSubjectOption[];
  hierarchicalDeptOptions: DeptOption[];
  selectedLecturerDeptId: string;
  isSubjectRequired: boolean;
  isFormSubjectOpen: boolean;
  setIsFormSubjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsFormLecturerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  formSubjectSearch: string;
  setFormSubjectSearch: React.Dispatch<React.SetStateAction<string>>;
  formSubjectDeptFilter: string;
  setFormSubjectDeptFilter: React.Dispatch<React.SetStateAction<string>>;
  getSubjectDeptName: (sub: SubjectItem) => string;
}

export const ChonMonHocLichTrinh: React.FC<ChonMonHocLichTrinhProps> = ({
  formData,
  setFormData,
  subjects,
  filteredFormSubjects,
  hierarchicalDeptOptions,
  selectedLecturerDeptId,
  isSubjectRequired,
  isFormSubjectOpen,
  setIsFormSubjectOpen,
  setIsFormLecturerOpen,
  formSubjectSearch,
  setFormSubjectSearch,
  formSubjectDeptFilter,
  setFormSubjectDeptFilter,
  getSubjectDeptName,
}) => (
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
            if (!formData.mon_hoc_id) {
              return isSubjectRequired
                ? '-- Chọn môn học (bắt buộc cho Giảng viên) --'
                : '-- Không gắn môn học (Hành chính / Sinh hoạt) --';
            }
            const selSub = subjects.find((s) => s.id === formData.mon_hoc_id);
            if (!selSub) return '-- Môn học đã chọn --';
            return `${selSub.ma_mon ? `[${selSub.ma_mon}] ` : ''}${selSub.ten_mon} (${selSub.so_tin_chi || 3} TC) • ${getSubjectDeptName(selSub)}`;
          })()}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {!isSubjectRequired && formData.mon_hoc_id && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setFormData({ ...formData, mon_hoc_id: '' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  setFormData({ ...formData, mon_hoc_id: '' });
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
          <div className="fixed inset-0 z-30" onClick={() => setIsFormSubjectOpen(false)} />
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
                <CustomSelect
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
                </CustomSelect>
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
                    setFormData({ ...formData, mon_hoc_id: '' });
                    setIsFormSubjectOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                    !formData.mon_hoc_id
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span>-- Không gắn môn học (Hành chính / Sinh hoạt) --</span>
                  {!formData.mon_hoc_id && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                </button>
              )}

              {filteredFormSubjects.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  Không tìm thấy môn học phù hợp.
                </div>
              ) : (
                filteredFormSubjects.map(({ sub, sameDept }) => {
                  const isSelected = formData.mon_hoc_id === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setFormData({ ...formData, mon_hoc_id: sub.id });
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
);
