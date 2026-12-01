import React from 'react';
import { Camera, ScanFace, ShieldAlert, X } from 'lucide-react';
import { Button } from '../../../../components/chung/NutBam';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { UserAvatar } from '../../../../components/chung/AnhDaiDienNguoiDung';
import { KhungAnhMinhChung } from '../KhungAnhMinhChung';
import { AttendanceHistoryItem } from '../../../../services/chamCong.api';
import {
  formatLeaveReferenceText,
  formatOverrideReasonText,
  getAttendanceSourceLabel,
  getPunchMethodLabel,
} from '../../../../utils/dinhDangChamCong';
import {
  STATUS_CONFIG,
  formatDateVN,
  formatMinutes,
  formatTimeVN,
  resolveMediaUrl,
} from './quanLyChamCong.helpers';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalChiTietDoiSoatChamCongProps {
  selectedDetailLog: AttendanceHistoryItem | null;
  onClose: () => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

export const ModalChiTietDoiSoatChamCong: React.FC<ModalChiTietDoiSoatChamCongProps> = ({
  selectedDetailLog,
  onClose,
}) => {
  if (!selectedDetailLog) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 border border-slate-200/90 dark:border-slate-800 max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
          {/* Modal Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-400 flex items-center justify-center">
                <ScanFace className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Đối Soát Minh Chứng Sinh Trắc Học
                </h3>
                <p className="text-xs text-slate-500">
                  Mã bản ghi: <span className="font-mono">{selectedDetailLog.id}</span>
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
            {/* Thông tin Cán bộ */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <UserAvatar
                name={selectedDetailLog.nguoi_dung?.ho_ten}
                avatarUrl={selectedDetailLog.nguoi_dung?.anh_dai_dien}
                staffCode={selectedDetailLog.nguoi_dung?.ma_can_bo}
                size="lg"
                shape="circle"
              />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {selectedDetailLog.nguoi_dung?.ho_ten}
                </div>
                <div className="text-xs text-slate-500 font-mono truncate">
                  Mã CB: <span className="font-semibold">{selectedDetailLog.nguoi_dung?.ma_can_bo || '--'}</span> | Email: {selectedDetailLog.nguoi_dung?.email}
                </div>
                <div className="text-xs text-brand-600 dark:text-brand-400 font-medium mt-0.5 truncate">
                  Khoa/Bộ môn: {selectedDetailLog.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '--'}
                </div>
              </div>
            </div>

            {/* Ảnh chụp Snapshot camera / nguồn ghi nhận */}
            {(() => {
              const hasEvidenceOrPunch =
                Boolean(selectedDetailLog.anh_minh_chung) ||
                (Array.isArray(selectedDetailLog.luot_quet) && selectedDetailLog.luot_quet.length > 0);
              if (hasEvidenceOrPunch) {
                return (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Ảnh Minh Chứng Sinh Trắc Học
                    </label>
                    <KhungAnhMinhChung
                      logId={selectedDetailLog.id}
                      initialUrl={selectedDetailLog.anh_minh_chung}
                      checkInTimeText={formatTimeVN(selectedDetailLog.thoi_gian_vao)}
                      resolveMediaUrl={resolveMediaUrl}
                    />
                  </div>
                );
              }
              return (
                <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Không phát sinh ảnh tại máy chấm công ({getAttendanceSourceLabel(selectedDetailLog)}).
                  </span>
                </div>
              );
            })()}

            {/* Thông tin Chi tiết 2 cột */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">Ngày công &amp; Trạng thái:</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {formatDateVN(selectedDetailLog.ngay_cong)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {(STATUS_CONFIG[selectedDetailLog.trang_thai || ''] || STATUS_CONFIG.absent).label}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">Ca làm việc &amp; Nguồn ghi nhận:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  {selectedDetailLog.ca?.ten_ca || 'Ca làm việc'}
                  {selectedDetailLog.ca?.gio_bat_dau && selectedDetailLog.ca?.gio_ket_thuc
                    ? ` (${selectedDetailLog.ca.gio_bat_dau} – ${selectedDetailLog.ca.gio_ket_thuc})`
                    : ''}
                </span>
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium block mt-0.5">
                  {getAttendanceSourceLabel(selectedDetailLog)}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">Thời gian Check-in:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {formatTimeVN(selectedDetailLog.thoi_gian_vao)}
                </span>
                {selectedDetailLog.di_muon_phut && selectedDetailLog.di_muon_phut > 0 ? (
                  <span className="text-amber-600 text-[11px] block mt-0.5 font-bold">
                    (Đi muộn {selectedDetailLog.di_muon_phut} phút)
                  </span>
                ) : !selectedDetailLog.thoi_gian_vao && (selectedDetailLog.don_tu || selectedDetailLog.don_tu_id || selectedDetailLog.ghi_de_thu_cong) ? (
                  <span className="text-slate-400 text-[10.5px] block mt-0.5">
                    (Công ghi nhận theo đơn / hiệu chỉnh)
                  </span>
                ) : null}
              </div>

              <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">Thời gian Check-out:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {formatTimeVN(selectedDetailLog.thoi_gian_ra)}
                </span>
                {selectedDetailLog.ve_som_phut && selectedDetailLog.ve_som_phut > 0 ? (
                  <span className="text-orange-600 text-[11px] block mt-0.5 font-bold">
                    (Về sớm {selectedDetailLog.ve_som_phut} phút)
                  </span>
                ) : !selectedDetailLog.thoi_gian_ra && (selectedDetailLog.don_tu || selectedDetailLog.don_tu_id || selectedDetailLog.ghi_de_thu_cong) ? (
                  <span className="text-slate-400 text-[10.5px] block mt-0.5">
                    (Công ghi nhận theo đơn / hiệu chỉnh)
                  </span>
                ) : null}
              </div>

              <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">Số giờ công / Số tiết / Kỳ công:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {selectedDetailLog.thoi_luong_lam_viec_phut != null
                    ? formatMinutes(selectedDetailLog.thoi_luong_lam_viec_phut)
                    : '0 phút'}{' '}
                  • {selectedDetailLog.so_tiet_thuc_day ?? 0} tiết •{' '}
                  <span className={selectedDetailLog.da_chot ? 'text-emerald-600' : 'text-amber-600'}>
                    {selectedDetailLog.da_chot ? 'Đã khóa kỳ lương' : 'Chưa khóa kỳ công'}
                  </span>
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">
                  {selectedDetailLog.don_tu || selectedDetailLog.don_tu_id
                    ? 'Người duyệt / Ghi nhận:'
                    : 'Người hiệu chỉnh thủ công:'}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  {selectedDetailLog.nguoi_ghi_de?.ho_ten ||
                    (selectedDetailLog.ghi_de_thu_cong ? 'Quản trị viên' : 'Chấm công tự động')}
                </span>
                <span className="font-mono text-[10.5px] text-slate-400 block mt-0.5">
                  Tạo: {selectedDetailLog.tao_luc ? new Date(selectedDetailLog.tao_luc).toLocaleString('vi-VN') : '—'} • Sửa:{' '}
                  {selectedDetailLog.cap_nhat_luc ? new Date(selectedDetailLog.cap_nhat_luc).toLocaleString('vi-VN') : '—'}
                </span>
              </div>
              {selectedDetailLog.lich_trinh && (
                <div className="col-span-2 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 block mb-1">Lịch giảng dạy / Giảng đường:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {(() => {
                      const sch = selectedDetailLog.lich_trinh;
                      const weekdayLabels = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
                      const subj = sch.mon_hoc?.ten_mon || '';
                      const room = sch.phong_hoc || 'Phòng làm việc';
                      const weekdayText =
                        sch.thu_trong_tuan !== undefined && sch.thu_trong_tuan !== null
                          ? weekdayLabels[Number(sch.thu_trong_tuan)] || ''
                          : '';
                      const periodText =
                        sch.tiet_bat_dau && sch.so_tiet
                          ? `Tiết ${sch.tiet_bat_dau}–${Number(sch.tiet_bat_dau) + Number(sch.so_tiet) - 1}`
                          : '';
                      return [subj, room, weekdayText, periodText].filter(Boolean).join(' • ');
                    })()}
                  </span>
                </div>
              )}
              {(selectedDetailLog.don_nghi_phep || selectedDetailLog.don_tu || selectedDetailLog.don_tu_id) && (
                <div className="col-span-2 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-1">
                  <span className="text-slate-400 block">Đơn từ liên kết (Nghỉ phép / Giải trình / Đổi ca):</span>
                  {(() => {
                    const info = formatLeaveReferenceText(selectedDetailLog);
                    return (
                      <>
                        <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {info.title}
                          {info.dateRange ? ` • ${info.dateRange}` : ''}
                        </div>
                        {info.reason && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="text-slate-400">Lý do đơn: </span>
                            {info.reason}
                          </div>
                        )}
                        {info.approvalNote && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="text-slate-400">Ghi chú duyệt: </span>
                            {info.approvalNote}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Chi tiết các lượt điểm danh thực tế */}
            {(() => {
              const rawPunches = selectedDetailLog.luot_quet || [];
              return Array.isArray(rawPunches) && rawPunches.length > 0 ? (
                <div className="space-y-2 text-xs">
                  <label className="block font-bold uppercase tracking-wider text-slate-500">
                    Chi Tiết Lượt Điểm Danh ({rawPunches.length} lượt)
                  </label>
                  <div className="space-y-2">
                    {rawPunches.map((p, idx) => {
                      const isCheckIn = p.loai_quet === 'check_in';
                      const punchTimeVal = p.thoi_gian_quet;
                      const methodLabel = getPunchMethodLabel(p.phuong_thuc);
                      const deviceStr = p.ma_thiet_bi || '—';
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
                          key={p.id || idx}
                          className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 dark:text-slate-200">
                              {isCheckIn ? 'Vào ca' : 'Tan ca'} • {formatTimeVN(punchTimeVal)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Phương thức: {methodLabel} • Thiết bị: {deviceStr}
                              {angleStr ? ` • Góc mặt: ${angleStr}` : ''}
                            </div>
                            {(distM != null || gpsAcc != null || (latVal != null && lngVal != null)) && (
                              <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                                {distM != null ? `Khoảng cách: ${Math.round(distM)}m` : ''}
                                {distM != null && gpsAcc != null ? ' • ' : ''}
                                {gpsAcc != null ? `Sai số GPS: ±${Math.round(gpsAcc)}m` : ''}
                                {(distM != null || gpsAcc != null) && latVal != null && lngVal != null ? ' • ' : ''}
                                {latVal != null && lngVal != null
                                  ? `GPS: ${Number(latVal).toFixed(5)}, ${Number(lngVal).toFixed(5)}`
                                  : ''}
                              </div>
                            )}
                            {(isMock || isValidLog === false) && (
                              <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold mt-0.5">
                                {isMock ? 'Giả lập vị trí GPS' : ''}
                                {isMock && invalidMsg ? ' • ' : ''}
                                {invalidMsg || ''}
                              </div>
                            )}
                          </div>
                          <div className="text-right shrink-0 space-y-0.5">
                            {aiConf != null && (
                              <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                                AI: {Math.round(aiConf * 100)}%
                              </div>
                            )}
                            {liveness != null && (
                              <div className="text-[11px] text-slate-500">
                                Mặt thật: {Math.round(liveness * 100)}%
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null;
            })()}

            {/* Cảnh báo an ninh hoặc lý do ghi đè thủ công */}
            {(selectedDetailLog.co_gian_lan || (selectedDetailLog.nguoi_ghi_de && (selectedDetailLog.ly_do_gian_lan || selectedDetailLog.ly_do_ghi_de))) && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  selectedDetailLog.co_gian_lan
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                }`}
              >
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    selectedDetailLog.co_gian_lan ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
                <div>
                  <div className="font-bold">
                    {selectedDetailLog.co_gian_lan
                      ? 'Cảnh Báo Gian Lận / Vi Phạm An Ninh'
                      : selectedDetailLog.don_tu || selectedDetailLog.don_tu_id
                        ? 'Thông Tin Phê Duyệt & Lý Do Ghi Nhận Công'
                        : 'Lý Do Hiệu Chỉnh / Ghi Đè Công'}
                  </div>
                  <div>
                    {selectedDetailLog.co_gian_lan
                      ? selectedDetailLog.ly_do_gian_lan || 'Phát hiện vị trí chấm công ngoài bán kính cho phép.'
                      : formatOverrideReasonText(selectedDetailLog)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex justify-end gap-2 px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 shrink-0">
            <Button variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
