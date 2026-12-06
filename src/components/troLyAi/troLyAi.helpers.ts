import type { AIChatMessage } from '@/services/troLyAi.api';

export const MODE_LABEL_MAP: Record<string, string> = {
  hr_work: 'Việc trường',
  research: 'Học thuật',
  survey: 'Khảo sát',
  rag_doc: 'Tài liệu (RAG)',
  general: 'Mở rộng',
};

export const AUTO_QUICK_PROMPTS: string[] = [
  'Lịch dạy hôm nay?',
  'Còn bao nhiêu ngày phép?',
  'Đề cương Lập trình Web',
  'Hàm debounce TypeScript',
];

export const getHistoryStorageKey = (userId?: string) => (userId ? `ntu_ai_chat_history_${userId}` : '');

export const loadStoredMessages = (userId?: string): AIChatMessage[] => {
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

export const saveStoredMessages = (userId: string | undefined, list: AIChatMessage[]) => {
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

export const formatBytesShort = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatChatTimeLabel = (date: Date = new Date()): string =>
  date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export const buildAssistantChatMessage = (
  fields: Omit<AIChatMessage, 'role' | 'timestamp'> & { timestamp?: string }
): AIChatMessage => ({
  role: 'assistant',
  timestamp: fields.timestamp || formatChatTimeLabel(),
  ...fields,
});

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

export const formatReadableLatex = (expr: string): string => {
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
