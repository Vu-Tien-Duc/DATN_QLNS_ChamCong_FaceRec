import React from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  LayoutGrid,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Table as TableIcon,
  User,
  Users,
  X,
} from 'lucide-react';
import { DepartmentSelect } from '@/components/chung/ChonDonVi';
import { SearchInput } from '@/components/chung/OTimKiem';
import { hasRole } from '@/utils/phanQuyen';
import { DepartmentItem, ShiftItem, SubjectItem, UserProfile } from '@/types/index';
import { ViewMode, formatDayMonth, toIsoDateString } from './lichTrinh.helpers';

interface LichTrinhFilterBarProps {
  user: UserProfile | null;
  canShowMyScheduleToggle: boolean;
  isMyScheduleOnly: boolean;
  setIsMyScheduleOnly: (v: boolean) => void;
  setTablePage: (v: number) => void;
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  weekRefDate: Date;
  setWeekRefDate: React.Dispatch<React.SetStateAction<Date>>;
  weekDaysList: Array<{
    date: Date;
    isoDate: string;
    dayNumber: string;
    monthNumber: string;
    weekday: number;
    shortLabel: string;
    isToday: boolean;
  }>;
  handlePrevWeek: () => void;
  handleNextWeek: () => void;
  handleTodayWeek: () => void;
  widthMode: 'fit' | 'scroll';
  setWidthMode: (v: 'fit' | 'scroll') => void;
  selectedDayFilter: 'all' | number;
  setSelectedDayFilter: (v: 'all' | number) => void;
  sortedShifts: ShiftItem[];
  selectedShiftFilter: string;
  setSelectedShiftFilter: (v: string) => void;
  isShiftFilterOpen: boolean;
  setIsShiftFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  departments: DepartmentItem[];
  selectedDepartmentFilter: string;
  setSelectedDepartmentFilter: (v: string) => void;
  lecturers: UserProfile[];
  filteredLecturerOptions: UserProfile[];
  selectedLecturerFilter: string;
  setSelectedLecturerFilter: (v: string) => void;
  isLecturerFilterOpen: boolean;
  setIsLecturerFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  lecturerSearchQuery: string;
  setLecturerSearchQuery: (v: string) => void;
  subjects: SubjectItem[];
  filteredOuterSubjectOptions: SubjectItem[];
  selectedSubjectFilter: string;
  setSelectedSubjectFilter: (v: string) => void;
  isSubjectFilterOpen: boolean;
  setIsSubjectFilterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  subjectFilterSearch: string;
  setSubjectFilterSearch: (v: string) => void;
  searchKeyword: string;
  setSearchKeyword: (v: string) => void;
  hasActiveFilters: boolean;
  handleResetFilters: () => void;
  filteredCount: number;
  totalBaseCount: number;
  getUserDepartmentName: (u?: any) => string;
  getSubjectDeptName: (sub?: SubjectItem | null) => string;
}

export const LichTrinhFilterBar: React.FC<LichTrinhFilterBarProps> = ({
  user,
  canShowMyScheduleToggle,
  isMyScheduleOnly,
  setIsMyScheduleOnly,
  setTablePage,
  viewMode,
  setViewMode,
  weekRefDate,
  setWeekRefDate,
  weekDaysList,
  handlePrevWeek,
  handleNextWeek,
  handleTodayWeek,
  widthMode,
  setWidthMode,
  selectedDayFilter,
  setSelectedDayFilter,
  sortedShifts,
  selectedShiftFilter,
  setSelectedShiftFilter,
  isShiftFilterOpen,
  setIsShiftFilterOpen,
  departments,
  selectedDepartmentFilter,
  setSelectedDepartmentFilter,
  lecturers,
  filteredLecturerOptions,
  selectedLecturerFilter,
  setSelectedLecturerFilter,
  isLecturerFilterOpen,
  setIsLecturerFilterOpen,
  lecturerSearchQuery,
  setLecturerSearchQuery,
  subjects,
  filteredOuterSubjectOptions,
  selectedSubjectFilter,
  setSelectedSubjectFilter,
  isSubjectFilterOpen,
  setIsSubjectFilterOpen,
  subjectFilterSearch,
  setSubjectFilterSearch,
  searchKeyword,
  setSearchKeyword,
  hasActiveFilters,
  handleResetFilters,
  filteredCount,
  totalBaseCount,
  getUserDepartmentName,
  getSubjectDeptName,
}) => (
  <>
    {/* Hàng 1: Chế độ xem + Phạm vi cá nhân + Điều hướng tuần + Độ rộng */}
    <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {canShowMyScheduleToggle && (
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              onClick={() => {
                setIsMyScheduleOnly(false);
                setTablePage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                !isMyScheduleOnly
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{hasRole(user, ['admin', 'bgh', 'dao_tao', 'tccb', 'ke_toan']) ? 'Toàn trường' : 'Đơn vị'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMyScheduleOnly(true);
                setTablePage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isMyScheduleOnly
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Lịch của tôi</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'matrix'
                ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>TKB tuần</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('lecturer')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'lecturer'
                ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Theo giảng viên</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'table'
                ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>Dạng bảng</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'calendar'
                ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Lịch tháng</span>
          </button>
        </div>
      </div>

      {(viewMode === 'matrix' || viewMode === 'lecturer') && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevWeek}
              title="Tuần trước"
              className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="h-8 flex items-center gap-1.5 px-3 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                Tuần: {formatDayMonth(weekDaysList[0].date)}/{weekDaysList[0].date.getFullYear()} - {formatDayMonth(weekDaysList[6].date)}/{weekDaysList[6].date.getFullYear()}
              </span>
              <label title="Chọn ngày để chuyển tuần" className="cursor-pointer ml-0.5 flex items-center text-brand-600 dark:text-brand-400 hover:text-brand-700">
                <CalendarIcon className="w-3.5 h-3.5" />
                <input
                  type="date"
                  value={toIsoDateString(weekRefDate)}
                  onChange={(e) => {
                    if (e.target.value) setWeekRefDate(new Date(e.target.value));
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleNextWeek}
              title="Tuần sau"
              className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleTodayWeek}
              className="h-8 px-2.5 rounded-full text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors cursor-pointer"
            >
              Tuần này
            </button>
          </div>

          {viewMode === 'matrix' && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-full border border-slate-200/70 dark:border-slate-700/70">
              <button
                type="button"
                onClick={() => setWidthMode('fit')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  widthMode === 'fit'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Vừa màn hình</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWidthMode('scroll');
                  if (selectedDayFilter !== 'all') setSelectedDayFilter('all');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  widthMode === 'scroll'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Cuộn rộng</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>

    {/* Hàng 2: Thanh lọc Ca, Khoa, Giảng viên, Môn học, Từ khóa */}
    <div className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/40 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 flex-1">
        <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 pl-1 shrink-0">
          <Filter className="w-3.5 h-3.5 text-blue-600" />
          <span className="text-xs font-bold">Lọc theo:</span>
        </div>

        {/* Filter 1: Ca */}
        <div className="relative">
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 text-xs">
            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <button
              type="button"
              onClick={() => {
                setIsShiftFilterOpen((prev) => !prev);
                setIsLecturerFilterOpen(false);
              }}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <span>
                {selectedShiftFilter === 'all'
                  ? 'Tất cả các ca'
                  : (() => {
                      const sel = sortedShifts.find((s) => s.id === selectedShiftFilter);
                      return sel ? `${sel.ten_ca} (${sel.gio_bat_dau} - ${sel.gio_ket_thuc})` : 'Ca đã chọn';
                    })()}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {selectedShiftFilter !== 'all' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedShiftFilter('all');
                }}
                className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                title="Bỏ chọn ca"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {isShiftFilterOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsShiftFilterOpen(false)} />
              <div className="absolute left-0 top-full mt-1 w-64 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-40 p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedShiftFilter('all');
                    setIsShiftFilterOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                    selectedShiftFilter === 'all'
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>Tất cả các ca ({sortedShifts.length} ca)</span>
                  {selectedShiftFilter === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                </button>

                {sortedShifts.map((s) => {
                  const isSelected = selectedShiftFilter === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedShiftFilter(s.id || 'all');
                        setIsShiftFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{s.ten_ca}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {s.gio_bat_dau} - {s.gio_ket_thuc}
                        </div>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Filter 2: Khoa / Bộ môn */}
        {!isMyScheduleOnly && (
          <div className="min-w-[200px] max-w-[260px]">
            <DepartmentSelect
              departments={departments}
              value={selectedDepartmentFilter === 'all' ? '' : selectedDepartmentFilter}
              onChange={(val) => {
                setSelectedDepartmentFilter(val || 'all');
                setSelectedLecturerFilter('all');
                setSelectedSubjectFilter('all');
              }}
              allowAll={true}
              allLabel="Tất cả khoa / ban"
              placeholder="Chọn đơn vị trực thuộc"
              size="sm"
            />
          </div>
        )}

        {/* Filter 3: Giảng viên */}
        {!isMyScheduleOnly && (
          <div className="relative">
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 text-xs">
              <User className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setIsLecturerFilterOpen((prev) => !prev);
                  setIsShiftFilterOpen(false);
                  setLecturerSearchQuery('');
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <span>
                  {selectedLecturerFilter === 'all'
                    ? 'Tất cả giảng viên'
                    : (() => {
                        const sel = lecturers.find((l) => l.id === selectedLecturerFilter);
                        return sel ? `${sel.ho_ten} (${sel.ma_can_bo || 'GV'})` : 'Giảng viên đã chọn';
                      })()}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {selectedLecturerFilter !== 'all' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedLecturerFilter('all');
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                  title="Bỏ chọn giảng viên"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {isLecturerFilterOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsLecturerFilterOpen(false)} />
                <div className="absolute left-0 top-full mt-1 w-72 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-40 p-2 space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      value={lecturerSearchQuery}
                      onChange={(e) => setLecturerSearchQuery(e.target.value)}
                      placeholder="Tìm theo tên hoặc mã GV..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLecturerFilter('all');
                        setIsLecturerFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                        selectedLecturerFilter === 'all'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span>Tất cả giảng viên</span>
                      {selectedLecturerFilter === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    {filteredLecturerOptions
                      .filter((lec) => {
                        if (!lecturerSearchQuery.trim()) return true;
                        const q = lecturerSearchQuery.toLowerCase();
                        const name = (lec.ho_ten || '').toLowerCase();
                        const code = (lec.ma_can_bo || '').toLowerCase();
                        return name.includes(q) || code.includes(q);
                      })
                      .map((lec) => {
                        const isSelected = selectedLecturerFilter === lec.id;
                        return (
                          <button
                            key={lec.id}
                            type="button"
                            onClick={() => {
                              setSelectedLecturerFilter(lec.id);
                              setIsLecturerFilterOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                              isSelected
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="truncate pr-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{lec.ho_ten}</span>
                              {lec.ma_can_bo && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
                                  {lec.ma_can_bo}
                                </span>
                              )}
                              <div className="text-[10px] text-slate-400 truncate">{getUserDepartmentName(lec)}</div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Filter 3.5: Môn học */}
        <div className="relative">
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-850 text-xs">
            <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <button
              type="button"
              onClick={() => {
                setIsSubjectFilterOpen((prev) => !prev);
                setIsLecturerFilterOpen(false);
                setIsShiftFilterOpen(false);
                setSubjectFilterSearch('');
              }}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none max-w-[200px]"
            >
              <span className="truncate">
                {selectedSubjectFilter === 'all'
                  ? 'Tất cả môn học'
                  : (() => {
                      const sel = subjects.find((s) => s.id === selectedSubjectFilter);
                      return sel ? `${sel.ma_mon ? `[${sel.ma_mon}] ` : ''}${sel.ten_mon}` : 'Môn học đã chọn';
                    })()}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {selectedSubjectFilter !== 'all' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedSubjectFilter('all');
                }}
                className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                title="Bỏ chọn môn học"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {isSubjectFilterOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsSubjectFilterOpen(false)} />
              <div className="absolute left-0 top-full mt-1 w-80 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl z-40 p-2 space-y-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={subjectFilterSearch}
                    onChange={(e) => setSubjectFilterSearch(e.target.value)}
                    placeholder="Tìm mã môn, tên môn hoặc khoa..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto space-y-0.5 custom-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjectFilter('all');
                      setIsSubjectFilterOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                      selectedSubjectFilter === 'all'
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>Tất cả môn học</span>
                    {selectedSubjectFilter === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                  </button>

                  {filteredOuterSubjectOptions.length === 0 ? (
                    <div className="px-2.5 py-3 text-center text-[11px] text-slate-400">
                      Không tìm thấy môn học phù hợp.
                    </div>
                  ) : (
                    filteredOuterSubjectOptions.map((sub) => {
                      const isSelected = selectedSubjectFilter === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setSelectedSubjectFilter(sub.id);
                            setIsSubjectFilterOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {sub.ma_mon && (
                                <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400">
                                  {sub.ma_mon}
                                </span>
                              )}
                              {sub.ten_mon}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {getSubjectDeptName(sub)} • {sub.so_tin_chi || 3} TC
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Filter 4: Tìm kiếm từ khóa */}
        <SearchInput
          value={searchKeyword}
          onChange={(next) => {
            setSearchKeyword(next);
            setTablePage(1);
          }}
          debounceMs={180}
          placeholder="Tìm môn học, phòng, cán bộ..."
          className="relative min-w-[200px] flex-1 max-w-xs"
        />

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            title="Đặt lại bộ lọc"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 pr-1">
        Hiển thị <strong className="text-brand-600 dark:text-brand-400">{filteredCount}</strong> / {totalBaseCount} phân công
      </div>
    </div>

    {/* Hàng 3: Xem nhanh theo ngày */}
    {(viewMode === 'matrix' || viewMode === 'lecturer') && (
      <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 mr-1">
          Xem ngày:
        </span>

        <button
          type="button"
          onClick={() => setSelectedDayFilter('all')}
          className={`px-3 py-1 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer ${
            selectedDayFilter === 'all'
              ? 'bg-brand-600 text-white shadow-2xs'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
          }`}
        >
          Tất cả (7 ngày)
        </button>

        {weekDaysList.map((day) => {
          const isSelected = selectedDayFilter === day.weekday;
          return (
            <button
              key={day.isoDate}
              type="button"
              onClick={() => setSelectedDayFilter(day.weekday)}
              className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium transition-all shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-brand-600 text-white shadow-2xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <span>{day.shortLabel}</span>
              <span className="opacity-80">({day.dayNumber}/{day.monthNumber})</span>
              {day.isToday && (
                <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-brand-600'} animate-pulse`} />
              )}
            </button>
          );
        })}
      </div>
    )}
  </>
);
