import React from 'react';
import { X, Trash2, Loader2, FileText, Upload, Database, Download } from 'lucide-react';
import type { AIDocumentItem } from '@/services/troLyAi.api';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface KhungTaiLieuRagAiProps {
  userId?: string;
  ragDocuments: AIDocumentItem[];
  canUploadSchoolWide: boolean;
  isLoadingDocs: boolean;
  isUploadingRag: boolean;
  ragUploadScope: 'ca_nhan' | 'toan_truong';
  setRagUploadScope: (v: 'ca_nhan' | 'toan_truong') => void;
  ragFileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadRagDocument: (file: File) => void;
  onDeleteRagDocument: (docId: string, title: string, e: React.MouseEvent) => void;
  onOpenOrDownloadRagDoc: (doc: AIDocumentItem, e: React.MouseEvent) => void;
  onClosePanel: () => void;
}

/**
 * Panel Kho Tài Liệu RAG (Read-only cho Giảng viên; chỉ Admin/BGH/TCCB/Đào tạo được nạp/xóa)
 */
export const KhungTaiLieuRagAi: React.FC<KhungTaiLieuRagAiProps> = ({
  userId,
  ragDocuments,
  canUploadSchoolWide,
  isLoadingDocs,
  isUploadingRag,
  ragUploadScope,
  setRagUploadScope,
  ragFileInputRef,
  onUploadRagDocument,
  onDeleteRagDocument,
  onOpenOrDownloadRagDoc,
  onClosePanel,
}) => {
  return (
    <div className="bg-blue-50/40 dark:bg-slate-900/95 border-b border-blue-100 dark:border-slate-800 px-3.5 py-2.5 space-y-2">
      {canUploadSchoolWide && (
        <input
          ref={ragFileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt,.md"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadRagDocument(file);
          }}
          className="hidden"
        />
      )}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
            <Database className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Kho tri thức RAG ({ragDocuments.length})</span>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            {canUploadSchoolWide
              ? 'AI tự phân tích câu hỏi & tự tra cứu các tài liệu phù hợp bên dưới.'
              : 'Tài liệu quy chế chính thống của trường (AI tự tra cứu khi trả lời).'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {canUploadSchoolWide && (
            <>
              <CustomSelect
                value={ragUploadScope}
                onChange={(e) => setRagUploadScope(e.target.value as 'ca_nhan' | 'toan_truong')}
                className="text-[10px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                title="Phạm vi lưu tài liệu mới tải lên"
              >
                <option value="toan_truong">Toàn trường</option>
                <option value="ca_nhan">Cá nhân</option>
              </CustomSelect>
              <button
                type="button"
                disabled={isUploadingRag}
                onClick={() => ragFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[10px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                {isUploadingRag ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                <span>Tải lên</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClosePanel}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer"
            title="Đóng kho tài liệu"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isLoadingDocs ? (
        <div className="py-3 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
          <span>Đang tải danh sách tài liệu RAG...</span>
        </div>
      ) : ragDocuments.length === 0 ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 py-2 text-center">
          {canUploadSchoolWide ? (
            <>
              Chưa có tài liệu nào. Hãy bấm <strong>Tải lên</strong> (PDF, Word, TXT, MD) để AI tự tra cứu khi cần.
            </>
          ) : (
            'Chưa có tài liệu quy chế nào trong kho. Bạn vẫn có thể đính kèm tệp trực tiếp tại ô chat để AI phân tích.'
          )}
        </p>
      ) : (
        <div className="max-h-[145px] overflow-y-auto space-y-1 pr-1">
          {ragDocuments.map((doc) => {
            const ownerId =
              typeof doc.nguoi_tai_id === 'string'
                ? doc.nguoi_tai_id
                : doc.nguoi_tai_id?.id;
            const canDeleteDoc =
              canUploadSchoolWide &&
              (doc.pham_vi === 'toan_truong' || (ownerId && String(ownerId) === String(userId || '')));
            return (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {doc.tieu_de}
                    </p>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
                      <span>{doc.pham_vi === 'toan_truong' ? 'Toàn trường' : 'Cá nhân'}</span>
                      <span>•</span>
                      <span>{doc.tong_so_doan || 0} đoạn</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => onOpenOrDownloadRagDoc(doc, e)}
                    title={
                      String(doc.loai_tep || '').toLowerCase() === 'pdf'
                        ? 'Mở xem file PDF gốc'
                        : 'Tải file gốc về máy'
                    }
                    className="p-1 text-slate-400 hover:text-blue-600 rounded-md transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {canDeleteDoc && (
                    <button
                      type="button"
                      onClick={(e) => onDeleteRagDocument(doc.id, doc.tieu_de, e)}
                      title="Xóa tài liệu khỏi kho RAG"
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
