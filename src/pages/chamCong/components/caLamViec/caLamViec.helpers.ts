import { Sun, Sunset, Moon } from 'lucide-react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { ShiftItem } from '../../../../services/caLamViec.api';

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

export function exportShiftsToExcel(filteredShifts: ShiftItem[]) {
  if (filteredShifts.length === 0) {
    toast.error('Không có dữ liệu ca làm việc để xuất file Excel.');
    return;
  }

  try {
    const dataRows = filteredShifts.map((s, idx) => {
      const period = getShiftPeriodType(s.gio_bat_dau);
      return {
        STT: idx + 1,
        'Mã Ca': s.id.slice(-6).toUpperCase(),
        'Tên Ca Làm Việc': s.ten_ca,
        'Buổi Trong Ngày': period.label,
        'Giờ Bắt Đầu': s.gio_bat_dau,
        'Giờ Kết Thúc': s.gio_ket_thuc,
        'Thời Lượng': calculateDuration(s.gio_bat_dau, s.gio_ket_thuc),
        'Ân Hạn Đi Muộn (Phút)': s.nguong_di_muon_phut ?? 15,
        'Trạng Thái Áp Dụng': s.kich_hoat ? 'Đang áp dụng' : 'Tạm ngưng',
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 28 },
      { wch: 18 },
      { wch: 15 },
      { wch: 15 },
      { wch: 20 },
      { wch: 22 },
      { wch: 18 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Danh Mục Ca Làm Việc');

    const fileName = `Danh_Muc_Ca_Lam_Viec_NTU_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success('Đã xuất Danh mục ca làm việc (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất file Excel:', err);
    toast.error('Không thể xuất file ca làm việc.');
  }
}
