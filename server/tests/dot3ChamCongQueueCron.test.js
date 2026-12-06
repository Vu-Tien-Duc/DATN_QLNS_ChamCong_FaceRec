// Kiểm thử đơn vị & seam cho Đợt 3: Idempotency keys, Đầu vào chấm công, Hậu xử lý sau commit,
// Hàng đợi BullMQ (retry / UnrecoverableError / timeout fallback / drain guard), Cron orchestration và Khóa phân tán.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { UnrecoverableError } = require('bullmq');

const {
  buildPunchLockKey,
  buildQrReplayKey,
  buildPunchIdempotencyKey,
  isDuplicateKeyError,
  CRON_LOCK_KEYS,
} = require('../services/chamCong/khoaIdempotencyChamCong.helper');
const {
  assertPersonalAttendanceAllowed,
  assertDynamicQrGenerationAllowed,
  resolveAttendanceTarget,
  parseCoordinatesFromBody,
  extractImageBuffer,
  resolveFaceAttendanceAction,
} = require('../services/chamCong/dauVaoChamCong.helper');
const { createAttendancePostProcessor } = require('../services/chamCong/hauXuLyChamCong.helper');
const {
  addPunchJob,
  processPunchJobData,
  getPunchQueueStats,
  waitForSessionPunchJobs,
  clearBullMqSessionTrackingForTest,
  BullMqDrainError,
} = require('../queues/hangDoiChamCong');
const { createCronOrchestrator } = require('../services/heThong/dieuPhoiCron.service');
const { withDistributedLock } = require('../utils/khoaPhanTan');

describe('Đợt 3 — Pure Unit & Seam Tests: Idempotency, Input & Post-Commit Side Effects', () => {
  it('1. khoaIdempotencyChamCong sinh khóa nhất quán, an toàn BullMQ và nhận diện đúng lỗi duplicate SQL', () => {
    assert.equal(buildPunchLockKey('user-1'), 'attendance_punch:user-1');
    assert.equal(buildQrReplayKey('nonce-abc', 'user-1'), 'qr_replay:nonce-abc:user-1');
    assert.equal(buildQrReplayKey(null, 'user-1'), null);

    const t1 = new Date('2026-12-06T08:00:05.000Z');
    const t2 = new Date('2026-12-06T08:00:20.000Z');
    const t3 = new Date('2026-12-06T08:00:45.000Z');
    const k1 = buildPunchIdempotencyKey({ nguoi_dung_id: 'u-1', action: 'check_in', punchTime: t1, bucketSeconds: 30 });
    const k2 = buildPunchIdempotencyKey({ nguoi_dung_id: 'u-1', action: 'check_in', punchTime: t2, bucketSeconds: 30 });
    const k3 = buildPunchIdempotencyKey({ nguoi_dung_id: 'u-1', action: 'check_in', punchTime: t3, bucketSeconds: 30 });

    assert.equal(k1, k2, 'Cùng khung 30s phải cho cùng idempotencyKey');
    assert.notEqual(k1, k3, 'Khác khung 30s phải cho idempotencyKey khác');
    assert.ok(!k1.includes(':'), 'jobId BullMQ không được chứa dấu hai chấm');

    assert.equal(isDuplicateKeyError({ name: 'SequelizeUniqueConstraintError' }), true);
    assert.equal(isDuplicateKeyError({ parent: { number: 2627 } }), true);
    assert.equal(isDuplicateKeyError({ original: { number: 2601 } }), true);
    assert.equal(isDuplicateKeyError(new Error('Other error')), false);
  });

  it('2. dauVaoChamCong chuẩn hóa GPS, vai trò, phạm vi chấm công hộ và thao tác khuôn mặt', async () => {
    assert.throws(
      () => assertPersonalAttendanceAllowed({ vai_tro_chinh: 'admin' }),
      (err) => err.statusCode === 403 && err.errorCode === 'ATTENDANCE_ROLE_FORBIDDEN'
    );
    assert.doesNotThrow(() => assertPersonalAttendanceAllowed({ vai_tro_chinh: 'giang_vien' }));

    assert.throws(
      () => assertDynamicQrGenerationAllowed({ vai_tro_chinh: 'giang_vien' }),
      (err) => err.statusCode === 403 && err.errorCode === 'QR_GENERATE_FORBIDDEN'
    );
    assert.doesNotThrow(() => assertDynamicQrGenerationAllowed({ vai_tro_chinh: 'admin' }));

    // Trưởng khoa chấm công hộ nhân sự ngoài phạm vi -> 403
    await assert.rejects(
      () =>
        resolveAttendanceTarget(
          { id: 'dean-1', vai_tro_chinh: 'truong_khoa' },
          'gv-outside',
          async () => false
        ),
      (err) => err.statusCode === 403
    );

    const inScopeTarget = await resolveAttendanceTarget(
      { id: 'dean-1', vai_tro_chinh: 'truong_khoa' },
      'gv-inside',
      async () => true
    );
    assert.equal(inScopeTarget.targetUserId, 'gv-inside');

    // Parse GPS dạng chuỗi JSON trong toa_do
    const coords = parseCoordinatesFromBody({
      toa_do: JSON.stringify({ vi_do: 21.0285, kinh_do: 105.8542, do_chinh_xac: 12 }),
    });
    assert.deepEqual(coords.location, { lat: 21.0285, lng: 105.8542, accuracy: 12 });

    assert.throws(() => parseCoordinatesFromBody({ vi_do: 99, kinh_do: 105.8 }), (err) => err.statusCode === 400);

    const buf = extractImageBuffer({ body: { image: 'data:image/jpeg;base64,aGVsbG8=' } });
    assert.equal(buf.toString('utf8'), 'hello');

    assert.equal(resolveFaceAttendanceAction({ path: '/vao-ca', verifyOnly: false }), 'check_in');
    assert.equal(resolveFaceAttendanceAction({ path: '/tan-ca', verifyOnly: false }), 'check_out');
    assert.equal(resolveFaceAttendanceAction({ path: '/vao-ca', verifyOnly: true }), null);
  });

  it('3. hauXuLyChamCong phát sự kiện/audit/email sau commit và cô lập lỗi hạ tầng không làm hỏng kết quả', async () => {
    const emitted = { punch: [], update: [], fraud: [], audits: [], emails: [] };
    const postProcessor = createAttendancePostProcessor({
      NguoiDung: {
        findByPk: async () => ({
          id: 'u1',
          ho_ten: 'GV A',
          email: 'gva@test.vn',
          don_vi_chinh_id: 'dept-1',
        }),
      },
      NhatKyKiemToan: {
        create: async (entry) => {
          emitted.audits.push(entry);
          return entry;
        },
      },
      getSocketEmitter: () => ({
        emitNewPunch: (p) => emitted.punch.push(p),
        emitAttendanceUpdate: (u) => emitted.update.push(u),
        emitFraudAlert: (f) => emitted.fraud.push(f),
      }),
    });

    await postProcessor.publishAttendanceSideEffects({
      attendanceRecord: { id: 'att-1', trang_thai: 'on_time' },
      nguoi_dung_id: 'u1',
      actionType: 'check_in',
      method: 'gps_mobile',
      isFraud: true,
      fraudReason: 'Ngoài khuôn viên 150m',
      fraudAlertType: 'GEOFENCE_CHECK_IN_ALERT',
      emitNewPunchEvent: true,
      auditAction: 'ATTENDANCE_GPS_CHECK_IN',
      dia_chi_ip: '127.0.0.1',
      auditDetail: { co_gian_lan: true },
      sendNotificationEmail: async (owner) => {
        emitted.emails.push(owner.email);
      },
    });

    assert.equal(emitted.punch.length, 1);
    assert.equal(emitted.update.length, 1);
    assert.equal(emitted.fraud.length, 1);
    assert.equal(emitted.audits.length, 1);
    assert.equal(emitted.emails[0], 'gva@test.vn');

    // Lỗi socket + audit + email không bao giờ ném lỗi ngược ra dịch vụ chấm công
    const failingPostProcessor = createAttendancePostProcessor({
      NguoiDung: { findByPk: async () => { throw new Error('DB blip'); } },
      NhatKyKiemToan: { create: async () => { throw new Error('Audit write failed'); } },
      getSocketEmitter: () => ({
        emitAttendanceUpdate: () => { throw new Error('Socket down'); },
      }),
      logger: { error: () => {} },
    });

    await assert.doesNotReject(() =>
      failingPostProcessor.publishAttendanceSideEffects({
        attendanceRecord: { id: 'att-2', trang_thai: 'on_time' },
        nguoi_dung_id: 'u1',
        auditAction: 'ATTENDANCE_GPS_CHECK_IN',
        sendNotificationEmail: async () => { throw new Error('SMTP down'); },
      })
    );
  });
});

describe('Đợt 3 — Queue (BullMQ Fallback, Retry/Unrecoverable, Drain Guard) & Cron Orchestration', () => {
  it('4. addPunchJob: enqueue thành công kèm jobId idempotency, fallback đồng bộ khi lỗi/timeout và hủy lateJob', async () => {
    clearBullMqSessionTrackingForTest();

    // 4a. Enqueue thành công với fake queue
    const addedJobs = [];
    const fakeQueue = {
      add: async (name, data, opts) => {
        addedJobs.push({ name, data, opts });
        return { id: opts.jobId };
      },
      getJobs: async () => [],
      getJobCounts: async () => ({ waiting: 1, active: 0, completed: 2, failed: 0, delayed: 0 }),
    };

    const queuedRes = await addPunchJob(
      {
        nguoi_dung_id: 'user-q1',
        requestedAction: 'check_in',
        idempotencyKey: 'idem_user_q1_in_1',
        auditMeta: { testSessionId: 'sess-dot3-1' },
      },
      { queue: fakeQueue }
    );
    assert.equal(queuedRes.success, true);
    assert.equal(queuedRes.queued, true);
    assert.equal(queuedRes.status, 'QUEUED');
    assert.equal(queuedRes.jobId, 'idem_user_q1_in_1');
    assert.equal(addedJobs[0].opts.jobId, 'idem_user_q1_in_1');

    const stats = await getPunchQueueStats({ queue: fakeQueue });
    assert.equal(stats.status, 'ONLINE');
    assert.equal(stats.waiting, 1);

    // 4b. Timeout khi enqueue -> kích hoạt fallback đồng bộ và dọn lateJob
    let lateRemoved = false;
    const slowQueue = {
      add: () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                id: 'late-job-1',
                remove: async () => {
                  lateRemoved = true;
                },
              }),
            60
          )
        ),
    };

    const fallbackRes = await addPunchJob(
      { nguoi_dung_id: 'user-q2', requestedAction: 'check_in' },
      {
        queue: slowQueue,
        enqueueTimeoutMs: 15,
        processJobFn: async () => ({ success: true, action: 'check_in', recordId: 'rec-sync-1' }),
      }
    );
    assert.equal(fallbackRes.success, true);
    assert.equal(fallbackRes.queued, false);
    assert.equal(fallbackRes.status, 'PROCESSED_SYNC');
    assert.equal(fallbackRes.result.recordId, 'rec-sync-1');
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(lateRemoved, true, 'Job đến trễ sau timeout phải bị remove để tránh xử lý kép');

    // 4c. Fallback đồng bộ thất bại -> trả FAILED_SYNC (không báo nhầm thành công)
    const failedFallback = await addPunchJob(
      { nguoi_dung_id: 'user-q3' },
      {
        queue: { add: async () => { throw new Error('Redis disconnected'); } },
        processJobFn: async () => { throw new Error('Ngoài khung giờ ca'); },
      }
    );
    assert.equal(failedFallback.success, false);
    assert.equal(failedFallback.status, 'FAILED_SYNC');
    clearBullMqSessionTrackingForTest();
  });

  it('5. processPunchJobData phân biệt lỗi nghiệp vụ (UnrecoverableError, không retry) vs lỗi hạ tầng (retryable)', async () => {
    // Lỗi nghiệp vụ -> ném UnrecoverableError qua makeError
    await assert.rejects(
      () =>
        processPunchJobData(
          { nguoi_dung_id: 'u1', type: 'face_ai' },
          {
            punchExecutor: {
              preparePunchContext: async ({ makeError }) => {
                throw makeError('Hôm nay không có lịch giảng dạy');
              },
              executePunchPersistence: async () => {
                throw new Error('Should not reach');
              },
            },
          }
        ),
      (err) => err instanceof UnrecoverableError && /không có lịch/i.test(err.message)
    );

    // Lỗi kết nối DB thoáng qua -> lỗi thường (không phải UnrecoverableError) để BullMQ tự retry
    await assert.rejects(
      () =>
        processPunchJobData(
          { nguoi_dung_id: 'u1', type: 'face_ai' },
          {
            punchExecutor: {
              preparePunchContext: async () => ({ ok: true }),
              executePunchPersistence: async () => {
                throw new Error('ECONNRESET: SQL transient failure');
              },
            },
          }
        ),
      (err) => !(err instanceof UnrecoverableError) && /ECONNRESET/.test(err.message)
    );
  });

  it('6. Drain guard (waitForSessionPunchJobs): BULLMQ_DRAINED khi hoàn tất & BULLMQ_DRAIN_TIMEOUT khi còn job active', async () => {
    clearBullMqSessionTrackingForTest();

    const drained = await waitForSessionPunchJobs({
      testSessionId: 'sess-drain-ok',
      queue: {
        getJobs: async (states) => {
          if (states.includes('completed')) {
            return [{ id: 'j1', data: { auditMeta: { testSessionId: 'sess-drain-ok' } } }];
          }
          return [];
        },
      },
    });
    assert.equal(drained.verified, true);
    assert.equal(drained.mode, 'BULLMQ_DRAINED');
    assert.equal(drained.completedCount, 1);

    await assert.rejects(
      () =>
        waitForSessionPunchJobs({
          testSessionId: 'sess-drain-stuck',
          timeoutMs: 60,
          pollIntervalMs: 15,
          queue: {
            getJobs: async (states) => {
              if (states.includes('active')) {
                return [{ id: 'j-stuck', data: { auditMeta: { testSessionId: 'sess-drain-stuck' } } }];
              }
              return [];
            },
          },
        }),
      (err) => err instanceof BullMqDrainError && err.code === 'BULLMQ_DRAIN_TIMEOUT'
    );
    clearBullMqSessionTrackingForTest();
  });

  it('7. dieuPhoiCron đăng ký đủ lịch cron, chạy đúng thứ tự chốt công/đánh vắng/dọn lưu trữ và chống chồng chạy bằng khóa', async () => {
    const callOrder = [];
    const scheduled = [];
    let stoppedCount = 0;
    const heldLocks = new Set();

    const orchestrator = createCronOrchestrator({
      cronLib: {
        schedule: (expr, handler, opts) => {
          const task = { expr, handler, opts, stop: () => { stoppedCount += 1; } };
          scheduled.push(task);
          return task;
        },
      },
      withDistributedLock: async (key, _ttl, fn) => {
        if (heldLocks.has(key)) return null;
        heldLocks.add(key);
        try {
          return await fn();
        } finally {
          heldLocks.delete(key);
        }
      },
      getVietnamDayRange: () => ({ dateStr: '2026-12-06' }),
      getAttendanceModel: () => ({
        destroy: async () => {
          callOrder.push('startup_destroy_future_absent');
          return 2;
        },
      }),
      scanAndMarkExpiredShiftsAbsent: async () => {
        callOrder.push('scan_expired');
      },
      danhDauThieuCheckOut: async () => {
        callOrder.push('missing_checkout');
      },
      runDailyAbsentCheck: async () => {
        callOrder.push('daily_absent');
      },
      cleanupExpiredRetentionData: async () => {
        callOrder.push('retention_cleanup');
      },
      getRetryPendingRagDeletions: () => async () => {
        callOrder.push('rag_retry');
      },
      getSystemConfigService: () => ({
        updateConfig: async (k) => {
          callOrder.push(`config:${k}`);
        },
      }),
      startupDelayMs: 60000,
      logger: { log: () => {}, warn: () => {}, error: () => {} },
    });

    orchestrator.initCronJobs();
    assert.equal(scheduled.length, 2);
    assert.equal(scheduled[0].expr, '*/5 * * * *');
    assert.equal(scheduled[1].expr, '59 23 * * *');
    assert.equal(scheduled[1].opts.timezone, 'Asia/Ho_Chi_Minh');

    // Chạy startup scan, periodic 5m, và daily 23:59
    const startupRes = await orchestrator.executeStartupScan();
    assert.equal(startupRes.deletedCount, 2);
    await orchestrator.executePeriodicScan();
    await orchestrator.executeDailyCloseJob();

    assert.deepEqual(callOrder, [
      'startup_destroy_future_absent',
      'scan_expired',
      'rag_retry',
      'scan_expired',
      'rag_retry',
      'missing_checkout',
      'daily_absent',
      'retention_cleanup',
      'config:CRON_LAST_RUN',
    ]);

    // Kiểm tra chống chạy trùng khi khóa cron_daily_absent_check đang được giữ
    heldLocks.add(CRON_LOCK_KEYS.DAILY_ABSENT_CHECK);
    const beforeLen = callOrder.length;
    await orchestrator.executeDailyCloseJob();
    assert.equal(callOrder.length, beforeLen, 'Không được chạy trùng khi khóa phân tán đang bận');
    heldLocks.delete(CRON_LOCK_KEYS.DAILY_ABSENT_CHECK);

    orchestrator.stopCronJobs();
    assert.equal(stoppedCount, 2);
    assert.equal(orchestrator.getScheduledTaskCount(), 0);
  });

  it('8. withDistributedLock ngăn 2 luồng đồng thời chạy đè cùng 1 khóa chấm công (concurrency guard)', async () => {
    const lockKey = `test_dot3_lock_${Date.now()}`;
    let activeWorkers = 0;
    let maxConcurrent = 0;

    const task = () =>
      withDistributedLock(
        lockKey,
        5,
        async () => {
          activeWorkers += 1;
          maxConcurrent = Math.max(maxConcurrent, activeWorkers);
          await new Promise((r) => setTimeout(r, 40));
          activeWorkers -= 1;
          return 'OK';
        },
        { throwOnBusy: true }
      );

    const results = await Promise.allSettled([task(), task()]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    assert.equal(maxConcurrent, 1, 'Tối đa chỉ 1 luồng được giữ khóa tại một thời điểm');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.statusCode, 409);
  });
});
