import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import type { AttendanceHistoryItem } from '@/services/chamCong.api';
import {
  STATUS_CONFIG,
  METHOD_LABELS,
  formatShortDate,
  formatShortTime,
} from './quanLyChamCong.helpers';

export function exportAllAttendanceExcel(params: {
  filteredRecords: AttendanceHistoryItem[];
  resolvedFrom: string;
  resolvedTo: string;
}) {
  const { filteredRecords, resolvedFrom, resolvedTo } = params;
  if (filteredRecords.length === 0) {
    toast.error('Không có dữ liệu điểm danh để xuất file Excel.');
    return;
  }

  try {
    const dataRows = filteredRecords.map((r, idx) => {
      const deptName = r.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '';
      const stKey = r.trang_thai || '';
      const statusLabel = STATUS_CONFIG[stKey]?.label || stKey || 'Chưa rõ';
      const methodKey = r.luot_quet?.[0]?.phuong_thuc || r.phuong_thuc || (r.ghi_de_thu_cong ? 'thu_cong_admin' : '');
      const methodLabel = METHOD_LABELS[methodKey]?.label || methodKey || 'Chưa rõ';
      const isFraudVal = Boolean(r.co_gian_lan);
      const isFraudText = isFraudVal ? 'Phát hiện nghi vấn' : 'Bình thường';

      return {
        'STT': idx + 1,
        'Mã Cán Bộ': r.nguoi_dung?.ma_can_bo || '--',
        'Họ Và Tên': r.nguoi_dung?.ho_ten || '--',
        'Email Công Vụ': r.nguoi_dung?.email || '--',
        'Khoa / Phòng Ban': deptName || '--',
        'Ngày Chấm Công': formatShortDate(r.ngay_cong),
        'Ca Làm Việc': r.ca?.ten_ca || 'Hành chính',
        'Giờ Check-in': formatShortTime(r.thoi_gian_vao),
        'Giờ Check-out': formatShortTime(r.thoi_gian_ra),
        'Đi Muộn (Phút)': r.di_muon_phut ?? 0,
        'Thời Lượng (Giờ)': r.thoi_luong_lam_viec_phut != null ? +(r.thoi_luong_lam_viec_phut / 60).toFixed(1) : 0,
        'Số Tiết Dạy': r.so_tiet_thuc_day ?? 0,
        'Trạng Thái': statusLabel,
        'Phương Thức Điểm Danh': methodLabel,
        'An Ninh / Gian Lận': isFraudText,
        'Lý Do / Chi Tiết': r.ly_do_gian_lan || r.ly_do_ghi_de || '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 26 },
      { wch: 28 },
      { wch: 26 },
      { wch: 16 },
      { wch: 20 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
      { wch: 30 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Dữ Liệu Điểm Danh');

    const dateTag = resolvedFrom || resolvedTo ? `_${resolvedFrom || 'Start'}_${resolvedTo || 'End'}` : `_${new Date().toISOString().slice(0, 10)}`;
    const fileName = `Bao_Cao_Diem_Danh_NTU${dateTag}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success('Đã xuất Báo cáo điểm danh (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất tệp Excel:', err);
    toast.error('Lỗi khi đóng gói tệp Excel.');
  }
}
