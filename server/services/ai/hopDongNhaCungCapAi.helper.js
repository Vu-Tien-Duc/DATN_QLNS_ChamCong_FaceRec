// Hợp đồng chuẩn cho từng nhà cung cấp AI (Provider Adapter Contract): Gemini, OpenAI-compatible (Groq/DeepSeek) và Offline Mock
const {
  DEFAULT_TIMEOUT_MS,
  STREAM_CONNECT_TIMEOUT_MS,
  buildCombinedSignal,
  fetchForStream,
  sanitizeModelName,
  safeParseJsonResponse,
  workingGeminiByKey,
  deprecatedGeminiByKey,
  getKeyFingerprint,
  isPermanentModelDeprecationError,
  getGeminiChatModelChain,
  callGemini,
  callGeminiStream,
} = require('./ketNoiGeminiAi.helper');
const { getSmartMockReply } = require('./cheDoVaPhanHoiAi.helper');

const normalizeProviderError = (err, providerId = 'unknown') => {
  const error = err instanceof Error ? err : new Error(String(err || 'Lỗi không xác định từ nhà cung cấp AI.'));
  const status = Number(error.status || error.statusCode || 0) || null;
  const causeDetail = error.cause?.code || error.cause?.message || '';
  if (causeDetail && String(error.message || '').toLowerCase() === 'fetch failed') {
    error.message = `fetch failed (${causeDetail})`;
  }
  const message = String(error.message || '');
  const lowerMsg = message.toLowerCase();

  let code = error.code || 'PROVIDER_ERROR';
  if (error.name === 'AbortError' || lowerMsg.includes('aborted')) {
    code = 'ABORTED';
  } else if (
    error.name === 'TimeoutError' ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('quá thời gian') ||
    status === 408 ||
    status === 504
  ) {
    code = 'TIMEOUT';
  } else if (status === 401 || status === 403) {
    code = 'AUTH_ERROR';
  } else if (status === 429) {
    code = 'RATE_LIMIT';
  } else if (status && status >= 500) {
    code = 'UPSTREAM_ERROR';
  }

  error.provider = error.provider || providerId;
  error.status = status;
  error.providerErrorCode = code;
  return error;
};

const isTransientOpenAiNetworkError = (err, signal = null) => {
  if (signal?.aborted) return false;
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  const causeCode = String(err.cause?.code || err.code || '').toUpperCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('quá thời gian kết nối') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('eai_again') ||
    causeCode.startsWith('UND_ERR_') ||
    ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE', 'ENOTFOUND'].includes(causeCode)
  );
};

// Hàm gọi chuẩn OpenAI Chat Completions (dùng chung cho Groq, DeepSeek và các provider tương thích OpenAI)
const callOpenAICompatible = async ({
  provider,
  providerLabel,
  endpoint,
  key,
  defaultModel,
  prompt,
  systemInstruction = '',
  history = [],
  model,
  temperature = 0.7,
  maxTokens = 8192,
  stream = false,
  signal = null,
  onChunk = null,
  fetchImpl = fetch,
  fetchForStreamImpl = fetchForStream,
}) => {
  const messages = [];
  if (systemInstruction && systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction.trim() });
  }

  if (Array.isArray(history) && history.length > 0) {
    for (const msg of history) {
      const role = msg.role === 'model' || msg.role === 'assistant' ? 'assistant' : 'user';
      const content = msg.content || msg.text || '';
      if (content.trim()) {
        messages.push({ role, content });
      }
    }
  }

  messages.push({ role: 'user', content: prompt });

  const safeModel = sanitizeModelName(model, defaultModel);
  const requestOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: safeModel,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(stream ? { stream: true } : {}),
    }),
  };

  const MAX_TRANSIENT_RETRIES = 1;
  let response = null;
  for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt += 1) {
    try {
      response = stream
        ? await fetchForStreamImpl(endpoint, requestOptions, { signal, connectTimeoutMs: STREAM_CONNECT_TIMEOUT_MS })
        : await fetchImpl(endpoint, {
            ...requestOptions,
            signal: buildCombinedSignal([AbortSignal.timeout(DEFAULT_TIMEOUT_MS), signal]),
          });
      if (
        !response.ok &&
        [502, 503, 504].includes(response.status) &&
        attempt < MAX_TRANSIENT_RETRIES &&
        !signal?.aborted
      ) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      break;
    } catch (fetchErr) {
      if (attempt < MAX_TRANSIENT_RETRIES && isTransientOpenAiNetworkError(fetchErr, signal)) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw normalizeProviderError(fetchErr, provider);
    }
  }

  if (!response.ok) {
    const data = await safeParseJsonResponse(response, providerLabel);
    const errorMsg = data?.error?.message || `Lỗi ${providerLabel} API (${response.status}): ${response.statusText}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.provider = provider;
    throw normalizeProviderError(err, provider);
  }

  if (stream && response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    let totalTokens = null;

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      let parsed = null;
      try {
        parsed = JSON.parse(payload);
      } catch {
        return;
      }
      if (parsed?.usage?.total_tokens) {
        totalTokens = parsed.usage.total_tokens;
      }
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) {
        fullText += delta;
        if (typeof onChunk === 'function') onChunk(delta);
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) processLine(line);
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split(/\r?\n/)) processLine(line);
      }
    } finally {
      if (typeof reader.releaseLock === 'function') {
        reader.releaseLock();
      }
    }

    if (!fullText.trim()) {
      throw normalizeProviderError(new Error(`${providerLabel} API không trả về nội dung hợp lệ.`), provider);
    }
    return { text: fullText.trim(), provider, model: safeModel, tokens: totalTokens };
  }

  const data = await safeParseJsonResponse(response, providerLabel);
  const replyText = data?.choices?.[0]?.message?.content;
  if (!replyText) {
    throw normalizeProviderError(new Error(`${providerLabel} API không trả về nội dung hợp lệ.`), provider);
  }
  if (stream && typeof onChunk === 'function') {
    onChunk(replyText.trim());
  }

  return {
    text: replyText.trim(),
    provider,
    model: safeModel,
    tokens: data?.usage?.total_tokens || null,
  };
};

// Gọi Groq Cloud API (Llama)
const callGroq = async ({ apiKey, model = 'openai/gpt-oss-120b', maxTokens = 8192, ...rest }) => {
  const key = apiKey || process.env.GROQ_API_KEY;
  if (!key) throw normalizeProviderError(new Error('Chưa cấu hình GROQ_API_KEY.'), 'groq');
  return callOpenAICompatible({
    ...rest,
    provider: 'groq',
    providerLabel: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    key,
    defaultModel: 'openai/gpt-oss-120b',
    model,
    maxTokens,
  });
};

// Gọi DeepSeek API
const callDeepSeek = async ({ apiKey, model = 'deepseek-chat', maxTokens = 8192, ...rest }) => {
  const key = apiKey || process.env.DEEPSEEK_API_KEY;
  if (!key) throw normalizeProviderError(new Error('Chưa cấu hình DEEPSEEK_API_KEY.'), 'deepseek');
  return callOpenAICompatible({
    ...rest,
    provider: 'deepseek',
    providerLabel: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/chat/completions',
    key,
    defaultModel: 'deepseek-chat',
    model,
    maxTokens,
  });
};

// Phản hồi dự phòng nội bộ khi chưa cấu hình API key hoặc toàn bộ provider ngoại tuyến (không bịa quy chế/số liệu)
const callOfflineMock = ({
  prompt,
  mode = 'hr_work',
  mockContext = null,
  ragChunks = [],
  inlineDocument = null,
  hasImageAttachment = false,
  ragMissingEvidence = false,
}) => {
  let reply = '';
  try {
    reply = getSmartMockReply({
      prompt,
      mode,
      mockContext,
      ragChunks,
      inlineDocument,
      hasImageAttachment,
      ragMissingEvidence,
    });
  } catch {
    reply =
      '**[Chế độ dự phòng ngoại tuyến]** Các kết nối AI ngoài hiện không khả dụng nên hệ thống chưa thể xử lý câu hỏi này. Vui lòng thử lại sau ít phút.';
  }

  return {
    text: reply,
    provider: 'offline_mock',
    model: 'rule-based-v1',
    response_mode: 'offline_mock',
    tokens: 0,
  };
};

// Adapter chuẩn cho Google Gemini (tự quản lý model chain fallback và cache model khả dụng)
const createGeminiProviderAdapter = ({
  callSync = callGemini,
  callStream = callGeminiStream,
  getModelChain = getGeminiChatModelChain,
  logger = console,
} = {}) => ({
  id: 'gemini',
  name: 'Google Gemini',
  description: 'Mô hình AI đa phương thức của Google (hỗ trợ cả ảnh OCR & PDF scan)',
  supportsMultimodal: true,
  isOfflineFallback: false,
  isConfigured: (env = process.env) => Boolean(env?.GEMINI_API_KEY),
  getDefaultModel: (env = process.env) => getModelChain(null, env?.GEMINI_API_KEY)[0],
  invoke: async (request, { env = process.env, hasEmittedChunk = () => false } = {}) => {
    const apiKey = env?.GEMINI_API_KEY;
    if (!apiKey) {
      throw normalizeProviderError(new Error('Chưa cấu hình GEMINI_API_KEY.'), 'gemini');
    }
    const fp = getKeyFingerprint(apiKey);
    const geminiModels = [...getModelChain(request.model, apiKey)];
    const triedModels = new Set();
    let lastGeminiErr = null;

    for (let i = 0; i < geminiModels.length; i += 1) {
      const candidateModel = geminiModels[i];
      if (triedModels.has(candidateModel)) continue;
      triedModels.add(candidateModel);

      try {
        const res = request.stream
          ? await callStream({
              prompt: request.prompt,
              systemInstruction: request.systemInstruction,
              history: request.history,
              attachments: request.attachments,
              apiKey,
              model: candidateModel,
              temperature: request.temperature,
              maxTokens: request.maxTokens,
              signal: request.signal,
              onChunk: request.onChunk,
            })
          : await callSync({
              prompt: request.prompt,
              systemInstruction: request.systemInstruction,
              history: request.history,
              attachments: request.attachments,
              apiKey,
              model: candidateModel,
              temperature: request.temperature,
              maxTokens: request.maxTokens,
              signal: request.signal,
            });

        workingGeminiByKey.set(fp, candidateModel);
        return res;
      } catch (rawErr) {
        const geminiErr = normalizeProviderError(rawErr, 'gemini');
        if (request.signal?.aborted || hasEmittedChunk()) {
          throw geminiErr;
        }
        lastGeminiErr = geminiErr;
        if (geminiErr.status === 401 || geminiErr.status === 403) {
          throw geminiErr;
        }
        if (isPermanentModelDeprecationError(geminiErr)) {
          const depSet = deprecatedGeminiByKey.get(fp) || new Set();
          depSet.add(candidateModel);
          deprecatedGeminiByKey.set(fp, depSet);
        }
        const suggestedMatch = String(geminiErr.message || '').match(/use\s+models\/([a-zA-Z0-9._-]+)/i);
        if (suggestedMatch?.[1]) {
          try {
            const suggestedModel = sanitizeModelName(suggestedMatch[1], null);
            if (suggestedModel && !triedModels.has(suggestedModel)) {
              geminiModels.splice(i + 1, 0, suggestedModel);
            }
          } catch {
            // Bỏ qua nếu tên model gợi ý không hợp lệ
          }
        }
        logger.warn(
          `[AI Gateway Warning] Model Gemini "${candidateModel}" gặp lỗi (${geminiErr.message}), thử model dự phòng...`
        );
      }
    }

    throw lastGeminiErr || normalizeProviderError(new Error('Không tìm thấy model Gemini khả dụng.'), 'gemini');
  },
});

// Adapter chuẩn cho các nhà cung cấp tương thích OpenAI API (Groq, DeepSeek, hoặc nhà cung cấp mới)
const createOpenAICompatibleProviderAdapter = ({
  id,
  name,
  description,
  providerLabel,
  endpoint,
  apiKeyEnv,
  modelEnv,
  defaultModel,
  supportsMultimodal = false,
  invokeTransport = callOpenAICompatible,
}) => ({
  id,
  name,
  description,
  supportsMultimodal,
  isOfflineFallback: false,
  isConfigured: (env = process.env) => Boolean(env?.[apiKeyEnv]),
  getDefaultModel: (env = process.env) => env?.[modelEnv] || defaultModel,
  invoke: async (request, { env = process.env } = {}) => {
    const key = env?.[apiKeyEnv];
    if (!key) {
      throw normalizeProviderError(new Error(`Chưa cấu hình ${apiKeyEnv}.`), id);
    }
    return invokeTransport({
      provider: id,
      providerLabel: providerLabel || name,
      endpoint,
      key,
      defaultModel,
      prompt: request.prompt,
      systemInstruction: request.systemInstruction,
      history: request.history,
      model: request.model || env?.[modelEnv] || defaultModel,
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      stream: Boolean(request.stream),
      signal: request.signal,
      onChunk: request.onChunk,
    });
  },
});

// Adapter chuẩn cho chế độ dự phòng ngoại tuyến nội bộ
const createOfflineMockProviderAdapter = ({ callMock = callOfflineMock } = {}) => ({
  id: 'offline_mock',
  name: 'Offline Mock Engine',
  description: 'Động cơ dự phòng nội bộ đối soát CSDL và trích lục tài liệu khi ngoại tuyến',
  supportsMultimodal: true,
  isOfflineFallback: true,
  isConfigured: () => true,
  getDefaultModel: () => 'rule-based-v1',
  invoke: async (request) => {
    const offlineRes = callMock({
      prompt: request.prompt,
      systemInstruction: request.systemInstruction,
      mode: request.mode,
      mockContext: request.mockContext,
      ragChunks: request.ragChunks,
      inlineDocument: request.inlineDocument,
      hasImageAttachment: request.hasImageAttachment,
      ragMissingEvidence: request.ragMissingEvidence,
    });
    if (request.stream && typeof request.onChunk === 'function') {
      request.onChunk(offlineRes.text);
    }
    return offlineRes;
  },
});

const createDefaultProviderAdapters = () => [
  createGeminiProviderAdapter(),
  createOpenAICompatibleProviderAdapter({
    id: 'groq',
    name: 'Groq Cloud',
    providerLabel: 'Groq',
    description: 'Suy luận tốc độ cao với mô hình Llama 3 mã nguồn mở',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    apiKeyEnv: 'GROQ_API_KEY',
    modelEnv: 'GROQ_MODEL',
    defaultModel: 'openai/gpt-oss-120b',
  }),
  createOpenAICompatibleProviderAdapter({
    id: 'deepseek',
    name: 'DeepSeek',
    providerLabel: 'DeepSeek',
    description: 'Mô hình lập trình và suy luận chi phí siêu tiết kiệm',
    endpoint: 'https://api.deepseek.com/chat/completions',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    modelEnv: 'DEEPSEEK_MODEL',
    defaultModel: 'deepseek-chat',
  }),
  createOfflineMockProviderAdapter(),
];

module.exports = {
  normalizeProviderError,
  callOpenAICompatible,
  callGroq,
  callDeepSeek,
  callOfflineMock,
  createGeminiProviderAdapter,
  createOpenAICompatibleProviderAdapter,
  createOfflineMockProviderAdapter,
  createDefaultProviderAdapters,
};
