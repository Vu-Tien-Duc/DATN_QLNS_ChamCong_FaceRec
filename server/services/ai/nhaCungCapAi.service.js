// Cổng gọi đa mô hình AI (Gemini, Groq, DeepSeek) kèm tự chuyển đổi dự phòng (failover) và embedding RAG
const dns = require('dns');
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}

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

const getKeyFingerprint = (apiKey) => {
  const raw = String(apiKey || process.env.GEMINI_API_KEY || '').trim();
  return raw ? `${raw.length}:${raw.slice(-8)}` : 'default';
};

const isPermanentModelDeprecationError = (err) => {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.status === 404 ||
    msg.includes('no longer available') ||
    msg.includes('not found') ||
    msg.includes('not supported for generatecontent')
  );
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

  const results = new Array(texts.length).fill(null);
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

// Phản hồi dự phòng nội bộ khi chưa cấu hình API key hoặc toàn bộ provider ngoại tuyến
const callOfflineMock = ({
  prompt,
  systemInstruction = '',
  mode = 'hr_work',
  mockContext = null,
  ragChunks = [],
  inlineDocument = null,
  hasImageAttachment = false,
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
    });
  } catch (err) {
    const lower = prompt.toLowerCase();
    if (lower.includes('lịch') || lower.includes('tiết') || lower.includes('phòng')) {
      reply = 'Dạ thưa Thầy/Cô, hệ thống ghi nhận Thầy/Cô có lịch giảng dạy trong ngày tại phòng học được phân công. Vui lòng kiểm tra mục Thời khóa biểu trên thanh menu để xem chi tiết từng tiết học.';
    } else if (lower.includes('phép') || lower.includes('nghỉ')) {
      reply = 'Dạ thưa Thầy/Cô, hạn mức nghỉ phép năm của cán bộ/giảng viên được quy định là 12 ngày/năm. Thầy/Cô có thể tạo đơn nghỉ phép trực tuyến tại mục Đơn nghỉ phép để Trưởng khoa phê duyệt.';
    } else if (lower.includes('lương') || lower.includes('thuế')) {
      reply = 'Dạ bảng lương của Thầy/Cô được tổng hợp tự động hàng tháng dựa trên hệ số lương, phụ cấp chức vụ, thù lao vượt giờ giảng và biểu thuế TNCN 5 bậc năm 2026.';
    } else {
      reply = `Dạ chào Thầy/Cô! Em là Trợ lý ảo Đại học Nguyễn Trãi. Em đã nhận được câu hỏi: "${prompt}". Hệ thống sẵn sàng hỗ trợ Thầy/Cô tra cứu thông tin công tác, soạn thảo bài giảng và nghiên cứu khoa học.`;
    }
  }

  return {
    text: reply,
    provider: 'offline_mock',
    model: 'rule-based-v1',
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

