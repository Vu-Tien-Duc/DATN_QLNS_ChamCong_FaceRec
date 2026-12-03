// Hàng đợi xử lý điểm danh giờ cao điểm (BullMQ + Redis), tự động fallback xử lý đồng bộ khi Redis offline

const { Queue, Worker, UnrecoverableError } = require('bullmq');
const { isRedisReady } = require('../config/redis');
const {
  getAuditRequestContext,
  runWithAuditRequestContext,
  extractSessionIdFromUserAgent,
} = require('../utils/nguCanhKiemToan');

const DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS = 5000;
const queuedJobIdsBySession = new Map();
const unverifiedEnqueueSessions = new Set();
const inFlightEnqueuesBySession = new Map();
let globalInFlightEnqueues = 0;

const incrementInFlightEnqueue = (sessionId) => {
  globalInFlightEnqueues += 1;
  if (!sessionId) return;
  const sid = String(sessionId);
  inFlightEnqueuesBySession.set(sid, (inFlightEnqueuesBySession.get(sid) || 0) + 1);
};

const decrementInFlightEnqueue = (sessionId) => {
  globalInFlightEnqueues = Math.max(0, globalInFlightEnqueues - 1);
  if (!sessionId) return;
  const sid = String(sessionId);
  const next = (inFlightEnqueuesBySession.get(sid) || 0) - 1;
  if (next <= 0) {
    inFlightEnqueuesBySession.delete(sid);
  } else {
    inFlightEnqueuesBySession.set(sid, next);
  }
};

const getSessionInFlightEnqueueCount = (sessionId) => {
  if (!sessionId) return 0;
  return inFlightEnqueuesBySession.get(String(sessionId)) || 0;
};

const getPendingBullMqWorkCount = () =>
  globalInFlightEnqueues + queuedJobIdsBySession.size + unverifiedEnqueueSessions.size;

class BullMqDrainError extends Error {
  constructor(message, code = 'BULLMQ_DRAIN_TIMEOUT', details = {}) {
    super(message);
    this.name = 'BullMqDrainError';
    this.code = code;
    this.details = details;
  }
}

const recordSessionJob = (sessionId, jobId) => {
  if (!sessionId || !jobId) return;
  const sid = String(sessionId);
  if (!queuedJobIdsBySession.has(sid)) {
    queuedJobIdsBySession.set(sid, new Set());
  }
  queuedJobIdsBySession.get(sid).add(String(jobId));
};

const QUEUE_NAME = 'attendance-punch-queue';
const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = parseInt(process.env.REDIS_PORT, 10) || 6379;
const REDIS_URL = process.env.REDIS_URL || null;

// Cấu hình connection riêng cho BullMQ (yêu cầu maxRetriesPerRequest: null)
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

// Khởi tạo hàng đợi BullMQ (trả về null khi tắt hoặc Redis offline để dùng fallback đồng bộ)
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

// Xử lý 1 lượt điểm danh: ủy quyền cho lõi thucThiQuetChamCong dùng chung, lỗi nghiệp vụ ném UnrecoverableError
const processPunchJobData = async (jobData) => {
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

    const { preparePunchContext, executePunchPersistence } = require('../services/chamCong/thucThiQuetChamCong.service');
    const { normalizeAttendanceMethod } = require('../utils/thoiGianChamCong.utils');
    const canonicalMethod = normalizeAttendanceMethod(type || 'face_ai');
    const makeUnrecoverable = (msg) => new UnrecoverableError(msg);

    const context = await preparePunchContext({
      nguoi_dung_id,
      currentUser: null,
      requestedAction: requestedAction || punchType || null,
      punchTime: punchTime ? new Date(punchTime) : new Date(),
      location,
      dia_chi_ip,
      makeError: makeUnrecoverable,
    });

    const { actionType, attendanceRecord, geoCheck } = await executePunchPersistence({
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
};

// Đưa lượt điểm danh vào hàng đợi BullMQ; nếu Redis offline thì xử lý đồng bộ ngay
const addPunchJob = async (jobData, { queue: injectedQueue = null } = {}) => {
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
  incrementInFlightEnqueue(resolvedSessionId);
  try {
    if (queue) {
      let timeoutId = null;
      const jobUserId = payloadWithAudit?.nguoi_dung_id || 'unknown';
      const jobPromise = queue.add(
        `punch-${jobUserId}-${Date.now()}`,
        payloadWithAudit,
        payloadWithAudit?.idempotencyKey ? { jobId: String(payloadWithAudit.idempotencyKey) } : undefined
      );
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Queue add timed out')), 1500);
        });
        const job = await Promise.race([jobPromise, timeoutPromise]);
        recordSessionJob(resolvedSessionId, job?.id);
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
        if (resolvedSessionId) {
          unverifiedEnqueueSessions.add(String(resolvedSessionId));
        }
        jobPromise.then((lateJob) => lateJob?.remove().catch(() => {})).catch(() => {});
        if (process.env.NODE_ENV !== 'test') {
          console.warn(`[BullMQ] Không thể đẩy job vào hàng đợi: ${queueError.message}. Kích hoạt xử lý đồng bộ Fallback.`);
        }
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    // Xử lý đồng bộ trực tiếp khi BullMQ không khả dụng
    try {
      const syncResult = await processPunchJobData(payloadWithAudit);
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
    decrementInFlightEnqueue(resolvedSessionId);
  }
};

// Khởi động Worker xử lý nền hàng đợi điểm danh (mặc định 5 luồng đồng thời)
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

// Thống kê số lượng job hiện có trong hàng đợi
const getPunchQueueStats = async () => {
  const queue = getPunchQueue();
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

const isJobOwnedByTestSession = (job, sessionId, trackedJobIdSet) => {
  if (!job || !sessionId) return false;
  const metaSessionId = job?.data?.auditMeta?.testSessionId;
  if (metaSessionId && String(metaSessionId) === sessionId) {
    return true;
  }
  const uaSessionId = extractSessionIdFromUserAgent(job?.data?.auditMeta?.userAgent);
  if (uaSessionId && uaSessionId === sessionId) {
    return true;
  }
  if (job.id && trackedJobIdSet && trackedJobIdSet.has(String(job.id))) {
    return true;
  }
  return false;
};

/**
 * Đợi toàn bộ BullMQ job thuộc phiên kiểm thử (active, waiting, delayed...) hoàn tất trước khi teardown xóa dữ liệu.
 * Tuyệt đối không đóng Queue/Worker dùng chung của ứng dụng và không động chạm job của phiên khác hoặc job hệ thống.
 */
const waitForSessionPunchJobs = async ({
  testSessionId,
  timeoutMs = DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS,
  pollIntervalMs = 50,
  queue = null,
  unrefTimers = false,
} = {}) => {
  const sessionId = String(testSessionId || '').trim();
  if (!sessionId) {
    return { verified: true, mode: 'NO_SESSION_ID', pendingCount: 0, completedCount: 0, failedCount: 0 };
  }

  const sleepStep = (ms) =>
    new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      if (unrefTimers && typeof t.unref === 'function') {
        t.unref();
      }
    });

  const trackedJobIdSet = queuedJobIdsBySession.get(sessionId) || new Set();
  const hasUnverifiedEnqueue = unverifiedEnqueueSessions.has(sessionId);
  const parsedTimeout = Number(timeoutMs);
  const boundedTimeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
    ? parsedTimeout
    : DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS;
  const deadline = Date.now() + boundedTimeoutMs;

  if (!queue && process.env.DISABLE_BULLMQ === 'true') {
    while (getSessionInFlightEnqueueCount(sessionId) > 0) {
      const rem = deadline - Date.now();
      if (rem <= 0) {
        throw new BullMqDrainError(
          `[BullMQ Teardown Guard] Hết thời gian chờ (${boundedTimeoutMs}ms) tác vụ điểm danh đồng bộ đang xử lý cho phiên '${sessionId}'.`,
          'BULLMQ_DRAIN_TIMEOUT',
          { sessionId }
        );
      }
      await sleepStep(Math.min(pollIntervalMs, rem));
    }
    queuedJobIdsBySession.delete(sessionId);
    unverifiedEnqueueSessions.delete(sessionId);
    return { verified: true, mode: 'BULLMQ_DISABLED', pendingCount: 0, completedCount: 0, failedCount: 0 };
  }

  let activeQueue = queue || getPunchQueue();
  while (!activeQueue && getSessionInFlightEnqueueCount(sessionId) > 0) {
    const rem = deadline - Date.now();
    if (rem <= 0) {
      throw new BullMqDrainError(
        `[BullMQ Teardown Guard] Hết thời gian chờ (${boundedTimeoutMs}ms) lời gọi addPunchJob đang in-flight cho phiên '${sessionId}'.`,
        'BULLMQ_DRAIN_TIMEOUT',
        { sessionId }
      );
    }
    await sleepStep(Math.min(pollIntervalMs, rem));
    activeQueue = queue || getPunchQueue();
  }

  const latestTrackedJobIdSet = queuedJobIdsBySession.get(sessionId) || trackedJobIdSet;
  const latestUnverified = unverifiedEnqueueSessions.has(sessionId) || hasUnverifiedEnqueue;
  if (!activeQueue) {
    if (latestTrackedJobIdSet.size > 0 || latestUnverified || isRedisReady()) {
      throw new BullMqDrainError(
        `[BullMQ Teardown Guard] Không thể kết nối hàng đợi BullMQ để xác minh hoàn tất job cho phiên '${sessionId}'; dừng teardown để tránh xóa dữ liệu khi job còn chạy nền.`,
        'BULLMQ_UNVERIFIED',
        { sessionId, trackedJobCount: latestTrackedJobIdSet.size }
      );
    }
    return { verified: true, mode: 'REDIS_OFFLINE_NO_JOBS', pendingCount: 0, completedCount: 0, failedCount: 0 };
  }

  const pendingStates = ['active', 'waiting', 'delayed', 'prioritized', 'waiting-children'];
  const terminalStates = new Set(['completed', 'failed']);

  const inspectQueueForSession = async () => {
    const remaining = Math.max(1, deadline - Date.now());
    let timerId = null;
    try {
      const work = async () => {
        const activeOrWaiting = await activeQueue.getJobs(pendingStates);
        const sessionTrackedSet = queuedJobIdsBySession.get(sessionId) || latestTrackedJobIdSet;

        const pendingMap = new Map();
        for (const job of activeOrWaiting || []) {
          if (isJobOwnedByTestSession(job, sessionId, sessionTrackedSet)) {
            pendingMap.set(String(job.id), job);
          }
        }

        if (typeof activeQueue.getJob === 'function' && sessionTrackedSet.size > 0) {
          for (const jid of sessionTrackedSet) {
            if (pendingMap.has(jid)) continue;
            const job = await activeQueue.getJob(jid);
            if (!job) continue;
            const state = typeof job.getState === 'function' ? await job.getState() : job.state;
            if (state && !terminalStates.has(state)) {
              pendingMap.set(String(job.id), job);
            }
          }
        }

        return {
          pendingIds: Array.from(pendingMap.keys()),
          sessionTrackedSet,
        };
      };

      return await Promise.race([
        work(),
        new Promise((_, reject) => {
          timerId = setTimeout(() => {
            reject(
              new BullMqDrainError(
                `[BullMQ Teardown Guard] Hết thời gian chờ (${boundedTimeoutMs}ms) kiểm tra hàng đợi BullMQ cho phiên '${sessionId}'.`,
                'BULLMQ_DRAIN_TIMEOUT',
                { sessionId }
              )
            );
          }, remaining);
          if (unrefTimers && typeof timerId.unref === 'function') {
            timerId.unref();
          }
        }),
      ]);
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  };

  while (true) {
    let snapshot;
    try {
      snapshot = await inspectQueueForSession();
    } catch (err) {
      if (err instanceof BullMqDrainError) {
        throw err;
      }
      throw new BullMqDrainError(
        `[BullMQ Teardown Guard] Lỗi xác minh trạng thái job BullMQ cho phiên '${sessionId}': ${err.message}`,
        'BULLMQ_UNVERIFIED',
        { sessionId, cause: err.message }
      );
    }

    const inFlightCount = getSessionInFlightEnqueueCount(sessionId);
    if (snapshot.pendingIds.length === 0 && inFlightCount === 0) {
      let completedCount = 0;
      let failedCount = 0;
      if (typeof activeQueue.getJobs === 'function') {
        const [completedJobs, failedJobs] = await Promise.all([
          activeQueue.getJobs(['completed']).catch(() => []),
          activeQueue.getJobs(['failed']).catch(() => []),
        ]);
        completedCount = (completedJobs || []).filter((j) =>
          isJobOwnedByTestSession(j, sessionId, snapshot.sessionTrackedSet)
        ).length;
        failedCount = (failedJobs || []).filter((j) =>
          isJobOwnedByTestSession(j, sessionId, snapshot.sessionTrackedSet)
        ).length;
      }
      queuedJobIdsBySession.delete(sessionId);
      unverifiedEnqueueSessions.delete(sessionId);
      return {
        verified: true,
        mode: 'BULLMQ_DRAINED',
        pendingCount: 0,
        completedCount,
        failedCount,
      };
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      const pendingDesc = snapshot.pendingIds.length > 0
        ? ` (${snapshot.pendingIds.join(', ')})`
        : ' (vẫn còn addPunchJob đang in-flight)';
      throw new BullMqDrainError(
        `[BullMQ Teardown Guard] Hết thời gian chờ (${boundedTimeoutMs}ms) khi vẫn còn ${snapshot.pendingIds.length + inFlightCount} job BullMQ đang chờ/chạy thuộc phiên '${sessionId}'${pendingDesc}.`,
        'BULLMQ_DRAIN_TIMEOUT',
        { sessionId, pendingIds: snapshot.pendingIds, inFlightCount }
      );
    }

    await sleepStep(Math.min(pollIntervalMs, remainingMs));
  }
};

const clearBullMqSessionTrackingForTest = () => {
  queuedJobIdsBySession.clear();
  unverifiedEnqueueSessions.clear();
  inFlightEnqueuesBySession.clear();
  globalInFlightEnqueues = 0;
};

// Đóng worker và hàng đợi an toàn khi tắt server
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
  getPunchQueue,
  addPunchJob,
  startPunchWorker,
  processPunchJobData,
  getPunchQueueStats,
  waitForSessionPunchJobs,
  getPendingBullMqWorkCount,
  clearBullMqSessionTrackingForTest,
  closePunchQueue,
  QUEUE_NAME,
};
