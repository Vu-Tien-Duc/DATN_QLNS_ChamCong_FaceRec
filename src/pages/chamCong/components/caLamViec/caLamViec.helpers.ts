import { Sun, Sunset, Moon } from 'lucide-react';

export function calculateDuration(startTime?: string, endTime?: string): string {
  if (!startTime || !endTime) return '--';
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return '--';

  const startTotal = sh * 60 + sm;
  const endTotal = eh * 60 + em;
  let diff = endTotal - startTotal;
  if (diff <= 0) diff += 24 * 60;

  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h > 0 && m > 0) return `${h} giờ ${m} phút`;
  if (h > 0) return `${h} giờ`;
  return `${m} phút`;
}

export function getShiftPeriodType(startTime?: string): {
  key: 'morning' | 'afternoon' | 'evening';
  label: string;
  icon: any;
  badgeClass: string;
} {
  if (!startTime) {
    return {
      key: 'morning',
      label: 'Buổi Sáng',
      icon: Sun,
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60',
    };
  }
  const [h] = startTime.split(':').map(Number);
  if (h < 12) {
    return {
      key: 'morning',
      label: 'Buổi Sáng',
      icon: Sun,
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60',
    };
  }
  if (h < 17) {
    return {
      key: 'afternoon',
      label: 'Buổi Chiều',
      icon: Sunset,
      badgeClass:
        'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/60 dark:border-orange-800/60',
    };
  }
  return {
    key: 'evening',
    label: 'Buổi Tối',
    icon: Moon,
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60',
  };
}
