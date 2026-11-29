import { formatDateVN } from './dinhDang';

export const LEAVE_TYPE_LABELS: Record<string, string> = {
  nghi_phep: 'Nghỉ phép năm',
  nghi_om: 'Nghỉ ốm / Thai sản',
  viec_rieng: 'Nghỉ việc riêng',
  day_bu: 'Đăng ký dạy bù',
  doi_ca: 'Đổi ca / Dạy thay',
  giai_trinh_cong: 'Giải trình công',
  giai_trinh_thieu_check_out: 'Giải trình thiếu check-out',
};

export const LEAVE_STATUS_LABELS: Record<string, string> = {
  approved: 'Đã duyệt',
  pending: 'Chờ Khoa duyệt',
  pending_dean: 'Chờ Khoa duyệt',
  pending_bgh: 'Chờ BGH duyệt',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
};

export const PUNCH_METHOD_LABELS: Record<string, string> = {
  face_ai: 'Camera Face ID (AI)',
  face: 'Camera Face ID (AI)',
  qr_dong: 'Mã QR Động',
  qr_code: 'Mã QR Động',
  qr: 'Mã QR Động',
  mobile_gps: 'Định vị GPS Web',
  gps: 'Định vị GPS Web',
  manual: 'Hiệu chỉnh thủ công',
  thu_cong: 'Hiệu chỉnh thủ công',
};

export function getPunchMethodLabel(method?: string | null): string {
  const key = String(method || '').trim().toLowerCase();
  return PUNCH_METHOD_LABELS[key] || method || 'Chấm công tự động';
}

export function formatLeaveReferenceText(log: any): {
  title: string;
  dateRange: string;
  reason?: string;
  approvalNote?: string;
} {
  const lr = log?.don_nghi_phep || log?.don_tu;
  if (!lr) {
    return {
      title: 'Đơn từ đã liên kết',
      dateRange: log?.ngay_cong ? formatDateVN(log.ngay_cong) : '',
    };
  }
  const typeKey = String(lr.loai_don || '').trim().toLowerCase();
  const statusKey = String(lr.trang_thai || '').trim().toLowerCase();
  const typeLabel = LEAVE_TYPE_LABELS[typeKey] || lr.loai_don || 'Đơn từ';
  const statusLabel = LEAVE_STATUS_LABELS[statusKey] || lr.trang_thai || '';

  const startStr = lr.ngay_bat_dau ? formatDateVN(String(lr.ngay_bat_dau).slice(0, 10)) : '';
  const endStr = lr.ngay_ket_thuc ? formatDateVN(String(lr.ngay_ket_thuc).slice(0, 10)) : '';
  const dateRange =
    startStr && endStr
      ? startStr === endStr
        ? startStr
        : `${startStr} → ${endStr}`
      : startStr || endStr;

  return {
    title: statusLabel ? `${typeLabel} • ${statusLabel}` : typeLabel,
    dateRange,
    reason: lr.ly_do ? String(lr.ly_do).trim() : undefined,
    approvalNote: lr.ghi_chu_duyet || lr.ly_do_tu_choi ? String(lr.ghi_chu_duyet || lr.ly_do_tu_choi).trim() : undefined,
  };
}

export function formatOverrideReasonText(log: any): string {
  const raw = String(log?.ly_do_ghi_de || '').trim();
  const cleaned = raw.replace(/\s*#[0-9a-fA-F-]{8,}\b/g, '').trim();
  const leaveRef = formatLeaveReferenceText(log);

  const parts: string[] = [];
  if (cleaned) parts.push(cleaned);
  if (leaveRef.reason) parts.push(`Lý do đơn: "${leaveRef.reason}"`);
  if (leaveRef.approvalNote) parts.push(`Ghi chú duyệt: "${leaveRef.approvalNote}"`);

  return parts.join(' • ') || 'Cập nhật thủ công bởi quản lý';
}

export function getAttendanceSourceLabel(log: any): string {
  const punches = Array.isArray(log?.luot_quet) ? log.luot_quet : [];
  if (punches.length > 0) {
    const methods = Array.from(new Set(punches.map((p: any) => getPunchMethodLabel(p?.phuong_thuc))));
    return methods.join(' + ');
  }
  if (log?.don_nghi_phep || log?.don_tu || log?.don_tu_id) {
    const { title } = formatLeaveReferenceText(log);
    return `Qua đơn từ (${title})`;
  }
  if (log?.ghi_de_thu_cong || log?.nguoi_ghi_de) {
    return 'Hiệu chỉnh / Chấm công tay';
  }
  return 'Hệ thống tự động ghi nhận';
}
