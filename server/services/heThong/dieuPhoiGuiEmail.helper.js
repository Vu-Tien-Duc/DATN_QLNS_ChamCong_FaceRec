// Điều phối gửi email tách khỏi nghiệp vụ: hỗ trợ retry có kiểm soát, chống gửi trùng (idempotency) và báo lỗi hạ tầng trung thực.
const { createMailerAdapter } = require('../../seams/mailer.seam');
const { createCacheAdapter } = require('../../seams/cache.seam');
const ServiceError = require('../../utils/loiNghiepVu');

const EMAIL_IDEMPOTENCY_PREFIX = 'EMAIL_SENT:';
const defaultMailer = createMailerAdapter();
const defaultCache = createCacheAdapter();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Gửi email HTML có hỗ trợ khóa idempotency và retry lỗi tạm thời; thất bại sẽ ném lỗi rõ ràng (không báo thành công giả)
const sendMailWithRetryAndIdempotency = async ({
  to,
  subject,
  html,
  requireRecipient = false,
  logTag = null,
  idempotencyKey = null,
  idempotencyTtlSeconds = 3600,
  maxRetries = 1,
  retryDelayMs = 150,
  mailer = defaultMailer,
  cache = defaultCache,
}) => {
  if (!to) {
    if (requireRecipient) throw new Error('Không có email người nhận');
    return null;
  }

  const normalizedKey = idempotencyKey ? `${EMAIL_IDEMPOTENCY_PREFIX}${String(idempotencyKey).trim()}` : null;
  if (normalizedKey) {
    const alreadySent = await cache.get(normalizedKey).catch(() => null);
    if (alreadySent) {
      return {
        delivered: true,
        deduplicated: true,
        status: 'deduplicated',
        idempotencyKey,
      };
    }
  }

  const fromEmail = process.env.EMAIL_USER || process.env.MAIL_USER || 'no-reply@university.edu.vn';
  const attemptsAllowed = Math.max(1, Number(maxRetries) + 1);
  let lastError = null;

  for (let attempt = 1; attempt <= attemptsAllowed; attempt += 1) {
    try {
      const result = await mailer.sendMail({
        from: `"Hệ thống Quản lý Chấm công Đại học" <${fromEmail}>`,
        to,
        subject,
        html,
      });

      if (normalizedKey) {
        await cache.set(normalizedKey, '1', idempotencyTtlSeconds).catch(() => {});
      }

      if (logTag) {
        console.log(`[EmailService] [${logTag}] Đã gửi email tới ${to} (Subject: "${subject}")`);
      }

      return result;
    } catch (err) {
      lastError = err;
      if (attempt < attemptsAllowed && retryDelayMs > 0) {
        await sleep(retryDelayMs * attempt);
      }
    }
  }

  const deliveryError = new ServiceError(
    `Gửi email tới ${to} thất bại sau ${attemptsAllowed} lần thử: ${lastError?.message || 'Lỗi SMTP không xác định'}`,
    503,
    'EMAIL_DELIVERY_FAILED'
  );
  deliveryError.cause = lastError;
  deliveryError.attempts = attemptsAllowed;
  throw deliveryError;
};

// Mẫu chuẩn hóa tác vụ hậu kỳ sau khi SQL đã commit (email / event / cache): ghi nhận rõ trạng thái completed / degraded
const executePostCommitSideEffect = async ({ name, task, onFailure = null }) => {
  try {
    const result = await task();
    return {
      ok: true,
      status: 'completed',
      name,
      result,
    };
  } catch (error) {
    if (typeof onFailure === 'function') {
      await Promise.resolve(onFailure(error)).catch(() => {});
    }
    return {
      ok: false,
      status: 'degraded',
      name,
      error: error?.message || String(error),
      errorCode: error?.errorCode || 'POST_COMMIT_SIDE_EFFECT_FAILED',
    };
  }
};

module.exports = {
  EMAIL_IDEMPOTENCY_PREFIX,
  sendMailWithRetryAndIdempotency,
  executePostCommitSideEffect,
};
