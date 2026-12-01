// Kết nối trực tiếp Google Gemini API (chat, SSE streaming và embedding vector RAG).

const DEFAULT_TIMEOUT_MS = 25000;
const STREAM_CONNECT_TIMEOUT_MS = 10000;
const STREAM_TOTAL_TIMEOUT_MS = 60000;
const SAFE_MODEL_NAME_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;

const buildCombinedSignal = (signals = []) => {
  const active = signals.filter(Boolean);
  if (active.length === 0) return undefined;
  if (active.length === 1) return active[0];
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any(active);
  }
  return active[0];
};

// Thực thi fetch cho luồng SSE với timeout kết nối riêng (tránh treo 60s khi upstream nghẽn trước khi trả header)
const fetchForStream = async (url, options = {}, { signal = null, connectTimeoutMs = STREAM_CONNECT_TIMEOUT_MS } = {}) => {
  const connectController = new AbortController();
  const totalSignal = AbortSignal.timeout(STREAM_TOTAL_TIMEOUT_MS);
  const connectTimer = setTimeout(() => {
    connectController.abort(new Error(`Quá thời gian kết nối (${connectTimeoutMs}ms)`));
  }, connectTimeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: buildCombinedSignal([connectController.signal, totalSignal, signal]),
    });
    return response;
  } finally {
    clearTimeout(connectTimer);
  }
};

const sanitizeModelName = (modelInput, fallbackModel = null) => {
  if (modelInput === null || modelInput === undefined || modelInput === '') {
    return fallbackModel;
  }
  const trimmed = String(modelInput).trim();
  if (!trimmed) return fallbackModel;
  if (
    !SAFE_MODEL_NAME_REGEX.test(trimmed) ||
    trimmed.includes('..') ||
    trimmed.startsWith('.') ||
    trimmed.endsWith('.')
  ) {
    const err = new Error('Tên mô hình AI (mo_hinh) không hợp lệ.');
    err.statusCode = 400;
    err.status = 400;
    throw err;
  }
  return trimmed;
};

const safeParseJsonResponse = async (response, providerLabel) => {
  const rawText = await response.text();
  if (!rawText || !rawText.trim()) {
    return {};
  }
  try {
    return JSON.parse(rawText);
  } catch {
    const err = new Error(
      `Lỗi ${providerLabel} API (${response.status}): Máy chủ upstream trả về phản hồi không phải JSON.`
    );
    err.status = response.status || 502;
    err.statusCode = response.status || 502;
    throw err;
  }
};

const deprecatedGeminiByKey = new Map();
const workingGeminiByKey = new Map();

const isPermanentModelDeprecationError = (err) => {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').toLowerCase();
  if (status === 404) return true;
  return (
    msg.includes('no longer available') ||
    msg.includes('not found for api version') ||
    msg.includes('deprecated') ||
    msg.includes('not supported for generatecontent')
  );
};

const getKeyFingerprint = (apiKey) => {
  const raw = String(apiKey || process.env.GEMINI_API_KEY || '').trim();
  return raw ? `${raw.length}:${raw.slice(-8)}` : 'default';
};


// Xây dựng danh sách model Gemini thử tuần tự khi model chính bị lỗi hoặc hết hạn mức
const getGeminiChatModelChain = (explicitModel = null, apiKey = null) => {
  const safeExplicit = explicitModel ? sanitizeModelName(explicitModel, null) : null;
  const safeEnvModel = process.env.GEMINI_MODEL
    ? (() => {
        try {
          return sanitizeModelName(process.env.GEMINI_MODEL, null);
        } catch {
          return null;
        }
      })()
    : null;

  const fp = getKeyFingerprint(apiKey);
  const workingModel = workingGeminiByKey.get(fp) || null;
  const deprecatedSet = deprecatedGeminiByKey.get(fp) || null;

  const prioritizedEnvModel =
    safeEnvModel && safeEnvModel !== 'gemini-2.5-flash' ? safeEnvModel : null;

  const ordered = Array.from(
    new Set(
      [
        workingModel,
        safeExplicit,
        prioritizedEnvModel,
        'gemini-3.5-flash-lite',
        safeEnvModel,
        'gemini-2.5-flash',
        'gemini-flash-lite-latest',
        'gemini-3.5-flash',
        'gemini-3.6-flash',
      ].filter(Boolean)
    )
  );

  if (deprecatedSet && deprecatedSet.size > 0) {
    const activeOnly = ordered.filter((m) => !deprecatedSet.has(m));
    if (activeOnly.length > 0) {
      return activeOnly;
    }
  }
  return ordered;
};

// Lấy tên model embedding Gemini mặc định
const getDefaultEmbeddingModel = () => {
  try {
    return sanitizeModelName(process.env.GEMINI_EMBEDDING_MODEL, 'gemini-embedding-001');
  } catch {
    return 'gemini-embedding-001';
  }
};

// Chuẩn hóa payload request Gemini cho cả chế độ đồng bộ và SSE streaming
const buildGeminiRequestBody = ({
  prompt,
  systemInstruction = '',
  history = [],
  attachments = [],
  model = '',
  temperature = 0.7,
  maxTokens = 8192,
}) => {
  const contents = [];

  if (Array.isArray(history) && history.length > 0) {
    for (const msg of history) {
      const role = msg.role === 'assistant' || msg.role === 'model' ? 'model' : 'user';
      const text = msg.content || msg.text || '';
      if (text.trim()) {
        contents.push({ role, parts: [{ text }] });
      }
    }
  }

  const userParts = [{ text: prompt }];
  if (Array.isArray(attachments) && attachments.length > 0) {
    for (const att of attachments) {
      if (att?.mimeType && att?.data) {
        userParts.push({
          inline_data: {
            mime_type: att.mimeType,
            data: att.data,
          },
        });
      }
    }
  }

  contents.push({
    role: 'user',
    parts: userParts,
  });

  const generationConfig = {
    temperature,
    maxOutputTokens: maxTokens,
  };
  // Tắt thinking ẩn trên dòng Gemini 2.5 để tránh ngốn hết token trả lời (khiến câu dài bị cắt giữa chừng)
  if (String(model || '').startsWith('gemini-2.5')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const requestBody = {
    contents,
    generationConfig,
  };

  if (systemInstruction && systemInstruction.trim()) {
    requestBody.system_instruction = {
      parts: [{ text: systemInstruction.trim() }],
    };
  }

  return requestBody;
};

// Gọi Google Gemini API (hỗ trợ ảnh/PDF qua attachments inline_data)
const callGemini = async ({
  prompt,
  systemInstruction = '',
  history = [],
  attachments = [],
  apiKey,
  model = getGeminiChatModelChain()[0],
  temperature = 0.7,
  maxTokens = 8192,
}) => {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY.');
  }

  const safeModel = sanitizeModelName(model, getGeminiChatModelChain()[0]);

  // Sử dụng endpoint REST và truyền key qua header x-goog-api-key (hỗ trợ cả key dạng mới AQ.* và key AIzaSy*)
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
  const requestBody = buildGeminiRequestBody({
    prompt,
    systemInstruction,
    history,
    attachments,
    model: safeModel,
    temperature,
    maxTokens,
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(attachments?.length > 0 ? 45000 : DEFAULT_TIMEOUT_MS),
  });

  const data = await safeParseJsonResponse(response, 'Gemini');

  if (!response.ok) {
    const errorMsg = data?.error?.message || `Lỗi Gemini API (${response.status}): ${response.statusText}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.provider = 'gemini';
    throw err;
  }

  const replyParts = data?.candidates?.[0]?.content?.parts;
  const replyText = Array.isArray(replyParts)
    ? replyParts
        .filter((p) => !p?.thought && typeof p?.text === 'string')
        .map((p) => p.text)
        .join('')
    : '';
  if (!replyText) {
    throw new Error('Gemini API không trả về nội dung hợp lệ.');
  }

  return {
    text: replyText.trim(),
    provider: 'gemini',
    model: safeModel,
    tokens: data?.usageMetadata?.totalTokenCount || null,
  };
};

// Gọi Google Gemini SSE Streaming (:streamGenerateContent?alt=sse) để trả chữ tức thì
const callGeminiStream = async ({
  prompt,
  systemInstruction = '',
  history = [],
  attachments = [],
  apiKey,
  model = getGeminiChatModelChain()[0],
  temperature = 0.7,
  maxTokens = 8192,
  signal = null,
  onChunk = null,
}) => {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY.');
  }

  const safeModel = sanitizeModelName(model, getGeminiChatModelChain()[0]);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:streamGenerateContent?alt=sse`;
  const requestBody = buildGeminiRequestBody({
    prompt,
    systemInstruction,
    history,
    attachments,
    model: safeModel,
    temperature,
    maxTokens,
  });

  const connectTimeoutMs = attachments?.length > 0 ? 15000 : STREAM_CONNECT_TIMEOUT_MS;
  const response = await fetchForStream(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify(requestBody),
    },
    { signal, connectTimeoutMs }
  );

  if (!response.ok) {
    const data = await safeParseJsonResponse(response, 'Gemini');
    const errorMsg = data?.error?.message || `Lỗi Gemini API (${response.status}): ${response.statusText}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.provider = 'gemini';
    throw err;
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    const fallbackData = await safeParseJsonResponse(response, 'Gemini');
    const fullText = fallbackData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    if (!fullText) throw new Error('Gemini API không trả về nội dung hợp lệ.');
    if (typeof onChunk === 'function') onChunk(fullText);
    return {
      text: fullText,
      provider: 'gemini',
      model: safeModel,
      tokens: fallbackData?.usageMetadata?.totalTokenCount || null,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let totalTokens = null;

  const processEventBlock = (block) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);

    if (dataLines.length === 0) return;
    const rawJson = dataLines.join('\n');
    if (rawJson === '[DONE]') return;

    let parsed = null;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return;
    }

    if (parsed?.error) {
      const err = new Error(parsed.error.message || 'Lỗi luồng Gemini API.');
      err.status = parsed.error.code || 502;
      err.provider = 'gemini';
      throw err;
    }

    if (parsed?.usageMetadata?.totalTokenCount) {
      totalTokens = parsed.usageMetadata.totalTokenCount;
    }

    const parts = parsed?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (!part?.thought && typeof part?.text === 'string' && part.text.length > 0) {
          fullText += part.text;
          if (typeof onChunk === 'function') {
            onChunk(part.text);
          }
        }
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      processEventBlock(block);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const block of buffer.split(/\r?\n\r?\n/)) {
      if (block.trim()) processEventBlock(block);
    }
  }

  if (!fullText.trim()) {
    throw new Error('Gemini API không trả về nội dung hợp lệ.');
  }

  return {
    text: fullText.trim(),
    provider: 'gemini',
    model: safeModel,
    tokens: totalTokens,
  };
};

// Tạo vector nhúng qua Gemini Embedding API (trả về null nếu thiếu key hoặc lỗi để fallback từ khóa)
const embedTextWithGemini = async ({ text, apiKey, model } = {}) => {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key || !text || !String(text).trim()) {
    return null;
  }

  const targetModel = sanitizeModelName(model, getDefaultEmbeddingModel());
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:embedContent`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        model: `models/${targetModel}`,
        content: {
          parts: [{ text: String(text).slice(0, 8000) }],
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      console.warn(
        `[AI Embedding Warning] Model ${targetModel} trả mã ${response.status}: ${errData?.error?.message || response.statusText}`
      );
      return null;
    }

    const data = await response.json();
    const values = data?.embedding?.values;
    return Array.isArray(values) && values.length > 0 ? values : null;
  } catch (err) {
    console.warn(`[AI Embedding Warning] Lỗi kết nối khi gọi ${targetModel}:`, err.message);
    return null;
  }
};

// Tạo vector nhúng hàng loạt cho các đoạn văn bản RAG (đồng bộ hoặc đồng loạt fallback về keyword_only)
const embedBatchWithGemini = async (texts = [], { apiKey, model, maxChunks = 250 } = {}) => {
  const key = apiKey || process.env.GEMINI_API_KEY;
  const targetModel = model || getDefaultEmbeddingModel();

  if (!key || !Array.isArray(texts) || texts.length === 0 || texts.length > maxChunks) {
    return {
      embeddings: texts.map(() => null),
      modelUsed: 'keyword_only',
    };
  }

  const results = Array.from({ length: texts.length }, () => null);
  const concurrency = 4;

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    const batchEmbeddings = await Promise.all(
      slice.map((t) => embedTextWithGemini({ text: t, apiKey: key, model: targetModel }))
    );
    for (let j = 0; j < batchEmbeddings.length; j += 1) {
      results[i + j] = batchEmbeddings[j];
    }
    // Nếu có đoạn thất bại (lỗi key/hết quota), dừng sớm và giữ đồng nhất keyword_only cho cả tài liệu
    if (batchEmbeddings.some((v) => !Array.isArray(v) || v.length === 0)) {
      return {
        embeddings: texts.map(() => null),
        modelUsed: 'keyword_only',
      };
    }
  }

  return {
    embeddings: results,
    modelUsed: targetModel,
  };
};

module.exports = {
  DEFAULT_TIMEOUT_MS,
  STREAM_CONNECT_TIMEOUT_MS,
  STREAM_TOTAL_TIMEOUT_MS,
  SAFE_MODEL_NAME_REGEX,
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
};
