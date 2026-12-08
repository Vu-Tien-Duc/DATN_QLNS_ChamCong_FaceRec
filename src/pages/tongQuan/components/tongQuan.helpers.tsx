import React, { useState, useEffect } from 'react';
import { DepartmentItem } from '../../../components/chung/ChonDonVi';
import { attendanceApi } from '../../../services/chamCong.api';
import { formatTimeVN } from '../../../utils/dinhDang';

// =============================================================================
// HELPER FORMATTERS & CONFIGS
// =============================================================================

export const STATUS_CONFIGS: Record<string, { label: string; dotCls: string; badgeCls: string }> = {
  on_time: {
    label: 'Đúng giờ',
    dotCls: 'bg-emerald-500',
    badgeCls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
  },
  late: {
    label: 'Đi muộn',
    dotCls: 'bg-amber-500',
    badgeCls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800',
  },
  early_leave: {
    label: 'Về sớm',
    dotCls: 'bg-orange-500',
    badgeCls: 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800',
  },
  excused_absence: {
    label: 'Nghỉ có phép',
    dotCls: 'bg-indigo-500',
    badgeCls: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800',
  },
  thieu_check_out: {
    label: 'Thiếu check-out',
    dotCls: 'bg-purple-500',
    badgeCls: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800',
  },
  absent: {
    label: 'Vắng không phép',
    dotCls: 'bg-rose-500',
    badgeCls: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800',
  },
};

export const LEAVE_TYPE_META: Record<string, { label: string; badgeCls: string }> = {
  nghi_phep: {
    label: 'Nghỉ phép',
    badgeCls: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/70',
  },
  nghi_om: {
    label: 'Nghỉ ốm',
    badgeCls: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/70',
  },
  viec_rieng: {
    label: 'Việc riêng',
    badgeCls: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  day_bu: {
    label: 'Dạy bù',
    badgeCls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/70',
  },
  doi_ca: {
    label: 'Đổi ca',
    badgeCls: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-800/70',
  },
  giai_trinh_cong: {
    label: 'Giải trình công',
    badgeCls: 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-800/70',
  },
  giai_trinh_thieu_check_out: {
    label: 'Thiếu check-out',
    badgeCls: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200/70 dark:border-purple-800/70',
  },
};

export const formatRoomDisplay = (room?: string | null): string => {
  const clean = String(room || '').trim();
  if (!clean) return 'Chưa phân phòng';
  if (/^(phòng|zoom|meet|teams|online|lab|hội trường)/i.test(clean)) return clean;
  return `Phòng ${clean}`;
};

export const formatShortDateDDMM = (isoDate?: string | null): string => {
  if (!isoDate) return '';
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(isoDate);
  return `${match[3]}/${match[2]}`;
};

// Trích xuất ID đơn vị chính của nhân sự
export const getEmpDepartmentId = (u: any): string => {
  if (u.don_vi_chinh_id) return String(u.don_vi_chinh_id);
  if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object') return String(u.don_vi_chinh.id || '');
  return '';
};

// Duyệt cây đơn vị đa cấp từ danh sách phẳng
export const getDescendantDepartmentIds = (rootDeptId: string, departments: DepartmentItem[]): Set<string> => {
  const result = new Set<string>([String(rootDeptId)]);
  let added = true;
  while (added) {
    added = false;
    for (const d of departments) {
      const id = String(d.id || '');
      const rawParent = d.don_vi_cha_id;
      const parentId = rawParent
        ? typeof rawParent === 'object' && rawParent !== null
          ? String((rawParent as any).id || '')
          : String(rawParent)
        : '';
      if (id && parentId && result.has(parentId) && !result.has(id)) {
        result.add(id);
        added = true;
      }
    }
  }
  return result;
};

/** Đồng hồ realtime tách riêng để tránh re-render toàn bộ Dashboard mỗi giây */
export const LiveClockText: React.FC = React.memo(() => {
  const [timeStr, setTimeStr] = useState<string>(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setTimeStr(`${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return <>{timeStr}</>;
});

// Chọn bản ghi ưu tiên cho nhân sự: ca đang mở (đã vào chưa ra) -> ca có check-in -> bản ghi khác
export const pickPreferredAttendanceRecord = (records: any[], targetUserId: string): any | null => {
  const uid = String(targetUserId || '').toLowerCase();
  const matched = records.filter(
    (r) => String(r?.nguoi_dung_id || r?.nguoi_dung?.id || '').toLowerCase() === uid
  );
  if (matched.length === 0) return null;
  const openShift = matched.find((r) => Boolean(r?.thoi_gian_vao) && !r?.thoi_gian_ra);
  if (openShift) return openShift;
  const checkedInShift = matched.find((r) => Boolean(r?.thoi_gian_vao));
  if (checkedInShift) return checkedInShift;
  return matched[0];
};

export type KhoiHomNayInfo = Awaited<ReturnType<typeof attendanceApi.getKhoiHomNay>>;

// Chuẩn hóa hiển thị trạng thái điểm danh hôm nay theo bản ghi thực tế & điều kiện ca/lịch
export const getPersonalTodayAttendanceSummary = (
  myTodayRecord: any | null,
  khoiHomNay: KhoiHomNayInfo | null,
  isLoading: boolean,
  todayScheduleCount: number
): { title: string; subtitle: string } => {
  if (myTodayRecord?.thoi_gian_vao) {
    const checkInTime = formatTimeVN(myTodayRecord.thoi_gian_vao);
    const statusLabel = STATUS_CONFIGS[myTodayRecord.trang_thai]?.label || 'Đã vào ca';
    if (myTodayRecord.thoi_gian_ra) {
      const checkOutTime = formatTimeVN(myTodayRecord.thoi_gian_ra);
      return {
        title: `${checkInTime} – ${checkOutTime}`,
        subtitle: `${statusLabel} • Đã check-out`,
      };
    }
    return {
      title: `Vào ${checkInTime}`,
      subtitle:
        myTodayRecord.trang_thai === 'thieu_check_out'
          ? 'Thiếu check-out (cần giải trình)'
          : `${statusLabel} • Chưa check-out`,
    };
  }

  if (myTodayRecord?.trang_thai === 'excused_absence' || khoiHomNay?.trang_thai === 'EXCUSED_ABSENCE') {
    return {
      title: 'Nghỉ phép',
      subtitle: 'Đã duyệt đơn nghỉ phép',
    };
  }

  if (
    myTodayRecord?.trang_thai === 'absent' ||
    khoiHomNay?.trang_thai === 'ALREADY_ABSENT' ||
    khoiHomNay?.trang_thai === 'SCHEDULE_CANCELLED_LATE'
  ) {
    return {
      title: 'Vắng mặt',
      subtitle:
        khoiHomNay?.trang_thai === 'SCHEDULE_CANCELLED_LATE'
          ? 'Quá hạn điểm danh hôm nay'
          : 'Đã chốt vắng hôm nay',
    };
  }

  if (khoiHomNay?.co_the_check_in) {
    return {
      title: 'Chưa check-in',
      subtitle: khoiHomNay.ca
        ? `${khoiHomNay.ca.ten_ca} (${khoiHomNay.ca.gio_bat_dau} - ${khoiHomNay.ca.gio_ket_thuc})`
        : 'Sẵn sàng điểm danh',
    };
  }

  if (khoiHomNay?.trang_thai === 'NO_SCHEDULE') {
    return {
      title: 'Không có lịch',
      subtitle: 'Hôm nay không có lịch làm việc',
    };
  }

  if (khoiHomNay?.trang_thai === 'TOO_EARLY') {
    return {
      title: 'Chưa đến ca',
      subtitle: khoiHomNay.thong_bao || 'Chưa mở cổng điểm danh',
    };
  }

  if (khoiHomNay?.trang_thai === 'OUTSIDE_SHIFT_WINDOW') {
    return {
      title: 'Ngoài giờ làm',
      subtitle: 'Không có ca hành chính đang mở',
    };
  }

  if (khoiHomNay?.trang_thai === 'ALL_SHIFTS_COMPLETED') {
    return {
      title: 'Không có ca mở',
      subtitle: khoiHomNay.thong_bao || 'Không có ca cần điểm danh',
    };
  }

  if (isLoading && !khoiHomNay) {
    return {
      title: '...',
      subtitle: 'Đang kiểm tra lịch hôm nay',
    };
  }

  if (todayScheduleCount === 0) {
    return {
      title: 'Không có lịch',
      subtitle: 'Hôm nay chưa có lịch làm việc',
    };
  }

  return {
    title: 'Chưa check-in',
    subtitle: 'Sẵn sàng điểm danh',
  };
};
