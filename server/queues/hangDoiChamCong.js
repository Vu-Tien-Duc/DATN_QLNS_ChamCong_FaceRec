// Hàng đợi xử lý chấm công bất đồng bộ bằng BullMQ + Redis, tự động fallback đồng bộ khi Redis offline.
const { Queue, Worker, UnrecoverableError } = require('bullmq');
const { isRedisReady } = require('../config/redis');
const {
  getAuditRequestContext,
  runWithAuditRequestContext,
  extractSessionIdFromUserAgent,
} = require('../utils/nguCanhKiemToan');
const {
  buildPunchIdempotencyKey,
  buildPunchLockKey,
  PUNCH_LOCK_TTL_SECONDS,
} = require('../services/chamCong/khoaIdempotencyChamCong.helper');
const { withDistributedLock } = require('../utils/khoaPhanTan');
const {
  DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS,
  BullMqDrainError,
  isJobOwnedByTestSession,
  createQueueSessionMonitor,
} = require('./giamSatHangDoiChamCong.helper');

const QUEUE_NAME = 'attendance-punch-queue';
const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = parseInt(process.env.REDIS_PORT, 10) || 6379;
const REDIS_URL = process.env.REDIS_URL || null;

// Cấu hình kết nối Redis riêng cho BullMQ (bắt buộc maxRetriesPerRequest: null và tắt offline queue để tránh treo)
const getQueueConnectionOptions = () => {
  if (REDIS_URL) {
    try {
      const parsed = new URL(REDIS_URL);
      const dbStr = parsed.pathname ? parsed.pathname.replace(/^\//, '') : '';
      const parsedDb = dbStr && /^\d+$/.test(dbStr) ? parseInt(dbStr, 10) : undefined;
      return {
        host: parsed.hostname || 'localhost',
        port: parseInt(parsed.port, 10) || 6379,
        password: parsed.password || process.env.REDIS_PASSWORD || undefined,
        ...(parsedDb !== undefined ? { db: parsedDb } : {}),
        ...(parsed.protocol === 'rediss:' || process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
        connectTimeout: 1000,
      };
    } catch {}
  }

  const parsedEnvDb = process.env.REDIS_DB !== undefined && /^\d+$/.test(String(process.env.REDIS_DB))
    ? parseInt(process.env.REDIS_DB, 10)
    : undefined;

  return {
    host: REDIS_HOST,
    port: REDIS_PORT,
    password: process.env.REDIS_PASSWORD || undefined,
    ...(parsedEnvDb !== undefined ? { db: parsedEnvDb } : {}),
    ...(process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
    enableOfflineQueue: false,
    connectTimeout: 1000,
  };
};

let punchQueue = null;
let punchWorker = null;

// Khởi tạo BullMQ Queue kèm cơ chế thử lại Exponential Backoff (3 lần, giãn cách mũ từ 1s)
const getPunchQueue = () => {
  if (punchQueue) return punchQueue;

  if (process.env.DISABLE_BULLMQ === 'true' || !isRedisReady()) {
    return null;
  }

  try {
    const connection = getQueueConnectionOptions();
    punchQueue = new Queue(QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 5000 },
      },
    });

    punchQueue.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[BullMQ Queue Error]: ${err.message}. Kích hoạt chế độ Fallback Đồng bộ.`);
      }
    });
  } catch {
    punchQueue = null;
  }

  return punchQueue;
};

const sessionMonitor = createQueueSessionMonitor({
  getQueue: getPunchQueue,
  isRedisReadyFn: isRedisReady,
});

// Hàm xử lý 1 job chấm công: khôi phục ngữ cảnh Audit Log, bọc khóa phân tán Redis và lưu CSDL
const processPunchJobData = async (jobData, deps = {}) => {
  const workerContext = jobData?.auditMeta
    ? {
        userAgent: jobData.auditMeta.userAgent || null,
        ip: jobData.auditMeta.ip || jobData?.dia_chi_ip || null,
        auditSource: jobData.auditMeta.auditSource || 'bullmq_worker',
        sessionId:
          jobData.auditMeta.testSessionId ||
          extractSessionIdFromUserAgent(jobData.auditMeta.userAgent) ||
          null,
      }
    : {
        userAgent: null,
        ip: jobData?.dia_chi_ip || null,
        auditSource: 'background_worker',
        sessionId: null,
      };

  // Truyền ngữ cảnh request (IP, User-Agent) vào AsyncLocalStorage để Audit Log ghi nhận đúng nguồn
  return runWithAuditRequestContext(workerContext, async () => {
    const {
      type,
      nguoi_dung_id,
      punchType,
      requestedAction,
      punchTime,
      location,
      dia_chi_ip,
      ma_thiet_bi,
      aiResult,
      evidenceRef,
    } = jobData;

    const punchExecutor = deps.punchExecutor || require('../services/chamCong/thucThiQuetChamCong.service');
    const { normalizeAttendanceMethod } = require('../utils/thoiGianChamCong.utils');
    const canonicalMethod = normalizeAttendanceMethod(type || 'face_ai');
    // Bọc lỗi nghiệp vụ bằng UnrecoverableError để BullMQ dừng ngay, không retry vô ích
    const makeUnrecoverable = (msg) => new UnrecoverableError(msg);

    // Khóa phân tán (Distributed Lock) theo từng người dùng chống 2 lượt quét đồng thời gây ghi trùng
    return withDistributedLock(buildPunchLockKey(nguoi_dung_id), PUNCH_LOCK_TTL_SECONDS, async () => {
      const context = await punchExecutor.preparePunchContext({
        nguoi_dung_id,
        currentUser: null,
        requestedAction: requestedAction || punchType || null,
        punchTime: punchTime ? new Date(punchTime) : new Date(),
        location,
        dia_chi_ip,
        makeError: makeUnrecoverable,
      });

      const { actionType, attendanceRecord, geoCheck } = await punchExecutor.executePunchPersistence({
        nguoi_dung_id,
        currentUser: null,
        context,
        method: canonicalMethod,
        aiResult,
        evidenceRef,
        location,
        ma_thiet_bi,
        dia_chi_ip,
        auditActionPrefix: 'ATTENDANCE_QUEUE',
        auditExtra: {
          phuong_thuc: canonicalMethod,
          xu_ly_qua: 'BULLMQ_ASYNC_PIPELINE',
        },
        makeError: makeUnrecoverable,
      });

      return {
        success: true,
        action: actionType,
        recordId: attendanceRecord.id,
        nguoi_dung_id,
        isFraud: geoCheck.isFraud,
        processedAt: new Date(),
      };
    });
  });
};

// Đẩy job chấm công vào BullMQ kèm khóa Idempotency chống trùng; tự động fallback xử lý đồng bộ nếu Redis lỗi hoặc timeout
const addPunchJob = async (
  jobData,
  { queue: injectedQueue = null, processJobFn = processPunchJobData, enqueueTimeoutMs = 1500 } = {}
) => {
  const reqCtx = getAuditRequestContext();
  const resolvedSessionId =
    jobData?.auditMeta?.testSessionId ||
    reqCtx?.sessionId ||
    extractSessionIdFromUserAgent(jobData?.auditMeta?.userAgent || reqCtx?.userAgent) ||
    null;

  const payloadWithAudit = jobData?.auditMeta
    ? {
        ...jobData,
        auditMeta: {
          ...jobData.auditMeta,
          ...(resolvedSessionId && !jobData.auditMeta.testSessionId
            ? { testSessionId: resolvedSessionId }
            : {}),
        },
      }
    : !reqCtx
      ? jobData
      : {
          ...jobData,
          auditMeta: {
            userAgent: reqCtx.userAgent || null,
            ip: reqCtx.ip || jobData?.dia_chi_ip || null,
            auditSource: 'bullmq_job',
            ...(resolvedSessionId ? { testSessionId: resolvedSessionId } : {}),
          },
        };

  const queue = injectedQueue || getPunchQueue();
  sessionMonitor.incrementInFlightEnqueue(resolvedSessionId);
  try {
    if (queue) {
      let timeoutId = null;
      const jobUserId = payloadWithAudit?.nguoi_dung_id || 'unknown';
      // Sinh khóa Idempotency làm jobId giúp BullMQ tự khử trùng nếu client bấm quét nhiều lần
      const resolvedJobId = payloadWithAudit?.idempotencyKey
        ? String(payloadWithAudit.idempotencyKey)
        : buildPunchIdempotencyKey({
            nguoi_dung_id: jobUserId,
            action: payloadWithAudit?.requestedAction || payloadWithAudit?.punchType || 'auto',
            punchTime: payloadWithAudit?.punchTime || new Date(),
          });
      const jobPromise = queue.add(
        `punch-${jobUserId}-${Date.now()}`,
        payloadWithAudit,
        { jobId: resolvedJobId }
      );
      try {
        // Dùng Promise.race giới hạn thời gian đẩy job tối đa 1.5s để không làm treo request chấm công
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Queue add timed out')), enqueueTimeoutMs);
        });
        const job = await Promise.race([jobPromise, timeoutPromise]);
        sessionMonitor.recordSessionJob(resolvedSessionId, job?.id);
        try {
          const { emitQueueStats } = require('../config/socket');
          getPunchQueueStats().then((stats) => emitQueueStats(stats)).catch(() => {});
        } catch {}
        return {
          success: true,
          queued: true,
          jobId: job.id,
          message: 'Lượt quét điểm danh đã được đưa vào hàng đợi xử lý bất đồng bộ thành công.',
          status: 'QUEUED',
        };
      } catch (queueError) {
        sessionMonitor.markSessionUnverified(resolvedSessionId);
        jobPromise.then((lateJob) => lateJob?.remove().catch(() => {})).catch(() => {});
        if (process.env.NODE_ENV !== 'test') {
          console.warn(`[BullMQ] Không thể đẩy job vào hàng đợi: ${queueError.message}. Kích hoạt xử lý đồng bộ Fallback.`);
        }
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    // Chế độ Fallback đồng bộ (SYNC_FALLBACK): xử lý thẳng vào CSDL khi Redis/BullMQ không khả dụng
    try {
      const syncResult = await processJobFn(payloadWithAudit);
      return {
        success: true,
        queued: false,
        jobId: `sync-${Date.now()}`,
        message: 'Điểm danh thành công (Xử lý đồng bộ Fallback).',
        status: 'PROCESSED_SYNC',
        result: syncResult,
      };
    } catch (err) {
      return {
        success: false,
        queued: false,
        jobId: `sync-${Date.now()}`,
        message: `Xử lý điểm danh đồng bộ thất bại: ${err.message}`,
        status: 'FAILED_SYNC',
        result: { fallbackProcessed: false, error: err.message },
      };
    }
  } finally {
    sessionMonitor.decrementInFlightEnqueue(resolvedSessionId);
  }
};

// Khởi động BullMQ Worker chạy nền với mức song song mặc định 5 job cùng lúc (concurrency = 5)
const startPunchWorker = (concurrency = 5) => {
  if (punchWorker) return punchWorker;

  if (process.env.DISABLE_BULLMQ === 'true' || !isRedisReady()) {
    return null;
  }

  try {
    const connection = getQueueConnectionOptions();
    punchWorker = new Worker(
      QUEUE_NAME,
      async (job) => {
        return await processPunchJobData(job.data);
      },
      {
        connection,
        concurrency,
      }
    );

    punchWorker.on('completed', () => {});

    punchWorker.on('failed', (job, err) => {
      console.error(`[BullMQ Worker Failed] Job ${job?.id} thất bại: ${err.message}`);
    });

    punchWorker.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[BullMQ Worker Error]: ${err.message}`);
      }
    });

    return punchWorker;
  } catch {
    punchWorker = null;
    return null;
  }
};

// Thống kê số lượng job theo từng trạng thái trong BullMQ kèm timeout 1.5s
const getPunchQueueStats = async ({ queue: injectedQueue = null } = {}) => {
  const queue = injectedQueue || getPunchQueue();
  if (!queue) {
    return {
      status: 'OFFLINE',
      mode: 'SYNC_FALLBACK',
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
    };
  }

  try {
    const countsPromise = queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Job counts timed out')), 1500)
    );
    const counts = await Promise.race([countsPromise, timeoutPromise]);
    return {
      status: 'ONLINE',
      mode: 'BULLMQ_ASYNC',
      ...counts,
    };
  } catch (error) {
    return {
      status: 'OFFLINE',
      mode: 'SYNC_FALLBACK',
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      error: error.message,
    };
  }
};

// Đóng Graceful Shutdown cho BullMQ Worker và Queue khi tắt tiến trình server
const closePunchQueue = async () => {
  if (punchWorker) {
    try {
      await punchWorker.close();
    } catch {}
    punchWorker = null;
  }
  if (punchQueue) {
    try {
      await punchQueue.close();
    } catch {}
    punchQueue = null;
  }
};

module.exports = {
  DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS,
  BullMqDrainError,
  isJobOwnedByTestSession,
  getPunchQueue,
  addPunchJob,
  startPunchWorker,
  processPunchJobData,
  getPunchQueueStats,
  waitForSessionPunchJobs: sessionMonitor.waitForSessionPunchJobs,
  getPendingBullMqWorkCount: sessionMonitor.getPendingBullMqWorkCount,
  clearBullMqSessionTrackingForTest: sessionMonitor.clearBullMqSessionTrackingForTest,
  closePunchQueue,
  QUEUE_NAME,
};
