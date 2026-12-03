import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import type { AuditLogItem } from '@/services/nhatKyKiemToan.api';

export function formatDateTimeVN(isoStr?: string): string {
  if (!isoStr) return '--';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateAndTimeParts(isoStr?: string): { date: string; time: string } {
  if (!isoStr) return { date: '--', time: '--' };
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return { date: isoStr, time: '--' };
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
  };
}

const ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Đăng nhập',
  LOGOUT: 'Đăng xuất',
  CHANGE_PASSWORD: 'Đổi mật khẩu',
  FORGOT_PASSWORD_OTP_SENT: 'Gửi OTP khôi phục',
  PASSWORD_RESET_SUCCESS: 'Đặt lại mật khẩu',
  CREATE_USER: 'Tạo nhân sự',
  UPDATE_USER: 'Cập nhật nhân sự',
  SOFT_DELETE_USER: 'Khóa tài khoản',
  IMPORT_USERS_EXCEL: 'Nhập nhân sự từ Excel',
  UPDATE_AVATAR: 'Đổi ảnh đại diện',
  REGISTER_FACE_DESCRIPTOR: 'Đăng ký Face ID',
  FORCE_REGISTER_FACE_DESCRIPTOR: 'Ghi đè Face ID',
  BIOMETRIC_DATA_PURGED_RIGHT_TO_ERASURE: 'Xóa dữ liệu Face ID',
  REPLAY_ATTACK_DETECTED: 'Cảnh báo giả mạo',
  ADMIN_OVERRIDE_ATTENDANCE: 'Điều chỉnh công',
  ADMIN_MANUAL_CHECK_IN: 'Chấm công vào thủ công',
  ADMIN_MANUAL_CHECK_OUT: 'Chấm công ra thủ công',
  ATTENDANCE_QR_CHECK_IN: 'Vào ca bằng mã QR',
  ATTENDANCE_QR_CHECK_OUT: 'Tan ca bằng mã QR',
  ATTENDANCE_GPS_CHECK_IN: 'Vào ca trực tuyến GPS',
  ATTENDANCE_GPS_CHECK_OUT: 'Tan ca trực tuyến GPS',
  CREATE_LEAVE_REQUEST: 'Tạo đơn xin nghỉ / giải trình',
  APPROVE_LEAVE_FINAL: 'Duyệt đơn phép',
  CANCEL_LEAVE_AND_ROLLBACK: 'Hủy đơn & hoàn phép',
  ASSIGN_SUBSTITUTE_LECTURER: 'Phân công dạy thay',
  CREATE_DEPARTMENT: 'Tạo đơn vị',
  UPDATE_DEPARTMENT: 'Sửa đơn vị',
  DELETE_DEPARTMENT: 'Xóa đơn vị',
  CREATE_SCHEDULE: 'Tạo lịch dạy',
  UPDATE_SCHEDULE: 'Sửa lịch dạy',
  DELETE_SCHEDULE: 'Xóa lịch dạy',
  ADD_SCHEDULE_EXCEPTION: 'Cập nhật ngoại lệ lịch dạy',
  SCHEDULE_AUTO_CANCELLED_LATE: 'Tự hủy lịch trễ',
  CREATE_SHIFT: 'Tạo ca làm việc',
  UPDATE_SHIFT: 'Sửa ca làm việc',
  DELETE_SHIFT: 'Xóa ca làm việc',
  CREATE_SUBJECT: 'Tạo môn học',
  UPDATE_SUBJECT: 'Sửa môn học',
  DELETE_SUBJECT: 'Xóa môn học',
  CREATE_HOLIDAY: 'Tạo ngày nghỉ lễ',
  UPDATE_HOLIDAY: 'Sửa ngày nghỉ lễ',
  DELETE_HOLIDAY: 'Xóa ngày nghỉ lễ',
  GENERATE_PAYROLL: 'Khởi tạo bảng lương',
  LOCK_PAYROLL: 'Khóa sổ lương',
  UNLOCK_PAYROLL: 'Mở khóa sổ lương',
  MARK_PAYROLL_PAID: 'Xác nhận chi trả lương',
  CREATE_SYSTEM_CONFIG: 'Tạo cấu hình hệ thống',
  UPDATE_SYSTEM_CONFIG: 'Sửa cấu hình',
  UPLOAD_RAG_DOCUMENT: 'Tải lên tài liệu AI',
  DELETE_RAG_DOCUMENT: 'Xóa tài liệu AI',
  CRON_AUTO_ABSENT: 'Hệ thống tự đánh vắng',
  CRON_MISSING_CHECKOUT: 'Hệ thống đánh dấu thiếu check-out',
  CRON_HOLIDAY_SKIPPED: 'Bỏ qua ngày lễ',
  CRON_RETENTION_CLEANUP: 'Dọn dữ liệu hết hạn lưu trữ',
};

export function getActionLabel(action?: string): string {
  const act = String(action || '').trim();
  const upper = act.toUpperCase();
  if (ACTION_LABELS[upper]) return ACTION_LABELS[upper];
  if (upper.startsWith('APPROVE_LEAVE_LEVEL_')) return 'Duyệt đơn cấp 1';
  if (upper.startsWith('REJECT_LEAVE_LEVEL_')) return 'Từ chối đơn phép';
  if (upper.startsWith('ATTENDANCE_FACE_') || upper.startsWith('ATTENDANCE_QUEUE_')) {
    if (upper.endsWith('_CHECK_OUT')) return 'Tan ca Face ID';
    if (upper.endsWith('_CHECK_IN')) return 'Vào ca Face ID';
    return 'Điểm danh Face ID';
  }
  return act || 'Thao tác';
}

export function truncateHash(hash?: string | null, length: number = 10): string {
  if (!hash) return 'N/A';
  if (hash.length <= length * 2) return hash;
  return `${hash.slice(0, length)}...${hash.slice(-length)}`;
}

export const TARGET_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'nguoi_dung', label: 'Cán bộ / Người dùng' },
  { value: 'don_nghi_phep', label: 'Đơn nghỉ phép' },
  { value: 'nhat_ky_cham_cong', label: 'Nhật ký chấm công' },
  { value: 'phieu_luong', label: 'Bảng / Phiếu lương' },
  { value: 'lich_trinh', label: 'Lịch giảng dạy' },
  { value: 'ngoai_le_lich_trinh', label: 'Ngoại lệ lịch trình' },
  { value: 'phong_ban', label: 'Khoa / Phòng ban' },
  { value: 'cau_hinh_he_thong', label: 'Cấu hình hệ thống' },
  { value: 'ngay_nghi_le', label: 'Ngày nghỉ lễ' },
  { value: 'ca_lam_viec', label: 'Ca làm việc' },
  { value: 'mon_hoc', label: 'Môn học' },
  { value: 'tai_lieu_rag', label: 'Tài liệu AI RAG' },
];

export const TARGET_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  TARGET_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

export function getAuditActorInfo(log: any): {
  name: string;
  role: string;
  staffCode: string;
  isSystem: boolean;
  actorObj: any;
} {
  const actorObj =
    (log?.nguoi_thuc_hien && typeof log.nguoi_thuc_hien === 'object' ? log.nguoi_thuc_hien : null) ||
    (log?.nguoi_thuc_hien_id && typeof log.nguoi_thuc_hien_id === 'object' ? log.nguoi_thuc_hien_id : null);
  const actorType = String(log?.loai_chu_the || 'user').toLowerCase();
  const isSystem = actorType === 'system' || (!actorObj && !log?.nguoi_thuc_hien_id);

  if (actorObj) {
    return {
      name: actorObj.ho_ten || actorObj.email || 'Quản trị viên Hệ thống',
      role: actorObj.vai_tro_chinh || actorType,
      staffCode: actorObj.ma_can_bo || '--',
      isSystem: false,
      actorObj,
    };
  }
  return {
    name: isSystem ? 'HỆ THỐNG' : 'Tài khoản đã xóa',
    role: actorType || 'system',
    staffCode: '--',
    isSystem,
    actorObj: null,
  };
}

export function getActionColor(action?: string): { bg: string; text: string; border: string } {
  const act = (action || '').toUpperCase();
  if (act.includes('CREATE') || act.includes('INSERT') || act.includes('ENROLL')) {
    return {
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      text: 'text-emerald-700 dark:text-emerald-300',
      border: 'border-emerald-200 dark:border-emerald-800',
    };
  }
  if (act.includes('UPDATE') || act.includes('OVERRIDE') || act.includes('EDIT') || act.includes('MANUAL')) {
    return {
      bg: 'bg-amber-50 dark:bg-amber-950/40',
      text: 'text-amber-700 dark:text-amber-300',
      border: 'border-amber-200 dark:border-amber-800',
    };
  }
  if (act.includes('DELETE') || act.includes('REMOVE') || act.includes('DROP')) {
    return {
      bg: 'bg-rose-50 dark:bg-rose-950/40',
      text: 'text-rose-700 dark:text-rose-300',
      border: 'border-rose-200 dark:border-rose-800',
    };
  }
  if (act.includes('LOGIN') || act.includes('AUTH') || act.includes('VERIFY')) {
    return {
      bg: 'bg-blue-50 dark:bg-blue-950/40',
      text: 'text-blue-700 dark:text-blue-300',
      border: 'border-blue-200 dark:border-blue-800',
    };
  }
  return {
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200 dark:border-indigo-800',
  };
}

const sanitizeExcelCell = (value: unknown): string => {
  const str = String(value ?? '');
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
};

export function exportAuditLogsExcel(logs: AuditLogItem[]) {
  if (logs.length === 0) {
    toast.error('Không có dữ liệu nhật ký kiểm toán để xuất file Excel.');
    return;
  }

  try {
    const dataRows = logs.map((l, idx) => {
      const actorInfo = getAuditActorInfo(l);
      const detailsStr = l.chi_tiet ? JSON.stringify(l.chi_tiet) : '';
      const isOk = String(l.ket_qua || '').toLowerCase() === 'success';

      return {
        'STT': idx + 1,
        'Thời Điểm': formatDateTimeVN(l.thoi_diem),
        'Hành Động': sanitizeExcelCell(l.hanh_dong),
        'Người Thực Hiện': sanitizeExcelCell(actorInfo.name),
        'Mã Cán Bộ': sanitizeExcelCell(actorInfo.staffCode),
        'Loại Chủ Thể': sanitizeExcelCell(l.loai_chu_the || 'user'),
        'Loại Đối Tượng': sanitizeExcelCell(TARGET_TYPE_LABELS[l.loai_doi_tuong] || l.loai_doi_tuong),
        'ID Đối Tượng': sanitizeExcelCell(l.doi_tuong_id),
        'Địa Chỉ IP': sanitizeExcelCell(l.dia_chi_ip || '--'),
        'Kết Quả': isOk ? 'Thành công' : 'Thất bại',
        'Mã Băm SHA-256 Hiện Tại': sanitizeExcelCell(l.ma_bam_hien_tai || '--'),
        'Mã Băm Trước Đó': sanitizeExcelCell(l.ma_bam_truoc || '--'),
        'Chi Tiết Thay Đổi': sanitizeExcelCell(detailsStr),
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 22 },
      { wch: 26 },
      { wch: 26 },
      { wch: 14 },
      { wch: 15 },
      { wch: 20 },
      { wch: 24 },
      { wch: 16 },
      { wch: 14 },
      { wch: 35 },
      { wch: 35 },
      { wch: 40 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Nhật Ký Kiểm Toán');

    const vnDateSlug = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const fileName = `Nhat_Ky_Kiem_Toan_AuditLogs_${vnDateSlug}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success('Đã xuất Nhật ký kiểm toán (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất file Excel:', err);
    toast.error('Không thể xuất file nhật ký kiểm toán.');
  }
}
