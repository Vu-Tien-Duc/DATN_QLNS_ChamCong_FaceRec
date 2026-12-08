import React from 'react';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Building2,
  BookOpen,
  Plus,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';
import {
  WeekDaySlot,
  getShiftCardStyle,
  getScheduleLecturer,
  resolveSubject,
  isScheduleActiveOnDate,
  getExceptionsForDate,
  matchScheduleToShift,
  isAdministrativeScheduleRecord,
  isAdminShiftName,
  getNoSubjectWorkLabel,
} from './lichTrinh.helpers';
import { LichTrinhQuickActions } from './TacVuNhanhLichTrinh';

interface LichTrinhMatrixViewProps {
  loading: boolean;
  displayedDays: WeekDaySlot[];
  displayedShifts: ShiftItem[];
  filteredSchedules: ScheduleItem[];
  subjects: SubjectItem[];
  shifts: ShiftItem[];
  lecturers: UserProfile[];
  holidayDatesSet: Set<string>;
  widthMode: 'fit' | 'scroll';
  matrixScrollRef: React.RefObject<HTMLDivElement | null>;
  canCreateAnySchedule: boolean;
  isMyScheduleOnly?: boolean;
  isHybridFacultyLeader?: boolean;
  isPureLecturer?: boolean;
  isPureAdminStaff?: boolean;
  canModifyScheduleItem: (item: ScheduleItem) => boolean;
  getUserDepartmentName: (u: any) => string;
  onResetFilters: () => void;
  onOpenCreate: (initWeekday?: number, initShift?: ShiftItem, initUserId?: string) => void;
  onOpenDetail: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenEdit: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenException: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onDelete: (id: string, e?: React.MouseEvent) => void;
}

export const LichTrinhMatrixView: React.FC<LichTrinhMatrixViewProps> = ({
  loading,
  displayedDays,
  displayedShifts,
  filteredSchedules,
  subjects,
  shifts,
  lecturers,
  holidayDatesSet,
  widthMode,
  matrixScrollRef,
  canCreateAnySchedule,
  isMyScheduleOnly = false,
  isHybridFacultyLeader = false,
  isPureLecturer = false,
  isPureAdminStaff = false,
  canModifyScheduleItem,
  getUserDepartmentName,
  onResetFilters,
  onOpenCreate,
  onOpenDetail,
  onOpenEdit,
  onOpenException,
  onDelete,
}) => {
  const isSingleDay = displayedDays.length === 1;
  const isHorizontalScroll = !isSingleDay && widthMode === 'scroll';

  return (
    <div className="w-full">
      {isHorizontalScroll && (
        <div className="px-3.5 py-1.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Chế độ cuộn rộng (7 ngày) — Kéo thanh trượt bên dưới hoặc bấm mũi tên để xem các ngày bên phải</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => matrixScrollRef.current?.scrollBy({ left: -360, behavior: 'smooth' })}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-400 hover:text-brand-600 text-slate-600 dark:text-slate-300 font-semibold transition-colors cursor-pointer"
              title="Cuộn sang trái"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trái</span>
            </button>
            <button
              type="button"
              onClick={() => matrixScrollRef.current?.scrollBy({ left: 360, behavior: 'smooth' })}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-400 hover:text-brand-600 text-slate-600 dark:text-slate-300 font-semibold transition-colors cursor-pointer"
              title="Cuộn sang phải"
            >
              <span>Phải</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <div
        ref={matrixScrollRef}
        className={`w-full ${isHorizontalScroll ? 'overflow-x-scroll' : 'overflow-x-auto'} custom-scrollbar pb-1`}
      >
        <table
          className={`w-full border-collapse text-left table-fixed ${
            isHorizontalScroll
              ? 'min-w-[1820px]'
              : isSingleDay
              ? 'min-w-[340px]'
              : 'min-w-[1820px] xl:min-w-0'
          }`}
        >
          {/* Table Header: CA GIẢNG DẠY + 7 Days (hoặc 1 ngày chi tiết) */}
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {/* Column 1: Header CA GIẢNG DẠY */}
              <th
                className={`w-[130px] sm:w-[180px] p-2.5 sm:p-3.5 text-center text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 ${
                  isHorizontalScroll
                    ? 'xl:sticky xl:left-0 xl:z-10 xl:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.08)]'
                    : ''
                }`}
              >
                CA GIẢNG DẠY
              </th>

              {/* Day Headers */}
              {displayedDays.map((day) => {
                const dayScheduleCount = isSingleDay
                  ? filteredSchedules.filter((item) =>
                      isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet).active
                    ).length
                  : 0;

                return (
                  <th
                    key={day.isoDate}
                    className={`p-2 border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 ${
                      isSingleDay ? 'text-left px-4' : 'text-center'
                    }`}
                  >
                    {isSingleDay ? (
                      <div
                        className={`rounded-xl py-2 px-3.5 flex items-center justify-between gap-3 ${
                          day.isToday
                            ? 'bg-blue-50/70 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700'
                            : 'bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`text-xs font-extrabold uppercase tracking-wider ${
                              day.isToday
                                ? 'text-blue-700 dark:text-blue-300'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {day.label}
                          </span>
                          <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                            {day.dayNumber}/{day.monthNumber}/{day.isoDate.slice(0, 4)}
                          </span>
                          {day.isToday && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-600 text-white uppercase tracking-wider">
                              HÔM NAY
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                          {dayScheduleCount} buổi học
                        </span>
                      </div>
                    ) : day.isToday ? (
                      <div className="bg-blue-50/70 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700 rounded-xl py-2 px-2 shadow-2xs flex flex-col items-center justify-center">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                          {day.label}
                        </span>
                        <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                          {day.dayNumber}/{day.monthNumber}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black bg-blue-600 text-white shadow-xs uppercase tracking-wider mt-1">
                          HÔM NAY
                        </span>
                      </div>
                    ) : (
                      <div className="py-2 px-2 flex flex-col items-center justify-center">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          {day.label}
                        </span>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                          {day.dayNumber}/{day.monthNumber}
                        </span>
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          {/* Table Body: Shift Rows */}
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={displayedDays.length + 1} className="p-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                    <span className="text-xs font-medium">Đang tải lịch trình giảng dạy...</span>
                  </div>
                </td>
              </tr>
            ) : displayedShifts.length === 0 ? (
              <tr>
                <td colSpan={displayedDays.length + 1} className="p-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <AlertCircle className="w-8 h-8 text-amber-500" />
                    <span className="text-xs font-medium">Không tìm thấy ca làm việc phù hợp với bộ lọc hiện tại.</span>
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="text-xs font-bold text-blue-600 hover:underline mt-1"
                    >
                      Đặt lại bộ lọc
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              displayedShifts.map((shift) => {
                const cardStyle = getShiftCardStyle(shift.ten_ca || '');

                return (
                  <tr key={shift.id} className="divide-x divide-slate-200/80 dark:divide-slate-800">
                    {/* Left Cell: Shift Info */}
                    <td
                      className={`p-2.5 sm:p-3.5 bg-slate-50 dark:bg-slate-900 align-top ${
                        isHorizontalScroll
                          ? 'xl:sticky xl:left-0 xl:z-10 xl:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.08)]'
                          : ''
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                        {shift.ten_ca}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1 font-mono">
                        <Clock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span>{shift.gio_bat_dau} - {shift.gio_ket_thuc}</span>
                      </div>
                      <div className="mt-2">
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                          Trễ {shift.nguong_di_muon_phut || 15}p
                        </span>
                      </div>
                    </td>

                    {/* Day Cells */}
                    {displayedDays.map((day) => {
                      const cellSchedules = filteredSchedules.filter((item) => {
                        const { active } = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
                        if (!active) return false;
                        return matchScheduleToShift(item, shift);
                      });

                      return (
                        <td
                          key={day.isoDate}
                          className={`${isSingleDay ? 'p-3.5' : 'p-2.5'} align-top min-h-[140px] transition-colors ${
                            day.isToday ? 'bg-blue-50/15 dark:bg-blue-950/10' : ''
                          }`}
                        >
                          {cellSchedules.length === 0 ? (
                            isAdminShiftName(shift.ten_ca) ? (
                              isPureLecturer ? (
                                <div className="h-full min-h-[110px] flex items-center justify-center text-center rounded-xl p-2">
                                  <span className="text-[11px] font-medium text-slate-400">Không áp dụng (GV)</span>
                                </div>
                              ) : day.weekday >= 1 && day.weekday <= 5 ? (
                                holidayDatesSet.has(day.isoDate) ? (
                                  <div className="h-full min-h-[110px] flex items-center justify-center text-center rounded-xl p-2">
                                    <span className="text-xs font-medium text-amber-600 dark:text-amber-400">Nghỉ lễ</span>
                                  </div>
                                ) : isMyScheduleOnly &&
                                  isHybridFacultyLeader &&
                                  filteredSchedules.some((item) => {
                                    const { active } = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
                                    return active && !isAdministrativeScheduleRecord(item, shifts, lecturers);
                                  }) ? (
                                  <div className="h-full min-h-[110px] flex items-center justify-center text-center rounded-xl p-2">
                                    <div className="rounded-xl px-2.5 py-2 border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/25 space-y-0.5">
                                      <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                                        Đang dạy theo TKB
                                      </div>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                        Không cần chấm Ca HC
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    <div className="rounded-xl p-2.5 border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-left space-y-1">
                                      <span className="inline-block px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-white/80 dark:bg-slate-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                        Tự động • T2–T6
                                      </span>
                                      <div className="font-bold text-xs text-slate-800 dark:text-slate-100">
                                        {isPureAdminStaff || (isMyScheduleOnly && isHybridFacultyLeader)
                                          ? 'Ca Hành chính của bạn'
                                          : 'Khối hành chính'}
                                      </div>
                                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                        {String(shift.gio_bat_dau || '').slice(0, 5)} – {String(shift.gio_ket_thuc || '').slice(0, 5)}
                                      </div>
                                    </div>
                                    {canCreateAnySchedule && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenCreate(day.weekday, shift)}
                                        className="w-full py-1 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-400 hover:text-blue-600 hover:border-blue-300 transition-colors cursor-pointer"
                                      >
                                        + Phân công trực
                                      </button>
                                    )}
                                  </div>
                                )
                              ) : (
                                <div className="h-full min-h-[110px] flex items-center justify-center text-center rounded-xl p-2">
                                  <span className="text-xs font-medium text-slate-400">Nghỉ cuối tuần</span>
                                </div>
                              )
                            ) : (
                              <div
                                onClick={canCreateAnySchedule ? () => onOpenCreate(day.weekday, shift) : undefined}
                                title={canCreateAnySchedule ? `Thêm lịch vào ${day.label} (${shift.ten_ca})` : undefined}
                                className={`h-full ${
                                  isSingleDay ? 'min-h-[72px] flex-row gap-3 px-4' : 'min-h-[110px] flex-col p-2'
                                } flex items-center justify-center text-center rounded-xl ${
                                  canCreateAnySchedule
                                    ? 'hover:bg-blue-50/30 dark:hover:bg-blue-950/20 cursor-pointer group/empty'
                                    : ''
                                } transition-all`}
                              >
                                <span className={`text-xs font-medium text-slate-400 ${canCreateAnySchedule ? 'group-hover/empty:hidden' : ''}`}>
                                  {isSingleDay ? 'Chưa có lịch phân công trong ca này' : 'Trống'}
                                </span>
                                {canCreateAnySchedule && (
                                  <div className="hidden group-hover/empty:flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-700 py-1 px-3 rounded-lg shadow-2xs">
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{isSingleDay ? 'Thêm lịch vào ca này' : '+ Thêm'}</span>
                                  </div>
                                )}
                              </div>
                            )
                          ) : (
                            <div className={isSingleDay ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch' : 'space-y-2'}>
                              {cellSchedules.map((item) => {
                                const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
                                const subName = subInfo?.name;
                                const subCode = subInfo?.code;
                                const lec = getScheduleLecturer(item, lecturers);
                                const teacherName = lec?.ho_ten || 'Chưa phân công';
                                const deptName = getUserDepartmentName(lec);
                                const roomName = item.phong_hoc || 'Phòng học';
                                const dateStatus = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
                                const dayExceptions = getExceptionsForDate(item, day.isoDate);
                                return (
                                  <div
                                    key={item.id}
                                    onClick={(e) => onOpenDetail(item, e)}
                                    className={`rounded-2xl p-2.5 border transition-all text-xs cursor-pointer shadow-2xs hover:shadow-md relative group/card ${
                                      dateStatus.isException
                                        ? 'bg-rose-50/70 border-rose-300 dark:bg-rose-950/20 dark:border-rose-800 opacity-80'
                                        : cardStyle.bg
                                    } ${cardStyle.hoverBorder}`}
                                  >
                                    <LichTrinhQuickActions
                                      item={item}
                                      canModify={canModifyScheduleItem(item)}
                                      onOpenDetail={onOpenDetail}
                                      onOpenEdit={onOpenEdit}
                                      onOpenException={onOpenException}
                                      onDelete={onDelete}
                                    />

                                    {/* Top Row: Location Tag */}
                                    <div className="flex items-center gap-1 mb-1.5 pr-1">
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${cardStyle.tagBg} truncate max-w-full`}
                                        title={roomName}
                                      >
                                        <MapPin className="w-2.5 h-2.5 shrink-0 text-rose-500" />
                                        <span className="truncate">{roomName}</span>
                                      </span>
                                    </div>

                                    {/* Teacher Name (Bold) */}
                                    <div className="font-bold text-slate-800 dark:text-slate-100 text-xs truncate leading-snug" title={teacherName}>
                                      {teacherName}
                                    </div>

                                    {/* Department */}
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate mt-0.5" title={deptName}>
                                      <Building2 className="w-3 h-3 shrink-0 opacity-70" />
                                      <span className="truncate">{deptName}</span>
                                    </div>

                                    {/* Subject / Work Type */}
                                    {subInfo ? (
                                      <div
                                        className="text-[11px] font-bold text-blue-600 dark:text-blue-400 truncate mt-1 flex items-center gap-1"
                                        title={`${subCode ? `[${subCode}] ` : ''}${subName}`}
                                      >
                                        <BookOpen className="w-3 h-3 shrink-0" />
                                        <span className="truncate">{subCode ? `[${subCode}] ` : ''}{subName}</span>
                                      </div>
                                    ) : (
                                      <div
                                        className={`text-[11px] font-semibold mt-1 flex items-center gap-1 truncate ${
                                          isAdministrativeScheduleRecord(item, shifts, lecturers)
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-slate-600 dark:text-slate-300'
                                        }`}
                                      >
                                        <Clock className="w-3 h-3 shrink-0 opacity-80" />
                                        <span className="truncate">{getNoSubjectWorkLabel(item, shifts, lecturers)}</span>
                                      </div>
                                    )}

                                    {/* Bottom: Time & Recurring Badge */}
                                    <div className="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-black/5 dark:border-white/5 text-[10px] whitespace-nowrap overflow-hidden">
                                      <span className="font-mono text-slate-600 dark:text-slate-300 font-semibold text-[10px] tracking-tight shrink-0 whitespace-nowrap">
                                        {item.gio_bat_dau} - {item.gio_ket_thuc}
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {dateStatus.isShiftSwap && (
                                          <span
                                            className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 text-[9px] font-bold"
                                            title={dateStatus.exceptionReason || 'Đổi ca / Dạy thay'}
                                          >
                                            Đổi ca
                                          </span>
                                        )}
                                        {dayExceptions.length > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[9px] font-bold">
                                            {dayExceptions.length} ngoại lệ
                                          </span>
                                        )}
                                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold whitespace-nowrap shrink-0 ${cardStyle.badgeColor}`}>
                                          {item.loai_lich === 'day_bu'
                                            ? 'Dạy bù'
                                            : item.lap_lai_hang_tuan === false
                                              ? '1 buổi'
                                              : 'Chính khóa'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}

                              {/* Bottom Cell Action: "+ Thêm" Button */}
                              {canCreateAnySchedule && (
                                <button
                                  type="button"
                                  onClick={() => onOpenCreate(day.weekday, shift)}
                                  className={
                                    isSingleDay
                                      ? 'min-h-[118px] p-3 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-400 rounded-2xl flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer'
                                      : 'w-full py-1 px-2 text-[11px] font-medium text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 rounded-lg flex items-center justify-center gap-1 transition-colors shadow-2xs mt-1.5 cursor-pointer'
                                  }
                                >
                                  <Plus className={isSingleDay ? 'w-4 h-4' : 'w-3 h-3'} />
                                  <span>{isSingleDay ? 'Thêm lịch vào ca này' : 'Thêm'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
