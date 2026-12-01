import React, { useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { aiApi, AIChatMessage, AIDocumentItem } from '@/services/troLyAi.api';
import { useAuthStore } from '@/stores/useXacThucStore';
import {
  getHistoryStorageKey,
  loadStoredMessages,
  saveStoredMessages,
} from '@/components/troLyAi/troLyAi.helpers';

/**
 * Custom hook quản lý trạng thái, streaming chat, đính kèm tệp và Kho tài liệu RAG cho Trợ lý AI NTU
 */
export function useHopThoaiAi() {
  const { user } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [messages, setMessages] = useState<AIChatMessage[]>(() => loadStoredMessages(user?.id));
  const [isLoading, setIsLoading] = useState(false);
  const [showPrompts, setShowPrompts] = useState(() => loadStoredMessages(user?.id).length === 0);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [streamStatusText, setStreamStatusText] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Đính kèm tệp trực tiếp trong tin nhắn (Ảnh OCR / PDF / Word)
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  // Kho tài liệu RAG (AI tự động tra cứu khi câu hỏi liên quan)
  const [ragDocuments, setRagDocuments] = useState<AIDocumentItem[]>([]);
  const [canUploadSchoolWide, setCanUploadSchoolWide] = useState(false);
  const [showRagPanel, setShowRagPanel] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isUploadingRag, setIsUploadingRag] = useState(false);
  const [ragUploadScope, setRagUploadScope] = useState<'ca_nhan' | 'toan_truong'>('toan_truong');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);
  const ragFileInputRef = useRef<HTMLInputElement>(null);
  const createdBlobUrlsRef = useRef<string[]>([]);
  const lastUserIdRef = useRef<string | undefined>(user?.id);
  const chatAbortControllerRef = useRef<AbortController | null>(null);

  const isPendingImage = Boolean(pendingFile && pendingFile.type.startsWith('image/'));

  // Scroll xuống cuối tin nhắn
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  const revokeAllSessionBlobUrls = useCallback(() => {
    createdBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    createdBlobUrlsRef.current = [];
  }, []);

  // Chỉ thu hồi toàn bộ ObjectURL và hủy luồng chat khi unmount component
  useEffect(() => {
    return () => {
      chatAbortControllerRef.current?.abort();
      revokeAllSessionBlobUrls();
    };
  }, [revokeAllSessionBlobUrls]);

  // Lắng nghe sự kiện mở nhanh Trợ lý AI & Kho tài liệu RAG từ Sidebar
  useEffect(() => {
    const handleOpenFromSidebar = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      setIsOpen(true);
      if (detail?.openRag) {
        setShowRagPanel(true);
      }
    };
    window.addEventListener('ntu:open-ai-hub', handleOpenFromSidebar);
    return () => window.removeEventListener('ntu:open-ai-hub', handleOpenFromSidebar);
  }, []);

  // Chuyển hoặc khôi phục lịch sử riêng theo từng tài khoản khi đăng nhập / đăng xuất
  useEffect(() => {
    if (lastUserIdRef.current !== user?.id) {
      lastUserIdRef.current = user?.id;
      revokeAllSessionBlobUrls();
      const restored = loadStoredMessages(user?.id);
      setMessages(restored);
      setRagDocuments([]);
      setPendingFile(null);
      setPendingPreviewUrl(null);
      setShowPrompts(restored.length === 0);
    }
  }, [user?.id, revokeAllSessionBlobUrls]);

  // Lưu tự động lịch sử trò chuyện riêng theo tài khoản đang đăng nhập
  useEffect(() => {
    if (!streamingMessageId && user?.id) {
      saveStoredMessages(user.id, messages);
    }
  }, [messages, streamingMessageId, user?.id]);

  // Tải danh sách tài liệu RAG khi mở hộp thoại chat
  const fetchRagDocuments = useCallback(async () => {
    if (!user) return;
    setIsLoadingDocs(true);
    try {
      const docRes = await aiApi.getDocuments().catch(() => null);
      if (docRes?.success && docRes.data) {
        setRagDocuments(docRes.data.documents || []);
        setCanUploadSchoolWide(Boolean(docRes.data.canUploadSchoolWide));
      }
    } catch (err) {
      console.warn('Không thể tải dữ liệu tài liệu RAG:', err);
    } finally {
      setIsLoadingDocs(false);
    }
  }, [user]);

  useEffect(() => {
    if (isOpen && user) {
      fetchRagDocuments();
    }
  }, [isOpen, user, fetchRagDocuments]);

  const clearPendingAttachment = () => {
    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
      createdBlobUrlsRef.current = createdBlobUrlsRef.current.filter((u) => u !== pendingPreviewUrl);
    }
    setPendingFile(null);
    setPendingPreviewUrl(null);
    if (chatFileInputRef.current) {
      chatFileInputRef.current.value = '';
    }
  };

  const attachChatFile = (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Dung lượng tệp vượt quá giới hạn cho phép (tối đa 10MB).');
      return;
    }

    const lowerName = file.name.toLowerCase();
    const validExt = /\.(png|jpe?g|webp|pdf|docx?|txt|md)$/i.test(lowerName) || file.type.startsWith('image/');
    if (!validExt) {
      toast.error('Chỉ hỗ trợ ảnh (PNG, JPG, WEBP) hoặc tài liệu (PDF, DOCX, DOC, TXT, MD).');
      return;
    }

    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
      createdBlobUrlsRef.current = createdBlobUrlsRef.current.filter((u) => u !== pendingPreviewUrl);
    }

    setPendingFile(file);
    if (file.type.startsWith('image/')) {
      const objectUrl = URL.createObjectURL(file);
      createdBlobUrlsRef.current.push(objectUrl);
      setPendingPreviewUrl(objectUrl);
    } else {
      setPendingPreviewUrl(null);
    }
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const handleChatFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) attachChatFile(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          const ext = item.type.split('/')[1] || 'png';
          const pastedFile = new File([blob], `anh_dan_${Date.now()}.${ext}`, { type: item.type });
          attachChatFile(pastedFile);
          toast.success('Đã đính kèm ảnh từ clipboard!');
          break;
        }
      }
    }
  };

  const handleUploadRagDocument = async (file: File) => {
    if (!canUploadSchoolWide) {
      toast.error('Chỉ Admin, Ban Giám hiệu hoặc Phòng TCCB/Đào tạo mới có quyền nạp tài liệu vào Kho RAG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Tài liệu RAG tối đa 10MB.');
      return;
    }
    setIsUploadingRag(true);
    try {
      const res = await aiApi.uploadDocument(file, {
        scope: ragUploadScope,
      });
      if (res.success && res.data) {
        const isDuplicate = Boolean((res as any).isDuplicate);
        toast.success(
          isDuplicate
            ? res.message || `Tài liệu "${res.data.tieu_de}" đã có sẵn trong Kho RAG.`
            : `Đã nạp "${res.data.tieu_de}" (${res.data.tong_so_doan || 0} đoạn) vào Kho RAG!`
        );
        setRagDocuments((prev) => [res.data, ...prev.filter((d) => d.id !== res.data.id)]);
        setShowRagPanel(true);
      } else {
        throw new Error(res.message || 'Nạp tài liệu thất bại.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Không thể nạp tài liệu vào Kho RAG.');
    } finally {
      setIsUploadingRag(false);
      if (ragFileInputRef.current) ragFileInputRef.current.value = '';
    }
  };

  const handleDeleteRagDocument = async (docId: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Xóa tài liệu "${title}" khỏi kho AI RAG?`)) return;
    try {
      const res = await aiApi.deleteDocument(docId);
      if (res.success) {
        toast.success('Đã xóa tài liệu khỏi kho RAG.');
        setRagDocuments((prev) => prev.filter((d) => d.id !== docId));
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Không thể xóa tài liệu.');
    }
  };

  const handleOpenOrDownloadRagDoc = async (doc: AIDocumentItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const isPdf = String(doc.loai_tep || '').toLowerCase() === 'pdf';
    try {
      const { blob } = await aiApi.fetchDocumentBlob(doc.id, isPdf);
      const url = URL.createObjectURL(blob);
      if (isPdf) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = doc.ten_tep_goc || `${doc.tieu_de || 'tai-lieu'}.${doc.loai_tep || 'bin'}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể mở tệp tài liệu.');
    }
  };

  // Gửi tin nhắn (văn bản hoặc kèm ảnh / PDF / Word)
  const handleSendMessage = async (textToSend?: string) => {
    const content = (textToSend !== undefined ? textToSend : inputMessage).trim();
    const fileToSend = pendingFile;

    if ((!content && !fileToSend) || isLoading) return;

    const displayContent =
      content ||
      (fileToSend?.type.startsWith('image/')
        ? 'Hãy đọc văn bản trong ảnh này và chuyển/dịch sang Tiếng Việt.'
        : 'Hãy phân tích và rút gọn các ý chính của tài liệu đính kèm.');

    const userMessage: AIChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: displayContent,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      attachmentPreview: fileToSend
        ? {
            type: fileToSend.type.startsWith('image/') ? 'image' : 'document',
            name: fileToSend.name,
            size: fileToSend.size,
            imageUrl: pendingPreviewUrl || undefined,
          }
        : undefined,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputMessage('');
    // Giữ imageUrl trên userMessage hiển thị trong phiên chat, chỉ reset state input
    setPendingFile(null);
    setPendingPreviewUrl(null);
    if (chatFileInputRef.current) chatFileInputRef.current.value = '';

    setIsLoading(true);
    setShowPrompts(false);

    const MAX_CHAT_HISTORY_MESSAGES = 10;
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-MAX_CHAT_HISTORY_MESSAGES)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const aiMsgId = `ai-${Date.now()}`;
    let hasCreatedStreamBubble = false;
    setStreamStatusText('Đang kết nối tới Trợ lý AI...');
    chatAbortControllerRef.current?.abort();
    const requestController = new AbortController();
    chatAbortControllerRef.current = requestController;

    try {
      const res = await aiApi.chatStream(
        {
          message: content,
          mode: 'auto',
          provider: 'auto',
          ragMode: 'auto',
          history: historyPayload,
          file: fileToSend,
        },
        {
          signal: requestController.signal,
          onStatus: (status) => {
            if (status?.message) {
              setStreamStatusText(status.message);
            }
          },
          onChunk: (delta) => {
            if (!delta) return;
            if (!hasCreatedStreamBubble) {
              hasCreatedStreamBubble = true;
              setStreamStatusText(null);
              setStreamingMessageId(aiMsgId);
              setMessages((prev) => [
                ...prev,
                {
                  id: aiMsgId,
                  role: 'assistant',
                  content: delta,
                  timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
                },
              ]);
              return;
            }
            setMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, content: m.content + delta } : m))
            );
          },
        }
      );

      if (res.success && res.data) {
        const finalTimestamp = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const finalMessage: AIChatMessage = {
          id: aiMsgId,
          role: 'assistant',
          content: res.data.reply,
          mode: res.data.mode,
          provider: res.data.provider,
          model: res.data.model,
          response_mode: res.data.response_mode,
          sources: res.data.sources,
          fallbackErrors: res.data.fallbackErrors,
          timestamp: finalTimestamp,
        };
        setMessages((prev) =>
          hasCreatedStreamBubble ? prev.map((m) => (m.id === aiMsgId ? finalMessage : m)) : [...prev, finalMessage]
        );
      } else {
        throw new Error(res.message || 'Không thể nhận phản hồi từ AI.');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && requestController.signal.aborted && !hasCreatedStreamBubble) {
        return;
      }
      const errText = err.response?.data?.message || err.message || 'Lỗi mạng';
      if (hasCreatedStreamBubble) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, content: `${m.content}\n\n⚠️ *(Kết nối gián đoạn: ${errText})*`, isError: true }
              : m
          )
        );
      } else {
        const errorMessage: AIChatMessage = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `⚠️ Lỗi xử lý: "${errText}". Vui lòng thử lại.`,
          isError: true,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, errorMessage]);
      }
    } finally {
      if (chatAbortControllerRef.current === requestController) {
        chatAbortControllerRef.current = null;
      }
      setStreamingMessageId(null);
      setStreamStatusText(null);
      setIsLoading(false);
      setTimeout(() => textareaRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleClearHistory = () => {
    chatAbortControllerRef.current?.abort();
    revokeAllSessionBlobUrls();
    setMessages([]);
    if (user?.id && typeof window !== 'undefined') {
      localStorage.removeItem(getHistoryStorageKey(user.id));
    }
    setShowPrompts(true);
    setPendingFile(null);
    setPendingPreviewUrl(null);
    if (chatFileInputRef.current) {
      chatFileInputRef.current.value = '';
    }
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((cur) => (cur === msgId ? null : cur)), 1500);
    } catch {
      toast.error('Không thể sao chép nội dung.');
    }
  };

  return {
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
  };
}
