import {
  Cpu,
  MapPin,
  DollarSign,
  Receipt,
  GraduationCap,
  Briefcase,
  Clock,
  Server,
  Layers,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import type { SystemConfigItem } from '@/services/cauHinhHeThong.api';

export interface GroupMeta {
  label: string;
  icon: any;
  color: string;
  bgColor: string;
  borderColor: string;
}

export const GROUP_METAS: Record<string, GroupMeta> = {
  ALL: {
    label: 'Tất Cả Tham Số',
    icon: Layers,
    color: 'text-indigo-600',
    bgColor: 'bg-indigo-50 dark:bg-indigo-950/40',
    borderColor: 'border-indigo-200 dark:border-indigo-800',
  },
  AI: {
    label: 'Trí Tuệ Nhân Tạo (AI)',
    icon: Cpu,
    color: 'text-purple-600',
    bgColor: 'bg-purple-50 dark:bg-purple-950/40',
    borderColor: 'border-purple-200 dark:border-purple-800',
  },
  GPS: {
    label: 'Định Vị & Geofence',
    icon: MapPin,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-50 dark:bg-emerald-950/40',
    borderColor: 'border-emerald-200 dark:border-emerald-800',
  },
  TIEN_LUONG: {
    label: 'Tài Chính & Lương',
    icon: DollarSign,
    color: 'text-amber-600',
    bgColor: 'bg-amber-50 dark:bg-amber-950/40',
    borderColor: 'border-amber-200 dark:border-amber-800',
  },
  THUE: {
    label: 'Thuế TNCN',
    icon: Receipt,
    color: 'text-rose-600',
    bgColor: 'bg-rose-50 dark:bg-rose-950/40',
    borderColor: 'border-rose-200 dark:border-rose-800',
  },
  DAO_TAO: {
    label: 'Đào Tạo & Học Kỳ',
    icon: GraduationCap,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50 dark:bg-blue-950/40',
    borderColor: 'border-blue-200 dark:border-blue-800',
  },
  CHUC_VU: {
    label: 'Chức Vụ & Phụ Cấp',
    icon: Briefcase,
    color: 'text-teal-600',
    bgColor: 'bg-teal-50 dark:bg-teal-950/40',
    borderColor: 'border-teal-200 dark:border-teal-800',
  },
  CHAM_CONG: {
    label: 'Quy Chế Điểm Danh',
    icon: Clock,
    color: 'text-orange-600',
    bgColor: 'bg-orange-50 dark:bg-orange-950/40',
    borderColor: 'border-orange-200 dark:border-orange-800',
  },
  HE_THONG: {
    label: 'Hạ Tầng & Vận Hành',
    icon: Server,
    color: 'text-slate-600',
    bgColor: 'bg-slate-100 dark:bg-slate-800',
    borderColor: 'border-slate-200 dark:border-slate-700',
  },
  SYSTEM: {
    label: 'Hệ Thống Chung',
    icon: Server,
    color: 'text-slate-600',
    bgColor: 'bg-slate-100 dark:bg-slate-800',
    borderColor: 'border-slate-200 dark:border-slate-700',
  },
};

export const HIDDEN_dedicated_AI_KEYS = new Set([
  'AI_DEFAULT_PROVIDER',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_MODEL',
]);

export const CONFIG_TITLE_MAP: Record<string, string> = {
  HOC_KY: 'Cấu Hình Học Kỳ Hiện Hành',
  DINH_MUC_GIO_CHUAN: 'Định Mức Giờ Chuẩn Giảng Dạy',
  HE_SO_QUY_DOI_GIO: 'Hệ Số Quy Đổi Giờ Chuẩn',
  GEOFENCE_TRUONG: 'Tọa Độ Geofence Khuôn Viên Trường',
  CAMPUS_GPS_RADIUS_METERS: 'Bán Kính GPS Khuôn Viên (Mét)',
  DANH_SACH_PHONG_HOC: 'Tọa Độ Phòng Học / Cơ Sở Phụ (Bổ Sung GPS)',
  LUONG_CO_SO: 'Mức Lương Cơ Sở Nhà Nước',
  TY_LE_BAO_HIEM: 'Tỷ Lệ Trích Đóng Bảo Hiểm (NLĐ)',
  DON_GIA_GIO: 'Đơn Giá Tiết Dạy Vượt Giờ',
  DON_GIA_GIO_VUOT: 'Đơn Giá Tiết Dạy Vượt Định Mức',
  TY_LE_UU_DAI: 'Tỷ Lệ Phụ Cấp Ưu Đãi Nghề',
  GIAM_TRU: 'Mức Giảm Trừ Gia Cảnh Thuế TNCN',
  BIEU_THUE_5_BAC: 'Biểu Thuế Lũy Tiến Từng Phần (5 Bậc)',
  CHUC_VU: 'Hệ Số Phụ Cấp Chức Vụ & Giảm Định Mức',
  NGUONG_AI: 'Tham Số Mô Hình Nhận Diện Khuôn Mặt',
  FACE_SIMILARITY_THRESHOLD: 'Ngưỡng Tương Đồng Khuôn Mặt (Cosine)',
  MARGIN_TOP1_TOP2: 'Biên Độ Chênh Lệch Top-1 / Top-2',
  COOLDOWN_QUET_GIAY: 'Thời Gian Chờ Giữa 2 Lượt Quét',
  DEFAULT_LATE_THRESHOLD_MINUTES: 'Ngưỡng Đi Muộn Mặc Định',
  QUY_TAC_DIEM_DANH: 'Quy Tắc Cửa Sổ Check-in & Tính Công',
  RETENTION_ANH_NAM: 'Thời Hạn Lưu Trữ Ảnh Minh Chứng',
  RETENTION_METADATA_NAM: 'Thời Hạn Lưu Trữ Nhật Ký Hệ Thống',
  CRON_LAST_RUN: 'Trạng Thái Tiến Trình Tự Động (Cron)',
  SYSTEM_MAINTENANCE_MODE: 'Chế Độ Bảo Trì Hệ Thống',
};

export const SUBFIELD_LABEL_MAP: Record<string, string> = {
  nam_hoc: 'Năm học',
  hoc_ky: 'Học kỳ',
  ngay_bat_dau: 'Ngày bắt đầu',
  so_tuan: 'Số tuần học',
  ten_co_so: 'Tên cơ sở',
  name: 'Tên cơ sở',
  lat: 'Vĩ độ (Lat)',
  lng: 'Kinh độ (Lng)',
  ban_kinh_met: 'Bán kính (mét)',
  radiusMeters: 'Bán kính (mét)',
  ban_than: 'Giảm trừ bản thân (VNĐ)',
  phu_thuoc: 'Người phụ thuộc (VNĐ)',
  bhxh: 'BHXH (tỷ lệ)',
  bhyt: 'BHYT (tỷ lệ)',
  bhtn: 'BHTN (tỷ lệ)',
  giang_vien: 'Giảng viên (tỷ lệ)',
  hanh_chinh: 'Hành chính (tỷ lệ)',
  mo_hinh: 'Mô hình AI',
  so_chieu: 'Số chiều Vector',
  cosine_min: 'Ngưỡng Cosine tối thiểu',
  liveness_min: 'Ngưỡng Liveness tối thiểu',
  cua_so_checkin_truoc_phut: 'Check-in sớm trước ca (phút)',
  ty_le_du_gio: 'Tỷ lệ tính đủ công',
  ty_le_nua_gio: 'Tỷ lệ tính nửa công',
  lam_tron_tiet: 'Quy tắc làm tròn tiết',
  nguong_gop_khoi_phut: 'Ngưỡng gộp ca liên tiếp (phút)',
  thoi_gian_chay: 'Thời điểm chạy gần nhất',
  trang_thai: 'Trạng thái',
};

export function formatCurrencyVN(val?: number): string {
  if (val === undefined || val === null || isNaN(val)) return '--';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}

export function formatDateTimeVN(isoStr?: string): string {
  if (!isoStr) return '--';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const sanitizeExcelCell = (value: unknown): string => {
  const str = String(value ?? '');
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
};

export const getVietnamDateSlug = (): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

export function exportSystemConfigExcel(
  configs: SystemConfigItem[],
  draftValues: Record<string, any>
) {
  const exportableConfigs = configs.filter(
    (c) => !HIDDEN_dedicated_AI_KEYS.has(String(c.khoa_cau_hinh || '').toUpperCase())
  );
  if (exportableConfigs.length === 0) {
    toast.error('Không có dữ liệu cấu hình để xuất file Excel.');
    return;
  }

  try {
    const dataRows = exportableConfigs.map((c, idx) => {
      const val = draftValues[c.khoa_cau_hinh] !== undefined ? draftValues[c.khoa_cau_hinh] : c.gia_tri;
      const groupMeta = (c.nhom ? GROUP_METAS[c.nhom] : undefined) || GROUP_METAS.SYSTEM;
      const valString = typeof val === 'object' ? JSON.stringify(val) : String(val ?? '');

      return {
        'STT': idx + 1,
        'Mã Cấu Hình': sanitizeExcelCell(c.khoa_cau_hinh),
        'Nhóm Tham Số': sanitizeExcelCell(groupMeta.label),
        'Mô Tả / Ý Nghĩa': sanitizeExcelCell(c.mo_ta || '--'),
        'Giá Trị Thiết Lập': sanitizeExcelCell(valString),
        'Kiểu Dữ Liệu': typeof val === 'object' ? (Array.isArray(val) ? 'Mảng (Array)' : 'Đối tượng (Object)') : typeof val,
        'Người Cập Nhật': sanitizeExcelCell((c as any).nguoi_cap_nhat?.ho_ten || 'Quản trị hệ thống'),
        'Thời Điểm Cập Nhật': c.cap_nhat_luc ? formatDateTimeVN(c.cap_nhat_luc) : '--',
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 24 },
      { wch: 35 },
      { wch: 45 },
      { wch: 18 },
      { wch: 24 },
      { wch: 22 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Tham Số Cấu Hình');

    const fileName = `Cau_Hinh_He_Thong_NTU_${getVietnamDateSlug()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    toast.success('Đã xuất Báo cáo Cấu hình (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất file Excel:', err);
    toast.error('Không thể xuất file báo cáo cấu hình.');
  }
}
