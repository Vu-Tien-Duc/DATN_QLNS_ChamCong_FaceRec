import { apiClient } from './ketNoiApi';
import type { ScheduleItem } from '@/types/index';
import { setRuntimeMaxGpsAccuracyMeters } from '@/utils/attendanceGps';

export interface FaceDetectPoseResponse {
  face_detected: boolean;
  faceCount?: number;
  bbox?: number[] | null;
  landmarks?: number[][] | null;
  pose?: {
    pose?: string;
    pose_en?: string;
    pose_vi?: string;
    yaw_deg?: number;
    pitch_deg?: number;
    roll_deg?: number;
  } | null;
  liveness?: {
    is_live?: boolean;
    liveness_score?: number;
    score?: number;
    reasons?: string[];
  } | null;
  quality?: Record<string, unknown> | null;
  message?: string;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
}

export interface AttendancePunchRecordSummary {
  id?: string;
  ngay_cong?: string;
  thoi_gian_vao?: string;
  thoi_gian_ra?: string;
  trang_thai?: 'on_time' | 'late' | 'early_leave' | 'thieu_check_out' | 'absent' | 'excused_absence' | string;
  di_muon_phut?: number;
  ve_som_phut?: number;
}

export interface AttendancePunchResult {
  success: boolean;
  action?: 'check_in' | 'check_out' | string;
  hanh_dong?: string;
  da_vao_hang_doi?: boolean;
  ma_cong_viec?: string;
  khop_khuon_mat?: boolean;
  nguoi_dung_id?: string;
  message: string;
  user: {
    id?: string;
    ho_ten?: string;
    ma_can_bo?: string;
    vai_tro_chinh?: string;
    anh_dai_dien?: string | null;
    email?: string;
    don_vi_chinh?: {
      id?: string;
      ten_phong_ban?: string;
    } | null;
  };
  diem_tin_cay?: number;
  diem_nguoi_that?: number;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
  ket_qua?: unknown;
  record?: AttendancePunchRecordSummary;
  attendanceLog?: AttendancePunchRecordSummary;
  log?: AttendancePunchRecordSummary;
  attendance?: AttendancePunchRecordSummary;
  nhat_ky_cham_cong?: AttendancePunchRecordSummary;
}

export interface AttendancePunchLogItem {
  id?: string;
  thoi_gian_quet?: string;
  loai_quet?: 'check_in' | 'check_out' | 'unknown' | string;
  phuong_thuc?: string;
  do_tin_cay_ai?: number;
  diem_mat_that?: number;
  goc_mat_nhan_dien?: string;
  hop_le?: boolean;
  ly_do_khong_hop_le?: string;
  ma_thiet_bi?: string;
  vi_do?: number;
  kinh_do?: number;
  do_chinh_xac_gps?: number;
  vi_tri_gia_lap?: boolean;
  khoang_cach_met?: number;
  anh_minh_chung?: string;
}

export interface AttendanceHistoryItem {
  id: string;
  nguoi_dung_id?: string;
  ca_id?: string;
  lich_trinh_id?: string;
  /** Danh sách lịch trình thuộc cùng khối ca liên tục (chỉ có với bản ghi giảng dạy đã gom khối) */
  ds_lich_trinh_id?: string[] | null;
  ngay_cong?: string;
  thoi_gian_vao?: string;
  thoi_gian_ra?: string;
  thoi_luong_lam_viec_phut?: number;
  di_muon_phut?: number;
  ve_som_phut?: number;
  so_tiet_thuc_day?: number;
  trang_thai?: 'on_time' | 'late' | 'early_leave' | 'thieu_check_out' | 'absent' | 'excused_absence' | string;
  phuong_thuc?: string;
  don_tu_id?: string;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
  ghi_de_thu_cong?: boolean;
  anh_minh_chung?: string;
  da_chot?: boolean;
  nguoi_ghi_de_id?: string | null;
  ly_do_ghi_de?: string | null;
  tao_luc?: string;
  cap_nhat_luc?: string;
  don_nghi_phep?: {
    id?: string;
    loai_don?: string;
    ngay_bat_dau?: string;
    ngay_ket_thuc?: string;
    trang_thai?: string;
    ly_do?: string;
  } | null;
  nguoi_dung?: {
    id?: string;
    ho_ten?: string;
    email?: string;
    anh_dai_dien?: string | null;
    ma_can_bo?: string;
    vai_tro_chinh?: string;
    don_vi_chinh_id?: string | null;
    don_vi_chinh?: {
      id?: string;
      ten_phong_ban?: string;
      loai_don_vi?: string;
    } | null;
  } | null;
  ca?: {
    id?: string;
    ten_ca?: string;
    gio_bat_dau?: string;
    gio_ket_thuc?: string;
    nguong_di_muon_phut?: number;
  } | null;
  lich_trinh?: {
    id?: string;
    phong_hoc?: string;
    thu_trong_tuan?: number;
    tiet_bat_dau?: number;
    so_tiet?: number;
    mon_hoc?: {
      id?: string;
      ten_mon?: string;
      ma_mon?: string;
    } | null;
  } | null;
  nguoi_ghi_de?: {
    id?: string;
    ho_ten?: string;
    ma_can_bo?: string;
  } | null;
  don_tu?: {
    id?: string;
    loai_don?: string;
    ngay_bat_dau?: string;
    ngay_ket_thuc?: string;
    trang_thai?: string;
  } | null;
  luot_quet?: AttendancePunchLogItem[];
}

export interface AttendanceHistoryParams {
  nguoi_dung_id?: string;
  tu_ngay?: string;
  den_ngay?: string;
  trang_thai?: string;
  phuong_thuc?: string;
  co_gian_lan?: boolean;
  don_vi_id?: string;
  trang?: number;
  gioi_han?: number;
}

export interface AttendancePaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AttendanceHistoryResult {
  records: AttendanceHistoryItem[];
  pagination: AttendancePaginationMeta;
}

export interface CampusConfigResponse {
  name?: string;
  ten_co_so?: string;
  lat?: number;
  vi_do?: number;
  lng?: number;
  kinh_do?: number;
  toa_do?: { vi_do?: number; kinh_do?: number };
  radiusMeters?: number;
  ban_kinh_met?: number;
  la_du_phong?: boolean;
  data?: CampusConfigResponse;
}

export interface AbsentCronResult {
  processedCount?: number;
  message?: string;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
  data?: AbsentCronResult;
  [key: string]: unknown;
}

export interface VectorIndexStatsResponse {
  totalVectors?: number;
  total_vectors?: number;
  totalUsers?: number;
  inMemory?: boolean;
  lastSyncedAt?: string | null;
  stats?: VectorIndexStatsResponse;
  data?: VectorIndexStatsResponse;
  [key: string]: unknown;
}

export interface VectorIndexSyncResponse {
  success?: boolean;
  syncedCount?: number;
  message?: string;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
  stats?: VectorIndexStatsResponse;
}

export interface AttendanceManualActionPayload {
  nguoi_dung_id?: string;
  ca_id?: string;
  lich_trinh_id?: string;
  cham_cong_id?: string;
  phuong_thuc?: string;
  thiet_bi_id?: string;
  vi_do?: number;
  kinh_do?: number;
  do_chinh_xac?: number;
  toa_do?: { vi_do: number; kinh_do: number; do_chinh_xac?: number };
}

export interface AttendanceActionResponse {
  success?: boolean;
  action?: 'check_in' | 'check_out' | string;
  message?: string;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
  attendanceLog?: AttendancePunchRecordSummary;
  nhat_ky_cham_cong?: AttendancePunchRecordSummary;
  attendance?: AttendancePunchRecordSummary;
  log?: AttendancePunchRecordSummary;
  record?: AttendancePunchRecordSummary;
}

export interface DynamicQrResponse {
  qrToken?: string;
  ma_qr?: string;
  expiresIn?: number;
  qrPayload?: { room?: string };
}

export interface LivenessChallengeResponse {
  challenge: string;
  challengeToken: string;
  expiresInSeconds: number;
}

export interface LivenessVerifyResponse {
  passed: boolean;
  baselinePassed: boolean;
  baselinePose: string;
  detectedPose: string;
  expectedChallenge: string;
  livenessTicket?: string;
}

export interface QueueStatsResponse {
  waiting?: number;
  active?: number;
  completed?: number;
  failed?: number;
  isRedisConnected?: boolean;
  [key: string]: unknown;
}

export interface KhoiHomNayResponse {
  co_the_check_in: boolean;
  trang_thai: string;
  thong_bao?: string;
  khoi?: {
    ds_lich_trinh_id: string[];
    gio_bat_dau: string;
    gio_ket_thuc: string;
    co_so?: string;
  } | null;
  lich_trinh_chon?: ScheduleItem | null;
  ca?: { id: string; ten_ca: string; gio_bat_dau: string; gio_ket_thuc: string } | null;
  lich_trinh_sap_toi?: ScheduleItem | null;
  ds_lich_bi_huy?: ScheduleItem[];
}

interface RawApiEnvelope<T> {
  success?: boolean;
  message?: string;
  co_gian_lan?: boolean;
  ly_do_gian_lan?: string | null;
  data?: T;
}

function unwrapEnvelope<T>(raw: RawApiEnvelope<T> | T): T {
  if (raw && typeof raw === 'object' && 'data' in raw && (raw as RawApiEnvelope<T>).data !== undefined) {
    return (raw as RawApiEnvelope<T>).data as T;
  }
  return raw as T;
}

function mergeEnvelopeStatus<T extends object>(raw: RawApiEnvelope<T> | T): T {
  const payload = unwrapEnvelope(raw);
  if (raw && typeof raw === 'object' && payload && typeof payload === 'object') {
    const env = raw as RawApiEnvelope<T>;
    const mutable = payload as Record<string, unknown>;
    if (env.success !== undefined && mutable.success === undefined) {
      mutable.success = env.success;
    }
    if (env.message && !mutable.message) {
      mutable.message = env.message;
    }
  }
  return payload;
}

function appendCommonPunchFields(
  formData: FormData,
  options?: {
    location?: { lat: number; lng: number; accuracy?: number } | null;
    deviceId?: string;
    livenessTicket?: string;
  }
) {
  if (options?.location) {
    formData.append('vi_do', String(options.location.lat));
    formData.append('kinh_do', String(options.location.lng));
    if (Number.isFinite(options.location.accuracy)) {
      formData.append('do_chinh_xac', String(options.location.accuracy));
    }
  }
  if (options?.deviceId) {
    formData.append('thiet_bi_id', options.deviceId);
  }
  if (options?.livenessTicket) {
    formData.append('livenessTicket', options.livenessTicket);
  }
}

function parseHistoryResult(
  raw: RawApiEnvelope<{ records?: AttendanceHistoryItem[]; pagination?: AttendancePaginationMeta } | AttendanceHistoryItem[]>,
  page = 1,
  limit = 20
): AttendanceHistoryResult {
  const data = unwrapEnvelope(raw);
  const records = Array.isArray(data)
    ? data
    : Array.isArray(data?.records)
      ? data.records
      : [];
  const pagination =
    !Array.isArray(data) && data?.pagination
      ? data.pagination
      : {
          total: records.length,
          page,
          limit,
          totalPages: Math.ceil(records.length / limit) || 1,
        };
  return { records, pagination };
}

export const attendanceApi = {
  /**
   * Thực hiện nhận diện khuôn mặt điểm danh (Chế độ tự động hoặc Check-in)
   */
  async checkInWithFace(
    imageBlob: Blob,
    options?: {
      actionType?: 'check_in' | 'check_out';
      verifyOnly?: boolean;
      useQueue?: boolean;
      location?: { lat: number; lng: number; accuracy?: number } | null;
      deviceId?: string;
      livenessTicket?: string;
    }
  ): Promise<AttendancePunchResult> {
    const formData = new FormData();
    formData.append('image', imageBlob, 'attendance.jpg');
    formData.append('loai_thao_tac', options?.actionType || 'check_in');
    appendCommonPunchFields(formData, options);
    if (options?.verifyOnly) {
      formData.append('xac_thuc_chi_xem', 'true');
    }

    const queryParams = new URLSearchParams();
    if (options?.useQueue) queryParams.append('bat_dong_bo', 'true');

    const url = `/cham-cong/khuon-mat${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    const res = await apiClient.post<RawApiEnvelope<AttendancePunchResult>>(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return mergeEnvelopeStatus(res.data);
  },

  /**
   * Thực hiện Check-out tan ca bằng khuôn mặt
   */
  async checkOutWithFace(
    imageBlob: Blob,
    options?: {
      actionType?: 'check_in' | 'check_out';
      location?: { lat: number; lng: number; accuracy?: number } | null;
      deviceId?: string;
      livenessTicket?: string;
    }
  ): Promise<AttendancePunchResult> {
    const formData = new FormData();
    formData.append('image', imageBlob, 'attendance.jpg');
    formData.append('loai_thao_tac', options?.actionType || 'check_out');
    appendCommonPunchFields(formData, options);

    const res = await apiClient.post<RawApiEnvelope<AttendancePunchResult>>('/cham-cong/khuon-mat', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return mergeEnvelopeStatus(res.data);
  },

  /**
   * Lấy lịch sử chấm công chi tiết theo phân quyền và bộ lọc (from, to, status, method, isFraud, pagination)
   */
  async getAttendanceHistory(params?: AttendanceHistoryParams): Promise<AttendanceHistoryResult> {
    const res = await apiClient.get<
      RawApiEnvelope<{ records?: AttendanceHistoryItem[]; pagination?: AttendancePaginationMeta } | AttendanceHistoryItem[]>
    >('/cham-cong/lich-su', { params });
    return parseHistoryResult(res.data, params?.trang, params?.gioi_han);
  },

  /**
   * Tra cứu lịch sử chấm công của chính người dùng hiện tại (bảo đảm 100% chỉ tải dữ liệu của bản thân)
   */
  async getMyAttendanceHistory(params?: {
    tu_ngay?: string;
    den_ngay?: string;
    trang_thai?: string;
    phuong_thuc?: string;
    trang?: number;
    gioi_han?: number;
  }): Promise<AttendanceHistoryResult> {
    const res = await apiClient.get<
      RawApiEnvelope<{ records?: AttendanceHistoryItem[]; pagination?: AttendancePaginationMeta } | AttendanceHistoryItem[]>
    >('/cham-cong/lich-su-cua-toi', { params });
    return parseHistoryResult(res.data, params?.trang, params?.gioi_han);
  },

  /**
   * Điểm danh Check-in qua Web/Thủ công (hỗ trợ kèm tọa độ GPS)
   */
  async manualCheckIn(payload?: AttendanceManualActionPayload): Promise<AttendanceActionResponse> {
    const res = await apiClient.post<RawApiEnvelope<AttendanceActionResponse>>(
      '/cham-cong/vao-ca',
      payload || { phuong_thuc: 'thu_cong_admin' }
    );
    return mergeEnvelopeStatus(res.data);
  },

  /**
   * Điểm danh Check-out qua Web/Thủ công (hỗ trợ kèm tọa độ GPS)
   */
  async manualCheckOut(payload?: AttendanceManualActionPayload): Promise<AttendanceActionResponse> {
    const res = await apiClient.post<RawApiEnvelope<AttendanceActionResponse>>(
      '/cham-cong/tan-ca',
      payload || { phuong_thuc: 'thu_cong_admin' }
    );
    return mergeEnvelopeStatus(res.data);
  },

  /**
   * Điểm danh bằng cách quét mã QR TOTP động
   */
  async scanQRCode(payload: {
    ma_qr: string;
    toa_do?: { vi_do: number; kinh_do: number; do_chinh_xac?: number };
    thiet_bi_id?: string;
  }): Promise<AttendanceActionResponse> {
    const res = await apiClient.post<RawApiEnvelope<AttendanceActionResponse>>('/cham-cong/qr/quet-ma', payload);
    return mergeEnvelopeStatus(res.data);
  },

  /**
   * Sinh mã QR động TOTP (hiệu lực 20s)
   */
  async generateQRCode(params?: { phong_hoc?: string; ca_id?: string; lich_trinh_id?: string }): Promise<DynamicQrResponse> {
    const res = await apiClient.get<RawApiEnvelope<DynamicQrResponse>>('/cham-cong/qr/tao-ma', { params });
    return unwrapEnvelope(res.data);
  },

  /**
   * Lấy thử thách Liveness ngẫu nhiên (LOOK_UP / LOOK_DOWN / TURN_LEFT / TURN_RIGHT) kèm chữ ký HMAC hạn 120s
   */
  async getLivenessChallenge(): Promise<LivenessChallengeResponse> {
    const res = await apiClient.get<RawApiEnvelope<LivenessChallengeResponse>>('/cham-cong/thu-thach-mat-that');
    return unwrapEnvelope(res.data);
  },

  /**
   * Gửi ảnh nhìn thẳng và ảnh thử thách để máy chủ xác thực thứ tự tư thế
   */
  async verifyLivenessChallenge(
    baselineImageBlob: Blob,
    challengeImageBlob: Blob,
    challengeToken: string
  ): Promise<LivenessVerifyResponse> {
    const formData = new FormData();
    formData.append('baseline_image', baselineImageBlob, 'liveness-baseline.jpg');
    formData.append('image', challengeImageBlob, 'liveness-challenge.jpg');
    formData.append('challengeToken', challengeToken);
    const res = await apiClient.post<RawApiEnvelope<LivenessVerifyResponse>>('/cham-cong/xac-thuc-mat-that', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return unwrapEnvelope(res.data);
  },

  /**
   * Lấy cấu hình Geofence GPS khuôn viên trường (Campus Config)
   */
  async getCampusConfig(): Promise<CampusConfigResponse> {
    const res = await apiClient.get<RawApiEnvelope<CampusConfigResponse>>('/cham-cong/cau-hinh-khuon-vien');
    const campusData = unwrapEnvelope(res.data);
    if (campusData && typeof (campusData as { sai_so_gps_toi_da_met?: number }).sai_so_gps_toi_da_met === 'number') {
      setRuntimeMaxGpsAccuracyMeters((campusData as { sai_so_gps_toi_da_met?: number }).sai_so_gps_toi_da_met);
    }
    return unwrapEnvelope(res.data);
  },

  /**
   * Quản trị viên / Trưởng khoa hiệu chỉnh bản ghi chấm công (kèm ghi AuditLog)
   */
  async updateAttendance(
    id: string,
    payload: {
      trang_thai?: string;
      thoi_gian_vao?: string;
      thoi_gian_ra?: string;
      co_gian_lan?: boolean;
      ly_do_ghi_de?: string;
      don_tu_id?: string;
    }
  ): Promise<AttendanceHistoryItem> {
    const res = await apiClient.put<RawApiEnvelope<AttendanceHistoryItem>>(`/cham-cong/${id}/dieu-chinh`, payload);
    return unwrapEnvelope(res.data);
  },

  /**
   * [Admin] Kích hoạt tiến trình quét vắng mặt tự động theo ngày
   */
  async triggerAbsentCron(date?: string): Promise<AbsentCronResult> {
    const res = await apiClient.post<RawApiEnvelope<AbsentCronResult>>(
      '/cham-cong/quet-vang-mat',
      { ngay: date }
    );
    return mergeEnvelopeStatus(res.data);
  },

  async getAttendanceEvidence(id: string): Promise<{ blob: Blob; url: string } | null> {
    const res = await apiClient.get<Blob>(`/cham-cong/${id}/minh-chung`, {
      responseType: 'blob',
    });
    const blob = res.data;
    if (!blob || blob.size === 0) return null;
    return { blob, url: URL.createObjectURL(blob) };
  },

  async getVectorIndexStats(): Promise<VectorIndexStatsResponse> {
    const res = await apiClient.get<RawApiEnvelope<VectorIndexStatsResponse>>('/cham-cong/chi-so-vector/thong-ke');
    return unwrapEnvelope(res.data);
  },

  async syncVectorIndex(): Promise<VectorIndexSyncResponse> {
    const res = await apiClient.post<RawApiEnvelope<VectorIndexSyncResponse>>(
      '/cham-cong/chi-so-vector/dong-bo'
    );
    return mergeEnvelopeStatus(res.data);
  },

  async getQueueStats(): Promise<QueueStatsResponse> {
    const res = await apiClient.get<RawApiEnvelope<QueueStatsResponse>>('/cham-cong/hang-doi/thong-ke');
    return unwrapEnvelope(res.data);
  },

  /** C1: Lấy thông tin khối ca hôm nay của người dùng hiện tại (dùng trên màn hình quét mặt) */
  async getKhoiHomNay(): Promise<KhoiHomNayResponse> {
    const res = await apiClient.get<RawApiEnvelope<KhoiHomNayResponse>>('/cham-cong/khoi-hom-nay');
    return unwrapEnvelope(res.data);
  },
};
