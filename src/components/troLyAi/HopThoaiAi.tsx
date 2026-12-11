import React from 'react';
import {
  Bot,
  MessageSquare,
  X,
  Send,
  Trash2,
  Sparkles,
  Loader2,
  FileText,
  Paperclip,
  Database,
  Check,
  Copy,
  Maximize2,
  Minimize2,
  Image as ImageIcon,
} from 'lucide-react';
import { useHopThoaiAi } from '@/hooks/useHopThoaiAi';
import {
  MODE_LABEL_MAP,
  AUTO_QUICK_PROMPTS,
  formatBytesShort,
} from './troLyAi.helpers';
import { MarkdownContent } from './NoiDungMarkdownAi';
import { KhungTaiLieuRagAi } from './KhungTaiLieuRagAi';

export const AiChatBox: React.FC = () => {
  const {
    user,
    isOpen,
    setIsOpen,
    isExpanded,
    setIsExpanded,
    inputMessage,
    setInputMessage,
    messages,
    isLoading,
    showPrompts,
    setShowPrompts,
    streamingMessageId,
    streamStatusText,
    copiedMsgId,
    pendingFile,
    pendingPreviewUrl,
    isPendingImage,
    ragDocuments,
    canUploadSchoolWide,
    showRagPanel,
    setShowRagPanel,
    isLoadingDocs,
    isUploadingRag,
    ragUploadScope,
    setRagUploadScope,
    messagesEndRef,
    textareaRef,
    chatFileInputRef,
    ragFileInputRef,
    clearPendingAttachment,
    handleChatFileChange,
    handlePaste,
    handleUploadRagDocument,
    handleDeleteRagDocument,
    handleOpenOrDownloadRagDoc,
    handleSendMessage,
    handleKeyDown,
    handleClearHistory,
    handleCopyMessage,
  } = useHopThoaiAi();

  return (
    <>
      {/* 1. Nút Mở Box Chat Nổi (Góc dưới bên phải) */}
      {!isOpen && (
        <div className="fixed bottom-[76px] right-4 lg:bottom-6 lg:right-6 z-40 flex items-center">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="group relative flex h-12 w-12 sm:h-[52px] sm:w-[52px] items-center justify-center rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-600/25 ring-1 ring-black/5 transition-all hover:scale-105 active:scale-95 cursor-pointer"
            aria-label="Mở Trợ lý AI"
          >
            <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6" />

            {/* Chấm xanh trạng thái trực tuyến */}
            <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3 pointer-events-none">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-white dark:border-slate-900" />
            </span>

            {/* Tooltip khi hover trên desktop */}
            <span className="hidden sm:flex absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium rounded-lg shadow-md opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none whitespace-nowrap">
              Trợ lý AI
            </span>
          </button>
        </div>
      )}

      {/* 2. Cửa Sổ Chat Floating Window */}
      {isOpen && (
        <div
          className={`fixed inset-x-2 bottom-2 sm:inset-x-auto sm:bottom-6 sm:right-6 z-[60] max-h-[88dvh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-all duration-200 animate-in fade-in zoom-in-95 ${
            isExpanded
              ? 'h-[calc(100dvh-16px)] sm:w-[min(760px,92vw)] sm:h-[86vh] sm:max-h-[820px]'
              : 'h-[min(620px,calc(100dvh-20px))] sm:w-[440px] sm:h-[600px] sm:max-h-[calc(100vh-40px)]'
          }`}
        >
          {/* Header Tối Giản */}
          <div className="px-3.5 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
                  Trợ lý AI
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowRagPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  showRagPanel
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
                title={
                  canUploadSchoolWide
                    ? 'Mở Kho tài liệu RAG để tải lên, xem hoặc xóa tài liệu tham chiếu'
                    : 'Xem tài liệu quy chế trong Kho RAG của trường'
                }
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>RAG ({ragDocuments.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? 'Thu gọn khung chat' : 'Mở rộng khung chat'}
                className="hidden sm:inline-flex p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleClearHistory}
                title="Xóa lịch sử chat"
                className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng cửa sổ"
                className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Panel Kho Tài Liệu RAG */}
          {showRagPanel && (
            <KhungTaiLieuRagAi
              userId={user?.id}
              ragDocuments={ragDocuments}
              canUploadSchoolWide={canUploadSchoolWide}
              isLoadingDocs={isLoadingDocs}
              isUploadingRag={isUploadingRag}
              ragUploadScope={ragUploadScope}
              setRagUploadScope={setRagUploadScope}
              ragFileInputRef={ragFileInputRef}
              onUploadRagDocument={handleUploadRagDocument}
              onDeleteRagDocument={handleDeleteRagDocument}
              onOpenOrDownloadRagDoc={handleOpenOrDownloadRagDoc}
              onClosePanel={() => setShowRagPanel(false)}
            />
          )}

          {/* Danh Sách Tin Nhắn */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3.5 sm:space-y-4 bg-slate-50/50 dark:bg-slate-950/40">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2 sm:gap-2.5 min-w-0 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  {!isUser && (
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  )}

                  <div
                    className={`min-w-0 flex flex-col ${
                      isUser ? 'max-w-[88%] sm:max-w-[85%] items-end' : 'max-w-[calc(100%-2.25rem)] sm:max-w-[85%] items-start'
                    }`}
                  >
                    {/* Hiển thị tệp đính kèm trong tin nhắn người dùng */}
                    {isUser && msg.attachmentPreview && (
                      <div className="mb-1.5">
                        {msg.attachmentPreview.type === 'image' && msg.attachmentPreview.imageUrl ? (
                          <img
                            src={msg.attachmentPreview.imageUrl}
                            alt={msg.attachmentPreview.name}
                            className="max-h-40 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs object-contain bg-white"
                          />
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300">
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[200px] font-medium">
                              {msg.attachmentPreview.name}
                            </span>
                            {msg.attachmentPreview.size && (
                              <span className="text-[10px] opacity-75">
                                ({formatBytesShort(msg.attachmentPreview.size)})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-full overflow-hidden [overflow-wrap:anywhere] break-words px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-2xl text-[13px] sm:text-sm leading-relaxed ${
                        isUser
                          ? 'bg-blue-600 text-white rounded-tr-sm shadow-xs'
                          : msg.isError
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-tl-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-tl-sm shadow-xs'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap [overflow-wrap:anywhere] break-words">{msg.content}</p>
                      ) : (
                        <div className="min-w-0 max-w-full">
                          <MarkdownContent content={msg.content} />
                          {streamingMessageId === msg.id && (
                            <span className="inline-block w-1.5 h-3.5 bg-blue-600 dark:bg-blue-400 animate-pulse rounded-xs align-middle ml-1" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Nguồn trích dẫn RAG (đã gom nhóm duy nhất theo từng tài liệu) */}
                    {!isUser && msg.sources && msg.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5 max-w-full">
                        {msg.sources.map((src, sIdx) => (
                          <span
                            key={`${src.documentId}-${sIdx}`}
                            className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70 text-[10px] font-medium"
                          >
                            <FileText className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate max-w-[150px] sm:max-w-[180px]">{src.title}</span>
                            {src.chunkCount && src.chunkCount > 1 && (
                              <span className="font-mono opacity-80 shrink-0">({src.chunkCount} đoạn)</span>
                            )}
                            {src.page && <span className="font-mono opacity-80 shrink-0">Tr.{src.page}</span>}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 mt-1 px-1 text-[10px] text-slate-400 font-mono">
                      <span>{msg.timestamp}</span>
                      {!isUser && msg.mode && MODE_LABEL_MAP[msg.mode] && (
                        <>
                          <span>•</span>
                          <span className="font-sans font-medium text-blue-600/80 dark:text-blue-400/80">
                            {MODE_LABEL_MAP[msg.mode]}
                          </span>
                        </>
                      )}
                      {msg.provider && msg.provider !== 'ntu_ai_hub' && (
                        <>
                          <span>•</span>
                          <span className="uppercase tracking-wider">
                            {msg.provider === 'offline_mock'
                              ? 'Offline CSDL'
                              : msg.model
                                ? `${msg.provider} (${msg.model})`
                                : msg.provider}
                          </span>
                        </>
                      )}
                      {!isUser && msg.id !== 'welcome' && streamingMessageId !== msg.id && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          title="Sao chép câu trả lời"
                          className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 font-sans transition-colors cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-2.5 h-2.5 text-emerald-600" />
                              <span className="text-emerald-600 font-medium">Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-2.5 h-2.5" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    {!isUser && (msg.response_mode === 'offline_mock' || msg.provider === 'offline_mock') && (
                      <div className="mt-1 max-w-full [overflow-wrap:anywhere] break-words px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-[10px] text-amber-800 dark:text-amber-300 space-y-0.5">
                        <div className="font-semibold">
                          Đang ở chế độ dự phòng ngoại tuyến — API AI ngoài tạm không khả dụng (chỉ dùng dữ liệu CSDL/RAG thực tế).
                        </div>
                        {Array.isArray(msg.fallbackErrors) &&
                          msg.fallbackErrors.map((fe, fIdx) => (
                            <div key={fIdx} className="truncate" title={fe.error}>
                              • <strong className="uppercase">{fe.provider}</strong>: {fe.error}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Trạng thái đang tải (chỉ hiện trước khi nhận chunk chữ đầu tiên) */}
            {isLoading && !streamingMessageId && (
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 text-slate-500 dark:text-slate-400">
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <div className="min-w-0 max-w-[calc(100%-2.25rem)] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-2xl rounded-tl-sm shadow-xs flex items-center gap-2 text-xs">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
                  <span className="[overflow-wrap:anywhere] break-words">{streamStatusText || 'Trợ lý AI đang xử lý ngữ cảnh & kết nối phản hồi...'}</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Gợi Ý Câu Hỏi Nhanh (Quick Prompts) — Dàn đều wrap hết tất cả chip không bị che */}
          {showPrompts && !showRagPanel && AUTO_QUICK_PROMPTS.length > 0 && !pendingFile && (
            <div className="px-3.5 py-2.5 bg-slate-50/90 dark:bg-slate-850/80 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 mb-1.5">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>Gợi ý nhanh:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AUTO_QUICK_PROMPTS.map((promptText, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(promptText)}
                    disabled={isLoading}
                    className="text-left text-[11px] bg-white dark:bg-slate-800 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 px-2.5 py-1 rounded-full transition-colors shadow-2xs cursor-pointer"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Xem trước Tệp Đính Kèm + Gợi ý thao tác nhanh cho Ảnh / PDF / Word */}
          {pendingFile && (
            <div className="px-3 py-2 bg-blue-50/70 dark:bg-blue-950/30 border-t border-blue-100 dark:border-blue-900/60 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {isPendingImage && pendingPreviewUrl ? (
                    <img
                      src={pendingPreviewUrl}
                      alt={pendingFile.name}
                      className="w-10 h-10 rounded-lg object-cover border border-blue-200 dark:border-blue-800 shrink-0 bg-white"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {pendingFile.name}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      {isPendingImage ? <ImageIcon className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                      <span>{isPendingImage ? 'Ảnh OCR / Dịch' : 'Tài liệu phân tích'}</span>
                      <span>•</span>
                      <span>{formatBytesShort(pendingFile.size)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isPendingImage && canUploadSchoolWide && (
                    <button
                      type="button"
                      disabled={isUploadingRag}
                      onClick={() => handleUploadRagDocument(pendingFile)}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-700 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 transition-colors cursor-pointer"
                      title="Lưu tài liệu này vào Kho tri thức RAG để hỏi đáp nhiều lần"
                    >
                      + Lưu Kho RAG
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearPendingAttachment}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    title="Gỡ tệp đính kèm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(isPendingImage
                  ? [
                      'Đọc chữ trong ảnh và dịch sang Tiếng Việt',
                      'Trích xuất nguyên văn văn bản từ ảnh',
                      'Tóm tắt nội dung chính trong ảnh',
                    ]
                  : [
                      'Phân tích & rút gọn 5 ý chính của tài liệu này',
                      'Lập dàn ý chi tiết từ tài liệu này',
                      'Lọc các mốc thời gian & điều kiện quan trọng',
                    ]
                ).map((quickAction) => (
                  <button
                    key={quickAction}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleSendMessage(quickAction)}
                    className="text-[11px] bg-white dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 rounded-full transition-colors cursor-pointer"
                  >
                    {quickAction}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input & Gửi Tin Nhắn */}
          <div className="p-2.5 sm:p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 rounded-b-2xl sm:rounded-b-3xl shrink-0">
            <input
              ref={chatFileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf,.doc,.docx,.txt,.md"
              onChange={handleChatFileChange}
              className="hidden"
            />
            <div className="relative flex items-end bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-1.5 border border-slate-200 dark:border-slate-700 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
              <button
                type="button"
                onClick={() => chatFileInputRef.current?.click()}
                disabled={isLoading}
                title="Đính kèm Ảnh (OCR/Dịch) hoặc Tài liệu (PDF, Word, TXT)"
                className="p-2 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 rounded-xl transition-colors shrink-0 cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <textarea
                ref={textareaRef}
                name="ntu-ai-prompt"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                rows={1}
                autoComplete="off"
                data-gramm="false"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-autocomplete="none"
                data-ms-editor="false"
                placeholder={
                  pendingFile
                    ? 'Nhập yêu cầu xử lý tệp hoặc nhấn Gửi ngay...'
                    : 'Nhập câu hỏi hoặc dán ảnh (Ctrl+V)...'
                }
                className="flex-1 bg-transparent border-0 outline-none resize-none px-1.5 py-1 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 max-h-24 min-h-[32px]"
              />

              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={(!inputMessage.trim() && !pendingFile) || isLoading}
                className={`p-2 rounded-xl transition-all flex-shrink-0 cursor-pointer ${
                  (inputMessage.trim() || pendingFile) && !isLoading
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    : 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
                aria-label="Gửi tin nhắn"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-end text-[11px] px-1">
              <button
                type="button"
                onClick={() => setShowPrompts((p) => !p)}
                className="text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                {showPrompts ? 'Thu gọn gợi ý' : 'Hiện gợi ý'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
