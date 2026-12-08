import React from 'react';
import {
  Database,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  Download,
} from 'lucide-react';
import { Card, CardContent } from '../../../components/chung/TheThongTin';
import { Button } from '../../../components/chung/NutBam';
import {
  useQuanLyAiVaTaiLieuRag,
  formatBytes,
} from '../../../hooks/useQuanLyAiVaTaiLieuRag';
import { KhungCauHinhModelAi } from './KhungCauHinhModelAi';
import { ModalChiTietTaiLieuRag } from './ModalChiTietTaiLieuRag';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
export const QuanLyAiVaTaiLieuRag: React.FC = () => {
  const {
    providers,
    defaultProvider,
    setDefaultProvider,
    geminiKey,
    setGeminiKey,
    geminiModel,
    setGeminiModel,
    groqKey,
    setGroqKey,
    groqModel,
    setGroqModel,
    deepseekKey,
    setDeepseekKey,
    deepseekModel,
    setDeepseekModel,
    configuredMasks,
    setDirtyKeys,
    pendingClearKeys,
    setPendingClearKeys,
    showKeys,
    loadingRevealKeys,
    savingAiConfig,
    documents,
    loadingDocs,
    uploadingDoc,
    uploadScope,
    setUploadScope,
    selectedDocDetail,
    loadingDocDetail,
    docModalTab,
    setDocModalTab,
    previewBlobUrl,
    previewTextContent,
    loadingFilePreview,
    previewFileError,
    downloadingDocId,
    fileInputRef,
    handleToggleShowKeys,
    getKeyInputValue,
    handleSaveAiConfig,
    handleUploadDocument,
    closeDocumentModal,
    handleDownloadDocument,
    handleDeleteDocument,
    handleViewDocumentChunks,
  } = useQuanLyAiVaTaiLieuRag();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
      <KhungCauHinhModelAi
        providers={providers}
        defaultProvider={defaultProvider}
        setDefaultProvider={setDefaultProvider}
        geminiKey={geminiKey}
        setGeminiKey={setGeminiKey}
        geminiModel={geminiModel}
        setGeminiModel={setGeminiModel}
        groqKey={groqKey}
        setGroqKey={setGroqKey}
        groqModel={groqModel}
        setGroqModel={setGroqModel}
        deepseekKey={deepseekKey}
        setDeepseekKey={setDeepseekKey}
        deepseekModel={deepseekModel}
        setDeepseekModel={setDeepseekModel}
        configuredMasks={configuredMasks}
        setDirtyKeys={setDirtyKeys}
        pendingClearKeys={pendingClearKeys}
        setPendingClearKeys={setPendingClearKeys}
        showKeys={showKeys}
        loadingRevealKeys={loadingRevealKeys}
        savingAiConfig={savingAiConfig}
        onToggleShowKeys={handleToggleShowKeys}
        getKeyInputValue={getKeyInputValue}
        onSubmit={handleSaveAiConfig}
      />

      {/* 2. Quản lý Kho Tài Liệu Tri Thức RAG */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Kho Tài Liệu Tri Thức RAG ({documents.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nạp quy chế, văn bản PDF/Word để Trợ lý AI tự động tra cứu &amp; trích dẫn
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <CustomSelect
                value={uploadScope}
                onChange={(e) => setUploadScope(e.target.value as 'toan_truong' | 'ca_nhan')}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5"
              >
                <option value="toan_truong">Phạm vi: Toàn trường</option>
                <option value="ca_nhan">Phạm vi: Cá nhân</option>
              </CustomSelect>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadDocument(f);
                }}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                disabled={uploadingDoc}
                onClick={() => fileInputRef.current?.click()}
                leftIcon={
                  uploadingDoc ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )
                }
              >
                {uploadingDoc ? 'Đang băm vector...' : 'Tải Tài Liệu RAG'}
              </Button>
            </div>
          </div>

          {loadingDocs ? (
            <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Đang tải danh sách tài liệu RAG...
            </div>
          ) : documents.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500">
              Chưa có tài liệu nào trong Kho tri thức RAG. Hãy nhấn <strong>Tải Tài Liệu RAG</strong> để nạp PDF, Word hoặc TXT.
            </div>
          ) : (
            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
              {documents.map((doc) => {
                const chunkCount = Number(doc.tong_so_doan ?? (doc as any).so_doan ?? 0);
                return (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {doc.trang_thai === 'loi' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        )}
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {doc.tieu_de}
                        </p>
                      </div>
                      <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                            doc.pham_vi === 'toan_truong'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {doc.pham_vi === 'toan_truong' ? 'Toàn trường' : 'Cá nhân'}
                        </span>
                        <span>•</span>
                        <span className="uppercase font-mono font-semibold">{doc.loai_tep}</span>
                        {doc.mime_type && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[10px]">{doc.mime_type}</span>
                          </>
                        )}
                        {chunkCount > 0 && (
                          <>
                            <span>•</span>
                            <span>{chunkCount} đoạn vector</span>
                          </>
                        )}
                        <span>•</span>
                        <span>{formatBytes(doc.kich_thuoc_byte)}</span>
                        {doc.ma_bam_sha256 && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[10px]" title={`SHA-256: ${doc.ma_bam_sha256}`}>
                              SHA: {doc.ma_bam_sha256.slice(0, 10)}…
                            </span>
                          </>
                        )}
                        {((doc as any).nguoi_tai?.ho_ten ||
                          (typeof doc.nguoi_tai_id === 'object' && doc.nguoi_tai_id?.ho_ten)) && (
                          <>
                            <span>•</span>
                            <span>
                              Người tải:{' '}
                              {(doc as any).nguoi_tai?.ho_ten ||
                                (typeof doc.nguoi_tai_id === 'object' ? doc.nguoi_tai_id?.ho_ten : '')}
                            </span>
                          </>
                        )}
                      </div>
                      {doc.trang_thai === 'loi' && doc.thong_bao_loi && (
                        <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1">
                          Lỗi xử lý: {doc.thong_bao_loi}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleViewDocumentChunks(doc)}
                        title="Xem nội dung tài liệu"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={downloadingDocId === doc.id}
                        onClick={() => handleDownloadDocument(doc)}
                        title="Tải tệp gốc (PDF / Word / TXT)"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {downloadingDocId === doc.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(doc)}
                        title="Xóa tài liệu RAG"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {selectedDocDetail && (
        <ModalChiTietTaiLieuRag
          selectedDocDetail={selectedDocDetail}
          loadingDocDetail={loadingDocDetail}
          docModalTab={docModalTab}
          setDocModalTab={setDocModalTab}
          previewBlobUrl={previewBlobUrl}
          previewTextContent={previewTextContent}
          loadingFilePreview={loadingFilePreview}
          previewFileError={previewFileError}
          downloadingDocId={downloadingDocId}
          onClose={closeDocumentModal}
          onDownload={handleDownloadDocument}
        />
      )}
    </div>
  );
};
