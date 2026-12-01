import toast from 'react-hot-toast';
import { formatTimeVN } from '@/utils/dinhDang';
import type { DepartmentItem } from '@/components/chung/ChonDonVi';
import type { AttendanceHistoryItem } from '@/services/chamCong.api';
import {
  STATUS_CONFIGS,
  sanitizeExcelCell,
  pickPreferredAttendanceRecord,
} from './tongQuan.helpers';

export const getEmpDepartmentId = (u: any): string => {
  if (u.don_vi_chinh_id) return String(u.don_vi_chinh_id);
  if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object') return String(u.don_vi_chinh.id || '');
  return '';
};

export const getEmpDepartmentName = (u: any, departments: DepartmentItem[]): string => {
  if (u.ten_phong_ban && String(u.ten_phong_ban).trim()) return String(u.ten_phong_ban).trim();
  if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object' && u.don_vi_chinh.ten_phong_ban) {
    return String(u.don_vi_chinh.ten_phong_ban);
  }
  const deptId = getEmpDepartmentId(u);
  if (deptId && departments.length > 0) {
    const found = departments.find((d) => String(d.id) === deptId);
    if (found) return found.ten_phong_ban || 'Văn phòng / Ban';
  }
  return 'Văn phòng / Ban';
};

export async function exportMorningAttendanceExcel(params: {
  filteredUsersList: any[];
  todayAttendanceRecords: AttendanceHistoryItem[];
  departments: DepartmentItem[];
  todayDateIso: string;
}) {
  const { filteredUsersList, todayAttendanceRecords, departments, todayDateIso } = params;
  if (!filteredUsersList.length) {
    toast.error('Không có dữ liệu nhân sự để xuất báo cáo.');
    return;
  }
  try {
    const XLSX = await import('xlsx');
    const now = new Date();
    const dateStr = now.toLocaleDateString('vi-VN');

    const dataRows = filteredUsersList.map((emp, i) => {
      const empId = String(emp.id);
      const deptName = getEmpDepartmentName(emp, departments);

      // Tìm kiếm log chấm công hôm nay ưu tiên bản ghi đang mở / đã check-in của cán bộ này
      const punchLog: any = pickPreferredAttendanceRecord(todayAttendanceRecords, empId);

      const hasIn = Boolean(punchLog?.thoi_gian_vao);
      const hasOut = Boolean(punchLog?.thoi_gian_ra);
      const checkInFormatted = hasIn ? formatTimeVN(punchLog?.thoi_gian_vao) : '--:--:--';
      const checkOutFormatted = hasOut ? formatTimeVN(punchLog?.thoi_gian_ra) : '--:--:--';
      const statusMeta = punchLog
        ? STATUS_CONFIGS[punchLog.trang_thai] || { label: 'Có mặt' }
        : { label: 'Chưa check-in' };

      const firstPunch = punchLog?.luot_quet?.[0];
      const rawMethod = String(firstPunch?.phuong_thuc || '').toLowerCase();
      const methodStr = punchLog
        ? rawMethod.includes('gps')
          ? 'Mobile GPS'
          : rawMethod.includes('qr')
            ? 'Mã QR động'
            : rawMethod.includes('thu_cong') || rawMethod.includes('manual')
              ? 'Thủ công (Admin)'
              : 'Face AI Kiosk'
        : '--';

      return {
        'STT': i + 1,
        'Mã Cán Bộ': sanitizeExcelCell(emp.ma_can_bo || '--'),
        'Họ Và Tên': sanitizeExcelCell(emp.ho_ten || '--'),
        'Khoa / Bộ Môn': sanitizeExcelCell(deptName),
        'Chức Vụ': sanitizeExcelCell(emp.chuc_vu || 'Giảng viên'),
        'Ngày Điểm Danh': dateStr,
        'Giờ Check-in': checkInFormatted,
        'Giờ Check-out': checkOutFormatted,
        'Trạng Thái Sáng Nay': statusMeta.label,
        'Phương Thức Xác Thực': methodStr,
        'Độ Tin Cậy AI': firstPunch?.do_tin_cay_ai ? `${Number(firstPunch.do_tin_cay_ai).toFixed(2)} cos` : '--',
        'Face ID': emp.da_dang_ky_face ? 'Đã kích hoạt' : 'Chưa đăng ký',
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 26 },
      { wch: 28 },
      { wch: 18 },
      { wch: 16 },
      { wch: 15 },
      { wch: 15 },
      { wch: 20 },
      { wch: 22 },
      { wch: 16 },
      { wch: 16 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Báo Cáo Sáng Nay');

    const fileName = `Bao_Cao_Cham_Cong_Sang_Nay_${todayDateIso}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success('Đã xuất Báo cáo chấm công sáng nay (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất Báo cáo sáng nay:', err);
    toast.error('Lỗi khi đóng gói tệp Excel.');
  }
}
