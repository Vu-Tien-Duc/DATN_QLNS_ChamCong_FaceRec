import React from 'react';
import {
  TrendingUp,
  PieChart as PieIcon,
  RefreshCw,
} from 'lucide-react';
import { REPORT_CHART_COLORS } from './xuatBaoCaoExcel';

interface BieuDoBaoCaoProps {
  isLoading?: boolean;
  weeklyChartData: Array<Record<string, any>>;
  pieData: Array<{ name: string; value: number; color: string }>;
  kpis: {
    attendanceRate: number;
    onTimeCount: number;
    lateCount: number;
    earlyLeaveCount?: number;
    excusedAbsenceCount: number;
    absentCount: number;
    thieuCheckOutCount: number;
  };
}

const clampPercent = (val: unknown): number => {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
};

const Y_AXIS_TICKS = [100, 75, 50, 25, 0];

export const BieuDoBaoCao: React.FC<BieuDoBaoCaoProps> = ({
  isLoading = false,
  weeklyChartData,
  pieData,
  kpis,
}) => {
  const totalFromPie = pieData.reduce((sum, item) => sum + Number(item.value || 0), 0);
  const totalStatusCount =
    totalFromPie ||
    kpis.onTimeCount +
      kpis.lateCount +
      Number(kpis.earlyLeaveCount || 0) +
      kpis.excusedAbsenceCount +
      kpis.absentCount +
      kpis.thieuCheckOutCount;

  const statusRows = [
    { label: 'Đúng giờ', count: kpis.onTimeCount, color: REPORT_CHART_COLORS.onTime },
    { label: 'Đi muộn', count: kpis.lateCount, color: REPORT_CHART_COLORS.late },
    ...(Number(kpis.earlyLeaveCount || 0) > 0
      ? [{ label: 'Về sớm', count: Number(kpis.earlyLeaveCount || 0), color: REPORT_CHART_COLORS.early }]
      : []),
    { label: 'Nghỉ phép', count: kpis.excusedAbsenceCount, color: REPORT_CHART_COLORS.excused },
    { label: 'Vắng mặt', count: kpis.absentCount, color: REPORT_CHART_COLORS.absent },
    { label: 'Thiếu C/O', count: kpis.thieuCheckOutCount, color: REPORT_CHART_COLORS.missingCheckout },
  ];

  // Tính toán các cung tròn SVG cho biểu đồ Donut (tĩnh, không tooltip hover, không cần thư viện ngoài)
  const donutSize = 176;
  const center = donutSize / 2;
  const radius = 62;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;
  const positiveSlices = (pieData.length > 0
    ? pieData
    : statusRows.map((r) => ({ name: r.label, value: r.count, color: r.color }))
  ).filter((s) => Number(s.value) > 0);

  let cumulativeOffset = 0;
  const donutSegments = positiveSlices.map((slice) => {
    const segLen = totalStatusCount > 0 ? (Number(slice.value) / totalStatusCount) * circumference : 0;
    const gap = positiveSlices.length > 1 ? Math.min(3, segLen * 0.25) : 0;
    const drawLen = Math.max(0, segLen - gap);
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += segLen;
    return {
      name: slice.name,
      color: slice.color,
      dashArray: `${drawLen} ${Math.max(0, circumference - drawLen)}`,
      dashOffset,
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800">
      {/* Khối 1: Biểu đồ cột đứng xu hướng chuyên cần theo tuần (hiển thị thẳng số % trên cột, không hover tooltip) */}
      <div className="lg:col-span-2 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Xu Hướng Chuyên Cần Theo Tuần Trong Tháng
            </h2>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Đơn vị: Tỷ lệ %</span>
        </div>

        {isLoading ? (
          <div className="h-56 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <RefreshCw className="w-5 h-5 animate-spin text-brand-500" />
            <span>Đang tải dữ liệu biểu đồ...</span>
          </div>
        ) : weeklyChartData.length > 0 ? (
          <div className="space-y-3">
            <div className="relative h-52 mt-5 pl-10 pr-2">
              {/* Lưới ngang & nhãn trục Y */}
              <div className="absolute inset-0 right-2 flex flex-col justify-between pointer-events-none">
                {Y_AXIS_TICKS.map((tick) => (
                  <div key={tick} className="flex items-center w-full">
                    <span className="w-9 pr-2 text-right text-[10px] font-medium text-slate-400 tabular-nums shrink-0 leading-none">
                      {tick}%
                    </span>
                    <div
                      className={`flex-1 border-t ${
                        tick === 0
                          ? 'border-slate-300 dark:border-slate-700'
                          : 'border-dashed border-slate-200/80 dark:border-slate-800'
                      }`}
                    />
                  </div>
                ))}
              </div>

              {/* Các cột đứng theo từng tuần (khớp chính xác 100% theo trục Y, nhãn số nổi trên đỉnh cột) */}
              <div className="relative z-10 h-full flex items-end justify-around gap-3">
                {weeklyChartData.map((week, idx) => {
                  const rate = clampPercent(week['Tỷ Lệ Chuyên Cần (%)']);
                  const lateRate = clampPercent(week['Đi Muộn (%)']);
                  return (
                    <div
                      key={`${week.name}-${idx}`}
                      className="flex-1 max-w-[120px] h-full flex items-end justify-center gap-2 sm:gap-3"
                    >
                      {/* Cột Chuyên cần */}
                      <div className="relative h-full w-8 sm:w-9 flex items-end justify-center">
                        <div
                          className="relative w-full rounded-t-md"
                          style={{
                            height: rate > 0 ? `${Math.max(2, rate)}%` : '2px',
                            backgroundColor:
                              rate > 0 ? REPORT_CHART_COLORS.onTime : 'rgba(148, 163, 184, 0.35)',
                          }}
                        >
                          <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {rate}%
                          </span>
                        </div>
                      </div>

                      {/* Cột Đi muộn */}
                      <div className="relative h-full w-8 sm:w-9 flex items-end justify-center">
                        <div
                          className="relative w-full rounded-t-md"
                          style={{
                            height: lateRate > 0 ? `${Math.max(2, lateRate)}%` : '2px',
                            backgroundColor:
                              lateRate > 0 ? REPORT_CHART_COLORS.late : 'rgba(148, 163, 184, 0.35)',
                          }}
                        >
                          <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                            {lateRate}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Nhãn trục X (tên tuần + số lượt ca) */}
            <div className="pl-10 pr-2 flex items-start justify-around gap-3">
              {weeklyChartData.map((week, idx) => (
                <div key={`x-${week.name}-${idx}`} className="flex-1 max-w-[120px] text-center">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {week.name}
                  </div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    {Number(week['Tổng Số Lượt'] || 0)} lượt
                  </div>
                </div>
              ))}
            </div>

            {/* Chú thích */}
            <div className="flex items-center justify-center gap-5 pt-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: REPORT_CHART_COLORS.onTime }}
                />
                Tỷ Lệ Chuyên Cần (%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: REPORT_CHART_COLORS.late }}
                />
                Đi Muộn (%)
              </span>
            </div>
          </div>
        ) : (
          <div className="h-56 flex items-center justify-center text-slate-400 text-xs">
            Chưa có dữ liệu xu hướng tuần trong tháng này.
          </div>
        )}
      </div>

      {/* Khối 2: Biểu đồ tròn Donut cơ cấu điểm danh (SVG tĩnh, không tooltip hover) */}
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieIcon className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Cơ Cấu Điểm Danh
            </h2>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Toàn tháng</span>
        </div>

        {isLoading ? (
          <div className="h-56 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <RefreshCw className="w-5 h-5 animate-spin text-brand-500" />
            <span>Đang tải cơ cấu điểm danh...</span>
          </div>
        ) : (
          <>
            <div className="h-44 w-full relative flex items-center justify-center">
              <svg
                width={donutSize}
                height={donutSize}
                viewBox={`0 0 ${donutSize} ${donutSize}`}
                role="img"
                aria-label={`Biểu đồ cơ cấu điểm danh: ${clampPercent(kpis.attendanceRate)}% chuyên cần`}
              >
                {/* Vòng nền khi chưa có dữ liệu */}
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={strokeWidth}
                  className="text-slate-100 dark:text-slate-800"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.name}
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    transform={`rotate(-90 ${center} ${center})`}
                  />
                ))}
              </svg>

              {/* Nhãn trung tâm */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
                  {clampPercent(kpis.attendanceRate)}%
                </span>
                <span className="text-[9px] uppercase font-bold text-slate-400">Chuyên Cần</span>
              </div>
            </div>

            {/* Danh sách số liệu trực tiếp */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              {statusRows.map((item) => {
                const pct = totalStatusCount > 0 ? Math.round((item.count / totalStatusCount) * 100) : 0;
                return (
                  <div key={item.label} className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-600 dark:text-slate-400 truncate">{item.label}:</span>
                    </div>
                    <span className="font-bold text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
                      {item.count}{' '}
                      <span className="text-[10px] font-medium text-slate-400">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
