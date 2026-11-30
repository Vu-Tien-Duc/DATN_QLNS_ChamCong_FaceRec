import React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';
import {
  WEEKDAYS,
  CalendarDaySlot,
  getShiftCardStyle,
  getScheduleShift,
  resolveSubject,
  isScheduleActiveOnDate,
  getExceptionsForDate,
  getNoSubjectWorkLabel,
} from './lichTrinh.helpers';

interface LichTrinhCalendarViewProps {
  calendarMonthDate: Date;
  calendarDays: CalendarDaySlot[];
  filteredSchedules: ScheduleItem[];
  subjects: SubjectItem[];
  shifts: ShiftItem[];
  lecturers: UserProfile[];
  holidayDatesSet: Set<string>;
  canCreateAnySchedule: boolean;
  onPrevMonth: () => void;
  onTodayMonth: () => void;
  onNextMonth: () => void;
  onOpenCreate: (initWeekday?: number) => void;
  onOpenDetail: (item: ScheduleItem) => void;
}

export const LichTrinhCalendarView: React.FC<LichTrinhCalendarViewProps> = ({
  calendarMonthDate,
  calendarDays,
  filteredSchedules,
  subjects,
  shifts,
  lecturers,
  holidayDatesSet,
  canCreateAnySchedule,
  onPrevMonth,
  onTodayMonth,
  onNextMonth,
  onOpenCreate,
  onOpenDetail,
}) => (
  <div className="p-4 space-y-3">
    {/* Calendar Header Month Navigator */}
    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <CalendarDays className="w-5 h-5 text-blue-600" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Tháng {calendarMonthDate.getMonth() + 1} / {calendarMonthDate.getFullYear()}
        </h3>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPrevMonth}
          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onTodayMonth}
          className="px-3 py-1 text-xs font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"
        >
          Hôm nay
        </button>
        <button
          type="button"
          onClick={onNextMonth}
          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>

    {/* Calendar 7 Weekday Headers */}
    <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs uppercase tracking-wider text-slate-500 py-1">
      {WEEKDAYS.map((w) => (
        <div key={w.value} className="py-1">
          {w.shortLabel}
        </div>
      ))}
    </div>

    {/* Calendar Grid 35 Cells */}
    <div className="grid grid-cols-7 gap-1.5">
      {calendarDays.map((cd) => {
        const daySchedules = filteredSchedules.filter((item) => {
          const { active } = isScheduleActiveOnDate(item, cd.isoDate, cd.weekday, holidayDatesSet);
          return active;
        });

        return (
          <div
            key={cd.isoDate}
            className={`rounded-xl border p-2 min-h-[110px] flex flex-col justify-between transition-all ${
              !cd.isCurrentMonth
                ? 'opacity-40 bg-slate-50/30 dark:bg-slate-900/30 border-slate-100 dark:border-slate-850'
                : cd.isToday
                ? 'bg-blue-50/30 border-blue-400 dark:bg-blue-950/30 dark:border-blue-700 shadow-2xs'
                : 'bg-white dark:bg-slate-850/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span
                className={`text-xs font-extrabold w-5 h-5 flex items-center justify-center rounded-full ${
                  cd.isToday
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {cd.dayNumber}
              </span>

              {canCreateAnySchedule && cd.isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => onOpenCreate(cd.weekday)}
                  title="Thêm lịch vào ngày này"
                  className="opacity-0 hover:opacity-100 p-0.5 rounded text-blue-600 hover:bg-blue-50"
                >
                  <Plus className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Schedules inside calendar cell */}
            <div className="space-y-1 flex-1 overflow-y-auto max-h-[70px] custom-scrollbar">
              {daySchedules.slice(0, 3).map((item) => {
                const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
                const sh = getScheduleShift(item, shifts);
                const shName = sh?.ten_ca || 'Ca';
                const cardStyle = getShiftCardStyle(shName);
                const dateStatus = isScheduleActiveOnDate(item, cd.isoDate, cd.weekday, holidayDatesSet);
                const dayExceptions = getExceptionsForDate(item, cd.isoDate);

                return (
                  <div
                    key={item.id}
                    onClick={() => onOpenDetail(item)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border flex items-center justify-between gap-1 cursor-pointer transition-transform hover:scale-[1.02] ${cardStyle.bg} ${cardStyle.hoverBorder}`}
                    title={`${subInfo?.name || getNoSubjectWorkLabel(item, shifts, lecturers)} (${item.gio_bat_dau} - ${item.gio_ket_thuc})`}
                  >
                    <span className="truncate">
                      <span className="font-mono">{item.gio_bat_dau}</span> {subInfo?.name || getNoSubjectWorkLabel(item, shifts, lecturers)}
                    </span>
                    {(dateStatus.isShiftSwap || dayExceptions.length > 0) && (
                      <span className="px-1 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[8.5px] font-bold shrink-0">
                        {dateStatus.isShiftSwap ? 'Đổi ca' : `${dayExceptions.length} NL`}
                      </span>
                    )}
                  </div>
                );
              })}

              {daySchedules.length > 3 && (
                <div className="text-[9px] font-bold text-blue-600 pl-1">
                  +{daySchedules.length - 3} lịch khác...
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
