// Cổng gọi đa mô hình AI (Gemini, Groq, DeepSeek) kèm tự chuyển đổi dự phòng (failover) và embedding RAG
const dns = require('dns');
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}
const {
  DEFAULT_TIMEOUT_MS,
  STREAM_CONNECT_TIMEOUT_MS,  SAFE_MODEL_NAME_REGEX,
  buildCombinedSignal,
  fetchForStream,
  sanitizeModelName,
  safeParseJsonResponse,
  workingGeminiByKey,
  deprecatedGeminiByKey,
  getKeyFingerprint,
  isPermanentModelDeprecationError,
  getGeminiChatModelChain,
  getDefaultEmbeddingModel,
  callGemini,
  callGeminiStream,
  embedTextWithGemini,
  embedBatchWithGemini,
} = require('./ketNoiGeminiAi.helper');

// Hàm dùng chung cho các API chuẩn OpenAI (Groq Cloud & DeepSeek), hỗ trợ cả đồng bộ và SSE streaming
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

  const response = stream
    ? await fetchForStream(endpoint, requestOptions, { signal, connectTimeoutMs: STREAM_CONNECT_TIMEOUT_MS })
    : await fetch(endpoint, {
        ...requestOptions,
        signal: buildCombinedSignal([AbortSignal.timeout(DEFAULT_TIMEOUT_MS), signal]),
      });

  if (!response.ok) {
    const data = await safeParseJsonResponse(response, providerLabel);
    const errorMsg = data?.error?.message || `Lỗi ${providerLabel} API (${response.status}): ${response.statusText}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.provider = provider;
    throw err;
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

    if (!fullText.trim()) {
      throw new Error(`${providerLabel} API không trả về nội dung hợp lệ.`);
    }
    return { text: fullText.trim(), provider, model: safeModel, tokens: totalTokens };
  }

  const data = await safeParseJsonResponse(response, providerLabel);
  const replyText = data?.choices?.[0]?.message?.content;
  if (!replyText) {
    throw new Error(`${providerLabel} API không trả về nội dung hợp lệ.`);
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
const callGroq = async ({ apiKey, model = 'llama-3.3-70b-versatile', maxTokens = 8192, ...rest }) => {
  const key = apiKey || process.env.GROQ_API_KEY;
  if (!key) throw new Error('Chưa cấu hình GROQ_API_KEY.');
  return callOpenAICompatible({
    ...rest,
    provider: 'groq',
    providerLabel: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    key,
    defaultModel: 'llama-3.3-70b-versatile',
    model,
    maxTokens,
  });
};

// Gọi DeepSeek API
const callDeepSeek = async ({ apiKey, model = 'deepseek-chat', maxTokens = 8192, ...rest }) => {
  const key = apiKey || process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('Chưa cấu hình DEEPSEEK_API_KEY.');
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
    const { getSmartMockReply } = require('./nguCanhAi.service');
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

const normalizePromptForRouting = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Tự động xếp thứ tự model/nhà cung cấp phù hợp với câu hỏi khi người dùng không chọn thủ công
const resolveAutoProviderOrder = ({
  prompt = '',
  mode = 'hr_work',
  hasMultimodalAttachments = false,
} = {}) => {
  if (hasMultimodalAttachments) {
    return ['gemini'];
  }

  const configured = [];
  if (process.env.GEMINI_API_KEY) configured.push('gemini');
  if (process.env.GROQ_API_KEY) configured.push('groq');
  if (process.env.DEEPSEEK_API_KEY) configured.push('deepseek');
  if (configured.length === 0) {
    return [];
  }

  const norm = normalizePromptForRouting(prompt);
  const isMathOrCodePrompt = /\b(code|lap trinh|javascript|typescript|react|node|python|sql|bug|thuat toan|toan|chung minh|phuong trinh|bat dang thuc|tich phan|dao ham|hinh vuong|tam giac|xac suat|logic|dirichlet|can bac|de thi toan)\b/.test(
    norm
  );

  let priorityList;
  if (isMathOrCodePrompt) {
    priorityList = ['deepseek', 'gemini', 'groq'];
  } else if (mode === 'rag_doc' || mode === 'research' || mode === 'survey') {
    priorityList = ['gemini', 'groq', 'deepseek'];
  } else {
    const defaultCfg = process.env.AI_DEFAULT_PROVIDER || 'gemini';
    priorityList = [defaultCfg, 'gemini', 'groq', 'deepseek'];
  }

  return Array.from(new Set(priorityList.filter((p) => configured.includes(p))));
};

// Điều phối gọi AI kèm failover (Gemini -> Groq -> DeepSeek -> Offline Mock); hỗ trợ cả đồng bộ và SSE streaming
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
}) => {
  const validatedExplicitModel = model ? sanitizeModelName(model, null) : null;
  const hasMultimodalAttachments = Array.isArray(attachments) && attachments.length > 0;
  const isAutoProvider = !provider || provider === 'auto';
  const preferred = hasMultimodalAttachments
    ? 'gemini'
    : isAutoProvider
      ? null
      : provider;

  let executionOrder;
  if (!hasMultimodalAttachments && isAutoProvider) {
    executionOrder = resolveAutoProviderOrder({ prompt, mode, hasMultimodalAttachments });
  } else {
    const availableProviders = [];
    if (preferred === 'gemini' || process.env.GEMINI_API_KEY) availableProviders.push('gemini');
    if (!hasMultimodalAttachments && (preferred === 'groq' || process.env.GROQ_API_KEY)) {
      availableProviders.push('groq');
    }
    if (!hasMultimodalAttachments && (preferred === 'deepseek' || process.env.DEEPSEEK_API_KEY)) {
      availableProviders.push('deepseek');
    }
    executionOrder = Array.from(new Set([preferred, ...availableProviders].filter(Boolean)));
  }
  const errors = [];
  let hasEmittedChunk = false;
  const emitChunk = (delta) => {
    if (!delta) return;
    hasEmittedChunk = true;
    if (typeof onChunk === 'function') {
      onChunk(delta);
    }
  };

  for (const currentProvider of executionOrder) {
    const providerExplicitModel = currentProvider === preferred ? validatedExplicitModel : null;

    try {
      if (currentProvider === 'offline_mock') {
        const offlineRes = callOfflineMock({
          prompt,
          systemInstruction,
          mode,
          mockContext,
          ragChunks,
          inlineDocument,
          hasImageAttachment,
          ragMissingEvidence,
        });
        if (stream) emitChunk(offlineRes.text);
        return offlineRes;
      }

      if (currentProvider === 'gemini' && process.env.GEMINI_API_KEY) {
        const fp = getKeyFingerprint(process.env.GEMINI_API_KEY);
        const geminiModels = [...getGeminiChatModelChain(providerExplicitModel, process.env.GEMINI_API_KEY)];
        const triedModels = new Set();
        let lastGeminiErr = null;

        for (let i = 0; i < geminiModels.length; i += 1) {
          const candidateModel = geminiModels[i];
          if (triedModels.has(candidateModel)) continue;
          triedModels.add(candidateModel);
          try {
            const res = stream
              ? await callGeminiStream({
                  prompt,
                  systemInstruction,
                  history,
                  attachments,
                  model: candidateModel,
                  temperature,
                  maxTokens,
                  signal,
                  onChunk: emitChunk,
                })
              : await callGemini({
                  prompt,
                  systemInstruction,
                  history,
                  attachments,
                  model: candidateModel,
                  temperature,
                  maxTokens,
                });

            workingGeminiByKey.set(fp, candidateModel);
            return res;
          } catch (geminiErr) {
            if (signal?.aborted || hasEmittedChunk) {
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
            console.warn(
              `[AI Gateway Warning] Model Gemini "${candidateModel}" gặp lỗi (${geminiErr.message}), thử model dự phòng...`
            );
          }
        }
        if (lastGeminiErr) throw lastGeminiErr;
      }

      if (!hasMultimodalAttachments && currentProvider === 'groq' && process.env.GROQ_API_KEY) {
        return await callGroq({
          prompt,
          systemInstruction,
          history,
          model: providerExplicitModel || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
          temperature,
          maxTokens,
          stream,
          signal,
          onChunk: emitChunk,
        });
      }

      if (!hasMultimodalAttachments && currentProvider === 'deepseek' && process.env.DEEPSEEK_API_KEY) {
        return await callDeepSeek({
          prompt,
          systemInstruction,
          history,
          model: providerExplicitModel || process.env.DEEPSEEK_MODEL || 'deepseek-chat',
          temperature,
          maxTokens,
          stream,
          signal,
          onChunk: emitChunk,
        });
      }
    } catch (err) {
      if (signal?.aborted || hasEmittedChunk) {
        throw err;
      }
      console.warn(`[AI Gateway Warning] Nhà cung cấp ${currentProvider} gặp lỗi (${err.message}). Đang chuyển đổi dự phòng...`);
      errors.push({ provider: currentProvider, error: err.message });
    }
  }

  console.log('[AI Gateway] Tất cả kết nối API ngoài không khả dụng, chuyển sang chế độ dự phòng Offline Mock.');
  const mockResult = callOfflineMock({
    prompt,
    systemInstruction,
    mode,
    mockContext,
    ragChunks,
    inlineDocument,
    hasImageAttachment,
    ragMissingEvidence,
  });
  mockResult.fallbackErrors = errors;
  if (stream) emitChunk(mockResult.text);
  return mockResult;
};

const generateAIResponse = (options) => dispatchAIWithFailover({ ...options, stream: false });

const generateAIResponseStream = (options) => dispatchAIWithFailover({ ...options, stream: true });

module.exports = {
  SAFE_MODEL_NAME_REGEX,
  sanitizeModelName,
  resolveAutoProviderOrder,
  getGeminiChatModelChain,
  getDefaultEmbeddingModel,
  callGemini,
  callGeminiStream,
  embedTextWithGemini,
  embedBatchWithGemini,
  callGroq,
  callDeepSeek,
  callOfflineMock,
  generateAIResponse,
  generateAIResponseStream,
};

