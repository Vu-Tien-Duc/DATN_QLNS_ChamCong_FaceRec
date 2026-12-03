export function formatDateVN(dateStr?: string): string {
  if (!dateStr) return '--';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export function formatDateShort(dateStr?: string): string {
  if (!dateStr) return '--';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return dateStr;
}

export function calculateDayCount(startDate?: string, endDate?: string): number {
  if (!startDate || !endDate) return 0;
  const s = new Date(startDate);
  const e = new Date(endDate);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
  const diffTime = e.getTime() - s.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  return diffDays >= 0 ? diffDays + 1 : 0;
}

export type TimingStatus = 'upcoming' | 'ongoing' | 'passed';

export function getTodayLocalStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTimingStatus(startDate?: string, endDate?: string): {
  status: TimingStatus;
  label: string;
  badgeClass: string;
  daysDiff: number;
} {
  if (!startDate || !endDate) {
    return { status: 'passed', label: 'Không xác định', badgeClass: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700', daysDiff: 0 };
  }
  const todayStr = getTodayLocalStr();

  if (todayStr >= startDate && todayStr <= endDate) {
    return {
      status: 'ongoing',
      label: 'Đang diễn ra',
      badgeClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 animate-pulse',
      daysDiff: 0,
    };
  }

  if (todayStr < startDate) {
    const s = new Date(startDate);
    const t = new Date(todayStr);
    const diffDays = Math.ceil((s.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));
    return {
      status: 'upcoming',
      label: `Sắp tới (${diffDays} ngày)`,
      badgeClass: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-semibold',
      daysDiff: diffDays,
    };
  }

  return {
    status: 'passed',
    label: 'Đã kết thúc',
    badgeClass: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700',
    daysDiff: 0,
  };
}
