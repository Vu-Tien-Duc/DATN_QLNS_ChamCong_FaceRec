import { apiClient } from './ketNoiApi';

export interface WeeklyTrendItem {
  label: string;
  subLabel?: string;
  rate: number;
  lateRate?: number;
  total: number;
  onTime: number;
  late: number;
}

export interface AttendanceReportSummary {
  totalRecords: number;
  onTimeCount: number;
  lateCount: number;
  earlyLeaveCount: number;
  absentCount: number;
  excusedAbsenceCount: number;
  thieuCheckOutCount?: number;
  fraudCount?: number;
  approvedLeaveDays: number;
  weeklyTrend: WeeklyTrendItem[];
}

export interface MonthlyUserReportItem {
  nguoi_dung_id: string;
  ma_can_bo?: string;
  ho_ten: string;
  email: string;
  don_vi_id?: string | null;
  ten_phong_ban?: string;
  vai_tro_chinh?: string;
  anh_dai_dien?: string | null;
  tong_so_ca: number;
  so_lan_dung_gio: number;
  so_lan_di_muon: number;
  so_lan_ve_som: number;
  so_lan_vang_mat: number;
  so_lan_co_phep: number;
  so_lan_thieu_check_out?: number;
  so_lan_gian_lan?: number;
  ty_le_chuyen_can: number;
}

export interface MonthlyReportResponse {
  month: number;
  year: number;
  totalUsers: number;
  report: MonthlyUserReportItem[];
  weeklyTrend: WeeklyTrendItem[];
  pagination?: {
    total?: number;
    totalUsers?: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ExportOverviewData {
  ky_bao_cao: string;
  don_vi: string;
  tong_so_nhan_su: number;
  tong_so_ca: number;
  so_lan_dung_gio: number;
  so_lan_di_muon: number;
  so_lan_ve_som: number;
  so_lan_vang_mat: number;
  so_lan_co_phep: number;
  so_lan_thieu_check_out?: number;
  so_lan_gian_lan?: number;
  ty_le_chuyen_can: number;
  so_ngay_nghi_phep_da_duyet: number;
  thoi_diem_xuat: string;
}

export interface ExportStaffAttendanceRow {
  stt: number;
  ma_can_bo: string;
  nguoi_dung_id?: string;
  ho_ten: string;
  email: string;
  ten_phong_ban: string;
  vai_tro_chinh: string;
  anh_dai_dien?: string | null;
  tong_so_ca: number;
  so_lan_dung_gio: number;
  so_lan_di_muon: number;
  so_lan_ve_som: number;
  so_lan_vang_mat: number;
  so_lan_co_phep: number;
  so_lan_thieu_check_out: number;
  so_lan_gian_lan: number;
  ty_le_chuyen_can: number;
}

export interface ExportAttendanceLogRow {
  stt: number;
  ma_can_bo: string;
  ho_ten: string;
  ten_phong_ban: string;
  ngay: string;
  thu: string;
  ten_ca: string;
  khung_gio_chuan: string;
  thoi_gian_vao: string;
  thoi_gian_ra: string;
  trang_thai: string;
  ma_trang_thai: string;
  co_gian_lan: string;
  so_phut_lech: string;
  phuong_thuc: string;
  toa_do_gps: string;
  ghi_chu: string;
}

export interface ExportLeaveRequestRow {
  stt: number;
  ma_don: string;
  ho_ten: string;
  ten_phong_ban: string;
  loai_don: string;
  ngay_bat_dau: string;
  ngay_ket_thuc: string;
  so_ngay: number;
  ly_do: string;
  trang_thai: string;
  ma_trang_thai: string;
  nguoi_duyet: string;
  ghi_chu_duyet: string;
}

export interface ExportDailyAttendanceRow {
  stt: number;
  ngay: string;
  thu: string;
  tong_so_ca: number;
  so_lan_dung_gio: number;
  so_lan_di_muon: number;
  so_lan_ve_som: number;
  so_lan_vang_mat: number;
  so_lan_co_phep: number;
  so_lan_thieu_check_out: number;
  so_lan_gian_lan: number;
  ty_le_chuyen_can: number;
}

export interface ExportReportDataResponse {
  tong_quan: ExportOverviewData;
  nhat_ky_cham_cong: ExportAttendanceLogRow[];
  don_nghi_phep: ExportLeaveRequestRow[];
  thong_ke_nhan_su: ExportStaffAttendanceRow[];
  thong_ke_theo_ngay: ExportDailyAttendanceRow[];
}

export const reportApi = {
  /**
   * 1. Thống kê tổng hợp chấm công theo khoảng thời gian và khoa
   */
  async getAttendanceReport(params?: {
    nguoi_dung_id?: string;
    don_vi_id?: string;
    tu_ngay?: string;
    den_ngay?: string;
  }): Promise<AttendanceReportSummary> {
    const res = await apiClient.get<any>('/bao-cao/cham-cong', { params });
    return res.data?.data || res.data;
  },

  /**
   * 2. Báo cáo tổng hợp theo tháng dành cho cấp quản lý
   */
  async getMonthlyReport(params?: {
    thang?: number;
    nam?: number;
    don_vi_id?: string;
    trang?: number;
    gioi_han?: number;
  }): Promise<MonthlyReportResponse> {
    const res = await apiClient.get<any>('/bao-cao/hang-thang', { params });
    return res.data?.data || res.data;
  },

  /**
   * 3. Trích xuất toàn bộ dữ liệu 5 Sheets phục vụ xuất Excel
   */
  async getExportReportData(params?: {
    thang?: number;
    nam?: number;
    tu_ngay?: string;
    den_ngay?: string;
    don_vi_id?: string;
    nguoi_dung_id?: string;
  }): Promise<ExportReportDataResponse> {
    const res = await apiClient.get<any>('/bao-cao/du-lieu-xuat', { params });
    return res.data?.data || res.data;
  },
};
