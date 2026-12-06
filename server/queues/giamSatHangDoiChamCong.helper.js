// Theo dõi phiên kiểm thử, đếm tác vụ in-flight và cơ chế Drain Guard cho hàng đợi điểm danh BullMQ.
const { extractSessionIdFromUserAgent } = require('../utils/nguCanhKiemToan');

const DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS = 5000;

class BullMqDrainError extends Error {
  constructor(message, code = 'BULLMQ_DRAIN_TIMEOUT', details = {}) {
    super(message);
    this.name = 'BullMqDrainError';
    this.code = code;
    this.details = details;
  }
}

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

const createQueueSessionMonitor = ({ getQueue, isRedisReadyFn } = {}) => {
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

  const recordSessionJob = (sessionId, jobId) => {
    if (!sessionId || !jobId) return;
    const sid = String(sessionId);
    if (!queuedJobIdsBySession.has(sid)) {
      queuedJobIdsBySession.set(sid, new Set());
    }
    queuedJobIdsBySession.get(sid).add(String(jobId));
  };

  const markSessionUnverified = (sessionId) => {
    if (sessionId) {
      unverifiedEnqueueSessions.add(String(sessionId));
    }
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

    const resolveActiveQueue = () => queue || (typeof getQueue === 'function' ? getQueue() : null);
    let activeQueue = resolveActiveQueue();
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
      activeQueue = resolveActiveQueue();
    }

    const latestTrackedJobIdSet = queuedJobIdsBySession.get(sessionId) || trackedJobIdSet;
    const latestUnverified = unverifiedEnqueueSessions.has(sessionId) || hasUnverifiedEnqueue;
    if (!activeQueue) {
      const redisReady = typeof isRedisReadyFn === 'function' ? isRedisReadyFn() : false;
      if (latestTrackedJobIdSet.size > 0 || latestUnverified || redisReady) {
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

  return {
    incrementInFlightEnqueue,
    decrementInFlightEnqueue,
    getSessionInFlightEnqueueCount,
    getPendingBullMqWorkCount,
    recordSessionJob,
    markSessionUnverified,
    waitForSessionPunchJobs,
    clearBullMqSessionTrackingForTest,
  };
};

module.exports = {
  DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS,
  BullMqDrainError,
  isJobOwnedByTestSession,
  createQueueSessionMonitor,
};
