import React from 'react';
import { MapPin, Zap } from 'lucide-react';

// =============================================================================
// TYPES & PROPS
// =============================================================================

export interface WeeklyTrendPoint {
  day: string;
  dateStr: string;
  present: number;
  late: number;
  excused: number;
  missingCo: number;
  absent: number;
}

export interface DonutStats {
  totalRecords: number;
  onTime: number;
  lateAndEarly: number;
  excused: number;
  thieuCheckOut: number;
  absent: number;
  rate: number;
}

export interface TongQuanChartsProps {
  isPersonalView: boolean;
  isUnitLeader: boolean;
  isSchoolWideManager: boolean;
  weeklyTrendData: WeeklyTrendPoint[];
  todayAttendanceStats: {
    rate: number;
    present: number;
    late: number;
    earlyLeave: number;
  };
  donutStats: DonutStats;
  donutScope: 'today' | '7days';
  setDonutScope: (scope: 'today' | '7days') => void;
  totalStaff: number;
  campusInfo: { name?: string; radiusMeters?: number } | null;
  onNavigateReports: () => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

export const TongQuanCharts: React.FC<TongQuanChartsProps> = ({
  isPersonalView,
  isUnitLeader,
  isSchoolWideManager,
  weeklyTrendData,
  todayAttendanceStats,
  donutStats,
  donutScope,
  setDonutScope,
  totalStaff,
  campusInfo,
  onNavigateReports,
}) => {
  // Donut chart calculations (100% REAL, vẽ đủ cả 5 trạng thái bằng tỷ lệ thực không bị hở cung)
  const totalDonutRecords = donutStats.totalRecords;
  const onTimePct = totalDonutRecords > 0 ? Math.round((donutStats.onTime / totalDonutRecords) * 100) : 0;
  const latePct = totalDonutRecords > 0 ? Math.round((donutStats.lateAndEarly / totalDonutRecords) * 100) : 0;
  const excusedPct = totalDonutRecords > 0 ? Math.round((donutStats.excused / totalDonutRecords) * 100) : 0;
  const absentPct = totalDonutRecords > 0 ? Math.round((donutStats.absent / totalDonutRecords) * 100) : 0;
  const missingCoPct = totalDonutRecords > 0 ? Math.round((donutStats.thieuCheckOut / totalDonutRecords) * 100) : 0;

  // Donut SVG circumference calculation (r = 38 => circumference = 2 * PI * 38 = 238.76)
  const circumference = 2 * Math.PI * 38;
  const strokeOnTime = totalDonutRecords > 0 ? (donutStats.onTime / totalDonutRecords) * circumference : 0;
  const strokeLate = totalDonutRecords > 0 ? (donutStats.lateAndEarly / totalDonutRecords) * circumference : 0;
  const strokeExcused = totalDonutRecords > 0 ? (donutStats.excused / totalDonutRecords) * circumference : 0;
  const strokeAbsent = totalDonutRecords > 0 ? (donutStats.absent / totalDonutRecords) * circumference : 0;
  const strokeMissingCo = totalDonutRecords > 0 ? (donutStats.thieuCheckOut / totalDonutRecords) * circumference : 0;

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-slate-800">
        {/* Left (7 cols): Xu Hướng Chấm Công 7 Ngày Gần Nhất */}
        <div className="lg:col-span-7 p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Xu Hướng Chấm Công 7 Ngày Gần Nhất
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isPersonalView
                    ? 'Thống kê trạng thái điểm danh cá nhân trong 7 ngày gần nhất'
                    : isUnitLeader && !isSchoolWideManager
                      ? 'Biểu đồ tổng hợp trạng thái điểm danh nhân sự thuộc đơn vị'
                      : 'Biểu đồ tổng hợp trạng thái điểm danh nhân sự giảng viên toàn viện'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {(() => {
                    const m = new Date().getMonth() + 1;
                    const y = new Date().getFullYear();
                    const academicStart = m >= 8 ? y : y - 1;
                    const hk = m >= 8 ? 'Học kỳ 1' : m <= 5 ? 'Học kỳ 2' : 'Học kỳ Hè';
                    return `${hk} (${academicStart}-${academicStart + 1})`;
                  })()}
                </span>
              </div>
            </div>

            {/* Legend — đồng bộ màu với biểu đồ Donut bên cạnh */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 text-xs font-medium">
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3 h-3 rounded bg-emerald-500"></span>
                <span>Đúng giờ</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3 h-3 rounded bg-amber-500"></span>
                <span>Đi muộn / Về sớm</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3 h-3 rounded bg-indigo-500"></span>
                <span>Nghỉ có phép</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3 h-3 rounded bg-purple-500"></span>
                <span>Thiếu check-out</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3 h-3 rounded bg-rose-500"></span>
                <span>Vắng không phép</span>
              </div>
            </div>

            {/* SVG Grouped / Stacked Bar Chart */}
            {(() => {
              const maxDayTotal = Math.max(
                4,
                ...weeklyTrendData.map((d) => d.present + d.late + d.excused + d.missingCo + d.absent)
              );
              const yAxisTop = Math.ceil(maxDayTotal / 4) * 4;
              const chartHeight = 190;
              return (
                <div className="w-full h-64 relative mt-2">
                  <svg className="w-full h-full" fill="none" preserveAspectRatio="none" viewBox="0 0 650 240">
                    {/* Horizontal Gridlines */}
                    <line className="text-slate-200 dark:text-slate-800" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" x1="40" x2="630" y1="20" y2="20" />
                    <text fill="#94A3B8" fontFamily="Inter" fontSize="10" textAnchor="end" x="30" y="24">{yAxisTop}</text>
                    <line className="text-slate-200 dark:text-slate-800" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" x1="40" x2="630" y1="67.5" y2="67.5" />
                    <text fill="#94A3B8" fontFamily="Inter" fontSize="10" textAnchor="end" x="30" y="71.5">{Math.round((yAxisTop * 3) / 4)}</text>
                    <line className="text-slate-200 dark:text-slate-800" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" x1="40" x2="630" y1="115" y2="115" />
                    <text fill="#94A3B8" fontFamily="Inter" fontSize="10" textAnchor="end" x="30" y="119">{Math.round(yAxisTop / 2)}</text>
                    <line className="text-slate-200 dark:text-slate-800" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" x1="40" x2="630" y1="162.5" y2="162.5" />
                    <text fill="#94A3B8" fontFamily="Inter" fontSize="10" textAnchor="end" x="30" y="166.5">{Math.round(yAxisTop / 4)}</text>
                    <line className="text-slate-300 dark:text-slate-700" stroke="currentColor" strokeWidth="1" x1="40" x2="630" y1="210" y2="210" />

                    {/* Bars for 6 days + Today (cột xếp chồng phẳng khít liền mạch giữa các tầng, không bị khuyết góc) */}
                    {weeklyTrendData.map((dItem, idx) => {
                      const xOffset = 65 + idx * 80;
                      const isToday = idx === 6;

                      const rawSegments = [
                        { key: 'present', count: dItem.present, label: 'Đúng giờ', fill: '#10B981' },
                        { key: 'late', count: dItem.late, label: 'Đi muộn / Về sớm', fill: '#F59E0B' },
                        { key: 'excused', count: dItem.excused, label: 'Nghỉ có phép', fill: '#6366F1' },
                        { key: 'missingCo', count: dItem.missingCo, label: 'Thiếu check-out', fill: '#A855F7' },
                        { key: 'absent', count: dItem.absent, label: 'Vắng không phép', fill: '#F43F5E' },
                      ].filter((s) => s.count > 0);

                      let currentBottomY = 210;
                      const renderedSegments = rawSegments.map((seg) => {
                        const segHeight = (seg.count / yAxisTop) * chartHeight;
                        const yPos = currentBottomY - segHeight;
                        currentBottomY = yPos;
                        return { ...seg, yPos, segHeight };
                      });

                      return (
                        <g key={idx} transform={`translate(${xOffset}, 0)`}>
                          {isToday && (
                            <rect className="fill-indigo-50/80 dark:fill-indigo-950/40" height="204" rx="8" width="40" x="-6" y="10" />
                          )}
                          {renderedSegments.map((seg) => (
                            <rect
                              key={seg.key}
                              fill={seg.fill}
                              height={seg.segHeight}
                              width="28"
                              x="0"
                              y={seg.yPos}
                            >
                              <title>{`${dItem.day} • ${seg.label}: ${seg.count}`}</title>
                            </rect>
                          ))}
                          <text
                            fill={isToday ? '#4F46E5' : '#64748B'}
                            fontFamily="Inter"
                            fontSize="11"
                            fontWeight={isToday ? '700' : '500'}
                            textAnchor="middle"
                            x="14"
                            y="226"
                          >
                            {dItem.day}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })()}
          </div>

          <div className="mt-5 pt-3 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 rounded-xl flex items-center justify-between border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                Tỷ lệ điểm danh hôm nay đạt{' '}
                <strong className="font-bold text-indigo-600 dark:text-indigo-400">
                  {todayAttendanceStats.rate}%
                </strong>{' '}
                ({todayAttendanceStats.present} lượt có mặt • {todayAttendanceStats.late + todayAttendanceStats.earlyLeave} muộn/sớm).
              </span>
            </div>
            <button
              onClick={onNavigateReports}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              type="button"
            >
              Xem &amp; Xuất báo cáo chi tiết
            </button>
          </div>
        </div>

        {/* Right (5 cols): Cơ Cấu Điểm Danh */}
        <div className="lg:col-span-5 p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Cơ Cấu Điểm Danh
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {donutScope === 'today'
                    ? `Hôm nay • ${totalDonutRecords} lượt / ${totalStaff} CB-GV`
                    : `7 ngày gần nhất • ${totalDonutRecords} bản ghi`}
                </p>
              </div>
              <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setDonutScope('today')}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    donutScope === 'today'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setDonutScope('7days')}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    donutScope === '7days'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  7 ngày
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 my-3">
              {/* Donut SVG Chart — vẽ đủ cả 5 nhóm trạng thái bằng màu riêng biệt, tỷ lệ chính xác */}
              <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  {/* Background track */}
                  <circle className="text-slate-200 dark:text-slate-800" cx="50" cy="50" fill="none" r="38" stroke="currentColor" strokeWidth="12" />
                  {/* Đúng giờ (Emerald) */}
                  {strokeOnTime > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="none"
                      r="38"
                      stroke="#10B981"
                      strokeDasharray={`${strokeOnTime} ${circumference}`}
                      strokeDashoffset="0"
                      strokeLinecap="butt"
                      strokeWidth="12"
                    />
                  )}
                  {/* Đi muộn / Về sớm (Amber) */}
                  {strokeLate > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="none"
                      r="38"
                      stroke="#F59E0B"
                      strokeDasharray={`${strokeLate} ${circumference}`}
                      strokeDashoffset={`-${strokeOnTime}`}
                      strokeLinecap="butt"
                      strokeWidth="12"
                    />
                  )}
                  {/* Nghỉ phép đã duyệt (Indigo) */}
                  {strokeExcused > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="none"
                      r="38"
                      stroke="#6366F1"
                      strokeDasharray={`${strokeExcused} ${circumference}`}
                      strokeDashoffset={`-${strokeOnTime + strokeLate}`}
                      strokeLinecap="butt"
                      strokeWidth="12"
                    />
                  )}
                  {/* Thiếu check-out (Purple) */}
                  {strokeMissingCo > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="none"
                      r="38"
                      stroke="#A855F7"
                      strokeDasharray={`${strokeMissingCo} ${circumference}`}
                      strokeDashoffset={`-${strokeOnTime + strokeLate + strokeExcused}`}
                      strokeLinecap="butt"
                      strokeWidth="12"
                    />
                  )}
                  {/* Vắng không phép (Rose) */}
                  {strokeAbsent > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="none"
                      r="38"
                      stroke="#F43F5E"
                      strokeDasharray={`${strokeAbsent} ${circumference}`}
                      strokeDashoffset={`-${strokeOnTime + strokeLate + strokeExcused + strokeMissingCo}`}
                      strokeLinecap="butt"
                      strokeWidth="12"
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                    {donutStats.rate}%
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                    {totalDonutRecords > 0 ? 'Hiện diện' : 'Chưa có lượt quét'}
                  </span>
                </div>
              </div>

              {/* Breakdown List (100% REAL — màu khớp tuyệt đối với vòng Donut) */}
              <div className="flex flex-col gap-2 w-full sm:w-auto flex-1">
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Đúng giờ</span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                    {donutStats.onTime}{' '}
                    <span className="text-[10px] font-normal text-slate-500">({onTimePct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Đi muộn / Về sớm
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                    {donutStats.lateAndEarly}{' '}
                    <span className="text-[10px] font-normal text-slate-500">({latePct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Nghỉ phép đã duyệt
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                    {donutStats.excused}{' '}
                    <span className="text-[10px] font-normal text-slate-500">({excusedPct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Vắng không phép</span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                    {donutStats.absent}{' '}
                    <span className="text-[10px] font-normal text-slate-500">({absentPct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Thiếu check-out</span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                    {donutStats.thieuCheckOut}{' '}
                    <span className="text-[10px] font-normal text-slate-500">({missingCoPct}%)</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Geofence Notice Alert */}
          <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div className="flex flex-col text-xs">
              <span className="font-bold text-slate-900 dark:text-white">Thông báo Geofence GPS di động</span>
              <span className="text-slate-500 dark:text-slate-400 mt-0.5">
                Hệ thống tự động kích hoạt kiểm tra bán kính {campusInfo?.radiusMeters ?? 150}m quanh{' '}
                {campusInfo?.name || 'Trường Đại học Nguyễn Trãi'}. Các điểm danh GPS chuẩn xác được gán nhãn ngay lập tức.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
