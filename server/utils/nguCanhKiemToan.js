// Ngữ cảnh HTTP/Background tập trung (AsyncLocalStorage) và bộ theo dõi hàng đợi ghi nhật ký kiểm toán bất đồng bộ.
const { AsyncLocalStorage } = require('node:async_hooks');

const auditContextStorage = new AsyncLocalStorage();
const pendingAuditWrites = new Set();

const DEFAULT_AUDIT_FLUSH_TIMEOUT_MS = 5000;

class AuditFlushTimeoutError extends Error {
  constructor(message, pendingCount = 0, timeoutMs = DEFAULT_AUDIT_FLUSH_TIMEOUT_MS) {
    super(message);
    this.name = 'AuditFlushTimeoutError';
    this.code = 'AUDIT_FLUSH_TIMEOUT';
    this.pendingCount = pendingCount;
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Gắn middleware lưu thông tin request HTTP (User-Agent, IP) vào AsyncLocalStorage.
 */
const auditRequestContextMiddleware = (req, _res, next) => {
  const rawUserAgent = req?.headers?.['user-agent'];
  const userAgent = rawUserAgent ? String(rawUserAgent).slice(0, 500) : null;
  const ip = req?.ip || req?.connection?.remoteAddress || null;
  return auditContextStorage.run(
    {
      userAgent,
      ip,
      auditSource: 'http_request',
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
      }
    : null;
  return auditContextStorage.run(normalized, fn);
};

/**
 * Lấy ngữ cảnh hiện tại từ AsyncLocalStorage (trả null nếu gọi ngoài HTTP/job context).
 */
const getAuditRequestContext = () => auditContextStorage.getStore() || null;

/**
 * Đăng ký promise ghi nhật ký kiểm toán đang chạy để flush tin cậy mà không dùng sleep cố định.
 */
const trackPendingAuditWrite = (promise) => {
  if (!promise || typeof promise.then !== 'function') {
    return promise;
  }
  const tracked = Promise.resolve(promise).finally(() => {
    pendingAuditWrites.delete(tracked);
  });
  pendingAuditWrites.add(tracked);
  return tracked;
};

/**
 * Đợi toàn bộ thao tác ghi NhatKyKiemToan đang chạy (kể cả task mới phát sinh trong lúc chờ) trong giới hạn timeoutMs.
 * Nếu quá thời gian hoặc chưa xác định hết trạng thái sẽ ném AuditFlushTimeoutError để caller dừng an toàn.
 */
const waitForPendingAuditWrites = async ({ timeoutMs = DEFAULT_AUDIT_FLUSH_TIMEOUT_MS } = {}) => {
  const parsedTimeout = Number(timeoutMs);
  const boundedTimeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
    ? parsedTimeout
    : DEFAULT_AUDIT_FLUSH_TIMEOUT_MS;
  const deadline = Date.now() + boundedTimeoutMs;

  let completedCount = 0;
  const errors = [];

  while (pendingAuditWrites.size > 0) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new AuditFlushTimeoutError(
        `[Audit Flush Guard] Hết thời gian chờ (${boundedTimeoutMs}ms) trong khi vẫn còn ${pendingAuditWrites.size} thao tác ghi NhatKyKiemToan chưa hoàn tất.`,
        pendingAuditWrites.size,
        boundedTimeoutMs
      );
    }

    const currentBatch = Array.from(pendingAuditWrites);
    let timerId = null;
    try {
      const results = await Promise.race([
        Promise.allSettled(currentBatch),
        new Promise((_, reject) => {
          timerId = setTimeout(() => {
            reject(
              new AuditFlushTimeoutError(
                `[Audit Flush Guard] Hết thời gian chờ (${boundedTimeoutMs}ms) trong khi vẫn còn ${pendingAuditWrites.size} thao tác ghi NhatKyKiemToan chưa hoàn tất.`,
                pendingAuditWrites.size,
                boundedTimeoutMs
              )
            );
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

const getPendingAuditWriteCount = () => pendingAuditWrites.size;

const clearPendingAuditWritesForTest = () => {
  pendingAuditWrites.clear();
};

module.exports = {
  DEFAULT_AUDIT_FLUSH_TIMEOUT_MS,
  AuditFlushTimeoutError,
  auditRequestContextMiddleware,
  runWithAuditRequestContext,
  getAuditRequestContext,
  trackPendingAuditWrite,
  waitForPendingAuditWrites,
  getPendingAuditWriteCount,
  clearPendingAuditWritesForTest,
};
