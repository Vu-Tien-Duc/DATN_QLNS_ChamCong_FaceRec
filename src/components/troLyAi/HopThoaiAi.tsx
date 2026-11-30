import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mascot } from 'page-mascot';
import {
  Bot,
  X,
  Send,
  Trash2,
  Sparkles,
  Loader2,
  FileText,
  Paperclip,
  Upload,
  Database,
  Check,
  Copy,
  Maximize2,
  Minimize2,
  Download,
  Image as ImageIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { aiApi, AIChatMessage, AIDocumentItem } from '../../api/troLyAi.api';
import { useAuthStore } from '../../stores/useXacThucStore';

const MODE_LABEL_MAP: Record<string, string> = {
  hr_work: 'Việc trường',
  research: 'Học thuật',
  survey: 'Khảo sát',
  rag_doc: 'Tài liệu (RAG)',
  general: 'Mở rộng',
};

const AUTO_QUICK_PROMPTS: string[] = [
  'Lịch dạy hôm nay?',
  'Còn bao nhiêu ngày phép?',
  'Đề cương Lập trình Web',
  'Hàm debounce TypeScript',
];

const getHistoryStorageKey = (userId?: string) => (userId ? `ntu_ai_chat_history_${userId}` : '');

const loadStoredMessages = (userId?: string): AIChatMessage[] => {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getHistoryStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveStoredMessages = (userId: string | undefined, list: AIChatMessage[]) => {
  if (!userId || typeof window === 'undefined') return;
  try {
    const serializable = list
      .filter((m) => m.id !== 'welcome')
      .slice(-40)
      .map((m) => ({
        ...m,
        // Không lưu blob URL tạm thời (hết hiệu lực sau reload)
        attachmentPreview: m.attachmentPreview
          ? { ...m.attachmentPreview, imageUrl: undefined }
          : undefined,
      }));
    if (serializable.length === 0) {
      localStorage.removeItem(getHistoryStorageKey(userId));
    } else {
      localStorage.setItem(getHistoryStorageKey(userId), JSON.stringify(serializable));
    }
  } catch {
    // Bỏ qua nếu đầy storage
  }
};

const formatBytesShort = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const LATEX_SYMBOLS: Record<string, string> = {
  '\\leq': '≤',
  '\\le': '≤',
  '\\geq': '≥',
  '\\ge': '≥',
  '\\neq': '≠',
  '\\ne': '≠',
  '\\approx': '≈',
  '\\equiv': '≡',
  '\\times': '×',
  '\\cdot': '·',
  '\\div': '÷',
  '\\pm': '±',
  '\\mp': '∓',
  '\\infty': '∞',
  '\\pi': 'π',
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\Delta': 'Δ',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\sigma': 'σ',
  '\\Sigma': '∑',
  '\\sum': '∑',
  '\\prod': '∏',
  '\\int': '∫',
  '\\in': '∈',
  '\\notin': '∉',
  '\\subset': '⊂',
  '\\subseteq': '⊆',
  '\\cup': '∪',
  '\\cap': '∩',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\Rightarrow': '⇒',
  '\\rightarrow': '→',
  '\\to': '→',
  '\\Leftarrow': '⇐',
  '\\leftarrow': '←',
  '\\Leftrightarrow': '⇔',
  '\\leftrightarrow': '↔',
  '\\degree': '°',
};

const formatReadableLatex = (expr: string): string => {
  let out = String(expr || '').trim();
  // Unwrap \text{...}, \mathrm{...}, \textbf{...}, \mathbf{...}
  out = out.replace(/\\(?:text|mathrm|textbf|mathbf|mathit|operatorname)\{([^{}]*)\}/g, '$1');
  // Replace \frac{a}{b}
  for (let i = 0; i < 2; i += 1) {
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num, den) => {
      const simpleNum = /^[a-zA-Z0-9]+$/.test(num.trim()) ? num.trim() : `(${num.trim()})`;
      const simpleDen = /^[a-zA-Z0-9]+$/.test(den.trim()) ? den.trim() : `(${den.trim()})`;
      return `${simpleNum}/${simpleDen}`;
    });
  }
  // Replace \sqrt{...}
  for (let i = 0; i < 2; i += 1) {
    out = out.replace(/\\sqrt\{([^{}]+)\}/g, (_, inner) => {
      const t = inner.trim();
      return /^[a-zA-Z0-9]$/.test(t) ? `√${t}` : `√(${t})`;
    });
  }
  const cmdKeys = Object.keys(LATEX_SYMBOLS).sort((a, b) => b.length - a.length);
  for (const cmd of cmdKeys) {
    out = out.split(cmd).join(LATEX_SYMBOLS[cmd]);
  }
  out = out.replace(/\\left|\\right|\\,|\\;|\\!/g, '');
  const supDigits: Record<string, string> = {
    '0': '⁰',
    '1': '¹',
    '2': '²',
    '3': '³',
    '4': '⁴',
    '5': '⁵',
    '6': '⁶',
    '7': '⁷',
    '8': '⁸',
    '9': '⁹',
    n: 'ⁿ',
  };
  out = out.replace(/\^\{([0-9n]+)\}|\^([0-9n])/g, (_, grp, single) => {
    const chars = (grp || single || '').split('');
    return chars.map((c: string) => supDigits[c] || c).join('');
  });
  out = out.replace(/_\{([^{}]+)\}|_([a-zA-Z0-9])/g, (_, grp, single) => grp || single);
  return out.replace(/\s+/g, ' ').trim();
};

/**
 * Component hiển thị nội dung định dạng Markdown + LaTeX cơ bản (Code block, Math, Bold, List, Heading, Table)
 */
const MarkdownContent: React.FC<{ content: string }> = ({ content }) => {
  const renderFormattedText = (text: string) => {
    // Tách code block ```...``` và display math $$...$$ hoặc \[...\]
    const blockRegex = /```([a-zA-Z0-9]*)\n([\s\S]*?)```|\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]/g;
    const parts: Array<{ type: 'code' | 'math' | 'text'; lang?: string; value: string }> = [];
    let lastIndex = 0;
    let match;

    while ((match = blockRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', value: text.substring(lastIndex, match.index) });
      }
      if (match[2] !== undefined) {
        parts.push({ type: 'code', lang: match[1] || 'code', value: match[2].trim() });
      } else {
        const mathRaw = (match[3] ?? match[4] ?? '').trim();
        parts.push({ type: 'math', value: mathRaw });
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parts.push({ type: 'text', value: text.substring(lastIndex) });
    }

    return parts.map((part, pIdx) => {
      if (part.type === 'code') {
        return (
          <div key={pIdx} className="my-2 max-w-full rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-slate-100 text-xs">
            <div className="bg-slate-800 px-3 py-1 font-mono text-[10px] text-slate-400 uppercase tracking-wider flex justify-between">
              <span>{part.lang}</span>
            </div>
            <pre className="p-2.5 sm:p-3 max-w-full overflow-x-auto font-mono whitespace-pre-wrap break-words leading-relaxed">
              <code>{part.value}</code>
            </pre>
          </div>
        );
      }

      if (part.type === 'math') {
        return (
          <div
            key={pIdx}
            className="my-2 max-w-full px-3 py-2 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-center font-serif font-medium text-sm text-slate-900 dark:text-slate-100 overflow-x-auto"
          >
            {formatReadableLatex(part.value)}
          </div>
        );
      }

      // Nhóm các dòng bảng liên tiếp thành <table> chuẩn thay vì từng dòng rời rạc
      const lines = part.value.split('\n');
      const elements: React.ReactNode[] = [];
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
          const tableRows: string[][] = [];
          while (i < lines.length) {
            const t = lines[i].trim();
            if (!(t.startsWith('|') && t.endsWith('|'))) break;
            if (!/^\|[\s:|-]+\|$/.test(t)) {
              tableRows.push(t.split('|').slice(1, -1).map((c) => c.trim()));
            }
            i += 1;
          }
          if (tableRows.length > 0) {
            const [headRow, ...bodyRows] = tableRows;
            elements.push(
              <div key={`tbl-${i}`} className="my-2 max-w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200">
                    <tr>
                      {headRow.map((cell, cIdx) => (
                        <th key={cIdx} className="px-2.5 py-1.5 font-semibold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap">
                          {formatInline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
                    {bodyRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 dark:text-slate-300 align-top">
                            {formatInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          continue;
        }

        if (!trimmed) {
          elements.push(<div key={`sp-${i}`} className="h-1" />);
        } else if (/^-{3,}$/.test(trimmed)) {
          elements.push(<hr key={`hr-${i}`} className="my-2 border-slate-200/80 dark:border-slate-700/80" />);
        } else if (trimmed.startsWith('#### ')) {
          elements.push(<h5 key={`h5-${i}`} className="font-bold text-xs text-indigo-600 dark:text-indigo-400 mt-2">{formatInline(trimmed.replace('#### ', ''))}</h5>);
        } else if (trimmed.startsWith('### ')) {
          elements.push(<h4 key={`h4-${i}`} className="font-bold text-sm text-indigo-600 dark:text-indigo-400 mt-2">{formatInline(trimmed.replace('### ', ''))}</h4>);
        } else if (trimmed.startsWith('## ')) {
          elements.push(<h3 key={`h3-${i}`} className="font-bold text-base text-indigo-700 dark:text-indigo-300 mt-2.5">{formatInline(trimmed.replace('## ', ''))}</h3>);
        } else if (trimmed.startsWith('# ')) {
          elements.push(<h2 key={`h2-${i}`} className="font-extrabold text-lg text-indigo-800 dark:text-indigo-200 mt-3">{formatInline(trimmed.replace('# ', ''))}</h2>);
        } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
          const itemText = trimmed.slice(2).trim();
          elements.push(
            <div key={`ul-${i}`} className="pl-2 leading-relaxed">
              <span className="text-indigo-500 font-bold mr-1.5">•</span>
              <span>{formatInline(itemText)}</span>
            </div>
          );
        } else {
          const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
          if (numMatch) {
            elements.push(
              <div key={`ol-${i}`} className="pl-2 leading-relaxed">
                <span className="text-indigo-500 font-semibold mr-1.5">{numMatch[1]}.</span>
                <span>{formatInline(numMatch[2])}</span>
              </div>
            );
          } else {
            elements.push(<p key={`p-${i}`} className="leading-relaxed">{formatInline(line)}</p>);
          }
        }
        i += 1;
      }

      return <div key={pIdx} className="space-y-1.5 min-w-0 max-w-full [overflow-wrap:anywhere] break-words">{elements}</div>;
    });
  };

  // Định dạng inline: **in đậm**, *in nghiêng*, `inline code`, $math$ và \(math\)
  const formatInline = (str: string) => {
    const tokens = str.split(/(\*\*.*?\*\*|\*[^*]+?\*|`.*?`|\$(?!\s)[^$\n]+?(?<!\s)\$|\\\(.*?\\\))/g);
    return tokens.map((token, idx) => {
      if (!token) return null;
      if (token.startsWith('**') && token.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">{formatInline(token.slice(2, -2))}</strong>;
      }
      if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
        return <em key={idx} className="italic">{formatInline(token.slice(1, -1))}</em>;
      }
      if (token.startsWith('`') && token.endsWith('`')) {
        return <code key={idx} className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-indigo-600 dark:text-indigo-400 font-mono text-xs [overflow-wrap:anywhere] break-all sm:break-normal">{token.slice(1, -1)}</code>;
      }
      if ((token.startsWith('$') && token.endsWith('$')) || (token.startsWith('\\(') && token.endsWith('\\)'))) {
        const inner = token.startsWith('\\(') ? token.slice(2, -2) : token.slice(1, -1);
        return (
          <span
            key={idx}
            className="font-serif font-medium text-indigo-900 dark:text-indigo-200 px-0.5"
          >
            {formatReadableLatex(inner)}
          </span>
        );
      }
      return token;
    });
  };

  return <div className="text-sm">{renderFormattedText(content)}</div>;
};

export const AiChatBox: React.FC = () => {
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

  return (
    <>
      {/* 1. Floating Action Mascot Button (Góc dưới bên phải) */}
      {!isOpen && (
        <div className="fixed bottom-3 right-3 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
          <div
            onClick={() => setIsOpen(true)}
            className="group relative cursor-pointer flex flex-col items-center transition-transform hover:scale-105 active:scale-95"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsOpen(true);
              }
            }}
            aria-label="Mở Trợ lý AI NTU Pug Mascot"
          >
            {/* Mascot Character with shadow & pulse indicator */}
            <div className="relative filter drop-shadow-2xl scale-[0.82] sm:scale-100 origin-bottom-right">
              <Mascot
                directions="/mascots/pug-directions.webp"
                reactions="/mascots/pug-reactions.webp"
                size={88}
                label="Trợ lý AI NTU Pug Mascot"
              />
              <span className="absolute top-1 right-2 flex h-3.5 w-3.5 pointer-events-none">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-white dark:border-slate-900"></span>
              </span>
            </div>

            {/* Tooltip khi chưa mở (ẩn trên màn hình chạm mobile) */}
            <div className="hidden sm:flex absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-xl opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Trợ lý AI NTU • Nhấn để trò chuyện!</span>
            </div>
          </div>
        </div>
      )}

      {/* 2. Cửa Sổ Chat Floating Window (Tối ưu hiển thị gọn vừa màn hình Mobile App & Desktop) */}
      {isOpen && (
        <div
          className={`fixed inset-x-2 bottom-2 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 flex flex-col bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden transition-all duration-200 animate-in fade-in zoom-in-95 ${
            isExpanded
              ? 'h-[calc(100dvh-16px)] sm:w-[min(760px,92vw)] sm:h-[86vh] sm:max-h-[820px]'
              : 'h-[min(640px,calc(100dvh-20px))] sm:w-[480px] sm:h-[640px] sm:max-h-[calc(100vh-40px)]'
          }`}
        >
          {/* Header Gradient Hiện Đại kèm Icon Pet Mascot luôn hiển thị */}
          <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white flex items-center justify-between gap-2 shadow-sm shrink-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 pr-1">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                <Mascot
                  directions="/mascots/pug-directions.webp"
                  reactions="/mascots/pug-reactions.webp"
                  size={40}
                  label="Trợ lý AI NTU Pug Mascot"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
                    Trợ Lý AI NTU
                  </h3>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-100 border border-emerald-300/30 text-[10px] font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                    Auto AI
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-blue-100/85 truncate mt-0.5">
                  Tự chọn ngữ cảnh &amp; model phù hợp
                </p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? 'Thu gọn khung chat' : 'Mở rộng khung chat'}
                className="hidden sm:inline-flex p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleClearHistory}
                title="Xóa lịch sử chat"
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng cửa sổ"
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Thanh Trạng Thái Định Tuyến Tự Động & Nút Mở Kho Tài Liệu RAG */}
          <div className="bg-slate-50/90 dark:bg-slate-850/70 px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Chế độ thông minh: tự chọn ngữ cảnh & model</span>
            </div>

            <button
              type="button"
              onClick={() => setShowRagPanel((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showRagPanel
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/60 hover:bg-blue-100 dark:hover:bg-blue-900/50'
              }`}
              title={
                canUploadSchoolWide
                  ? 'Mở Kho tài liệu RAG để tải lên, xem hoặc xóa tài liệu tham chiếu tự động'
                  : 'Xem tài liệu quy chế trong Kho RAG của trường'
              }
            >
              <Database className="w-3 h-3 shrink-0" />
              <span>Kho RAG ({ragDocuments.length})</span>
            </button>
          </div>

          {/* Panel Kho Tài Liệu RAG (Read-only cho Giảng viên; chỉ Admin/BGH/TCCB/Đào tạo được nạp/xóa) */}
          {showRagPanel && (
            <div className="bg-blue-50/40 dark:bg-slate-900/95 border-b border-blue-100 dark:border-slate-800 px-3.5 py-2.5 space-y-2">
              {canUploadSchoolWide && (
                <input
                  ref={ragFileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.md"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadRagDocument(file);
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
                      <select
                        value={ragUploadScope}
                        onChange={(e) => setRagUploadScope(e.target.value as 'ca_nhan' | 'toan_truong')}
                        className="text-[10px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                        title="Phạm vi lưu tài liệu mới tải lên"
                      >
                        <option value="toan_truong">Toàn trường</option>
                        <option value="ca_nhan">Cá nhân</option>
                      </select>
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
                    onClick={() => setShowRagPanel(false)}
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
                      (doc.pham_vi === 'toan_truong' || (ownerId && String(ownerId) === String(user?.id || '')));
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
                            onClick={(e) => handleOpenOrDownloadRagDoc(doc, e)}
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
                              onClick={(e) => handleDeleteRagDocument(doc.id, doc.tieu_de, e)}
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

            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 px-1 font-mono">
              <span>Gemini Vision & RAG • Groq • DeepSeek</span>
              <button
                type="button"
                onClick={() => setShowPrompts((p) => !p)}
                className="text-blue-600 dark:text-blue-400 hover:underline font-sans cursor-pointer"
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
