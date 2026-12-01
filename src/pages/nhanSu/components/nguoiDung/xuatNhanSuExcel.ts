import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { DepartmentItem, UserProfile } from '@/types/index';
import {
  ACADEMIC_RANK_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  DEGREE_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  STAFF_TYPE_OPTIONS,
  getAcademicPrefix,
  getDepartmentName,
  getRoleMeta,
  getTodayVietnamIso,
  sanitizeExcelCell,
} from './nguoiDung.helpers';

export function exportUsersToExcel(filteredUsers: UserProfile[], departments: DepartmentItem[]) {
  if (!filteredUsers.length) {
    toast.error('Không có dữ liệu nhân sự để xuất file Excel');
    return;
  }

  try {
    const dataRows = filteredUsers.map((u, i) => {
      const prefix = getAcademicPrefix(u);
      const academicDesc =
        [
          ACADEMIC_RANK_OPTIONS.find((r) => r.value === u.hoc_ham)?.label || '',
          DEGREE_OPTIONS.find((d) => d.value === u.hoc_vi)?.label || '',
        ]
          .filter(Boolean)
          .join(' - ') || 'Không';

      const roleMeta = getRoleMeta(u.vai_tro_chinh);
      const deptName = getDepartmentName(u, departments);
      const contractDesc = CONTRACT_TYPE_OPTIONS.find((c) => c.value === u.loai_hop_dong)?.label || u.loai_hop_dong || '--';
      const empStatusDesc = EMPLOYMENT_STATUS_OPTIONS.find((s) => s.value === u.trang_thai_lam_viec)?.label || 'Đang công tác';
      const staffTypeLabel =
        STAFF_TYPE_OPTIONS.find((s) => s.value === u.loai_nhan_su)?.label ||
        (u.loai_nhan_su === 'giang_vien' ? 'Giảng viên' : 'Hành chính');

      return {
        'STT': i + 1,
        'Mã Cán Bộ': sanitizeExcelCell(u.ma_can_bo || '--'),
        'Họ Và Tên': sanitizeExcelCell(prefix ? `${prefix} ${u.ho_ten}` : u.ho_ten),
        'Chức Danh / Vị Trí': sanitizeExcelCell(u.chuc_vu || '--'),
        'Khoa / Phòng Ban': sanitizeExcelCell(deptName),
        'Vai Trò Hệ Thống': sanitizeExcelCell(roleMeta.label),
        'Email Công Vụ': sanitizeExcelCell(u.email),
        'Số Điện Thoại': sanitizeExcelCell(u.so_dien_thoai || '--'),
        'Học Hàm & Học Vị': sanitizeExcelCell(academicDesc),
        'Loại Nhân Sự': sanitizeExcelCell(staffTypeLabel),
        'Loại Hợp Đồng': sanitizeExcelCell(contractDesc),
        'Ngạch Lương': sanitizeExcelCell(u.ngach_luong || '--'),
        'Hệ Số Lương': u.he_so_luong ?? 2.34,
        'Người Phụ Thuộc': u.so_nguoi_phu_thuoc ?? 0,
        'Phép Năm': sanitizeExcelCell(`${u.han_muc_phep_nam ?? 12} ngày`),
        'Sinh Trắc Học Face ID': u.da_dang_ky_face ? 'Đã đăng ký (512D)' : 'Chưa đăng ký',
        'Tình Trạng Công Tác': sanitizeExcelCell(empStatusDesc),
        'Trạng Thái Hoạt Động': u.kich_hoat !== false ? 'Đang hoạt động' : 'Đã khóa',
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 26 },
      { wch: 22 },
      { wch: 28 },
      { wch: 24 },
      { wch: 28 },
      { wch: 15 },
      { wch: 28 },
      { wch: 14 },
      { wch: 22 },
      { wch: 14 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 22 },
      { wch: 20 },
      { wch: 18 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Danh Sách Cán Bộ');
    XLSX.writeFile(wb, `Danh_Sach_Nhan_Su_NTU_${getTodayVietnamIso()}.xlsx`);
    toast.success('Đã xuất Danh sách nhân sự (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất Danh sách nhân sự:', err);
    toast.error('Lỗi khi đóng gói tệp Excel.');
  }
}
