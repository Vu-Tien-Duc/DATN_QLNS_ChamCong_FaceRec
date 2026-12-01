import React from 'react';
import { Loader2, FileText, Download, ExternalLink, X } from 'lucide-react';
import { AIDocumentDetail, AIDocumentItem } from '../../../services/troLyAi.api';
import { Portal } from '../../../components/chung/CongDichChuyen';
import { formatBytes } from '../../../hooks/useQuanLyAiVaTaiLieuRag';

interface ModalChiTietTaiLieuRagProps {
  selectedDocDetail: AIDocumentDetail;
  loadingDocDetail: boolean;
  docModalTab: 'preview' | 'chunks';
  setDocModalTab: (tab: 'preview' | 'chunks') => void;
  previewBlobUrl: string | null;
  previewTextContent: string | null;
  loadingFilePreview: boolean;
  previewFileError: string | null;
  downloadingDocId: string | null;
  onClose: () => void;
  onDownload: (doc: AIDocumentItem) => void;
}

export const ModalChiTietTaiLieuRag: React.FC<ModalChiTietTaiLieuRagProps> = ({
  selectedDocDetail,
  loadingDocDetail,
  docModalTab,
  setDocModalTab,
  previewBlobUrl,
  previewTextContent,
  loadingFilePreview,
  previewFileError,
  downloadingDocId,
  onClose,
  onDownload,
}) => (
  <Portal>
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {selectedDocDetail.tieu_de}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {selectedDocDetail.ten_tep_goc} • {selectedDocDetail.tong_so_doan || 0} phân đoạn •{' '}
                {formatBytes(selectedDocDetail.kich_thuoc_byte)}
                {(selectedDocDetail as any).nguoi_tai?.ho_ten ||
                (typeof selectedDocDetail.nguoi_tai_id === 'object' &&
                  selectedDocDetail.nguoi_tai_id?.ho_ten)
                  ? ` • Người tải: ${
                      (selectedDocDetail as any).nguoi_tai?.ho_ten ||
                      (typeof selectedDocDetail.nguoi_tai_id === 'object'
                        ? selectedDocDetail.nguoi_tai_id?.ho_ten
                        : '')
                    }`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {previewBlobUrl && (
              <a
                href={previewBlobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Mở tệp PDF ở tab mới"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mở tab mới</span>
              </a>
            )}
            <button
              type="button"
              disabled={downloadingDocId === selectedDocDetail.id}
              onClick={() => onDownload(selectedDocDetail)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {downloadingDocId === selectedDocDetail.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Tải file gốc</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setDocModalTab('preview')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
              docModalTab === 'preview'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-800/70'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Xem tài liệu ({String(selectedDocDetail.loai_tep || '').toUpperCase()})
          </button>
          <button
            type="button"
            onClick={() => setDocModalTab('chunks')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
              docModalTab === 'chunks'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-800/70'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Phân đoạn RAG &amp; Kỹ thuật ({selectedDocDetail.tong_so_doan || 0})
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 text-xs flex-1">
          {docModalTab === 'preview' ? (
            loadingFilePreview ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>Đang tải tệp gốc từ MinIO...</span>
              </div>
            ) : String(selectedDocDetail.loai_tep || '').toLowerCase() === 'pdf' && previewBlobUrl ? (
              <iframe
                src={previewBlobUrl}
                title={selectedDocDetail.tieu_de}
                className="w-full h-[64vh] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950"
              />
            ) : previewTextContent !== null ? (
              <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed font-sans max-h-[64vh] overflow-y-auto">
                {previewTextContent}
              </pre>
            ) : (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {previewFileError
                        ? previewFileError
                        : `Tệp Word (.${selectedDocDetail.loai_tep}) được lưu trữ trên MinIO — trình duyệt không xem trực tiếp định dạng Word gốc.`}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Bạn có thể tải tệp gốc về mở bằng Microsoft Word hoặc xem nhanh phần văn bản đã trích xuất ngay bên dưới.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingDocId === selectedDocDetail.id}
                    onClick={() => onDownload(selectedDocDetail)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải {selectedDocDetail.ten_tep_goc}</span>
                  </button>
                </div>

                {loadingDocDetail ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tải nội dung văn bản...</span>
                  </div>
                ) : selectedDocDetail.xem_truoc_phan_doan?.length ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 max-h-[52vh] overflow-y-auto">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
                      Bản đọc nhanh văn bản trích xuất
                    </span>
                    <div className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                      {selectedDocDetail.xem_truoc_phan_doan.map((c) => c.noi_dung_chunk).join('\n\n')}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          ) : (
            <>
              {selectedDocDetail.trang_thai === 'loi' && selectedDocDetail.thong_bao_loi && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300">
                  <span className="font-bold block mb-0.5">Thông báo lỗi trích xuất / embedding:</span>
                  {selectedDocDetail.thong_bao_loi}
                </div>
              )}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                <div>
                  <span className="text-slate-400 font-sans block">MIME Type &amp; Dung lượng:</span>
                  <span className="text-slate-700 dark:text-slate-200">
                    {selectedDocDetail.mime_type || '—'} • {formatBytes(selectedDocDetail.kich_thuoc_byte)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans block">SHA-256:</span>
                  <span className="text-slate-700 dark:text-slate-200 break-all">
                    {selectedDocDetail.ma_bam_sha256 || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans block">Ngày tải lên:</span>
                  <span className="text-slate-700 dark:text-slate-200">
                    {selectedDocDetail.tao_luc
                      ? new Date(selectedDocDetail.tao_luc).toLocaleString('vi-VN')
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans block">Cập nhật gần nhất:</span>
                  <span className="text-slate-700 dark:text-slate-200">
                    {selectedDocDetail.cap_nhat_luc
                      ? new Date(selectedDocDetail.cap_nhat_luc).toLocaleString('vi-VN')
                      : '—'}
                  </span>
                </div>
                {(selectedDocDetail as any).duong_dan && (
                  <div className="sm:col-span-2">
                    <span className="text-slate-400 font-sans block">Object Key (MinIO / S3):</span>
                    <span className="text-slate-700 dark:text-slate-200 break-all">
                      {(selectedDocDetail as any).duong_dan}
                    </span>
                  </div>
                )}
              </div>
              {selectedDocDetail.tom_tat && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-white block mb-1">
                    Tóm tắt tài liệu:
                  </span>
                  {selectedDocDetail.tom_tat}
                </div>
              )}

              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>
                  Các phân đoạn vector ({selectedDocDetail.xem_truoc_phan_doan?.length || 0}/
                  {selectedDocDetail.tong_so_doan || 0})
                </span>
                {selectedDocDetail.mo_hinh_embedding && (
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedDocDetail.mo_hinh_embedding}
                  </span>
                )}
              </div>

              {loadingDocDetail ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tải phân đoạn nội dung...</span>
                </div>
              ) : !selectedDocDetail.xem_truoc_phan_doan?.length ? (
                <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  Chưa có phân đoạn nội dung nào được lưu cho tài liệu này.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDocDetail.xem_truoc_phan_doan.map((chunk) => (
                    <div
                      key={chunk.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-brand-700 dark:text-brand-300">
                        <span>Đoạn #{Number(chunk.thu_tu ?? 0) + 1}</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {chunk.so_tu || 0} từ
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {chunk.noi_dung_chunk}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  </Portal>
);
