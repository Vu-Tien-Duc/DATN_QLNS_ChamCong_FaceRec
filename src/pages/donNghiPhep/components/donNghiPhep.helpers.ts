import {
  Clock,
  AlertCircle,
  CalendarDays,
  CalendarCheck,
  FileText,
} from 'lucide-react';
import { BackendLeaveType } from '../../../services/donNghiPhep.api';

export interface CreateLeaveFormState {
  loai_don: BackendLeaveType;
  ngay_bat_dau: string;
  ngay_ket_thuc: string;
  nua_ngay: boolean;
  so_tiet_nghi: string;
  lich_trinh_id: string;
  ca_thay_the_id: string;
  giang_vien_day_thay_id: string;
  ngay_day_bu: string;
  file: File | null;
}

export function resolveMediaUrl(path?: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const filename = path.split('/').pop()?.split('\\').pop() || '';
  if (!filename) return '';
  return `http://localhost:5000/uploads/${filename}`;
}

// Bóc tách tên viết tắt: loại bỏ các học hàm, học vị tiền tố tiếng Việt
export function getUserInitials(name?: string): string {
  if (!name) return 'CB';
  const cleaned = name
    .replace(/^(GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|Đ\/c|Thầy|Cô|GS|PGS|TS|ThS)\s+/gi, '')
    .replace(/^(GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|Đ\/c|Thầy|Cô|GS|PGS|TS|ThS)\s+/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return (cleaned.substring(0, 2) || 'CB').toUpperCase();
}

export function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Tính số ngày làm việc (trừ Chủ nhật và ngày nghỉ lễ)
export function calculateWorkingDays(
  startDateStr: string,
  endDateStr: string,
  isHalfDay: boolean,
  holidayDates?: Set<string>
): number {
  const start = new Date(`${startDateStr}T00:00:00`);
  const end = new Date(`${endDateStr}T00:00:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;

  if (isHalfDay) {
    const startIso = toLocalIsoDate(start);
    if (start.getDay() === 0 || holidayDates?.has(startIso)) return 0;
    return 0.5;
  }

  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const iso = toLocalIsoDate(cur);
    if (cur.getDay() !== 0 && !holidayDates?.has(iso)) {
      count += 1;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

// Visual metadata cho từng loại đơn nghỉ phép
export function getLeaveTypeMeta(type?: string) {
  const norm = (type || '').toLowerCase();
  switch (norm) {
    case 'nghi_phep':
      return {
        label: 'Phép Thường Niên',
        badgeClass: 'bg-primary/10 text-primary border-primary/20',
        dotColor: 'bg-primary',
        icon: CalendarCheck,
      };
    case 'day_bu':
      return {
        label: 'Kế Hoạch Dạy Bù',
        badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        dotColor: 'bg-emerald-500',
        icon: CalendarDays,
      };
    case 'doi_ca':
      return {
        label: 'Xin Đổi Ca Dạy',
        badgeClass: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800',
        dotColor: 'bg-purple-500',
        icon: Clock,
      };
    case 'nghi_om':
      return {
        label: 'Nghỉ Ốm (BHXH)',
        badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800',
        dotColor: 'bg-rose-500',
        icon: AlertCircle,
      };
    case 'viec_rieng':
      return {
        label: 'Việc Riêng',
        badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        dotColor: 'bg-slate-500',
        icon: FileText,
      };
    case 'giai_trinh_cong':
      return {
        label: 'Giải Trình Chấm Công',
        badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        dotColor: 'bg-amber-500',
        icon: Clock,
      };
    case 'giai_trinh_thieu_check_out':
      return {
        label: 'Giải Trình Thiếu Check-out',
        badgeClass: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800',
        dotColor: 'bg-purple-500',
        icon: AlertCircle,
      };
    default:
      return {
        label: type || 'Nghỉ Phép',
        badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        dotColor: 'bg-slate-500',
        icon: FileText,
      };
  }
}

// Visual metadata cho trạng thái luồng duyệt
export function getLeaveStatusMeta(status?: string) {
  const norm = (status || '').toLowerCase();
  switch (norm) {
    case 'pending':
    case 'pending_dean':
      return {
        label: 'Chờ Cấp 1 (Khoa)',
        badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-300 dark:border-amber-800',
        dotColor: 'bg-amber-500',
        isPulse: true,
      };
    case 'pending_bgh':
      return {
        label: 'Chờ Cấp 2 (BGH)',
        badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
        dotColor: 'bg-indigo-600',
        isPulse: false,
      };
    case 'approved':
      return {
        label: 'Đã Phê Duyệt',
        badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
        dotColor: 'bg-emerald-500',
        isPulse: false,
      };
    case 'rejected':
      return {
        label: 'Từ Chối',
        badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-300 dark:border-rose-800',
        dotColor: 'bg-rose-500',
        isPulse: false,
      };
    case 'cancelled':
      return {
        label: 'Đã Hủy',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700',
        dotColor: 'bg-slate-400',
        isPulse: false,
      };
    default:
      return {
        label: status || 'Không xác định',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 border-slate-200 text-slate-600',
        dotColor: 'bg-slate-400',
        isPulse: false,
      };
  }
}
