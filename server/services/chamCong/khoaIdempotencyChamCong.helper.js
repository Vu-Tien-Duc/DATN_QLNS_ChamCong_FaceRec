// Nguồn chuẩn duy nhất cho khóa idempotency, khóa phân tán và nhận diện lỗi trùng khóa CSDL của miền Chấm công / Queue / Cron.

const PUNCH_LOCK_TTL_SECONDS = 15;
const QR_REPLAY_TTL_SECONDS = 45;
const DEFAULT_IDEMPOTENCY_BUCKET_SECONDS = 30;

const CRON_LOCK_KEYS = Object.freeze({
  STARTUP_SCAN: 'cron_startup_scan',
  PERIODIC_SCAN: 'cron_periodic_scan',
  DAILY_ABSENT_CHECK: 'cron_daily_absent_check',
});

const CRON_LOCK_TTL_SECONDS = Object.freeze({
  STARTUP_SCAN: 60,
  PERIODIC_SCAN: 240,
  DAILY_ABSENT_CHECK: 600,
});

// Khóa phân tán chống quét chấm công đồng thời cho cùng 1 người dùng
const buildPunchLockKey = (nguoiDungId) => `attendance_punch:${String(nguoiDungId || '').trim()}`;

// Khóa chống replay cùng một mã QR động (nonce) cho cùng 1 tài khoản
const buildQrReplayKey = (nonce, nguoiDungId) => {
  if (!nonce || !nguoiDungId) return null;
  return `qr_replay:${String(nonce).trim()}:${String(nguoiDungId).trim()}`;
};

// Sinh idempotency jobId an toàn cho BullMQ (không chứa dấu ':' theo quy định jobId của BullMQ)
const buildPunchIdempotencyKey = ({
  nguoi_dung_id,
  action = 'auto',
  punchTime = new Date(),
  bucketSeconds = DEFAULT_IDEMPOTENCY_BUCKET_SECONDS,
} = {}) => {
  const userPart = String(nguoi_dung_id || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
  const actionPart = String(action || 'auto').replace(/[^a-zA-Z0-9_-]/g, '');
  const ts = punchTime instanceof Date ? punchTime.getTime() : new Date(punchTime).getTime();
  const safeTs = Number.isFinite(ts) ? ts : Date.now();
  const safeBucket = Math.max(1, Number(bucketSeconds) || DEFAULT_IDEMPOTENCY_BUCKET_SECONDS);
  const windowBucket = Math.floor(safeTs / (safeBucket * 1000));
  return `punch_${userPart}_${actionPart}_${windowBucket}`;
};

// Chuẩn hóa kiểm tra lỗi trùng khóa duy nhất trên SQL Server / Sequelize
const isDuplicateKeyError = (err) =>
  Boolean(
    err &&
      (err.name === 'SequelizeUniqueConstraintError' ||
        err?.parent?.number === 2627 ||
        err?.parent?.number === 2601 ||
        err?.original?.number === 2627 ||
        err?.original?.number === 2601)
  );

module.exports = {
  PUNCH_LOCK_TTL_SECONDS,
  QR_REPLAY_TTL_SECONDS,
  DEFAULT_IDEMPOTENCY_BUCKET_SECONDS,
  CRON_LOCK_KEYS,
  CRON_LOCK_TTL_SECONDS,
  buildPunchLockKey,
  buildQrReplayKey,
  buildPunchIdempotencyKey,
  isDuplicateKeyError,
};
