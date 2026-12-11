import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ScanFace,
  QrCode,
  MapPin,
  Laptop,
  FileCheck,
  Zap,
} from 'lucide-react';

// =============================================================================
// HELPER FUNCTIONS & FORMATTERS
// =============================================================================

export function formatDateVN(dateStr?: string | Date): string {
  if (!dateStr) return '--/--/----';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '--/--/----';
  return d.toLocaleDateString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatTimeVN(dateStr?: string | Date): string {
  if (!dateStr) return '--:--';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortTime(dateStr?: string | Date): string {
  if (!dateStr) return '--:--';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMinutes(minutes?: number): string {
  if (!minutes || minutes <= 0) return '0 phút';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatWeekdayShort(dateStr?: string | Date): string {
  if (!dateStr) return 'T-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'T-';
  const day = d.getDay();
  if (day === 0) return 'CN';
  return `T${day + 1}`;
}

export function formatDayNumber(dateStr?: string | Date): string {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '--';
  return String(d.getDate()).padStart(2, '0');
}

export function formatDateOnlyVN(dateStr?: string | Date): string {
  if (!dateStr) return '--/--/----';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '--/--/----';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function getWeekdayLongVN(dateStr?: string | Date): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const day = d.getDay();
  if (day === 0) return 'Chủ nhật';
  return `Thứ ${day + 1}`;
}

export function cleanShiftName(name?: string): string {
  if (!name) return 'Ca làm việc';
  return name.replace(/\s*\(\s*\d{1,2}h?\s*-\s*\d{1,2}h?\s*\)\s*$/i, '').trim();
}

// Map trạng thái chấm công
export const STATUS_CONFIG: Record<
  string,
  { label: string; badgeCls: string; dotColor: string; bgSoft: string; icon: any }
> = {
  on_time: {
    label: 'Đúng Giờ',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    dotColor: 'bg-emerald-500',
    bgSoft: 'bg-emerald-50 dark:bg-emerald-950/30',
    icon: CheckCircle2,
  },
  late: {
    label: 'Đi Muộn',
    badgeCls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    dotColor: 'bg-amber-500',
    bgSoft: 'bg-amber-50 dark:bg-amber-950/30',
    icon: Clock,
  },
  early_leave: {
    label: 'Về Sớm',
    badgeCls: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
    dotColor: 'bg-orange-500',
    bgSoft: 'bg-orange-50 dark:bg-orange-950/30',
    icon: AlertCircle,
  },
  thieu_check_out: {
    label: 'Thiếu Check-out',
    badgeCls: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
    dotColor: 'bg-purple-500',
    bgSoft: 'bg-purple-50 dark:bg-purple-950/30',
    icon: AlertCircle,
  },
  excused_absence: {
    label: 'Nghỉ Có Phép',
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    dotColor: 'bg-blue-500',
    bgSoft: 'bg-blue-50 dark:bg-blue-950/30',
    icon: FileCheck,
  },
  absent: {
    label: 'Vắng Mặt',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    dotColor: 'bg-rose-500',
    bgSoft: 'bg-rose-50 dark:bg-rose-950/30',
    icon: XCircle,
  },
};

export const METHOD_CONFIG: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  face_ai: { label: 'FaceID AI', icon: ScanFace, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800' },
  qr_code: { label: 'Mã QR TOTP', icon: QrCode, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' },
  gps_mobile: { label: 'GPS Mobile', icon: MapPin, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' },
  thu_cong_admin: { label: 'Quản trị sửa', icon: Laptop, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800' },
  system_auto: { label: 'Tự động', icon: Zap, color: 'text-slate-500 dark:text-slate-400', bg: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700' },
};

export function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('data:image/')) return url;
  if (url.startsWith('/api/tai-tep/tep/')) return url;
  const clean = url.split('/').pop()?.replace(/^\/+/, '') || '';
  return clean ? `/api/tai-tep/tep/${clean}` : '';
}
