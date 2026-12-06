// Điều phối nghiệp vụ Trợ lý AI: ghép chuẩn bị ngữ cảnh/RAG, AI Gateway, quản trị tài liệu và kiểm toán
const { defaultAiGateway } = require('./nhaCungCapAi.service');
const { buildAIContext, classifyRagIntent, SUPPORTED_MODES } = require('./nguCanhAi.service');
const {
  ingestDocument,
  searchRelevantChunks,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  canManageSchoolDocuments,
} = require('./khoTriThucRag.service');
const {
  MAX_CHAT_HISTORY_TURNS,
  isAiAdminUser,
  syncAiRuntimeConfig,
  decodeOriginalFilename,
  prepareChatAttachment,
  validateChatRequestInput,
  retrieveRagEvidence,
  formatAiChatResponse,
} = require('./chuanBiHoiThoaiAi.helper');
const { defaultAiAuditLogger } = require('./kiemToanAi.helper');
const ServiceError = require('../../utils/loiNghiepVu');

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

const createTroLyAiService = ({
  gateway = defaultAiGateway,
  syncConfig = syncAiRuntimeConfig,
  buildContext = buildAIContext,
  classifyIntent = classifyRagIntent,
  prepareAttachment = prepareChatAttachment,
  searchChunks = searchRelevantChunks,
  ingestRagDoc = ingestDocument,
  listRagDocs = listDocuments,
  getRagDocDetail = getDocumentById,
  getRagDocFile = getDocumentFile,
  deleteRagDoc = deleteDocument,
  canManageDocs = canManageSchoolDocuments,
  auditLogger = defaultAiAuditLogger,
  env = null,
} = {}) => {
  const getRuntimeEnv = () => env || process.env;

  // Chuẩn hóa và chuẩn bị ngữ cảnh/RAG dùng chung cho cả chat đồng bộ và SSE streaming
  const prepareAiChatExecution = async ({ body = {}, file = null, currentUser, onStatus = null }) => {
    await syncConfig();
    const { rawMessage, mode, sanitizedHistory, safeProvider, safeModel, parsedDocIds, ragMode } =
      validateChatRequestInput({
        body,
        file,
        supportedProviders: gateway.getSupportedProviderIds(),
      });

    const nguoi_dung_id = currentUser?.id;
    const { effectiveMessage, attachments, hasImageAttachment, inlineDocument, attachmentMeta } =
      await prepareAttachment(file, rawMessage);

    if (typeof onStatus === 'function') {
      onStatus({
        stage: 'analyzing',
        message: 'Đang tra cứu ngữ cảnh & kho tài liệu RAG...',
      });
    }

    const { ragChunks, ragMissingEvidence } = await retrieveRagEvidence({
      hasUploadedFile: Boolean(file),
      ragMode,
      parsedDocIds,
      effectiveMessage,
      sanitizedHistory,
      nguoi_dung_id,
      classifyIntent,
      searchChunks,
    });

    const {
      mode: selectedMode,
      modeMeta,
      systemInstruction,
      enrichedPrompt,
      mockContext,
    } = await buildContext({
      nguoi_dung_id,
      currentUser,
      mode,
      prompt: effectiveMessage,
      history: sanitizedHistory,
      ragChunks,
      inlineDocument,
      hasImageAttachment,
      hasSelectedDocs: ragMode === 'manual' && ragChunks.length > 0,
      ragMissingEvidence,
    });

    return {
      selectedMode,
      ragMode,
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

  const buildGatewayPayload = (prep, extra = {}) => ({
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
    ...extra,
  });

  // Xử lý lượt trò chuyện AI hoàn chỉnh (tin nhắn + đính kèm + RAG)
  const processAiChat = async ({ body = {}, file = null, currentUser }) => {
    const prep = await prepareAiChatExecution({ body, file, currentUser });
    const aiResponse = await gateway.generateAIResponse(buildGatewayPayload(prep));
    return formatAiChatResponse({ prep, aiResponse, currentUser });
  };

  // Xử lý lượt trò chuyện AI dạng SSE streaming
  const processAiChatStream = async ({
    body = {},
    file = null,
    currentUser,
    signal = null,
    onStatus = null,
    onReady = null,
    onChunk = null,
  }) => {
    const prep = await prepareAiChatExecution({ body, file, currentUser, onStatus });
    if (typeof onReady === 'function') {
      onReady(prep);
    }
    const aiResponse = await gateway.generateAIResponseStream(
      buildGatewayPayload(prep, { signal, onChunk })
    );
    return formatAiChatResponse({ prep, aiResponse, currentUser });
  };

  const getAvailableModes = () => ({
    modes: Object.values(SUPPORTED_MODES),
    quickPrompts: QUICK_PROMPTS,
    defaultMode: 'hr_work',
  });

  const getAvailableProviders = async () => {
    await syncConfig();
    const runtimeEnv = getRuntimeEnv();
    return {
      defaultProvider: runtimeEnv?.AI_DEFAULT_PROVIDER || 'gemini',
      providers: gateway.getRegisteredProviderDescriptors(runtimeEnv),
    };
  };

  const getRagDocumentList = async (currentUser) => ({
    documents: await listRagDocs(currentUser?.id),
    canUploadSchoolWide: canManageDocs(currentUser),
  });

  const uploadRagDocument = async ({ file, tieu_de, pham_vi = 'toan_truong', currentUser, ip }) => {
    await syncConfig();
    if (!file) {
      throw new ServiceError('Vui lòng chọn tệp tài liệu (PDF, DOCX, DOC, TXT, MD) cần tải lên.', 400);
    }

    const { document, isDuplicate } = await ingestRagDoc({
      buffer: file.buffer,
      originalname: decodeOriginalFilename(file.originalname),
      mimetype: file.mimetype,
      tieu_de,
      pham_vi,
      currentUser,
    });

    if (!isDuplicate) {
      auditLogger.logRagDocumentUpload({ document, currentUser, ip });
    }

    return { document, isDuplicate };
  };

  const removeRagDocument = async ({ id, currentUser, ip }) => {
    const deleted = await deleteRagDoc(id, currentUser);
    auditLogger.logRagDocumentDelete({ deleted, currentUser, ip });
    return deleted;
  };

  return {
    prepareAiChatExecution,
    processAiChat,
    processAiChatStream,
    getAvailableModes,
    getAvailableProviders,
    getRagDocumentList,
    uploadRagDocument,
    getRagDocumentDetail: getRagDocDetail,
    getRagDocumentFile: getRagDocFile,
    removeRagDocument,
  };
};

const defaultTroLyAiService = createTroLyAiService();

module.exports = {
  MAX_CHAT_HISTORY_TURNS,
  isAiAdminUser,
  createTroLyAiService,
  ...defaultTroLyAiService,
};
