import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import type { LeaveRequestData } from '@/services/donNghiPhep.api';
import { formatDateVN, formatDateTimeVN } from '@/utils/dinhDang';
import { getLeaveTypeMeta, getLeaveStatusMeta } from './donNghiPhep.helpers';

export function exportLeaveRequestsExcel(params: {
  filteredRequests: LeaveRequestData[];
  resolveDeptName: (deptRef: any) => string;
  getApproverDisplayName: (item: LeaveRequestData) => string;
  getLatestApprovalNote: (req: LeaveRequestData) => string;
}) {
  const {
    filteredRequests,
    resolveDeptName,
    getApproverDisplayName,
    getLatestApprovalNote,
  } = params;

  if (!filteredRequests.length) {
    toast.error('Không có dữ liệu đơn để xuất file Excel');
    return;
  }
  try {
    const dataRows = filteredRequests.map((r, i) => {
      const userObj = r.nguoi_dung;
      const deptName = userObj?.don_vi_chinh?.ten_phong_ban || resolveDeptName(userObj?.don_vi_chinh_id);

      return {
        'STT': i + 1,
        'Mã Đơn': r.id || `DP-${i + 1}`,
        'Họ Và Tên': userObj?.ho_ten || 'Cán Bộ',
        'Mã Cán Bộ': userObj?.ma_can_bo || '--',
        'Email': userObj?.email || '--',
        'Khoa / Phòng Ban': deptName || '--',
        'Hình Thức Nghỉ Phép': getLeaveTypeMeta(r.loai_don).label,
        'Từ Ngày': formatDateVN(r.ngay_bat_dau),
        'Đến Ngày': formatDateVN(r.ngay_ket_thuc),
        'Số Ngày Nghỉ': r.so_ngay || 1,
        'Lý Do': r.ly_do || '',
        'Trạng Thái Luồng Duyệt': getLeaveStatusMeta(r.trang_thai).label,
        'Người Duyệt': getApproverDisplayName(r),
        'Ghi Chú Phê Duyệt': getLatestApprovalNote(r),
        'Lý Do Từ Chối': r.ly_do_tu_choi || '',
        'Thời Gian Gửi Đơn': formatDateTimeVN(r.tao_luc),
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 24 },
      { wch: 14 },
      { wch: 28 },
      { wch: 26 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 32 },
      { wch: 24 },
      { wch: 22 },
      { wch: 25 },
      { wch: 25 },
      { wch: 20 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Danh Sách Đơn Từ');
    XLSX.writeFile(wb, `Danh_Sach_Don_Nghi_Phep_${new Date().toISOString().split('T')[0]}.xlsx`);

    toast.success('Đã xuất file Excel (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất file Excel:', err);
    toast.error('Lỗi khi đóng gói tệp Excel.');
  }
}
