const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Op } = require('sequelize');

const {
  createAiGateway,
  normalizeProviderError,
} = require('../services/ai/nhaCungCapAi.service');
const {
  createOpenAICompatibleProviderAdapter,
  createOfflineMockProviderAdapter,
} = require('../services/ai/hopDongNhaCungCapAi.helper');
const {
  scoreAndRankChunks,
  isReliableRagMatch,
} = require('../services/ai/xepHangRag.helper');
const {
  createDocumentIngestor,
} = require('../services/ai/napTaiLieuRag.helper');
const {
  createRagRetriever,
} = require('../services/ai/khoTriThucRag.service');
const {
  deduplicateRagSources,
  sanitizeChatHistory,
} = require('../services/ai/chuanBiHoiThoaiAi.helper');
const {
  createSseStreamSession,
  buildRagFileResponseHeaders,
} = require('../services/ai/luongSseAi.helper');
const {
  createAiAuditLogger,
} = require('../services/ai/kiemToanAi.helper');
const {
  createTroLyAiService,
} = require('../services/ai/troLyAi.service');
const { chunkDocumentText } = require('../services/ai/docTaiLieuAi.service');
const { classifyRagIntent } = require('../services/ai/cheDoVaPhanHoiAi.helper');
const { ROLES } = require('../utils/vaiTro.utils');

const silentLogger = { warn: () => {}, log: () => {}, error: () => {} };

test('Đợt 8 Unit — AI Gateway failover khi gặp lỗi 401 Auth, Timeout và fallback Offline Mock', async () => {
  const calls = [];
  const authFailAdapter = {
    id: 'provider_a',
    name: 'Provider A',
    supportsMultimodal: false,
    isOfflineFallback: false,
    isConfigured: () => true,
    getDefaultModel: () => 'model-a',
    invoke: async () => {
      calls.push('provider_a');
      const err = new Error('Invalid API key');
      err.status = 401;
      throw err;
    },
  };
  const timeoutAdapter = {
    id: 'provider_b',
    name: 'Provider B',
    supportsMultimodal: false,
    isOfflineFallback: false,
    isConfigured: () => true,
    getDefaultModel: () => 'model-b',
    invoke: async () => {
      calls.push('provider_b');
      const err = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    },
  };
  const healthyAdapter = {
    id: 'provider_c',
    name: 'Provider C',
    supportsMultimodal: false,
    isOfflineFallback: false,
    isConfigured: () => true,
    getDefaultModel: () => 'model-c',
    invoke: async () => {
      calls.push('provider_c');
      return { text: 'Phản hồi từ Provider C', provider: 'provider_c', model: 'model-c', tokens: 42 };
    },
  };

  const gateway = createAiGateway({
    adapters: [authFailAdapter, timeoutAdapter, healthyAdapter, createOfflineMockProviderAdapter()],
    logger: silentLogger,
  });

  const okRes = await gateway.generateAIResponse({
    prompt: 'Xin chào',
    providerOrder: ['provider_a', 'provider_b', 'provider_c'],
  });
  assert.equal(okRes.provider, 'provider_c');
  assert.equal(okRes.text, 'Phản hồi từ Provider C');
  assert.deepEqual(calls, ['provider_a', 'provider_b', 'provider_c']);

  // Khi toàn bộ online provider đều lỗi -> rơi xuống offline_mock với mã lỗi chuẩn hóa
  const allFailGateway = createAiGateway({
    adapters: [authFailAdapter, timeoutAdapter, createOfflineMockProviderAdapter()],
    logger: silentLogger,
  });
  const fallbackRes = await allFailGateway.generateAIResponse({
    prompt: 'Quy định mới là gì?',
    providerOrder: ['provider_a', 'provider_b'],
    ragMissingEvidence: true,
  });
  assert.equal(fallbackRes.provider, 'offline_mock');
  assert.equal(fallbackRes.fallbackErrors.length, 2);
  assert.equal(fallbackRes.fallbackErrors[0].code, 'AUTH_ERROR');
  assert.equal(fallbackRes.fallbackErrors[1].code, 'TIMEOUT');
});

test('Đợt 8 Unit — OCP: Thêm provider mới vào Gateway hoạt động ngay không cần sửa luồng hội thoại', async () => {
  const gateway = createAiGateway({
    adapters: [createOfflineMockProviderAdapter()],
    logger: silentLogger,
  });

  const customOpenAiAdapter = createOpenAICompatibleProviderAdapter({
    id: 'custom_llm',
    name: 'Custom LLM',
    description: 'Nhà cung cấp mở rộng kiểm chứng OCP',
    endpoint: 'https://example.invalid/v1/chat/completions',
    apiKeyEnv: 'CUSTOM_LLM_KEY',
    modelEnv: 'CUSTOM_LLM_MODEL',
    defaultModel: 'custom-v1',
    invokeTransport: async ({ provider, model, prompt }) => ({
      text: `Custom reply for: ${prompt}`,
      provider,
      model,
      tokens: 18,
    }),
  });
  gateway.registerProvider(customOpenAiAdapter);

  const service = createTroLyAiService({
    gateway,
    syncConfig: async () => {},
    searchChunks: async () => [],
    buildContext: async ({ prompt }) => ({
      mode: 'general',
      modeMeta: { id: 'general', name: 'Tổng hợp' },
      systemInstruction: 'sys',
      enrichedPrompt: prompt,
      mockContext: null,
    }),
    env: { AI_DEFAULT_PROVIDER: 'custom_llm', CUSTOM_LLM_KEY: 'secret-test-key' },
  });

  const providersPayload = await service.getAvailableProviders();
  assert.ok(providersPayload.providers.some((p) => p.id === 'custom_llm' && p.isConfigured === true));

  // Chạy hội thoại chọn trực tiếp provider mới qua troLyAi.service mà không cần sửa code hội thoại
  const chatRes = await service.processAiChat({
    body: { tin_nhan: 'Kiểm tra mở rộng provider', nha_cung_cap: 'custom_llm', che_do: 'general' },
    currentUser: { id: 'u-1', vai_tro_chinh: ROLES.GIANG_VIEN },
  });
  // Runtime env mặc định của gateway đọc process.env nếu không truyền env vào createAiGateway -> test với gateway nhận env
  assert.ok(chatRes.reply.length > 0);

  const envGateway = createAiGateway({
    adapters: [customOpenAiAdapter, createOfflineMockProviderAdapter()],
    env: { AI_DEFAULT_PROVIDER: 'custom_llm', CUSTOM_LLM_KEY: 'secret-test-key' },
    logger: silentLogger,
  });
  const envService = createTroLyAiService({
    gateway: envGateway,
    syncConfig: async () => {},
    searchChunks: async () => [],
    buildContext: async ({ prompt }) => ({
      mode: 'general',
      modeMeta: { id: 'general', name: 'Tổng hợp' },
      systemInstruction: 'sys',
      enrichedPrompt: prompt,
      mockContext: null,
    }),
    env: { AI_DEFAULT_PROVIDER: 'custom_llm', CUSTOM_LLM_KEY: 'secret-test-key' },
  });
  const customChatRes = await envService.processAiChat({
    body: { tin_nhan: 'Xin chào OCP', nha_cung_cap: 'custom_llm', che_do: 'general' },
    currentUser: { id: 'u-1', vai_tro_chinh: ROLES.GIANG_VIEN },
  });
  assert.equal(customChatRes.provider, 'custom_llm');
  assert.equal(customChatRes.model, 'custom-v1');
  assert.equal(customChatRes.response_mode, 'live_ai');
  assert.equal('fallbackErrors' in customChatRes, false);
});

test('Đợt 8 Unit — Hủy luồng stream (AbortSignal & SSE client disconnect) dừng ngay, không fallback', async () => {
  const controller = new AbortController();
  let backupCalled = false;

  const slowStreamAdapter = {
    id: 'slow_stream',
    name: 'Slow Stream',
    supportsMultimodal: false,
    isOfflineFallback: false,
    isConfigured: () => true,
    getDefaultModel: () => 'slow-1',
    invoke: async ({ signal, onChunk }) => {
      onChunk('Phần đầu ');
      controller.abort();
      if (signal.aborted) {
        const err = new Error('Stream aborted');
        err.name = 'AbortError';
        throw err;
      }
      return { text: 'Không bao giờ tới', provider: 'slow_stream', model: 'slow-1', tokens: 1 };
    },
  };
  const backupAdapter = {
    id: 'backup',
    name: 'Backup',
    supportsMultimodal: false,
    isOfflineFallback: false,
    isConfigured: () => true,
    getDefaultModel: () => 'backup-1',
    invoke: async () => {
      backupCalled = true;
      return { text: 'Backup', provider: 'backup', model: 'backup-1', tokens: 1 };
    },
  };

  const gateway = createAiGateway({
    adapters: [slowStreamAdapter, backupAdapter, createOfflineMockProviderAdapter()],
    logger: silentLogger,
  });

  const chunks = [];
  await assert.rejects(
    () =>
      gateway.generateAIResponseStream({
        prompt: 'Stream dài',
        providerOrder: ['slow_stream', 'backup'],
        signal: controller.signal,
        onChunk: (d) => chunks.push(d),
      }),
    (err) => err.providerErrorCode === 'ABORTED'
  );
  assert.deepEqual(chunks, ['Phần đầu ']);
  assert.equal(backupCalled, false);

  // Kiểm chứng vòng đời createSseStreamSession khi client đóng kết nối giữa chừng
  const mockRes = new EventEmitter();
  mockRes.headers = {};
  mockRes.written = [];
  mockRes.headersSent = false;
  mockRes.writableEnded = false;
  mockRes.writableFinished = false;
  mockRes.setHeader = (k, v) => {
    mockRes.headers[k] = v;
  };
  mockRes.write = (chunk) => {
    mockRes.written.push(chunk);
  };
  mockRes.end = () => {
    mockRes.writableEnded = true;
  };

  const sse = createSseStreamSession(mockRes, { keepaliveMs: 60000 });
  sse.ensureKeepaliveActive();
  assert.equal(sse.writeEvent('chunk', { delta: 'A' }), true);
  assert.equal(sse.hasStartedStreaming(), true);
  mockRes.emit('close');
  assert.equal(sse.isAborted(), true);
  assert.equal(sse.writeEvent('chunk', { delta: 'B' }), false);
  sse.cleanup();

  // Kiểm tra header tải/xem tệp RAG an toàn
  const pdfHeaders = buildRagFileResponseHeaders({
    doc: { loai_tep: 'pdf', ten_tep_goc: 'Quy chế đào tạo.pdf' },
    fileStream: { size: 1234 },
    isInlineRequested: true,
  });
  assert.match(pdfHeaders['Content-Disposition'], /^inline;/);
  assert.equal(pdfHeaders['X-Content-Type-Options'], 'nosniff');
  assert.equal(pdfHeaders['Content-Length'], '1234');

  const docxHeaders = buildRagFileResponseHeaders({
    doc: { loai_tep: 'docx', ten_tep_goc: 'Bieu mau.docx' },
    fileStream: {},
    isInlineRequested: true,
  });
  assert.match(docxHeaders['Content-Disposition'], /^attachment;/);
});

test('Đợt 8 Unit — RAG ranking, thiếu bằng chứng (missing evidence) và gộp trùng nguồn trích dẫn', async () => {
  const chunks = [
    {
      id: 'c1',
      tai_lieu_id: 'doc-1',
      thu_tu: 0,
      noi_dung_chunk: 'Điều 5: Giảng viên đi muộn quá 15 phút bị tính vi phạm chấm công và cần giải trình với trưởng khoa.',
      vector_embedding: null,
    },
    {
      id: 'c2',
      tai_lieu_id: 'doc-1',
      thu_tu: 1,
      noi_dung_chunk: 'Điều 6: Mức phạt đi muộn quá 15 phút lặp lại 3 lần trong tháng sẽ giảm trừ hệ số thi đua.',
      vector_embedding: null,
    },
    {
      id: 'c3',
      tai_lieu_id: 'doc-2',
      thu_tu: 0,
      noi_dung_chunk: 'Hướng dẫn tổ chức hội thảo nghiên cứu khoa học sinh viên hàng năm.',
      vector_embedding: null,
    },
  ];

  const matched = scoreAndRankChunks({
    query: 'Quy định đi muộn quá 15 phút bị xử lý thế nào?',
    chunks,
    topK: 4,
  });
  assert.ok(matched.length >= 1);
  assert.equal(matched[0].chunk.tai_lieu_id, 'doc-1');

  // Câu hỏi hoàn toàn không có bằng chứng trong kho -> không trả false positive
  const unmatched = scoreAndRankChunks({
    query: 'Mức phụ cấp đi công tác nước ngoài tại Nhật Bản là bao nhiêu?',
    chunks,
    topK: 4,
  });
  assert.equal(unmatched.length, 0);
  assert.equal(
    isReliableRagMatch({ score: 0.2, kwScore: 0.2, matchedCount: 1, totalKeywords: 4 }),
    false
  );

  // Deduplicate citations theo từng tài liệu và giữ điểm cao nhất + số đoạn
  const sources = deduplicateRagSources([
    { documentId: 'doc-1', title: 'Quy chế chấm công', thu_tu: 0, score: 0.72, so_trang_uoc_luong: 2 },
    { documentId: 'doc-1', title: 'Quy chế chấm công', thu_tu: 1, score: 0.91, so_trang_uoc_luong: 3 },
    { documentId: 'doc-2', title: 'Sổ tay NCKH', thu_tu: 0, score: 0.55 },
  ]);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].documentId, 'doc-1');
  assert.equal(sources[0].chunkCount, 2);
  assert.equal(sources[0].score, 0.91);
  assert.equal(sources[0].page, 2);

  // Kiểm tra luồng thiếu bằng chứng nội bộ trong troLyAi.service (không bịa trích dẫn)
  const gateway = createAiGateway({
    adapters: [createOfflineMockProviderAdapter()],
    logger: silentLogger,
  });
  const service = createTroLyAiService({
    gateway,
    syncConfig: async () => {},
    classifyIntent: classifyRagIntent,
    searchChunks: async () => [],
    buildContext: async ({ ragMissingEvidence }) => ({
      mode: 'rag_doc',
      modeMeta: { id: 'rag_doc', name: 'Tra cứu tài liệu' },
      systemInstruction: 'sys',
      enrichedPrompt: 'Quy định phụ cấp công tác nước ngoài?',
      mockContext: { ragMissingEvidence },
    }),
  });

  const missingEvidenceRes = await service.processAiChat({
    body: { tin_nhan: 'Quy định của trường về phụ cấp công tác nước ngoài là bao nhiêu?', nha_cung_cap: 'offline_mock' },
    currentUser: { id: 'admin-1', vai_tro_chinh: ROLES.ADMIN },
  });
  assert.deepEqual(missingEvidenceRes.sources, []);
  assert.match(missingEvidenceRes.reply, /chưa có tài liệu|không tìm thấy|chưa tìm thấy/i);
  assert.deepEqual(missingEvidenceRes.fallbackErrors, []);
});

test('Đợt 8 Unit — RAG Retriever RBAC defense-in-depth & Document Ingestor (chunking, dedup, rollback MinIO, audit)', async () => {
  // 1. Chunking chia đoạn hợp lý kèm số trang
  const longText = `${'Điều 1: Quy định giảng dạy và chấm công khuôn mặt tại trường. '.repeat(20)}\n\n${'Điều 2: Quy trình xin nghỉ phép và dạy bù. '.repeat(20)}`;
  const chunks = chunkDocumentText({
    text: longText,
    pages: [
      { pageNum: 1, text: 'Điều 1: Quy định giảng dạy và chấm công khuôn mặt tại trường. '.repeat(20) },
      { pageNum: 2, text: 'Điều 2: Quy trình xin nghỉ phép và dạy bù. '.repeat(20) },
    ],
    chunkSize: 500,
    overlap: 80,
  });
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].so_trang_uoc_luong, 1);

  // 2. RAG Retriever defense-in-depth: lọc bỏ tài liệu cá nhân của người khác dù mock DB trả thừa
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '22222222-2222-4222-8222-222222222222';
  const retriever = createRagRetriever({
    TaiLieuRagModel: {
      findAll: async () => [
        { id: '33333333-3333-4333-8333-333333333333', tieu_de: 'Tài liệu mật người khác', pham_vi: 'ca_nhan', nguoi_tai_id: otherUserId },
        { id: '44444444-4444-4444-8444-444444444444', tieu_de: 'Quy chế chung', pham_vi: 'toan_truong', nguoi_tai_id: otherUserId },
      ],
    },
    PhanDoanTaiLieuModel: {
      findAll: async ({ where }) => {
        // Chỉ được phép truy vấn doc toàn trường, không có doc cá nhân của otherUserId
        const queriedIds = where.tai_lieu_id[Op.in];
        assert.deepEqual(queriedIds, ['44444444-4444-4444-8444-444444444444']);
        return [
          {
            id: 'chunk-ok',
            tai_lieu_id: '44444444-4444-4444-8444-444444444444',
            thu_tu: 0,
            noi_dung_chunk: 'Quy chế nghỉ phép năm cho giảng viên gồm 12 ngày phép tiêu chuẩn.',
            vector_embedding: [0.9, 0.1],
          },
        ];
      },
    },
    embedQuery: async () => [0.9, 0.1],
  });
  const hits = await retriever.searchRelevantChunks({
    query: 'giảng viên được bao nhiêu ngày phép năm?',
    nguoi_dung_id: ownerId,
  });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, 'Quy chế chung');

  // 3. Document Ingestor: phân quyền 401/403, chống trùng SHA-256, happy-path và bồi hoàn xóa MinIO khi DB lỗi
  const deletedKeys = [];
  const ingestorWithDbFailure = createDocumentIngestor({
    TaiLieuRagModel: { findOne: async () => null },
    PhanDoanTaiLieuModel: { bulkCreate: async () => {} },
    storage: {
      putObject: async (key) => ({ objectKey: key }),
      deleteObject: async (key) => {
        deletedKeys.push(key);
      },
    },
    runTransaction: async () => {
      throw new Error('Simulated SQL commit error');
    },
    extractText: async () => ({
      fileType: 'txt',
      text: 'Nội dung quy chế đủ dài để phân đoạn và lưu trữ thử nghiệm rollback.',
      pages: [],
      isLikelyScanned: false,
    }),
    embedBatch: async () => ({ embeddings: [[0.1, 0.2]], modelUsed: 'test-embed' }),
  });

  await assert.rejects(
    () =>
      ingestorWithDbFailure.ingestDocument({
        buffer: Buffer.from('hello'),
        originalname: 'test.txt',
        mimetype: 'text/plain',
        currentUser: null,
      }),
    (err) => err.statusCode === 401
  );

  await assert.rejects(
    () =>
      ingestorWithDbFailure.ingestDocument({
        buffer: Buffer.from('hello'),
        originalname: 'test.txt',
        mimetype: 'text/plain',
        currentUser: { id: ownerId, vai_tro_chinh: ROLES.GIANG_VIEN },
      }),
    (err) => err.statusCode === 403
  );

  await assert.rejects(
    () =>
      ingestorWithDbFailure.ingestDocument({
        buffer: Buffer.from('hello'),
        originalname: 'quy_che.txt',
        mimetype: 'text/plain',
        currentUser: { id: ownerId, vai_tro_chinh: ROLES.ADMIN },
      }),
    /Simulated SQL commit error/
  );
  assert.equal(deletedKeys.length, 1, 'Phải xóa object MinIO mồ côi khi SQL transaction thất bại');

  // Duplicate SHA-256 -> không gọi parser/storage
  let parserCalledOnDup = false;
  const dupIngestor = createDocumentIngestor({
    TaiLieuRagModel: { findOne: async () => ({ id: 'existing-doc', tieu_de: 'Đã tồn tại' }) },
    enrichDocs: async (docs) => docs.map((d) => ({ ...d, tong_so_doan: 3 })),
    extractText: async () => {
      parserCalledOnDup = true;
      return { fileType: 'txt', text: 'abc', pages: [], isLikelyScanned: false };
    },
  });
  const dupRes = await dupIngestor.ingestDocument({
    buffer: Buffer.from('same-content'),
    originalname: 'dup.txt',
    mimetype: 'text/plain',
    currentUser: { id: ownerId, vai_tro_chinh: ROLES.ADMIN },
  });
  assert.equal(dupRes.isDuplicate, true);
  assert.equal(dupRes.document.id, 'existing-doc');
  assert.equal(parserCalledOnDup, false);

  // Happy-path ingest thành công: extract -> chunk -> embed -> MinIO -> SQL transaction
  const createdChunks = [];
  const happyIngestor = createDocumentIngestor({
    TaiLieuRagModel: {
      findOne: async () => null,
      create: async (payload) => ({
        ...payload,
        id: 'new-doc-id',
        save: async () => {},
        toJSON() {
          return { id: this.id, tieu_de: this.tieu_de, pham_vi: this.pham_vi, trang_thai: this.trang_thai };
        },
      }),
    },
    PhanDoanTaiLieuModel: {
      bulkCreate: async (rows) => {
        createdChunks.push(...rows);
      },
    },
    storage: {
      putObject: async (key) => ({ objectKey: key }),
      deleteObject: async () => {},
    },
    runTransaction: async (fn) => fn({}),
    extractText: async () => ({
      fileType: 'txt',
      text: 'Quy chế đào tạo và chấm công giảng viên năm học 2026 gồm các điều khoản cụ thể về giờ chuẩn.',
      pages: [],
      isLikelyScanned: false,
    }),
    embedBatch: async () => ({ embeddings: [[0.5, 0.5]], modelUsed: 'gemini-embedding-test' }),
  });
  const happyRes = await happyIngestor.ingestDocument({
    buffer: Buffer.from('new-doc-buffer'),
    originalname: 'quy_che_2026.txt',
    mimetype: 'text/plain',
    tieu_de: 'Quy chế 2026',
    currentUser: { id: ownerId, vai_tro_chinh: ROLES.ADMIN },
  });
  assert.equal(happyRes.isDuplicate, false);
  assert.equal(happyRes.document.trang_thai, 'san_sang');
  assert.equal(happyRes.document.mo_hinh_embedding, 'gemini-embedding-test');
  assert.equal(createdChunks.length, happyRes.document.tong_so_doan);

  // 4. Audit Logger non-blocking & upload/remove qua troLyAi.service
  const auditEvents = [];
  const auditLogger = createAiAuditLogger({
    AuditModel: {
      create: async (payload) => {
        auditEvents.push(payload);
      },
    },
    logger: silentLogger,
  });
  const docService = createTroLyAiService({
    syncConfig: async () => {},
    ingestRagDoc: happyIngestor.ingestDocument,
    deleteRagDoc: async (id) => ({ deletedId: id, tieu_de: 'Quy chế 2026' }),
    auditLogger,
  });
  await docService.uploadRagDocument({
    file: { buffer: Buffer.from('abc'), originalname: 'quy_che_2026.txt', mimetype: 'text/plain' },
    tieu_de: 'Quy chế 2026',
    currentUser: { id: ownerId, vai_tro_chinh: ROLES.ADMIN },
    ip: '127.0.0.1',
  });
  await docService.removeRagDocument({
    id: 'new-doc-id',
    currentUser: { id: ownerId, vai_tro_chinh: ROLES.ADMIN },
    ip: '127.0.0.1',
  });
  assert.equal(auditEvents.length, 2);
  assert.equal(auditEvents[0].hanh_dong, 'UPLOAD_RAG_DOCUMENT');
  assert.equal(auditEvents[1].hanh_dong, 'DELETE_RAG_DOCUMENT');

  const sanitized = sanitizeChatHistory([
    { role: 'user', content: '  Xin chào  ' },
    { role: 'model', text: 'Chào bạn' },
    { role: 'user', content: '   ' },
  ]);
  assert.deepEqual(sanitized, [
    { role: 'user', content: 'Xin chào' },
    { role: 'assistant', content: 'Chào bạn' },
  ]);

  const err429 = normalizeProviderError(Object.assign(new Error('Too Many Requests'), { status: 429 }), 'groq');
  assert.equal(err429.providerErrorCode, 'RATE_LIMIT');
});
