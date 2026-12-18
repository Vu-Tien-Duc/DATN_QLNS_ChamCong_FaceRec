// Cổng điều phối đa mô hình AI (AI Gateway - Adapter Pattern): định tuyến tự động và chuyển đổi dự phòng (Failover).
const dns = require('dns');
// Ưu tiên phân giải DNS theo IPv4 trước để tránh lỗi timeout khi gọi API AI trên mạng không hỗ trợ IPv6
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}
const {
  SAFE_MODEL_NAME_REGEX,
  sanitizeModelName,
  getGeminiChatModelChain,
  getDefaultEmbeddingModel,
  callGemini,
  callGeminiStream,
  embedTextWithGemini,
  embedBatchWithGemini,
} = require('./ketNoiGeminiAi.helper');
const {
  normalizeProviderError,
  callOpenAICompatible,
  callGroq,
  callDeepSeek,
  callOfflineMock,
  createDefaultProviderAdapters,
} = require('./hopDongNhaCungCapAi.helper');

const normalizePromptForRouting = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const MATH_OR_CODE_ROUTING_REGEX =
  /\b(code|lap trinh|javascript|typescript|react|node|python|sql|bug|thuat toan|toan|chung minh|phuong trinh|bat dang thuc|tich phan|dao ham|hinh vuong|tam giac|xac suat|logic|dirichlet|can bac|de thi toan)\b/;

// Khởi tạo AI Gateway theo mẫu Adapter Pattern, cho phép đăng ký động nhiều nhà cung cấp LLM (Gemini, Groq, DeepSeek)
const createAiGateway = ({
  adapters = createDefaultProviderAdapters(),
  env = null,
  logger = console,
} = {}) => {
  const registry = new Map();
  const registerProvider = (adapter) => {
    if (!adapter || !adapter.id || typeof adapter.invoke !== 'function') {
      throw new Error('Adapter nhà cung cấp AI không hợp lệ (thiếu id hoặc hàm invoke).');
    }
    registry.set(String(adapter.id).trim().toLowerCase(), adapter);
    return adapter;
  };

  for (const adapter of adapters) {
    registerProvider(adapter);
  }

  const getRuntimeEnv = (overrideEnv) => overrideEnv || env || process.env;

  const getOnlineAdapters = (runtimeEnv, { hasMultimodalAttachments = false } = {}) =>
    Array.from(registry.values()).filter((adapter) => {
      if (adapter.isOfflineFallback) return false;
      if (hasMultimodalAttachments && !adapter.supportsMultimodal) return false;
      return typeof adapter.isConfigured === 'function' ? Boolean(adapter.isConfigured(runtimeEnv)) : true;
    });

  const getOfflineFallbackAdapter = () =>
    Array.from(registry.values()).find((adapter) => adapter.isOfflineFallback) || registry.get('offline_mock') || null;

  // Định tuyến tự động (Auto-Routing): ưu tiên DeepSeek cho toán/code, Gemini cho đa phương thức và RAG
  const resolveAutoProviderOrder = ({
    prompt = '',
    mode = 'hr_work',
    hasMultimodalAttachments = false,
    providerOrder = null,
    runtimeEnv = null,
  } = {}) => {
    const activeEnv = getRuntimeEnv(runtimeEnv);
    const configuredAdapters = getOnlineAdapters(activeEnv, { hasMultimodalAttachments });
    const configuredIds = configuredAdapters.map((a) => a.id);

    if (hasMultimodalAttachments) {
      if (configuredIds.length > 0) return configuredIds;
      const multimodalIds = Array.from(registry.values())
        .filter((a) => !a.isOfflineFallback && a.supportsMultimodal)
        .map((a) => a.id);
      return multimodalIds.length > 0 ? multimodalIds : ['gemini'];
    }

    if (configuredIds.length === 0) {
      return [];
    }

    if (Array.isArray(providerOrder) && providerOrder.length > 0) {
      return Array.from(new Set([...providerOrder, ...configuredIds].filter((id) => configuredIds.includes(id))));
    }

    const defaultCfg = activeEnv?.AI_DEFAULT_PROVIDER || 'gemini';
    const norm = normalizePromptForRouting(prompt);
    const isMathOrCodePrompt = MATH_OR_CODE_ROUTING_REGEX.test(norm);

    let priorityList;
    if (defaultCfg && defaultCfg !== 'auto') {
      priorityList = [defaultCfg, 'gemini', 'groq', 'deepseek', ...configuredIds];
    } else if (isMathOrCodePrompt) {
      priorityList = ['deepseek', 'gemini', 'groq', ...configuredIds];
    } else if (mode === 'rag_doc' || mode === 'research' || mode === 'survey') {
      priorityList = ['gemini', 'groq', 'deepseek', ...configuredIds];
    } else {
      priorityList = ['gemini', 'groq', 'deepseek', ...configuredIds];
    }

    return Array.from(new Set(priorityList.filter((id) => configuredIds.includes(id))));
  };

  const resolveExecutionOrder = ({
    prompt = '',
    mode = 'hr_work',
    provider = null,
    hasMultimodalAttachments = false,
    providerOrder = null,
    runtimeEnv = null,
  } = {}) => {
    const activeEnv = getRuntimeEnv(runtimeEnv);
    const isAutoProvider = !provider || provider === 'auto';
    const preferred = hasMultimodalAttachments
      ? provider === 'offline_mock'
        ? 'offline_mock'
        : isAutoProvider
          ? null
          : registry.get(provider)?.supportsMultimodal
            ? provider
            : 'gemini'
      : isAutoProvider
        ? null
        : provider;

    if (preferred === 'offline_mock') {
      return ['offline_mock'];
    }

    if (isAutoProvider && (!preferred || hasMultimodalAttachments)) {
      return resolveAutoProviderOrder({ prompt, mode, hasMultimodalAttachments, providerOrder, runtimeEnv: activeEnv });
    }

    const configuredIds = getOnlineAdapters(activeEnv, { hasMultimodalAttachments }).map((a) => a.id);
    const customFallback = Array.isArray(providerOrder) ? providerOrder : configuredIds;
    const availableProviders = customFallback.filter((id) => {
      const adapter = registry.get(id);
      if (!adapter || adapter.isOfflineFallback) return false;
      if (hasMultimodalAttachments && !adapter.supportsMultimodal) return false;
      return id === preferred || adapter.isConfigured(activeEnv);
    });

    return Array.from(new Set([preferred, ...availableProviders, ...configuredIds].filter(Boolean)));
  };

  // Điều phối gọi LLM kèm Failover tuần tự (chặn failover nếu đã stream chunk) và fallback sang Offline Mock khi mất mạng
  const dispatchAIWithFailover = async ({
    prompt,
    systemInstruction = '',
    history = [],
    attachments = [],
    provider = null,
    model = null,
    mode = 'hr_work',
    mockContext = null,
    ragChunks = [],
    inlineDocument = null,
    hasImageAttachment = false,
    ragMissingEvidence = false,
    temperature = 0.7,
    maxTokens = 8192,
    stream = false,
    signal = null,
    onChunk = null,
    providerOrder = null,
    runtimeEnv = null,
  }) => {
    const activeEnv = getRuntimeEnv(runtimeEnv);
    if (signal?.aborted) {
      const abortErr = new Error('Yêu cầu AI đã bị hủy bởi người dùng.');
      abortErr.name = 'AbortError';
      throw normalizeProviderError(abortErr, provider || 'gateway');
    }

    const validatedExplicitModel = model ? sanitizeModelName(model, null) : null;
    const hasMultimodalAttachments = Array.isArray(attachments) && attachments.length > 0;
    const isAutoProvider = !provider || provider === 'auto';
    const preferred = isAutoProvider ? null : provider;

    const executionOrder = resolveExecutionOrder({
      prompt,
      mode,
      provider,
      hasMultimodalAttachments,
      providerOrder,
      runtimeEnv: activeEnv,
    });

    const errors = [];
    let hasEmittedChunk = false;
    const emitChunk = (delta) => {
      if (!delta) return;
      hasEmittedChunk = true;
      if (typeof onChunk === 'function') {
        onChunk(delta);
      }
    };

    for (const currentProviderId of executionOrder) {
      const adapter = registry.get(currentProviderId);
      if (!adapter) continue;
      if (!adapter.isOfflineFallback && !adapter.isConfigured(activeEnv)) continue;

      const providerExplicitModel = currentProviderId === preferred ? validatedExplicitModel : null;

      try {
        const result = await adapter.invoke(
          {
            prompt,
            systemInstruction,
            history,
            attachments,
            model: providerExplicitModel,
            mode,
            mockContext,
            ragChunks,
            inlineDocument,
            hasImageAttachment,
            ragMissingEvidence,
            temperature,
            maxTokens,
            stream,
            signal,
            onChunk: emitChunk,
          },
          {
            env: activeEnv,
            hasEmittedChunk: () => hasEmittedChunk,
          }
        );
        if (result && errors.length > 0 && !Array.isArray(result.fallbackErrors)) {
          result.fallbackErrors = errors;
        }
        return result;
      } catch (rawErr) {
        const err = normalizeProviderError(rawErr, currentProviderId);
        if (signal?.aborted || err.providerErrorCode === 'ABORTED' || hasEmittedChunk) {
          throw err;
        }
        logger.warn(
          `[AI Gateway Warning] Nhà cung cấp ${currentProviderId} gặp lỗi (${err.message}). Đang chuyển đổi dự phòng...`
        );
        errors.push({
          provider: currentProviderId,
          code: err.providerErrorCode,
          status: err.status,
          error: err.message,
        });
      }
    }

    logger.log('[AI Gateway] Tất cả kết nối API ngoài không khả dụng, chuyển sang chế độ dự phòng Offline Mock.');
    const offlineAdapter = getOfflineFallbackAdapter();
    const mockResult = offlineAdapter
      ? await offlineAdapter.invoke({
          prompt,
          systemInstruction,
          mode,
          mockContext,
          ragChunks,
          inlineDocument,
          hasImageAttachment,
          ragMissingEvidence,
          stream,
          onChunk: emitChunk,
        })
      : callOfflineMock({
          prompt,
          mode,
          mockContext,
          ragChunks,
          inlineDocument,
          hasImageAttachment,
          ragMissingEvidence,
        });
    mockResult.fallbackErrors = errors;
    return mockResult;
  };

  const getRegisteredProviderDescriptors = (runtimeEnv = null) => {
    const activeEnv = getRuntimeEnv(runtimeEnv);
    return Array.from(registry.values()).map((adapter) => ({
      id: adapter.id,
      name: adapter.name,
      model: typeof adapter.getDefaultModel === 'function' ? adapter.getDefaultModel(activeEnv) : null,
      isConfigured: typeof adapter.isConfigured === 'function' ? Boolean(adapter.isConfigured(activeEnv)) : true,
      description: adapter.description || '',
    }));
  };

  const getSupportedProviderIds = () => new Set(['auto', ...registry.keys()]);

  return {
    registerProvider,
    getProvider: (id) => registry.get(String(id || '').trim().toLowerCase()) || null,
    getRegisteredProviderDescriptors,
    getSupportedProviderIds,
    resolveAutoProviderOrder,
    resolveExecutionOrder,
    dispatchAIWithFailover,
    generateAIResponse: (options) => dispatchAIWithFailover({ ...options, stream: false }),
    generateAIResponseStream: (options) => dispatchAIWithFailover({ ...options, stream: true }),
  };
};

const defaultAiGateway = createAiGateway();

module.exports = {
  SAFE_MODEL_NAME_REGEX,
  sanitizeModelName,
  normalizeProviderError,
  createAiGateway,
  defaultAiGateway,
  resolveAutoProviderOrder: defaultAiGateway.resolveAutoProviderOrder,
  resolveExecutionOrder: defaultAiGateway.resolveExecutionOrder,
  getRegisteredProviderDescriptors: defaultAiGateway.getRegisteredProviderDescriptors,
  getSupportedProviderIds: defaultAiGateway.getSupportedProviderIds,
  getGeminiChatModelChain,
  getDefaultEmbeddingModel,
  callGemini,
  callGeminiStream,
  embedTextWithGemini,
  embedBatchWithGemini,
  callOpenAICompatible,
  callGroq,
  callDeepSeek,
  callOfflineMock,
  generateAIResponse: defaultAiGateway.generateAIResponse,
  generateAIResponseStream: defaultAiGateway.generateAIResponseStream,
};
