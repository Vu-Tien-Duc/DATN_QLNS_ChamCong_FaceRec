import React from 'react';
import { Users, Building2, MapPin, Plus, Loader2 } from 'lucide-react';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';
import {
  WeekDaySlot,
  getShiftCardStyle,
  getScheduleLecturerId,
  getScheduleShift,
  resolveSubject,
  isScheduleActiveOnDate,
  getExceptionsForDate,
  getNoSubjectWorkLabel,
} from './lichTrinh.helpers';
import { LichTrinhQuickActions } from './LichTrinhQuickActions';

interface LichTrinhLecturerViewProps {
  loading: boolean;
  isMyScheduleOnly: boolean;
  currentUser: UserProfile | null;
  lecturers: UserProfile[];
  filteredLecturerOptions: UserProfile[];
  selectedLecturerFilter: string;
  filteredSchedules: ScheduleItem[];
  weekDaysList: WeekDaySlot[];
  subjects: SubjectItem[];
  shifts: ShiftItem[];
  holidayDatesSet: Set<string>;
  canCreateAnySchedule: boolean;
  isGlobalTopAdmin: boolean;
  canModifyScheduleItem: (item: ScheduleItem) => boolean;
  getUserDepartmentName: (u: any) => string;
  onResetFilters: () => void;
  onOpenCreate: (initWeekday?: number, initShift?: ShiftItem, initUserId?: string) => void;
  onOpenDetail: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenEdit: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenException: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onDelete: (id: string, e?: React.MouseEvent) => void;
}

export const LichTrinhLecturerView: React.FC<LichTrinhLecturerViewProps> = ({
  loading,
  isMyScheduleOnly,
  currentUser,
  lecturers,
  filteredLecturerOptions,
  selectedLecturerFilter,
  filteredSchedules,
  weekDaysList,
  subjects,
  shifts,
  holidayDatesSet,
  canCreateAnySchedule,
  isGlobalTopAdmin,
  canModifyScheduleItem,
  getUserDepartmentName,
  onResetFilters,
  onOpenCreate,
  onOpenDetail,
  onOpenEdit,
  onOpenException,
  onDelete,
}) => {
  const relevantLecturers =
    isMyScheduleOnly && currentUser?.id
      ? [lecturers.find((l) => l.id === currentUser.id) || (currentUser as any)]
      : filteredLecturerOptions.filter((lec) => {
          if (selectedLecturerFilter !== 'all' && lec.id !== selectedLecturerFilter) return false;
          return true;
        });

  return (
    <div className="p-4 space-y-4">
      {loading ? (
        <div className="p-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
          <span className="text-xs text-slate-500">Đang tải phân công theo giảng viên...</span>
        </div>
      ) : relevantLecturers.length === 0 ? (
        <div className="p-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
          <Users className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">Không tìm thấy giảng viên phù hợp</h4>
          <p className="text-xs text-slate-500 mt-1">Vui lòng điều chỉnh lại bộ lọc ngành hoặc từ khóa tìm kiếm.</p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-3 text-xs font-bold text-blue-600 hover:underline"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {relevantLecturers.map((lec) => {
            const lecSchedules = filteredSchedules.filter((item) => {
              if (getScheduleLecturerId(item) === lec.id) return true;
              return (
                Array.isArray(item.ngoai_le) &&
                item.ngoai_le.some(
                  (e: any) =>
                    e?.trang_thai === 'doi_ca' &&
                    e?.giang_vien_day_thay_id &&
                    String(e.giang_vien_day_thay_id) === String(lec.id)
                )
              );
            });

            const deptName = getUserDepartmentName(lec);
            const initials = (lec.ho_ten || 'GV')
              .split(' ')
              .map((n: string) => n[0])
              .slice(-2)
              .join('')
              .toUpperCase();

            return (
              <div
                key={lec.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all overflow-hidden"
              >
                {/* Card Header: Lecturer Profile */}
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-extrabold text-sm flex items-center justify-center shadow-sm shrink-0">
                      {initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{lec.ho_ten}</h3>
                        {lec.ma_can_bo && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                            {lec.ma_can_bo}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                          {lec.vai_tro_chinh || 'Giảng viên'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <Building2 className="w-3.5 h-3.5 opacity-70" />
                        <span>{deptName}</span>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <span>{lec.email}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800">
                      {lecSchedules.length} buổi giảng dạy
                    </span>
                    {canCreateAnySchedule && (isGlobalTopAdmin || String(lec.id) !== String(currentUser?.id || '')) && (
                      <button
                        type="button"
                        onClick={() => onOpenCreate(1, undefined, lec.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Giao lịch mới
                      </button>
                    )}
                  </div>
                </div>

                {/* 7-Day Horizontal Schedule Strip */}
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                  {weekDaysList.map((day) => {
                    const daySchedules = lecSchedules.filter((item) => {
                      const { active } = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
                      return active;
                    });

                    return (
                      <div
                        key={day.isoDate}
                        className={`rounded-xl border p-2.5 min-h-[110px] flex flex-col justify-between ${
                          day.isToday
                            ? 'bg-blue-50/25 border-blue-300 dark:bg-blue-950/20 dark:border-blue-700'
                            : 'bg-slate-50/40 border-slate-200/70 dark:bg-slate-800/20 dark:border-slate-800'
                        }`}
                      >
                        {/* Day Header */}
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            {day.shortLabel}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {day.dayNumber}/{day.monthNumber}
                          </span>
                        </div>

                        {/* Day Content */}
                        <div className="space-y-1.5 flex-1">
                          {daySchedules.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center">
                              <span className="text-[11px] text-slate-400 italic">Nghỉ</span>
                            </div>
                          ) : (
                            daySchedules.map((item) => {
                              const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
                              const subName = subInfo?.name || getNoSubjectWorkLabel(item, shifts, lecturers);
                              const roomName = item.phong_hoc || 'Phòng học';
                              const sh = getScheduleShift(item, shifts);
                              const shName = sh?.ten_ca || 'Ca học';
                              const cardStyle = getShiftCardStyle(shName);
                              const dateStatus = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
                              const dayExceptions = getExceptionsForDate(item, day.isoDate);

                              return (
                                <div
                                  key={item.id}
                                  onClick={() => onOpenDetail(item)}
                                  className={`relative group/card p-1.5 rounded-lg border text-[11px] cursor-pointer shadow-2xs transition-all hover:scale-[1.02] ${cardStyle.bg} ${cardStyle.hoverBorder}`}
                                  title="Nhấp để xem chi tiết"
                                >
                                  <LichTrinhQuickActions
                                    item={item}
                                    compact
                                    canModify={canModifyScheduleItem(item)}
                                    onOpenDetail={onOpenDetail}
                                    onOpenEdit={onOpenEdit}
                                    onOpenException={onOpenException}
                                    onDelete={onDelete}
                                  />
                                  <div className="font-bold truncate text-slate-800 dark:text-slate-100">
                                    {subInfo?.code ? `[${subInfo.code}] ` : ''}{subName}
                                  </div>
                                  <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-0.5 truncate">
                                    <MapPin className="w-2.5 h-2.5 shrink-0" />
                                    <span className="truncate">{roomName}</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-1 text-[9px] mt-1 text-slate-400 font-mono">
                                    <span className="shrink-0">{item.gio_bat_dau} - {item.gio_ket_thuc}</span>
                                    <div className="flex items-center gap-1 min-w-0">
                                      {dateStatus.isShiftSwap && (
                                        <span className="px-1 py-0.2 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 font-sans font-bold shrink-0">
                                          Đổi ca
                                        </span>
                                      )}
                                      {dayExceptions.length > 0 && (
                                        <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-sans font-bold shrink-0">
                                          {dayExceptions.length} ngoại lệ
                                        </span>
                                      )}
                                      <span className="font-sans font-bold text-blue-600 truncate">
                                        {shName}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Quick Add Button */}
                        {canCreateAnySchedule && (isGlobalTopAdmin || String(lec.id) !== String(currentUser?.id || '')) && (
                          <button
                            type="button"
                            onClick={() => onOpenCreate(day.weekday, undefined, lec.id)}
                            className="mt-2 w-full py-0.5 text-[10px] font-semibold text-slate-400 hover:text-blue-600 border border-dashed border-slate-200 hover:border-blue-300 rounded flex items-center justify-center gap-0.5"
                          >
                            <Plus className="w-2.5 h-2.5" /> Thêm
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
