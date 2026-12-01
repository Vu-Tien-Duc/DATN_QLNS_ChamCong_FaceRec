import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import type { AttendanceHistoryItem } from '@/services/chamCong.api';
import {
  STATUS_CONFIG,
  METHOD_CONFIG,
  formatTimeVN,
  formatWeekdayShort,
} from './chamCongCaNhan.helpers';

export function exportPersonalAttendanceExcel(params: {
  records: AttendanceHistoryItem[];
  selectedMonth: number;
  selectedYear: number;
  fullName?: string;
}) {
  const { records, selectedMonth, selectedYear, fullName } = params;
  if (!records.length) {
    toast.error('Không có dữ liệu chấm công để xuất file.');
    return;
  }

  try {
    const dataRows = records.map((r, idx) => {
      const shiftName = r.ca?.ten_ca || '—';
      const room = r.lich_trinh?.phong_hoc || '—';
      const checkIn = r.thoi_gian_vao ? formatTimeVN(r.thoi_gian_vao) : '—';
      const checkOut = r.thoi_gian_ra ? formatTimeVN(r.thoi_gian_ra) : '—';
      const st = r.trang_thai || 'on_time';
      const statusLabel = STATUS_CONFIG[st]?.label || st;
      const mKey = r.phuong_thuc || r.luot_quet?.[0]?.phuong_thuc || '';
      const methodLabel = METHOD_CONFIG[mKey]?.label || mKey || '—';

      return {
        'STT': idx + 1,
        'Ngày Công': r.ngay_cong,
        'Thứ': formatWeekdayShort(r.ngay_cong || ''),
        'Ca Làm Việc': shiftName,
        'Giảng Đường / Phòng': room,
        'Giờ Vào (Check-In)': checkIn,
        'Giờ Ra (Check-Out)': checkOut,
        'Đi Muộn (Phút)': r.di_muon_phut || 0,
        'Về Sớm (Phút)': r.ve_som_phut || 0,
        'Số Giờ Công': r.thoi_luong_lam_viec_phut ? Number((r.thoi_luong_lam_viec_phut / 60).toFixed(2)) : 0,
        'Số Tiết Dạy': r.so_tiet_thuc_day || 0,
        'Trạng Thái': statusLabel,
        'Phương Thức': methodLabel,
        'Ghi Chú': r.co_gian_lan ? 'Phát hiện gian lận vị trí' : '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 8 },
      { wch: 22 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 16 },
      { wch: 24 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Tháng ${selectedMonth}-${selectedYear}`);

    const cleanUserName = (fullName || 'Ca_Nhan').replace(/[^a-zA-Z0-9_À-ỹ]/g, '_');
    const fileName = `Bang_Cham_Cong_${cleanUserName}_T${selectedMonth}_${selectedYear}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success('Đã xuất Bảng công cá nhân (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất bảng công Excel:', err);
    toast.error('Lỗi khi đóng gói tệp Excel.');
  }
}
