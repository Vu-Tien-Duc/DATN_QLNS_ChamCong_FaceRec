import React from 'react';
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Check,
  X,
  Loader2,
  CalendarDays,
  Download,
  ExternalLink,
  Paperclip,
  ShieldCheck,
} from 'lucide-react';
import { Portal } from '../../../components/chung/CongDichChuyen';
import { Button } from '../../../components/chung/NutBam';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { AnhBaoMat } from '../../../components/chung/AnhBaoMat';
import {
  LeaveRequestData,
  LeaveBalanceData,
} from '../../../services/donNghiPhep.api';
import { formatDateVN, formatDateTimeVN } from '../../../utils/dinhDang';
import { getLeaveTypeMeta, getLeaveStatusMeta } from './donNghiPhep.helpers';

interface ModalChiTietDonNghiPhepProps {
  isOpen: boolean;
  selectedRequest: LeaveRequestData | null;
  loadingApplicantBalance: boolean;
  selectedApplicantBalance: LeaveBalanceData | null;
  resolveDeptName: (deptRef: any) => string;
  isValidAttachmentUrl: (url?: string | null) => boolean;
  getAttachmentFullUrl: (url?: string | null) => string;
  isImageAttachment: (url?: string | null) => boolean;
  getAttachmentFileName: (url?: string | null) => string;
  getApproverDisplayName: (item: LeaveRequestData) => string;
  getLatestApprovalNote: (req: LeaveRequestData) => string;
  getExpectedVersion: (req?: LeaveRequestData | null) => number | undefined;
  canApproveRequest: (req: LeaveRequestData) => boolean;
  canCancelRequest: (req: LeaveRequestData) => boolean;
  onClose: () => void;
  onOpenAttachment: (url?: string | null, download?: boolean) => void;
  onOpenApproval: (req: LeaveRequestData, action: 'APPROVE' | 'REJECT') => void;
  onCancelRequest: (id: string, expectedVersion?: number) => void;
}

export const ModalChiTietDonNghiPhep: React.FC<ModalChiTietDonNghiPhepProps> = ({
  isOpen,
  selectedRequest,
  loadingApplicantBalance,
  selectedApplicantBalance,
  resolveDeptName,
  isValidAttachmentUrl,
  getAttachmentFullUrl,
  isImageAttachment,
  getAttachmentFileName,
  getApproverDisplayName,
  getLatestApprovalNote,
  getExpectedVersion,
  canApproveRequest,
  canCancelRequest,
  onClose,
  onOpenAttachment,
  onOpenApproval,
  onCancelRequest,
}) => {
  if (!isOpen || !selectedRequest) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 animate-in zoom-in-95 duration-200">
          {/* Header: Cố định trên cùng */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900 z-10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Chi Tiết Hồ Sơ Đơn Nghỉ Phép
                  </h3>
                  {(() => {
                    const sm = getLeaveStatusMeta(selectedRequest.trang_thai);
                    return (
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${sm.badgeClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${sm.dotColor} ${sm.isPulse ? 'animate-pulse' : ''}`} />
                        {sm.label}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Mã đơn: <span className="text-slate-700 dark:text-slate-300 font-semibold">{selectedRequest.id}</span>
                  {selectedRequest.tao_luc && (
                    <span className="ml-2 text-slate-400">
                      • Nộp: {formatDateTimeVN(selectedRequest.tao_luc)}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Đóng cửa sổ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Thân cuộn */}
          <div className="overflow-y-auto flex-1 px-6 py-4 space-y-4 text-xs">
            {/* Thông tin cán bộ */}
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60">
              <UserAvatar
                name={selectedRequest.nguoi_dung?.ho_ten}
                avatarUrl={selectedRequest.nguoi_dung?.anh_dai_dien}
                staffCode={selectedRequest.nguoi_dung?.ma_can_bo || selectedRequest.nguoi_dung?.id}
                size="lg"
                shape="circle"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                    {selectedRequest.nguoi_dung?.ho_ten}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    {selectedRequest.nguoi_dung?.ma_can_bo || 'CB'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 font-mono truncate mt-0.5">
                  Email: {selectedRequest.nguoi_dung?.email || 'Chưa cập nhật'}
                </div>
                <div className="text-xs text-brand-600 dark:text-brand-400 font-medium mt-0.5 truncate">
                  Đơn vị: {selectedRequest.nguoi_dung?.don_vi_chinh?.ten_phong_ban || resolveDeptName(selectedRequest.nguoi_dung?.don_vi_chinh_id)}
                </div>
              </div>
            </div>

            {/* Hạn mức & Số ngày nghỉ còn lại */}
            {loadingApplicantBalance ? (
              <div className="p-3 rounded-2xl border border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/30 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
                <span>Đang tải thông tin hạn mức phép năm của cán bộ...</span>
              </div>
            ) : selectedApplicantBalance ? (
              <div className="p-3.5 rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5 uppercase tracking-wide">
                    <CalendarDays className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Quỹ nghỉ phép năm {selectedApplicantBalance.nam || new Date().getFullYear()} của cán bộ
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      (selectedApplicantBalance.so_ngay_kha_dung ?? 0) > 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    }`}
                  >
                    {(selectedApplicantBalance.so_ngay_kha_dung ?? 0) > 0
                      ? `Còn ${selectedApplicantBalance.so_ngay_kha_dung} ngày khả dụng`
                      : 'Đã hết hạn mức'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-blue-100 dark:border-blue-900/40">
                    <span className="text-[10px] text-slate-500 block uppercase font-medium">Được hưởng</span>
                    <strong className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono">
                      {selectedApplicantBalance.han_muc_phep_nam ?? 12}
                    </strong>
                    <span className="text-[9px] text-slate-400 block">ngày</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-blue-100 dark:border-blue-900/40">
                    <span className="text-[10px] text-slate-500 block uppercase font-medium">Đã nghỉ</span>
                    <strong className="text-sm font-bold text-slate-700 dark:text-slate-300 font-mono">
                      {selectedApplicantBalance.so_ngay_da_nghi ?? 0}
                    </strong>
                    <span className="text-[9px] text-slate-400 block">ngày</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-blue-100 dark:border-blue-900/40">
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 block uppercase font-medium">Chờ duyệt</span>
                    <strong className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
                      {selectedApplicantBalance.so_ngay_cho_duyet ?? 0}
                    </strong>
                    <span className="text-[9px] text-slate-400 block">ngày</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800/60 shadow-xs">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block uppercase">Còn lại</span>
                    <strong className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      {selectedApplicantBalance.so_ngay_kha_dung ?? 0}
                    </strong>
                    <span className="text-[9px] text-emerald-600/80 dark:text-emerald-400/80 block">ngày</span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Chi tiết đơn */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                <span className="text-slate-400 block mb-1 font-medium">Hình thức nghỉ:</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  {getLeaveTypeMeta(selectedRequest.loai_don).label}
                </span>
              </div>
              <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                <span className="text-slate-400 block mb-1 font-medium">Tổng số ngày:</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-base text-brand-600 dark:text-brand-400 font-mono">
                    {selectedRequest.so_ngay ?? 1} ngày
                  </span>
                  {Number(selectedRequest.so_ngay ?? 1) === 0.5 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                      Nửa ngày
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                <span className="text-slate-400 block mb-1 font-medium">Thời gian nghỉ:</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 font-medium">
                  {formatDateVN(selectedRequest.ngay_bat_dau)} → {formatDateVN(selectedRequest.ngay_ket_thuc)}
                </span>
              </div>
              {Number(selectedRequest.so_tiet_nghi || 0) > 0 && (
                <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                  <span className="text-slate-400 block mb-1 font-medium">Số tiết nghỉ giảng dạy:</span>
                  <span className="font-bold font-mono text-slate-900 dark:text-slate-100">
                    {selectedRequest.so_tiet_nghi} tiết
                  </span>
                </div>
              )}
              {selectedRequest.ca_thay_the && (
                <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                  <span className="text-slate-400 block mb-1 font-medium">Ca làm việc thay thế:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {`${selectedRequest.ca_thay_the.ten_ca || ''} (${selectedRequest.ca_thay_the.gio_bat_dau || ''}–${selectedRequest.ca_thay_the.gio_ket_thuc || ''})`}
                  </span>
                </div>
              )}
              {selectedRequest.giang_vien_day_thay && (
                <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                  <span className="text-slate-400 block mb-1 font-medium">Giảng viên dạy thay:</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {selectedRequest.giang_vien_day_thay.ho_ten || 'Đã phân công'}
                  </span>
                </div>
              )}
              {selectedRequest.lich_trinh && (
                <div className="sm:col-span-3 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                  <span className="text-slate-400 block mb-1 font-medium">Lịch giảng dạy / Buổi học liên kết:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {(() => {
                      const sch = selectedRequest.lich_trinh as any;
                      const subjName = sch.mon_hoc?.ten_mon || '';
                      const subjCode = sch.mon_hoc?.ma_mon || '';
                      const subj = subjName ? (subjCode ? `${subjName} (${subjCode})` : subjName) : '';
                      const weekdayLabels = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
                      const weekdayText = sch.thu_trong_tuan !== undefined && sch.thu_trong_tuan !== null ? weekdayLabels[Number(sch.thu_trong_tuan)] || '' : '';
                      const room = sch.phong_hoc || '';
                      const time = sch.gio_bat_dau && sch.gio_ket_thuc ? `${sch.gio_bat_dau}–${sch.gio_ket_thuc}` : '';
                      const periods = sch.tiet_bat_dau && sch.so_tiet ? `Tiết ${sch.tiet_bat_dau}–${Number(sch.tiet_bat_dau) + Number(sch.so_tiet) - 1}` : '';
                      return [subj, room && `Phòng ${room}`, weekdayText, periods, time].filter(Boolean).join(' • ') || 'Đã liên kết lịch giảng dạy';
                    })()}
                  </span>
                </div>
              )}
              {selectedRequest.so_tiet_xac_nhan !== null && selectedRequest.so_tiet_xac_nhan !== undefined && (
                <div className="p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20">
                  <span className="text-slate-400 block mb-1 font-medium">Số tiết xác nhận:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 font-mono">
                    {selectedRequest.so_tiet_xac_nhan} tiết
                  </span>
                </div>
              )}
              {selectedRequest.nhat_ky && (
                <div className="sm:col-span-3 p-3 rounded-xl border border-amber-200/70 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20">
                  <span className="text-slate-400 block mb-1 font-medium">Nhật ký chấm công liên kết:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Ngày công {formatDateVN(selectedRequest.nhat_ky.ngay_cong)} • Giờ vào:{' '}
                    <span className="font-mono">
                      {selectedRequest.nhat_ky.thoi_gian_vao ? formatDateTimeVN(selectedRequest.nhat_ky.thoi_gian_vao) : 'Chưa ghi nhận'}
                    </span>{' '}
                    • Giờ ra:{' '}
                    <span className="font-mono">
                      {selectedRequest.nhat_ky.thoi_gian_ra ? formatDateTimeVN(selectedRequest.nhat_ky.thoi_gian_ra) : 'Chưa check-out'}
                    </span>
                    {Number(selectedRequest.nhat_ky.di_muon_phut || 0) > 0
                      ? ` • Đi muộn ${selectedRequest.nhat_ky.di_muon_phut} phút`
                      : ''}
                  </span>
                </div>
              )}
              {selectedRequest.tao_luc && (
                <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                  <span className="text-slate-400 block mb-1 font-medium">Ngày gửi đơn:</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {formatDateTimeVN(selectedRequest.tao_luc)}
                  </span>
                </div>
              )}
              {selectedRequest.cap_nhat_luc && (
                <div className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40">
                  <span className="text-slate-400 block mb-1 font-medium">Cập nhật gần nhất:</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {formatDateTimeVN(selectedRequest.cap_nhat_luc)}
                  </span>
                </div>
              )}
            </div>

            {/* Kế hoạch dạy bù nếu có */}
            {selectedRequest.ngay_day_bu && (
              <div className="p-3.5 rounded-xl border border-blue-200/70 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-1">
                <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4" /> Kế hoạch dạy bù đã đăng ký:
                </div>
                <div className="text-slate-700 dark:text-slate-300 pl-5">
                  Buổi dạy bù dự kiến: <span className="font-semibold font-mono">{formatDateVN(selectedRequest.ngay_day_bu)}</span>
                </div>
              </div>
            )}

            {/* Lý do xin nghỉ */}
            <div className="p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-850/40 space-y-1">
              <span className="text-slate-400 font-medium block">Lý do xin nghỉ:</span>
              <p className="text-slate-800 dark:text-slate-200 leading-relaxed font-medium whitespace-pre-wrap">
                {selectedRequest.ly_do}
              </p>
            </div>

            {/* Tệp minh chứng đính kèm */}
            <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Tài liệu / Ảnh minh chứng (do Giảng viên đính kèm lúc nộp đơn):
                </span>
                {isValidAttachmentUrl(selectedRequest.tep_dinh_kem) && (
                  <button
                    type="button"
                    onClick={() => onOpenAttachment(selectedRequest.tep_dinh_kem)}
                    className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở trong tab mới
                  </button>
                )}
              </div>

              {isValidAttachmentUrl(selectedRequest.tep_dinh_kem) ? (
                <div>
                  {isImageAttachment(selectedRequest.tep_dinh_kem) ? (
                    <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black/5 dark:bg-white/5 p-2 flex flex-col items-center justify-center">
                      <AnhBaoMat
                        src={getAttachmentFullUrl(selectedRequest.tep_dinh_kem)}
                        alt="Ảnh minh chứng nghỉ phép"
                        className="max-h-56 sm:max-h-64 w-auto object-contain rounded-lg shadow-sm cursor-pointer hover:opacity-95 transition-opacity"
                        onClick={() => onOpenAttachment(selectedRequest.tep_dinh_kem)}
                      />
                      <span className="text-[10px] text-slate-400 mt-1.5 italic">
                        (Bấm vào ảnh để xem kích thước gốc trong tab mới)
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-6 h-6 text-brand-600 dark:text-brand-400 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate block">
                            {getAttachmentFileName(selectedRequest.tep_dinh_kem)}
                          </span>
                          <span className="text-[10px] text-slate-400">Tài liệu đính kèm kèm theo đơn</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAttachment(selectedRequest.tep_dinh_kem, true)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 hover:bg-brand-100 transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Tải về
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Cán bộ / Giảng viên không đính kèm tệp minh chứng trong đơn này.
                </p>
              )}
            </div>

            {/* Tiến trình & Lịch sử phê duyệt đa cấp */}
            <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Tiến Trình & Lịch Sử Phê Duyệt
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {(() => {
                    const hist = (selectedRequest.lich_su_duyet || []) as any[];
                    const hasBghStep =
                      Number(selectedRequest.so_ngay ?? 1) > 3 ||
                      selectedRequest.trang_thai === 'pending_bgh' ||
                      hist.some((h: any) => h.cap_duyet === 'bgh');
                    return hasBghStep
                      ? Number(selectedRequest.so_ngay ?? 1) > 3
                        ? 'Quy trình 2 cấp (Đơn > 3 ngày)'
                        : 'Quy trình cấp BGH'
                      : 'Quy trình 1 cấp (Đơn ≤ 3 ngày)';
                  })()}
                </span>
              </div>

              <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
                {/* Bước 1 */}
                <div className="relative">
                  <div className="absolute -left-6 top-0 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-4 ring-white dark:ring-slate-900">
                    <Check className="w-3 h-3" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        Bước 1: Nộp hồ sơ đơn nghỉ phép
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Đã gửi
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Người nộp: <strong>{selectedRequest.nguoi_dung?.ho_ten || 'Cán bộ'}</strong>
                      {selectedRequest.tao_luc && ` • ${formatDateTimeVN(selectedRequest.tao_luc)}`}
                    </p>
                  </div>
                </div>

                {/* Bước 2: Cấp 1 */}
                {(() => {
                  const history = selectedRequest.lich_su_duyet || [];
                  const step1 = history.find((h) => h.cap_duyet === 'khoa') || null;
                  const step2InHist = history.find((h) => h.cap_duyet === 'bgh');
                  const isTotalMultiStep =
                    Number(selectedRequest.so_ngay ?? 1) > 3 ||
                    selectedRequest.trang_thai === 'pending_bgh' ||
                    Boolean(step2InHist);
                  const bypassedToBgh = !step1 && (selectedRequest.trang_thai === 'pending_bgh' || Boolean(step2InHist));

                  let statusLabel = 'Chờ Trưởng khoa duyệt';
                  let statusBadgeClass = 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
                  let iconBg = 'bg-amber-500 text-white';
                  let IconComponent = Clock;
                  let approverName = 'Trưởng Khoa / Quản lý đơn vị';
                  let actionTime = '';
                  let note = '';

                  if (step1) {
                    approverName = step1.nguoi_duyet?.ho_ten || 'Trưởng khoa';
                    actionTime = step1.thoi_diem ? formatDateTimeVN(step1.thoi_diem) : '';
                    note = step1.y_kien || '';
                    if (step1.hanh_dong === 'rejected') {
                      statusLabel = 'Từ chối duyệt';
                      statusBadgeClass = 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
                      iconBg = 'bg-rose-500 text-white';
                      IconComponent = X;
                    } else {
                      statusLabel = isTotalMultiStep ? 'Đã thông qua Cấp 1' : 'Đã phê duyệt';
                      statusBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                      iconBg = 'bg-emerald-500 text-white';
                      IconComponent = Check;
                    }
                  } else if (bypassedToBgh) {
                    statusLabel = 'Chuyển thẳng BGH';
                    statusBadgeClass = 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
                    iconBg = 'bg-indigo-500 text-white';
                    IconComponent = Check;
                    approverName = 'Chuyển thẳng lên Ban Giám Hiệu';
                  } else if (selectedRequest.trang_thai === 'approved') {
                    statusLabel = 'Đã phê duyệt';
                    statusBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                    iconBg = 'bg-emerald-500 text-white';
                    IconComponent = Check;
                    approverName = getApproverDisplayName(selectedRequest);
                    actionTime = selectedRequest.cap_nhat_luc ? formatDateTimeVN(selectedRequest.cap_nhat_luc) : '';
                    note = getLatestApprovalNote(selectedRequest);
                  } else if (selectedRequest.trang_thai === 'rejected') {
                    statusLabel = 'Từ chối duyệt';
                    statusBadgeClass = 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
                    iconBg = 'bg-rose-500 text-white';
                    IconComponent = X;
                    approverName = getApproverDisplayName(selectedRequest);
                    note = selectedRequest.ly_do_tu_choi || '';
                  } else if (selectedRequest.trang_thai === 'pending_bgh') {
                    statusLabel = 'Đã thông qua Cấp 1';
                    statusBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                    iconBg = 'bg-emerald-500 text-white';
                    IconComponent = Check;
                    approverName = 'Trưởng khoa';
                  }

                  return (
                    <div className="relative">
                      <div className={`absolute -left-6 top-0 w-5 h-5 rounded-full ${iconBg} flex items-center justify-center ring-4 ring-white dark:ring-slate-900`}>
                        <IconComponent className="w-3 h-3" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            Bước 2: Phê duyệt Cấp 1 (Trưởng Khoa / Đơn vị)
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${statusBadgeClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Người xét duyệt: <strong>{approverName}</strong>
                          {actionTime && ` • ${actionTime}`}
                        </p>
                        {note && (
                          <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200/60 dark:border-slate-800">
                            <span className="font-medium text-slate-500">Ý kiến duyệt:</span> {note}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Bước 3: Cấp 2 - Ban Giám Hiệu */}
                {(() => {
                  const history = selectedRequest.lich_su_duyet || [];
                  const step2 = history.find((h) => h.cap_duyet === 'bgh') || null;
                  const isTotalMultiStep =
                    Number(selectedRequest.so_ngay ?? 1) > 3 ||
                    selectedRequest.trang_thai === 'pending_bgh' ||
                    Boolean(step2);
                  if (!isTotalMultiStep) {
                    return (
                      <div className="relative opacity-60">
                        <div className="absolute -left-6 top-0 w-5 h-5 rounded-full bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center ring-4 ring-white dark:ring-slate-900 text-[10px] font-bold">
                          -
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-600 dark:text-slate-400">
                              Bước 3: Phê chuẩn Cấp 2 (Ban Giám Hiệu)
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                              Không yêu cầu (Đơn ≤ 3 ngày)
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Đơn nghỉ từ 3 ngày trở xuống do Trưởng khoa phê duyệt hoàn tất.
                          </p>
                        </div>
                      </div>
                    );
                  }

                  let statusLabel = 'Chờ BGH phê chuẩn';
                  let statusBadgeClass = 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
                  let iconBg = 'bg-amber-500 text-white';
                  let IconComponent = Clock;
                  let approverName = 'Ban Giám Hiệu / Lãnh đạo trường';
                  let actionTime = '';
                  let note = '';

                  if (step2) {
                    approverName = step2.nguoi_duyet?.ho_ten || 'Ban Giám Hiệu';
                    actionTime = step2.thoi_diem ? formatDateTimeVN(step2.thoi_diem) : '';
                    note = step2.y_kien || '';
                    if (step2.hanh_dong === 'rejected') {
                      statusLabel = 'BGH Từ chối';
                      statusBadgeClass = 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
                      iconBg = 'bg-rose-500 text-white';
                      IconComponent = X;
                    } else {
                      statusLabel = 'BGH Phê chuẩn';
                      statusBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                      iconBg = 'bg-emerald-500 text-white';
                      IconComponent = Check;
                    }
                  } else if (selectedRequest.trang_thai === 'approved') {
                    statusLabel = 'BGH Phê chuẩn';
                    statusBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                    iconBg = 'bg-emerald-500 text-white';
                    IconComponent = Check;
                    approverName = getApproverDisplayName(selectedRequest);
                    actionTime = selectedRequest.cap_nhat_luc ? formatDateTimeVN(selectedRequest.cap_nhat_luc) : '';
                    note = getLatestApprovalNote(selectedRequest);
                  } else if (selectedRequest.trang_thai === 'rejected') {
                    statusLabel = 'Dừng luồng';
                    statusBadgeClass = 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700';
                    iconBg = 'bg-slate-400 text-white';
                    IconComponent = X;
                    approverName = 'Đơn đã dừng do bị từ chối';
                  } else if (selectedRequest.trang_thai === 'pending') {
                    statusLabel = 'Chờ xong Cấp 1';
                    statusBadgeClass = 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700';
                    iconBg = 'bg-slate-400 text-white';
                    IconComponent = Clock;
                    approverName = 'Chưa chuyển tới BGH';
                  }

                  return (
                    <div className="relative">
                      <div className={`absolute -left-6 top-0 w-5 h-5 rounded-full ${iconBg} flex items-center justify-center ring-4 ring-white dark:ring-slate-900`}>
                        <IconComponent className="w-3 h-3" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            Bước 3: Phê chuẩn Cấp 2 (Ban Giám Hiệu)
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${statusBadgeClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Người phê chuẩn: <strong>{approverName}</strong>
                          {actionTime && ` • ${actionTime}`}
                        </p>
                        {note && (
                          <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200/60 dark:border-slate-800">
                            <span className="font-medium text-slate-500">Ý kiến BGH:</span> {note}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {getLatestApprovalNote(selectedRequest) && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                <div>
                  <strong className="font-bold">Ghi chú phê duyệt:</strong> {getLatestApprovalNote(selectedRequest)}
                </div>
              </div>
            )}

            {selectedRequest.ly_do_tu_choi && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                <XCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <strong className="font-bold">Lý do từ chối:</strong> {selectedRequest.ly_do_tu_choi}
                </div>
              </div>
            )}
          </div>

          {/* Chân trang cố định */}
          <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 flex items-center justify-between shrink-0 gap-3 z-10">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 font-medium">Trạng thái:</span>
              {(() => {
                const sm = getLeaveStatusMeta(selectedRequest.trang_thai);
                return (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${sm.badgeClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${sm.dotColor} ${sm.isPulse ? 'animate-pulse' : ''}`} />
                    {sm.label}
                  </span>
                );
              })()}
            </div>

            <div className="flex items-center gap-2">
              {canApproveRequest(selectedRequest) && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onClose();
                      onOpenApproval(selectedRequest, 'REJECT');
                    }}
                    className="text-rose-600 hover:text-rose-700 border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Từ chối đơn
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      onClose();
                      onOpenApproval(selectedRequest, 'APPROVE');
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5 mr-1" />
                    Phê duyệt đơn
                  </Button>
                </>
              )}
              {canCancelRequest(selectedRequest) && selectedRequest.id && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onCancelRequest(selectedRequest.id!, getExpectedVersion(selectedRequest))}
                  className="text-amber-600 hover:text-amber-700 border-amber-200 dark:border-amber-900 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1" />
                  Hủy đơn này
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={onClose}>
                Đóng
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
};
