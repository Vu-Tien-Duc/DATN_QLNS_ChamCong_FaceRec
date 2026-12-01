import React from 'react';
import {
  Clock,
  X,
  ShieldAlert,
  AlertCircle,
  CheckCircle2,
  Send,
  Zap,
  Eye,
} from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { AnhBaoMat } from '../../../../components/chung/AnhBaoMat';
import { AttendanceHistoryItem } from '../../../../services/chamCong.api';
import {
  formatLeaveReferenceText,
  formatOverrideReasonText,
  getAttendanceSourceLabel,
  getPunchMethodLabel,
} from '../../../../utils/dinhDangChamCong';
import {
  cleanShiftName,
  formatDateVN,
  formatMinutes,
  formatTimeVN,
  resolveMediaUrl,
} from './chamCongCaNhan.helpers';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalChiTietChamCongProps {
  selectedLog: AttendanceHistoryItem | null;
  explanationStatusByLogId: Record<string, string>;
  onClose: () => void;
  onOpenGiaiTrinh: (log: AttendanceHistoryItem) => void;
  onPreviewImage: (url: string) => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalChiTietChamCong: React.FC<ModalChiTietChamCongProps> = ({
  selectedLog,
  explanationStatusByLogId,
  onClose,
  onOpenGiaiTrinh,
  onPreviewImage,
}) => {
  if (!selectedLog) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
          {/* Header Modal */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-inner">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Chi Tiết Chấm Công Ngày {formatDateVN(selectedLog.ngay_cong)}
                </h3>
                <p className="text-xs text-slate-500 font-mono">ID: {selectedLog.id}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
            {/* Cảnh báo vi phạm gian lận hoặc lý do hiệu chỉnh thủ công */}
            {(selectedLog.co_gian_lan || ((selectedLog.nguoi_ghi_de_id || selectedLog.ghi_de_thu_cong) && (selectedLog.ly_do_ghi_de || selectedLog.ly_do_gian_lan))) && (
              <div
                className={`p-4 rounded-2xl border flex items-start gap-3 ${
                  selectedLog.co_gian_lan
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                }`}
              >
                <ShieldAlert className={`w-5 h-5 flex-shrink-0 mt-0.5 ${selectedLog.co_gian_lan ? 'text-rose-600' : 'text-amber-600'}`} />
                <div>
                  <p className="font-bold text-sm">
                    {selectedLog.co_gian_lan ? 'Cảnh Báo Phát Hiện Gian Lận Điểm Danh' : 'Lý Do Hiệu Chỉnh / Ghi Đè Công'}
                  </p>
                  <p className={`text-xs mt-1 ${selectedLog.co_gian_lan ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}`}>
                    {selectedLog.ly_do_gian_lan || selectedLog.ly_do_ghi_de || 'Phát hiện vị trí chấm công vượt quá bán kính Geofence khuôn viên trường.'}
                  </p>
                </div>
              </div>
            )}

            {selectedLog.trang_thai === 'thieu_check_out' && (
              <div className="flex gap-3 p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-200">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm">Thiếu check-out</p>
                  {(() => {
                    const existingExpStatus = selectedLog.id
                      ? explanationStatusByLogId[String(selectedLog.id).trim().toLowerCase()]
                      : undefined;
                    if (existingExpStatus) {
                      const isApproved = existingExpStatus === 'approved';
                      return (
                        <>
                          <p className="text-xs mt-1">
                            {isApproved
                              ? 'Đơn giải trình thiếu check-out cho buổi này đã được phê duyệt.'
                              : 'Bạn đã gửi đơn giải trình thiếu check-out cho buổi này. Vui lòng chờ cấp trên xét duyệt.'}
                          </p>
                          <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isApproved ? 'Đã duyệt giải trình' : 'Đã gửi đơn giải trình (Đang chờ duyệt)'}
                          </span>
                        </>
                      );
                    }
                    return (
                      <>
                        <p className="text-xs mt-1">
                          Bạn đã check-in nhưng chưa check-out khỏi ca này. Công chưa được tính, vui lòng gửi đơn giải trình để cấp trên duyệt.
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenGiaiTrinh(selectedLog)}
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Gửi đơn giải trình
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Thông tin tóm tắt ca làm việc */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
              <div>
                <p className="text-xs text-slate-500">Ca Làm Việc</p>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                  {cleanShiftName(selectedLog.ca?.ten_ca) || 'Ca chuẩn'}
                </p>
                {selectedLog.ca?.gio_bat_dau && (
                  <p className="text-[11px] font-mono text-slate-500">
                    {selectedLog.ca.gio_bat_dau}–{selectedLog.ca.gio_ket_thuc}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500">Lịch / Giảng Đường</p>
                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {(() => {
                    const sch = selectedLog.lich_trinh;
                    if (!sch || typeof sch !== 'object') return 'Phòng làm việc';
                    const weekdayLabels = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
                    const subj = sch.mon_hoc?.ten_mon || '';
                    const room = sch.phong_hoc || 'Phòng làm việc';
                    const wdIdx = sch.thu_trong_tuan;
                    const wd = wdIdx !== undefined && wdIdx !== null ? weekdayLabels[Number(wdIdx)] || '' : '';
                    const startP = sch.tiet_bat_dau;
                    const pCount = sch.so_tiet;
                    const periods = startP && pCount
                      ? `Tiết ${startP}–${Number(startP) + Number(pCount) - 1}`
                      : '';
                    return [subj, room, wd, periods].filter(Boolean).join(' • ');
                  })()}
                </p>
                {Array.isArray(selectedLog.ds_lich_trinh_id) && selectedLog.ds_lich_trinh_id.length > 1 && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Khối gồm {selectedLog.ds_lich_trinh_id.length} ca liên tục, điểm danh một lần
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500">Giờ Check-In</p>
                <p className="text-sm font-bold font-mono text-emerald-600 mt-0.5">
                  {formatTimeVN(selectedLog.thoi_gian_vao)}
                </p>
                {!selectedLog.thoi_gian_vao && (selectedLog.don_tu || selectedLog.don_tu_id || selectedLog.ghi_de_thu_cong) && (
                  <p className="text-[10.5px] text-slate-400 mt-0.5">(Theo đơn / hiệu chỉnh)</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500">Giờ Check-Out</p>
                <p className="text-sm font-bold font-mono text-cyan-600 mt-0.5">
                  {formatTimeVN(selectedLog.thoi_gian_ra)}
                </p>
                {!selectedLog.thoi_gian_ra && (selectedLog.don_tu || selectedLog.don_tu_id || selectedLog.ghi_de_thu_cong) && (
                  <p className="text-[10.5px] text-slate-400 mt-0.5">(Theo đơn / hiệu chỉnh)</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500">Giờ công / Số tiết / Kỳ công</p>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">
                  {selectedLog.thoi_luong_lam_viec_phut != null
                    ? formatMinutes(selectedLog.thoi_luong_lam_viec_phut)
                    : '0m'}{' '}
                  • {selectedLog.so_tiet_thuc_day ?? 0} tiết •{' '}
                  <span className={selectedLog.da_chot ? 'text-emerald-600' : 'text-amber-600'}>
                    {selectedLog.da_chot ? 'Đã khóa kỳ lương' : 'Chưa khóa kỳ công'}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Nguồn ghi nhận</p>
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                  {getAttendanceSourceLabel(selectedLog)}
                </p>
              </div>
              {selectedLog.nguoi_ghi_de && (
                <div>
                  <p className="text-xs text-slate-500">
                    {selectedLog.don_tu || selectedLog.don_tu_id ? 'Người duyệt đơn' : 'Người hiệu chỉnh'}
                  </p>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">
                    {selectedLog.nguoi_ghi_de.ho_ten || 'Quản trị viên'}
                  </p>
                </div>
              )}
              {(selectedLog.don_nghi_phep || selectedLog.don_tu || selectedLog.don_tu_id) && (
                <div className="col-span-2">
                  <p className="text-xs text-slate-500">Đơn từ liên kết</p>
                  {(() => {
                    const info = formatLeaveReferenceText(selectedLog);
                    return (
                      <div className="mt-1 space-y-0.5">
                        <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          {info.title}
                          {info.dateRange ? ` • ${info.dateRange}` : ''}
                        </p>
                        {info.reason && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="text-slate-400">Lý do: </span>
                            {info.reason}
                          </p>
                        )}
                        {info.approvalNote && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="text-slate-400">Ghi chú duyệt: </span>
                            {info.approvalNote}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
              <div>
                <p className="text-xs text-slate-500">Ngày tạo bản ghi</p>
                <p className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                  {selectedLog.tao_luc ? new Date(selectedLog.tao_luc).toLocaleString('vi-VN') : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Cập nhật gần nhất</p>
                <p className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                  {selectedLog.cap_nhat_luc ? new Date(selectedLog.cap_nhat_luc).toLocaleString('vi-VN') : '—'}
                </p>
              </div>
            </div>

            {/* Bảng kê chi tiết các lượt quẹt thô PunchLog */}
            <div>
              {(() => {
                const punchList = selectedLog.luot_quet || [];
                return (
                  <>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                      <Zap className="w-4 h-4 text-indigo-500" />
                      Chi Tiết Lượt Điểm Danh Thực Tế ({punchList.length} lượt)
                    </h4>

                    {punchList.length > 0 ? (
                      <div className="space-y-2.5">
                        {punchList.map((p, pIdx) => {
                          const isCheckIn = p.loai_quet === 'check_in';
                          const punchTimeVal = p.thoi_gian_quet;
                          const methodStr = getPunchMethodLabel(p.phuong_thuc);
                          const deviceStr = p.ma_thiet_bi || 'TERMINAL_DEFAULT';
                          const angleStr = p.goc_mat_nhan_dien;
                          const distM = p.khoang_cach_met;
                          const gpsAcc = p.do_chinh_xac_gps;
                          const latVal = p.vi_do;
                          const lngVal = p.kinh_do;
                          const isMock = p.vi_tri_gia_lap;
                          const isValidLog = p.hop_le;
                          const invalidMsg = p.ly_do_khong_hop_le;
                          const aiConf = p.do_tin_cay_ai;
                          const liveness = p.diem_mat_that;

                          return (
                            <div
                              key={p.id || pIdx}
                              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800 flex items-start justify-between gap-3 text-xs"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <span
                                  className={`px-2 py-1 rounded-lg font-black uppercase text-[10px] tracking-wider shrink-0 ${
                                    isCheckIn
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                      : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300'
                                  }`}
                                >
                                  {isCheckIn ? 'VÀO CA' : 'TAN CA'}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                    {formatTimeVN(punchTimeVal)}
                                  </p>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    Phương thức: {methodStr} • Thiết bị: {deviceStr}
                                    {angleStr ? ` • Góc mặt: ${angleStr}` : ''}
                                  </p>
                                  {(distM != null || gpsAcc != null || (latVal != null && lngVal != null)) && (
                                    <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                                      {distM != null ? `Khoảng cách GPS: ${Math.round(distM)}m` : ''}
                                      {distM != null && gpsAcc != null ? ' • ' : ''}
                                      {gpsAcc != null ? `Sai số GPS: ±${Math.round(gpsAcc)}m` : ''}
                                      {(distM != null || gpsAcc != null) && latVal != null && lngVal != null ? ' • ' : ''}
                                      {latVal != null && lngVal != null
                                        ? `Tọa độ: ${Number(latVal).toFixed(5)}, ${Number(lngVal).toFixed(5)}`
                                        : ''}
                                    </p>
                                  )}
                                  {(isMock || isValidLog === false) && (
                                    <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold mt-0.5">
                                      {isMock ? 'Cảnh báo giả lập vị trí (Mock GPS)' : ''}
                                      {isMock && invalidMsg ? ' • ' : ''}
                                      {invalidMsg || (isValidLog === false ? 'Lượt quét không hợp lệ' : '')}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="text-right flex flex-col items-end gap-1 shrink-0">
                                {aiConf !== undefined && aiConf !== null && (
                                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                    Độ tin cậy: {Math.round(aiConf * 100)}%
                                  </span>
                                )}
                                {liveness !== undefined && liveness !== null && (
                                  <span className="text-[11px] text-slate-500">
                                    Liveness: {Math.round(liveness * 100)}%
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                        {selectedLog.don_tu || selectedLog.don_tu_id || selectedLog.ghi_de_thu_cong
                          ? `Không phát sinh lượt chấm công trực tiếp (${formatOverrideReasonText(selectedLog)}).`
                          : 'Không có bản ghi lượt điểm danh nào đi kèm.'}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Ảnh chụp minh chứng */}
            {selectedLog.anh_minh_chung && (
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  Ảnh Chụp Minh Chứng Điểm Danh
                </h4>
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 max-w-xs min-h-[8rem] bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <AnhBaoMat
                    src={resolveMediaUrl(selectedLog.anh_minh_chung)}
                    alt="Captured Evidence"
                    className="w-full h-48 object-cover"
                  />
                  <button
                    onClick={() => onPreviewImage(resolveMediaUrl(selectedLog.anh_minh_chung))}
                    className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-semibold backdrop-blur-xs flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" /> Phóng to
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex justify-end shrink-0">
            <Button variant="secondary" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
