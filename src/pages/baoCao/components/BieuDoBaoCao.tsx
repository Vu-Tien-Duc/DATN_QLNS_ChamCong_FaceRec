import React from 'react';
import {
  TrendingUp,
  PieChart as PieIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { REPORT_CHART_COLORS } from './xuatBaoCaoExcel';

interface BieuDoBaoCaoProps {
  weeklyChartData: Array<Record<string, any>>;
  pieData: Array<{ name: string; value: number; color: string }>;
  kpis: {
    attendanceRate: number;
    onTimeCount: number;
    lateCount: number;
    excusedAbsenceCount: number;
    absentCount: number;
    thieuCheckOutCount: number;
  };
}

export const BieuDoBaoCao: React.FC<BieuDoBaoCaoProps> = ({
  weeklyChartData,
  pieData,
  kpis,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800">
      {/* Weekly Trend Bar Chart (2 cols) */}
      <div className="lg:col-span-2 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Xu Hướng Chuyên Cần 4 Tuần Trong Tháng
            </h2>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Đơn vị: Tỷ lệ %</span>
        </div>

        <div className="h-64 w-full">
          {weeklyChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} barGap={8} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.18} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px',
                    border: 'none',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar dataKey="Tỷ Lệ Chuyên Cần (%)" fill={REPORT_CHART_COLORS.onTime} maxBarSize={36} radius={[6, 6, 0, 0]} />
                <Bar dataKey="Đi Muộn (%)" fill={REPORT_CHART_COLORS.late} maxBarSize={36} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-400 text-xs">
              Chưa có dữ liệu xu hướng tuần trong tháng này.
            </div>
          )}
        </div>
      </div>

      {/* Donut Chart: Status Distribution (1 col) */}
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

        <div className="h-48 w-full relative flex items-center justify-center">
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '11px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-slate-400 text-xs">Không có dữ liệu</div>
          )}
          {/* Center label */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xl font-black text-slate-900 dark:text-slate-100">
              {kpis.attendanceRate}%
            </span>
            <span className="text-[9px] uppercase font-bold text-slate-400">Chuyên Cần</span>
          </div>
        </div>

        {/* Legend items */}
        <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span className="text-slate-600 dark:text-slate-400">Đúng giờ:</span>
            <span className="font-bold">{kpis.onTimeCount}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-slate-600 dark:text-slate-400">Đi muộn:</span>
            <span className="font-bold">{kpis.lateCount}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <span className="text-slate-600 dark:text-slate-400">Nghỉ phép:</span>
            <span className="font-bold">{kpis.excusedAbsenceCount}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span className="text-slate-600 dark:text-slate-400">Vắng mặt:</span>
            <span className="font-bold">{kpis.absentCount}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
            <span className="text-slate-600 dark:text-slate-400">Thiếu C/O:</span>
            <span className="font-bold">{kpis.thieuCheckOutCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
