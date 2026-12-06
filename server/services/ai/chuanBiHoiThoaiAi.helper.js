// Chuẩn hóa đầu vào hội thoại AI, xử lý tệp đính kèm, quyết định truy xuất RAG và định dạng nguồn trích dẫn
const { extractTextFromBuffer, inspectImageBufferSafety } = require('./docTaiLieuAi.service');
const { sanitizeModelName } = require('./nhaCungCapAi.service');
const { loadConfigsIntoCache, getConfigSync } = require('../heThong/cauHinhHeThong.service');
const { hasAnyActiveRole, ROLES } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');

const AI_CONFIG_KEYS = [
  'AI_DEFAULT_PROVIDER',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_MODEL',
];

const INITIAL_ENV_AI_CONFIG = Object.fromEntries(AI_CONFIG_KEYS.map((k) => [k, process.env[k] || '']));
const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_CHAT_HISTORY_TURNS = 10;

const isAiAdminUser = (user) => hasAnyActiveRole(user, [ROLES.ADMIN, ROLES.BGH]);

const syncAiRuntimeConfig = async ({
  loadConfigs = loadConfigsIntoCache,
  readConfig = getConfigSync,
  env = process.env,
} = {}) => {
  try {
    await loadConfigs();
    for (const k of AI_CONFIG_KEYS) {
      const val = readConfig(k, undefined);
      if (val === undefined) continue;
      if (typeof val === 'string' && val.trim()) {
        env[k] = val.trim();
      } else if (INITIAL_ENV_AI_CONFIG[k]) {
        env[k] = INITIAL_ENV_AI_CONFIG[k];
      } else {
        delete env[k];
      }
    }
  } catch {
    // Bỏ qua nếu DB chưa sẵn sàng
  }
};

const parseJsonArray = (input) => {
  if (Array.isArray(input)) return input;
  if (typeof input === 'string' && input.trim()) {
    try {
      const parsed = JSON.parse(input);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return input
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const sanitizeChatHistory = (rawHistory) => {
  const MAX_ITEM_CHARS = 2000;
  const MAX_TOTAL_CHARS = 12000;

  const recent = parseJsonArray(rawHistory).slice(-MAX_CHAT_HISTORY_TURNS);
  const normalized = [];
  for (const item of recent) {
    if (!item || typeof item !== 'object') continue;
    const rawContent = typeof item.content === 'string' ? item.content : typeof item.text === 'string' ? item.text : '';
    const trimmed = rawContent.trim().slice(0, MAX_ITEM_CHARS);
    if (!trimmed) continue;
    const role = item.role === 'assistant' || item.role === 'model' ? 'assistant' : 'user';
    normalized.push({ role, content: trimmed });
  }

  let totalChars = 0;
  const bounded = [];
  for (let i = normalized.length - 1; i >= 0; i -= 1) {
    const entry = normalized[i];
    if (totalChars + entry.content.length > MAX_TOTAL_CHARS) break;
    bounded.unshift(entry);
    totalChars += entry.content.length;
  }
  return bounded;
};

const decodeOriginalFilename = (name = 'tai_lieu') => {
  try {
    return Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    return name;
  }
};

const prepareChatAttachment = async (
  uploadedFile,
  initialMessage,
  { extractText = extractTextFromBuffer, inspectImage = inspectImageBufferSafety } = {}
) => {
  if (!uploadedFile) {
    return { effectiveMessage: initialMessage, attachments: [], hasImageAttachment: false, inlineDocument: null, attachmentMeta: null };
  }

  const safeFileName = decodeOriginalFilename(uploadedFile.originalname);
  const mime = String(uploadedFile.mimetype || '').toLowerCase();

  if (IMAGE_MIME_TYPES.has(mime)) {
    const dims = inspectImage(uploadedFile.buffer, mime);
    return {
      effectiveMessage:
        initialMessage ||
        'Hãy đọc toàn bộ văn bản trong hình ảnh này và chuyển/dịch nội dung sang Tiếng Việt rõ ràng, dễ hiểu.',
      attachments: [{ mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime, data: uploadedFile.buffer.toString('base64') }],
      hasImageAttachment: true,
      inlineDocument: null,
      attachmentMeta: {
        type: 'image',
        fileName: safeFileName,
        mimeType: mime,
        size: uploadedFile.size || uploadedFile.buffer.length,
        width: dims.width,
        height: dims.height,
      },
    };
  }

  let parsedDoc;
  try {
    parsedDoc = await extractText(uploadedFile.buffer, { originalname: safeFileName, mimetype: mime });
  } catch (parseErr) {
    throw new ServiceError(parseErr.message || 'Không thể đọc tệp đính kèm. Tệp có thể bị hỏng hoặc sai định dạng.', 400);
  }

  if (!parsedDoc.isLikelyScanned && (!parsedDoc.text || parsedDoc.text.length < 5)) {
    throw new ServiceError('Không trích xuất được nội dung văn bản từ tệp đính kèm.', 400);
  }

  return {
    effectiveMessage:
      initialMessage ||
      'Hãy phân tích nội dung tài liệu đính kèm và rút gọn những ý chính quan trọng nhất bằng Tiếng Việt.',
    attachments: parsedDoc.isLikelyScanned
      ? [{ mimeType: 'application/pdf', data: uploadedFile.buffer.toString('base64') }]
      : [],
    hasImageAttachment: false,
    inlineDocument: {
      fileName: safeFileName,
      fileType: parsedDoc.isLikelyScanned ? 'pdf' : parsedDoc.fileType,
      text: parsedDoc.isLikelyScanned ? '' : parsedDoc.text,
      isScannedPdf: parsedDoc.isLikelyScanned,
    },
    attachmentMeta: {
      type: 'document',
      fileName: safeFileName,
      fileType: parsedDoc.fileType,
      size: uploadedFile.size || uploadedFile.buffer.length,
      charCount: parsedDoc.text.length,
      isScannedPdf: parsedDoc.isLikelyScanned,
    },
  };
};

const resolveRagMode = ({ rawRagMode, parsedDocIds = [], useRag, mode = 'auto' }) => {
  const normalizedExplicit = String(rawRagMode || '').trim().toLowerCase();
  if (['auto', 'manual', 'none'].includes(normalizedExplicit)) {
    return normalizedExplicit;
  }
  if (parsedDocIds.length > 0) return 'manual';
  if (useRag === false || useRag === 'false') {
    return mode === 'auto' ? 'auto' : 'none';
  }
  return 'auto';
};

const validateChatRequestInput = ({ body = {}, file = null, supportedProviders }) => {
  const {
    tin_nhan: message,
    che_do: mode = 'auto',
    lich_su: history = [],
    nha_cung_cap: provider = null,
    mo_hinh: model = null,
    danh_sach_tai_lieu_id: documentIds = [],
    dung_rag: useRag = undefined,
    che_do_rag: rawRagMode = undefined,
  } = body;

  const rawMessage = typeof message === 'string' ? message.trim() : '';
  if (!rawMessage && !file) {
    throw new ServiceError('Nội dung tin nhắn không được để trống.', 400);
  }
  if (rawMessage.length > 3000) {
    throw new ServiceError('Nội dung tin nhắn vượt quá giới hạn cho phép (tối đa 3000 ký tự).', 400);
  }

  let safeProvider = null;
  if (provider !== null && provider !== undefined && String(provider).trim() !== '') {
    const normalizedProvider = String(provider).trim().toLowerCase();
    if (supportedProviders && !supportedProviders.has(normalizedProvider)) {
      throw new ServiceError('Nhà cung cấp AI (nha_cung_cap) không hợp lệ.', 400);
    }
    safeProvider = normalizedProvider === 'auto' ? null : normalizedProvider;
  }

  const safeModel =
    model !== null && model !== undefined && String(model).trim() !== ''
      ? sanitizeModelName(model, null)
      : null;

  const parsedDocIds = parseJsonArray(documentIds);
  const ragMode = resolveRagMode({ rawRagMode, parsedDocIds, useRag, mode });

  return {
    rawMessage,
    mode,
    sanitizedHistory: sanitizeChatHistory(history),
    safeProvider,
    safeModel,
    parsedDocIds,
    ragMode,
  };
};

// Truy xuất ngữ cảnh RAG và đánh dấu chính xác trạng thái thiếu căn cứ nội bộ (không bịa trích dẫn)
const retrieveRagEvidence = async ({
  hasUploadedFile,
  ragMode,
  parsedDocIds,
  effectiveMessage,
  sanitizedHistory,
  nguoi_dung_id,
  classifyIntent,
  searchChunks,
}) => {
  const ragIntent = classifyIntent(effectiveMessage, sanitizedHistory);
  const effectiveRagQuery = ragIntent.effectiveRagQuery || effectiveMessage;

  let ragChunks = [];
  let ragMissingEvidence = false;

  if (!hasUploadedFile && ragMode === 'manual' && parsedDocIds.length > 0) {
    ragChunks = await searchChunks({
      query: effectiveRagQuery,
      nguoi_dung_id,
      ds_tai_lieu_id: parsedDocIds,
      topK: 4,
      allowUnmatchedSummary: ragIntent.asksExplicitDocReference,
    });
    if (ragIntent.asksInternalRegulation && ragChunks.length === 0) {
      ragMissingEvidence = true;
    }
  } else if (!hasUploadedFile && ragMode === 'auto' && ragIntent.shouldQueryRag) {
    ragChunks = await searchChunks({
      query: effectiveRagQuery,
      nguoi_dung_id,
      ds_tai_lieu_id: [],
      topK: 4,
      allowUnmatchedSummary: false,
    });
    if (ragIntent.asksInternalRegulation && ragChunks.length === 0) {
      ragMissingEvidence = true;
    }
  }

  return { ragIntent, ragChunks, ragMissingEvidence };
};

// Gộp trùng nguồn trích dẫn RAG theo từng tài liệu và giữ điểm khớp cao nhất
const deduplicateRagSources = (ragChunks = []) => {
  const byDoc = new Map();
  for (const c of ragChunks) {
    const key = String(c.documentId || c.title || '');
    if (!key) continue;
    const existing = byDoc.get(key);
    const chunkScore = Number(c.score || 0);
    if (!existing) {
      byDoc.set(key, {
        documentId: c.documentId,
        title: c.title,
        page: c.so_trang_uoc_luong ?? null,
        chunkIndex: c.thu_tu,
        chunkCount: 1,
        score: chunkScore,
      });
    } else {
      existing.chunkCount += 1;
      if (chunkScore > existing.score) {
        existing.score = chunkScore;
      }
      if (!existing.page && c.so_trang_uoc_luong) {
        existing.page = c.so_trang_uoc_luong;
      }
    }
  }
  return Array.from(byDoc.values());
};

const formatAiChatResponse = ({ prep, aiResponse, currentUser }) => {
  const responseData = {
    reply: aiResponse.text,
    mode: prep.selectedMode,
    ragMode: prep.ragMode,
    response_mode: aiResponse.provider === 'offline_mock' ? 'offline_mock' : 'live_ai',
    modeMeta: prep.modeMeta,
    provider: aiResponse.provider,
    model: aiResponse.model,
    tokens: aiResponse.tokens,
    sources: deduplicateRagSources(prep.ragChunks),
    attachmentMeta: prep.attachmentMeta,
  };
  if (isAiAdminUser(currentUser)) {
    responseData.fallbackErrors = aiResponse.fallbackErrors || [];
  }
  return responseData;
};

module.exports = {
  AI_CONFIG_KEYS,
  IMAGE_MIME_TYPES,
  MAX_CHAT_HISTORY_TURNS,
  isAiAdminUser,
  syncAiRuntimeConfig,
  parseJsonArray,
  sanitizeChatHistory,
  decodeOriginalFilename,
  prepareChatAttachment,
  resolveRagMode,
  validateChatRequestInput,
  retrieveRagEvidence,
  deduplicateRagSources,
  formatAiChatResponse,
};
