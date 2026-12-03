// Ngữ cảnh HTTP/Background tập trung (AsyncLocalStorage) và bộ theo dõi hàng đợi ghi nhật ký kiểm toán bất đồng bộ.
const { AsyncLocalStorage } = require('node:async_hooks');

const auditContextStorage = new AsyncLocalStorage();
// Lưu trữ mỗi entry { promise, sessionId } theo ngữ cảnh; KHÔNG bao giờ xóa entry cho tới khi promise thật sự kết thúc.
const pendingAuditEntries = new Set();
const idleDrainCallbacks = new Set();

const notifyIfAuditDrained = () => {
  if (pendingAuditEntries.size > 0 || idleDrainCallbacks.size === 0) return;
  const callbacks = Array.from(idleDrainCallbacks);
  idleDrainCallbacks.clear();
  for (const cb of callbacks) {
    try {
      cb();
    } catch {}
  }
};

const DEFAULT_AUDIT_FLUSH_TIMEOUT_MS = 5000;
const SESSION_UA_REGEX = /(?:^|\s)NTU-IntegrationTest\/([^\s;]+)/;

const extractSessionIdFromUserAgent = (userAgent) => {
  if (!userAgent || typeof userAgent !== 'string') return null;
  const match = SESSION_UA_REGEX.exec(userAgent);
  return match?.[1] ? String(match[1]).trim() : null;
};

class AuditFlushTimeoutError extends Error {
  constructor(
    message,
    pendingCount = 0,
    timeoutMs = DEFAULT_AUDIT_FLUSH_TIMEOUT_MS,
    { errors = [], completedCount = 0 } = {}
  ) {
    super(message);
    this.name = 'AuditFlushTimeoutError';
    this.code = 'AUDIT_FLUSH_TIMEOUT';
    this.pendingCount = pendingCount;
    this.timeoutMs = timeoutMs;
    this.errors = Array.isArray(errors) ? [...errors] : [];
    this.failedCount = this.errors.length;
    this.completedCount = completedCount;
  }
}

/**
 * Gắn middleware lưu thông tin request HTTP (User-Agent, IP, sessionId nếu có) vào AsyncLocalStorage.
 */
const auditRequestContextMiddleware = (req, _res, next) => {
  const rawUserAgent = req?.headers?.['user-agent'];
  const userAgent = rawUserAgent ? String(rawUserAgent).slice(0, 500) : null;
  const ip = req?.ip || req?.connection?.remoteAddress || null;
  const sessionId = extractSessionIdFromUserAgent(userAgent);
  return auditContextStorage.run(
    {
      userAgent,
      ip,
      auditSource: 'http_request',
      ...(sessionId ? { sessionId } : {}),
    },
    () => next()
  );
};

/**
 * Chạy hàm callback với ngữ cảnh kiểm toán chỉ định (dùng cho background job có metadata hoặc unit test).
 */
const runWithAuditRequestContext = (context, fn) => {
  const normalized = context
    ? {
        userAgent: context.userAgent ? String(context.userAgent).slice(0, 500) : null,
        ip: context.ip || null,
        auditSource: context.auditSource || 'background_job',
        sessionId:
          context.sessionId ||
          context.auditSessionId ||
          extractSessionIdFromUserAgent(context.userAgent) ||
          null,
      }
    : null;
  return auditContextStorage.run(normalized, fn);
};

/**
 * Lấy ngữ cảnh hiện tại từ AsyncLocalStorage (trả null nếu gọi ngoài HTTP/job context).
 */
const getAuditRequestContext = () => auditContextStorage.getStore() || null;

const getScopedEntries = (sessionId = null) => {
  const normalizedSessionId = sessionId ? String(sessionId).trim() : null;
  const matched = [];
  for (const entry of pendingAuditEntries) {
    if (!normalizedSessionId || entry.sessionId === normalizedSessionId) {
      matched.push(entry);
    }
  }
  return matched;
};

/**
 * Đăng ký promise ghi nhật ký kiểm toán đang chạy để flush tin cậy theo phiên mà không dùng sleep cố định.
 */
const trackPendingAuditWrite = (promise, meta = {}) => {
  if (!promise || typeof promise.then !== 'function') {
    return promise;
  }
  const reqCtx = getAuditRequestContext();
  const resolvedSessionId =
    (meta?.sessionId ? String(meta.sessionId).trim() : null) ||
    (meta?.testSessionId ? String(meta.testSessionId).trim() : null) ||
    extractSessionIdFromUserAgent(meta?.userAgent) ||
    reqCtx?.sessionId ||
    extractSessionIdFromUserAgent(reqCtx?.userAgent) ||
    null;

  const entry = {
    promise: null,
    sessionId: resolvedSessionId,
  };
  const tracked = Promise.resolve(promise).finally(() => {
    pendingAuditEntries.delete(entry);
    notifyIfAuditDrained();
  });
  entry.promise = tracked;
  pendingAuditEntries.add(entry);
  return tracked;
};

/**
 * Đợi toàn bộ thao tác ghi NhatKyKiemToan thuộc phạm vi sessionId (hoặc toàn cục nếu không truyền sessionId),
 * bao gồm cả task mới phát sinh trong lúc chờ, trong giới hạn timeoutMs.
 */
const waitForPendingAuditWrites = async ({ timeoutMs = DEFAULT_AUDIT_FLUSH_TIMEOUT_MS, sessionId = null } = {}) => {
  const parsedTimeout = Number(timeoutMs);
  const boundedTimeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
    ? parsedTimeout
    : DEFAULT_AUDIT_FLUSH_TIMEOUT_MS;
  const deadline = Date.now() + boundedTimeoutMs;
  const normalizedSessionId = sessionId ? String(sessionId).trim() : null;

  let completedCount = 0;
  const errors = [];

  const buildTimeoutError = (pendingCount) => {
    const errSuffix = errors.length > 0 ? ` Lỗi đã ghi nhận trước timeout: ${errors.join('; ')}.` : '';
    const scopeText = normalizedSessionId ? ` cho phiên '${normalizedSessionId}'` : '';
    return new AuditFlushTimeoutError(
      `[Audit Flush Guard] Hết thời gian chờ (${boundedTimeoutMs}ms)${scopeText} trong khi vẫn còn ${pendingCount} thao tác ghi NhatKyKiemToan chưa hoàn tất.${errSuffix}`,
      pendingCount,
      boundedTimeoutMs,
      { errors, completedCount }
    );
  };

  while (true) {
    const scopedEntries = getScopedEntries(normalizedSessionId);
    if (scopedEntries.length === 0) {
      break;
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw buildTimeoutError(scopedEntries.length);
    }

    const currentBatch = scopedEntries.map((entry) => entry.promise);
    let timerId = null;
    try {
      const results = await Promise.race([
        Promise.allSettled(currentBatch),
        new Promise((_, reject) => {
          timerId = setTimeout(() => {
            reject(buildTimeoutError(getScopedEntries(normalizedSessionId).length));
          }, remainingMs);
        }),
      ]);

      for (const item of results) {
        if (item.status === 'fulfilled') {
          completedCount += 1;
        } else {
          const reasonMsg = String(item.reason?.message || item.reason || 'Unknown audit write error');
          errors.push(reasonMsg);
          console.error('[Audit Flush Error] Thao tác ghi NhatKyKiemToan bất đồng bộ thất bại:', reasonMsg);
        }
      }
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  return {
    completedCount,
    failedCount: errors.length,
    errors,
  };
};

const getPendingAuditWriteCount = ({ sessionId = null } = {}) => {
  if (!sessionId) {
    return pendingAuditEntries.size;
  }
  return getScopedEntries(sessionId).length;
};

const onPendingAuditDrained = (callback) => {
  if (typeof callback !== 'function') return () => {};
  if (pendingAuditEntries.size === 0) {
    queueMicrotask(() => {
      try {
        callback();
      } catch {}
    });
    return () => {};
  }
  idleDrainCallbacks.add(callback);
  return () => {
    idleDrainCallbacks.delete(callback);
  };
};

const clearPendingAuditWritesForTest = ({ sessionId = null } = {}) => {
  if (!sessionId) {
    pendingAuditEntries.clear();
    idleDrainCallbacks.clear();
    return;
  }
  for (const entry of getScopedEntries(sessionId)) {
    pendingAuditEntries.delete(entry);
  }
  notifyIfAuditDrained();
};

module.exports = {
  DEFAULT_AUDIT_FLUSH_TIMEOUT_MS,
  AuditFlushTimeoutError,
  extractSessionIdFromUserAgent,
  auditRequestContextMiddleware,
  runWithAuditRequestContext,
  getAuditRequestContext,
  trackPendingAuditWrite,
  waitForPendingAuditWrites,
  getPendingAuditWriteCount,
  onPendingAuditDrained,
  clearPendingAuditWritesForTest,
};
