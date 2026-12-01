import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Terminal,
  Copy,
  Lock,
  X,
} from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { Portal } from '@/components/chung/CongDichChuyen';
import type { AuditLogItem, IntegrityCheckResponse } from '@/services/nhatKyKiemToan.api';
import {
  formatDateTimeVN,
  TARGET_TYPE_LABELS,
  getAuditActorInfo,
} from './nhatKyKiemToan.helpers';

interface ModalNhatKyKiemToanProps {
  selectedLog: AuditLogItem | null;
  isDetailModalOpen: boolean;
  onCloseDetailModal: () => void;
  isIntegrityModalOpen: boolean;
  integrityData: IntegrityCheckResponse | null;
  onCloseIntegrityModal: () => void;
  onCopyToClipboard: (text: string, key: string) => void;
}

export const ModalNhatKyKiemToan: React.FC<ModalNhatKyKiemToanProps> = ({
  selectedLog,
  isDetailModalOpen,
  onCloseDetailModal,
  isIntegrityModalOpen,
  integrityData,
  onCloseIntegrityModal,
  onCopyToClipboard,
}) => {
  return (
    <>
      {/* MODAL 1: CHI TIẾT SỰ KIỆN KIỂM TOÁN & PAYLOAD */}
      {isDetailModalOpen && selectedLog && (
        <Portal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                    <Terminal className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      Sự Kiện Kiểm Toán #{selectedLog.id.slice(-8)}
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-semibold ${
                          selectedLog.ket_qua === 'success'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                        }`}
                      >
                        {selectedLog.ket_qua}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Thời điểm: {formatDateTimeVN(selectedLog.thoi_diem)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onCloseDetailModal}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 overflow-y-auto text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] text-slate-400 block">Hành Động</span>
                    <span className="font-bold text-slate-900 dark:text-white mt-0.5 block truncate">
                      {selectedLog.hanh_dong}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] text-slate-400 block">Loại Đối Tượng</span>
                    <span className="font-bold text-slate-900 dark:text-white mt-0.5 block truncate">
                      {TARGET_TYPE_LABELS[selectedLog.loai_doi_tuong] || selectedLog.loai_doi_tuong}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] text-slate-400 block">Kết Quả</span>
                    <span
                      className={`font-bold mt-0.5 block ${
                        String(selectedLog.ket_qua || 'success').toLowerCase() === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {String(selectedLog.ket_qua || 'success').toLowerCase() === 'success'
                        ? 'Thành công'
                        : 'Thất bại'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] text-slate-400 block">Địa Chỉ IP</span>
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white mt-0.5 block truncate">
                      {selectedLog.dia_chi_ip || '127.0.0.1'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] text-slate-400 block">
                      Chủ Thể ({selectedLog.loai_chu_the === 'system' ? 'Hệ thống' : 'Người dùng'})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white mt-0.5 block truncate">
                      {getAuditActorInfo(selectedLog).name}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] text-slate-400 block">Thời Điểm Ghi Nhận</span>
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white mt-0.5 block truncate">
                      {selectedLog.thoi_diem ? new Date(selectedLog.thoi_diem).toLocaleString('vi-VN') : '—'}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-800/70 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Xác Thực Mật Mã Chuỗi Khối (SHA-256 Hash Chain)</span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className="text-slate-400 block">Mã băm mắt xích trước (previousHash):</span>
                      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                        <span>{selectedLog.ma_bam_truoc || '0000000000000000000000000000000000000000000000000000000000000000 (GENESIS)'}</span>
                        {selectedLog.ma_bam_truoc && (
                          <button
                            onClick={() => onCopyToClipboard(selectedLog.ma_bam_truoc || '', 'prevHash')}
                            className="text-slate-400 hover:text-indigo-600 ml-2"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Mã băm bản ghi hiện tại (currentHash):</span>
                      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-indigo-600 dark:text-indigo-400 font-bold break-all">
                        <span>{selectedLog.ma_bam_hien_tai || 'Chưa tính mã băm'}</span>
                        {selectedLog.ma_bam_hien_tai && (
                          <button
                            onClick={() => onCopyToClipboard(selectedLog.ma_bam_hien_tai || '', 'currHash')}
                            className="text-slate-400 hover:text-indigo-600 ml-2"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Target ID:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {selectedLog.doi_tuong_id}
                    </span>
                  </div>
                  {selectedLog.thong_tin_trinh_duyet && (
                    <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                      <span className="text-slate-400 shrink-0">User-Agent:</span>
                      <span className="text-right text-slate-600 dark:text-slate-300 break-all font-mono text-[10px]">
                        {selectedLog.thong_tin_trinh_duyet}
                      </span>
                    </div>
                  )}
                  {selectedLog.ly_do_that_bai && (
                    <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                      <span className="text-rose-500 shrink-0 font-semibold">Lý do thất bại:</span>
                      <span className="text-right text-rose-600 dark:text-rose-400 font-medium break-words">
                        {selectedLog.ly_do_that_bai}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Dữ Liệu Chi Tiết (Event Payload):
                    </span>
                    {selectedLog.chi_tiet && (
                      <button
                        onClick={() =>
                          onCopyToClipboard(JSON.stringify(selectedLog.chi_tiet, null, 2), 'payload')
                        }
                        className="text-xs text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Copy className="w-3 h-3" />
                        Sao chép JSON
                      </button>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto max-h-60 border border-slate-800">
                    {selectedLog.chi_tiet ? (
                      <pre className="whitespace-pre-wrap">
                        {JSON.stringify(selectedLog.chi_tiet, null, 2)}
                      </pre>
                    ) : (
                      <span className="text-slate-500 italic">Không có dữ liệu chi tiết kèm theo.</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
                <Button variant="outline" onClick={onCloseDetailModal}>
                  Đóng Cửa Sổ
                </Button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* MODAL 2: BÁO CÁO ĐỐI SOÁT TOÀN VẸN CHUỖI HASH (SHA-256) */}
      {isIntegrityModalOpen && integrityData && (
        <Portal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 p-6 sm:p-7 animate-in zoom-in-95 duration-200">
              <div className="text-center mb-5">
                <div
                  className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-lg mb-3 ${
                    integrityData.isValid
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 shadow-emerald-500/20'
                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 shadow-rose-500/20'
                  }`}
                >
                  {integrityData.isValid ? (
                    <ShieldCheck className="w-8 h-8" />
                  ) : (
                    <ShieldAlert className="w-8 h-8" />
                  )}
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {integrityData.isValid
                    ? 'Đối Soát Toàn Vẹn Thành Công: An Toàn 100%'
                    : 'Cảnh Báo: Phát Hiện Dị Thường Trong Chuỗi Khối!'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Thời gian kiểm tra: {formatDateTimeVN(integrityData.checkedAt)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5 text-center">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-400 block">Đã Kiểm Tra</span>
                  <span className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 block">
                    {integrityData.totalChecked}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 block">Hợp Lệ</span>
                  <span className="text-lg font-bold text-emerald-700 dark:text-emerald-300 mt-0.5 block">
                    {integrityData.validCount}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                  <span className="text-[11px] text-rose-600 dark:text-rose-400 block">Bị Sửa Đổi</span>
                  <span className="text-lg font-bold text-rose-700 dark:text-rose-300 mt-0.5 block">
                    {integrityData.tamperedCount}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 block">Đứt Gãy Chuỗi</span>
                  <span className="text-lg font-bold text-amber-700 dark:text-amber-300 mt-0.5 block">
                    {integrityData.brokenChainCount}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-2 mb-5">
                <div>
                  <span className="text-slate-400 block">Mã băm khối khởi nguyên (Genesis Hash):</span>
                  <code className="text-[10px] font-mono text-slate-600 dark:text-slate-300 block truncate">
                    {integrityData.genesisHash}
                  </code>
                </div>
                {integrityData.latestHash && (
                  <div>
                    <span className="text-slate-400 block">Mã băm đỉnh chuỗi gần nhất (Latest Block Hash):</span>
                    <code className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 font-bold block truncate">
                      {integrityData.latestHash}
                    </code>
                  </div>
                )}
              </div>

              {integrityData.tamperedLogs && integrityData.tamperedLogs.length > 0 && (
                <div className="mb-5">
                  <span className="text-xs font-bold text-rose-600 mb-1.5 block">
                    Danh Sách Bản Ghi Bị Can Thiệp:
                  </span>
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {integrityData.tamperedLogs.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300"
                      >
                        <div className="font-bold">
                          #{item.id} - {item.action} ({formatDateTimeVN(item.timestamp)})
                        </div>
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                          {item.reason}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <Button onClick={onCloseIntegrityModal} className="w-full sm:w-auto">
                  Đóng Báo Cáo
                </Button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
};
