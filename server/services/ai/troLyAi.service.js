// Điều phối nghiệp vụ Trợ lý AI: đồng bộ cấu hình runtime, xử lý trò chuyện đa phương thức và quản lý kho RAG
const {
  generateAIResponse,
  generateAIResponseStream,
  getGeminiChatModelChain,
  sanitizeModelName,
} = require('./nhaCungCapAi.service');
const { buildAIContext, classifyRagIntent, SUPPORTED_MODES } = require('./nguCanhAi.service');
const { extractTextFromBuffer, inspectImageBufferSafety } = require('./docTaiLieuAi.service');
const {
  ingestDocument,
  searchRelevantChunks,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  canManageSchoolDocuments,
} = require('./khoTriThucRag.service');
const { loadConfigsIntoCache, getConfigSync } = require('../heThong/cauHinhHeThong.service');
const { NhatKyKiemToan } = require('../../models');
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

const VALID_AI_PROVIDERS = new Set(['auto', 'gemini', 'groq', 'deepseek', 'offline_mock']);
const INITIAL_ENV_AI_CONFIG = Object.fromEntries(AI_CONFIG_KEYS.map((k) => [k, process.env[k] || '']));
const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const QUICK_PROMPTS = {
  hr_work: [
    'Hôm nay tôi có lịch dạy những ca nào?',
    'Tôi còn lại bao nhiêu ngày phép năm?',
    'Xem giờ chấm công hôm nay của tôi',
    'Quy định về thời gian đi muộn và về sớm của trường',
  ],
  research: [
    'Gợi ý đề tài NCKH ngành CNTT ứng dụng Trí tuệ Nhân tạo',
    'Soạn đề cương chi tiết học phần Lập trình Web Hiện đại',
    'Tạo 5 câu hỏi trắc nghiệm thang đo Bloom bậc Vận dụng cao',
    'Hướng dẫn cấu trúc trích dẫn tài liệu học thuật chuẩn APA 7th',
  ],
  survey: [
    'Soạn bảng hỏi khảo sát chất lượng giảng dạy thang đo Likert 5 mức độ',
    'Thiết kế form lấy ý kiến sinh viên về cơ sở vật chất phòng thực hành',
    'Khảo sát nhu cầu đào tạo kỹ năng AI ứng dụng cho sinh viên năm cuối',
  ],
  rag_doc: [
    'Tóm tắt các quy định quan trọng nhất trong tài liệu đã chọn',
    'Rút gọn 5 ý chính của tài liệu vừa tải lên',
    'Trích xuất các mốc thời gian và điều kiện áp dụng trong tài liệu',
  ],
  general: [
    'Giải thích sự khác biệt giữa MongoDB và MySQL khi xử lý dữ liệu lớn',
    'Viết hàm xử lý debounce và throttle chuẩn TypeScript',
    'Gợi ý cách phân bổ thời gian hiệu quả giữa giảng dạy và nghiên cứu',
  ],
};

const isAiAdminUser = (user) => hasAnyActiveRole(user, [ROLES.ADMIN, ROLES.BGH]);

const syncAiRuntimeConfig = async () => {
  try {
    await loadConfigsIntoCache();
    for (const k of AI_CONFIG_KEYS) {
      const val = getConfigSync(k, undefined);
      if (val === undefined) continue;
      if (typeof val === 'string' && val.trim()) {
        process.env[k] = val.trim();
      } else if (INITIAL_ENV_AI_CONFIG[k]) {
        process.env[k] = INITIAL_ENV_AI_CONFIG[k];
      } else {
        delete process.env[k];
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

const MAX_CHAT_HISTORY_TURNS = 10;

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

const prepareChatAttachment = async (uploadedFile, initialMessage) => {
  if (!uploadedFile) {
    return { effectiveMessage: initialMessage, attachments: [], hasImageAttachment: false, inlineDocument: null, attachmentMeta: null };
  }

  const safeFileName = decodeOriginalFilename(uploadedFile.originalname);
  const mime = String(uploadedFile.mimetype || '').toLowerCase();

  if (IMAGE_MIME_TYPES.has(mime)) {
    const dims = inspectImageBufferSafety(uploadedFile.buffer, mime);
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
    parsedDoc = await extractTextFromBuffer(uploadedFile.buffer, { originalname: safeFileName, mimetype: mime });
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

// Chuẩn hóa và chuẩn bị ngữ cảnh/RAG dùng chung cho cả chat đồng bộ và SSE streaming
const prepareAiChatExecution = async ({ body = {}, file = null, currentUser, onStatus = null }) => {
  await syncAiRuntimeConfig();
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
    if (!VALID_AI_PROVIDERS.has(normalizedProvider)) {
      throw new ServiceError('Nhà cung cấp AI (nha_cung_cap) không hợp lệ.', 400);
    }
    safeProvider = normalizedProvider === 'auto' ? null : normalizedProvider;
  }

  const safeModel =
    model !== null && model !== undefined && String(model).trim() !== ''
      ? sanitizeModelName(model, null)
      : null;

  const nguoi_dung_id = currentUser?.id;
  const parsedDocIds = parseJsonArray(documentIds);
  const normalizedRagMode = ['auto', 'manual', 'none'].includes(String(rawRagMode || '').trim().toLowerCase())
    ? String(rawRagMode).trim().toLowerCase()
    : parsedDocIds.length > 0
      ? 'manual'
      : useRag === false || useRag === 'false'
        ? mode === 'auto'
          ? 'auto'
          : 'none'
        : 'auto';

  const { effectiveMessage, attachments, hasImageAttachment, inlineDocument, attachmentMeta } =
    await prepareChatAttachment(file, rawMessage);
  const sanitizedHistory = sanitizeChatHistory(history);

  if (typeof onStatus === 'function') {
    onStatus({
      stage: 'analyzing',
      message: 'Đang tra cứu ngữ cảnh & kho tài liệu RAG...',
    });
  }

  const ragIntent = classifyRagIntent(effectiveMessage, sanitizedHistory);
  const effectiveRagQuery = ragIntent.effectiveRagQuery || effectiveMessage;

  let ragChunks = [];
  let ragMissingEvidence = false;
  if (!file && normalizedRagMode === 'manual' && parsedDocIds.length > 0) {
    ragChunks = await searchRelevantChunks({
      query: effectiveRagQuery,
      nguoi_dung_id,
      ds_tai_lieu_id: parsedDocIds,
      topK: 4,
      allowUnmatchedSummary: ragIntent.asksExplicitDocReference,
    });
    if (ragIntent.asksInternalRegulation && ragChunks.length === 0) {
      ragMissingEvidence = true;
    }
  } else if (!file && normalizedRagMode === 'auto' && ragIntent.shouldQueryRag) {
    ragChunks = await searchRelevantChunks({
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

  const {
    mode: selectedMode,
    modeMeta,
    systemInstruction,
    enrichedPrompt,
    mockContext,
  } = await buildAIContext({
    nguoi_dung_id,
    currentUser,
    mode,
    prompt: effectiveMessage,
    history: sanitizedHistory,
    ragChunks,
    inlineDocument,
    hasImageAttachment,
    hasSelectedDocs: normalizedRagMode === 'manual' && ragChunks.length > 0,
    ragMissingEvidence,
  });

  return {
    selectedMode,
    ragMode: normalizedRagMode,
    ragMissingEvidence,
    modeMeta,
    systemInstruction,
    enrichedPrompt,
    mockContext,
    ragChunks,
    attachmentMeta,
    sanitizedHistory,
    attachments,
    hasImageAttachment,
    inlineDocument,
    safeProvider,
    safeModel,
  };
};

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

// Xử lý lượt trò chuyện AI hoàn chỉnh (tin nhắn + đính kèm + RAG)
const processAiChat = async ({ body = {}, file = null, currentUser }) => {
  const prep = await prepareAiChatExecution({ body, file, currentUser });
  const aiResponse = await generateAIResponse({
    prompt: prep.enrichedPrompt,
    systemInstruction: prep.systemInstruction,
    history: prep.sanitizedHistory,
    attachments: prep.attachments,
    provider: prep.safeProvider,
    model: prep.safeModel,
    mode: prep.selectedMode,
    mockContext: prep.mockContext,
    ragChunks: prep.ragChunks,
    inlineDocument: prep.inlineDocument,
    hasImageAttachment: prep.hasImageAttachment,
    ragMissingEvidence: prep.ragMissingEvidence,
  });
  return formatAiChatResponse({ prep, aiResponse, currentUser });
};

// Xử lý lượt trò chuyện AI dạng SSE streaming (trả từng cụm từ ngay khi Gemini sinh ra)
const processAiChatStream = async ({ body = {}, file = null, currentUser, signal = null, onStatus = null, onReady = null, onChunk = null }) => {
  const prep = await prepareAiChatExecution({ body, file, currentUser, onStatus });
  if (typeof onReady === 'function') {
    onReady(prep);
  }
  const aiResponse = await generateAIResponseStream({
    prompt: prep.enrichedPrompt,
    systemInstruction: prep.systemInstruction,
    history: prep.sanitizedHistory,
    attachments: prep.attachments,
    provider: prep.safeProvider,
    model: prep.safeModel,
    mode: prep.selectedMode,
    mockContext: prep.mockContext,
    ragChunks: prep.ragChunks,
    inlineDocument: prep.inlineDocument,
    hasImageAttachment: prep.hasImageAttachment,
    ragMissingEvidence: prep.ragMissingEvidence,
    signal,
    onChunk,
  });
  return formatAiChatResponse({ prep, aiResponse, currentUser });
};

const getAvailableModes = () => ({
  modes: Object.values(SUPPORTED_MODES),
  quickPrompts: QUICK_PROMPTS,
  defaultMode: 'hr_work',
});

const getAvailableProviders = async () => {
  await syncAiRuntimeConfig();
  return {
    defaultProvider: process.env.AI_DEFAULT_PROVIDER || 'gemini',
    providers: [
      {
        id: 'gemini',
        name: 'Google Gemini',
        model: getGeminiChatModelChain(null, process.env.GEMINI_API_KEY)[0],
        isConfigured: !!process.env.GEMINI_API_KEY,
        description: 'Mô hình AI đa phương thức của Google (hỗ trợ cả ảnh OCR & PDF scan)',
      },
      {
        id: 'groq',
        name: 'Groq Cloud',
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        isConfigured: !!process.env.GROQ_API_KEY,
        description: 'Suy luận tốc độ cao với mô hình Llama 3 mã nguồn mở',
      },
      {
        id: 'deepseek',
        name: 'DeepSeek',
        model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
        isConfigured: !!process.env.DEEPSEEK_API_KEY,
        description: 'Mô hình lập trình và suy luận chi phí siêu tiết kiệm',
      },
      {
        id: 'offline_mock',
        name: 'Offline Mock Engine',
        model: 'rule-based-v1',
        isConfigured: true,
        description: 'Động cơ dự phòng nội bộ đối soát CSDL và trích lục tài liệu khi ngoại tuyến',
      },
    ],
  };
};

const getRagDocumentList = async (currentUser) => ({
  documents: await listDocuments(currentUser?.id),
  canUploadSchoolWide: canManageSchoolDocuments(currentUser),
});

const uploadRagDocument = async ({ file, tieu_de, pham_vi = 'toan_truong', currentUser, ip }) => {
  await syncAiRuntimeConfig();
  if (!file) {
    throw new ServiceError('Vui lòng chọn tệp tài liệu (PDF, DOCX, DOC, TXT, MD) cần tải lên.', 400);
  }

  const { document, isDuplicate } = await ingestDocument({
    buffer: file.buffer,
    originalname: decodeOriginalFilename(file.originalname),
    mimetype: file.mimetype,
    tieu_de,
    pham_vi,
    currentUser,
  });

  if (!isDuplicate) {
    NhatKyKiemToan.create({
      nguoi_thuc_hien_id: currentUser?.id || null,
      loai_chu_the: 'user',
      hanh_dong: 'UPLOAD_RAG_DOCUMENT',
      doi_tuong_id: String(document.id),
      loai_doi_tuong: 'tai_lieu_rag',
      dia_chi_ip: ip || '127.0.0.1',
      chi_tiet: {
        tieu_de: document.tieu_de,
        pham_vi: document.pham_vi,
        tong_so_doan: document.tong_so_doan,
        mo_hinh_embedding: document.mo_hinh_embedding,
      },
    }).catch((err) => console.error('[AI Service] Lỗi ghi audit upload RAG:', err.message));
  }

  return { document, isDuplicate };
};

const removeRagDocument = async ({ id, currentUser, ip }) => {
  const deleted = await deleteDocument(id, currentUser);
  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser?.id || null,
    loai_chu_the: 'user',
    hanh_dong: 'DELETE_RAG_DOCUMENT',
    doi_tuong_id: String(deleted.deletedId),
    loai_doi_tuong: 'tai_lieu_rag',
    dia_chi_ip: ip || '127.0.0.1',
    chi_tiet: { tieu_de: deleted.tieu_de },
  }).catch((err) => console.error('[AI Service] Lỗi ghi audit delete RAG:', err.message));

  return deleted;
};

module.exports = {
  MAX_CHAT_HISTORY_TURNS,
  isAiAdminUser,
  prepareAiChatExecution,
  processAiChat,
  processAiChatStream,
  getAvailableModes,
  getAvailableProviders,
  getRagDocumentList,
  uploadRagDocument,
  getRagDocumentDetail: getDocumentById,
  getRagDocumentFile: getDocumentFile,
  removeRagDocument,
};
