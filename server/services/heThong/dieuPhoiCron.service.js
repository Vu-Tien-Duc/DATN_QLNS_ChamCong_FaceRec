// Điều phối lập lịch chạy các tác vụ định kỳ (node-cron + khóa phân tán), tách biệt hoàn toàn khỏi use case nghiệp vụ.
const { Op } = require('sequelize');
const { CRON_LOCK_KEYS, CRON_LOCK_TTL_SECONDS } = require('../chamCong/khoaIdempotencyChamCong.helper');

let defaultCronLib;
try {
  defaultCronLib = require('node-cron');
} catch (err) {
  console.warn('[Cron Service] Thư viện node-cron chưa được tải:', err.message);
}

const createCronOrchestrator = (deps = {}) => {
  const cronLib = deps.cronLib !== undefined ? deps.cronLib : defaultCronLib;
  const lockFn = deps.withDistributedLock || require('../../utils/khoaPhanTan').withDistributedLock;
  const getDayRange = deps.getVietnamDayRange || require('../../utils/thoiGianChamCong.utils').getVietnamDayRange;
  const getAttendanceModel = deps.getAttendanceModel || (() => require('../../models').NhatKyChamCong);
  const getSystemConfig = deps.getSystemConfigService || (() => require('./cauHinhHeThong.service'));
  const getRagRetry = deps.getRetryPendingRagDeletions || (() => require('../ai/khoTriThucRag.service').retryPendingRagDeletions);
  const startupDelayMs = deps.startupDelayMs !== undefined ? deps.startupDelayMs : 60000;
  const logger = deps.logger || console;

  const runExpiredScan = deps.scanAndMarkExpiredShiftsAbsent || (() => require('./tacVuHetCaVaDonDep.helper').scanAndMarkExpiredShiftsAbsent());
  const runMissingCheckout = deps.danhDauThieuCheckOut || ((targetDate) => require('./tacVuHetCaVaDonDep.helper').danhDauThieuCheckOut(targetDate));
  const runDailyAbsent = deps.runDailyAbsentCheck || ((targetDate) => require('./tacVuDinhKy.service').runDailyAbsentCheck(targetDate));
  const runRetentionCleanup = deps.cleanupExpiredRetentionData || (() => require('./tacVuHetCaVaDonDep.helper').cleanupExpiredRetentionData());

  const scheduledCronTasks = [];
  let startupTimer = null;

  // Tác vụ quét khởi động (dọn bản ghi vắng tương lai + quét ca quá hạn + dọn RAG pending)
  const executeStartupScan = async () => {
    return lockFn(
      CRON_LOCK_KEYS.STARTUP_SCAN,
      CRON_LOCK_TTL_SECONDS.STARTUP_SCAN,
      async () => {
        const todayStr = getDayRange().dateStr;
        const attendanceModel = getAttendanceModel();
        const deletedCount = await attendanceModel.destroy({
          where: {
            trang_thai: { [Op.in]: ['absent', 'excused_absence'] },
            thoi_gian_vao: null,
            don_tu_id: null,
            ngay_cong: { [Op.gt]: todayStr },
          },
        });
        if (deletedCount > 0) {
          logger.log(
            `[Cron Service] Đã tự động dọn dẹp ${deletedCount} bản ghi vắng mặt tương lai bị tạo nhầm do lỗi lệch múi giờ.`
          );
        }

        // Luôn chốt thiếu check-out cho mọi bản ghi ngày trước còn treo chưa check-out
        const yesterdayDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const yesterdayStr = getDayRange(yesterdayDate).dateStr;
        try {
          await runMissingCheckout(yesterdayDate);
        } catch (missingErr) {
          logger.warn('[Cron Service] Lỗi đánh dấu thiếu check-out các ngày trước:', missingErr.message);
        }

        // Quét bù vắng mặt cho ngày hôm qua nếu máy chủ bị tắt trước khung giờ chốt ngày 23:59
        const cfgSvc = getSystemConfig();
        if (cfgSvc && typeof cfgSvc.getConfig === 'function') {
          try {
            const lastRun = await cfgSvc.getConfig('CRON_LAST_RUN', null);
            const lastClosedDateStr = lastRun?.ngay_da_chot || null;
            if (!lastClosedDateStr || lastClosedDateStr < yesterdayStr) {
              const catchUpDates = [];
              if (lastClosedDateStr) {
                const startMs = new Date(`${lastClosedDateStr}T12:00:00+07:00`).getTime() + 24 * 60 * 60 * 1000;
                const endMs = new Date(`${yesterdayStr}T12:00:00+07:00`).getTime();
                for (let ms = startMs; ms <= endMs && catchUpDates.length < 7; ms += 24 * 60 * 60 * 1000) {
                  catchUpDates.push(new Date(ms));
                }
              }
              if (catchUpDates.length === 0) catchUpDates.push(yesterdayDate);
              logger.log(`[Cron Service] Tự động quét bù vắng mặt cho ${catchUpDates.length} ngày tới ${yesterdayStr}...`);
              for (const d of catchUpDates) {
                await runDailyAbsent(d);
              }
              if (typeof cfgSvc.updateConfig === 'function') {
                await cfgSvc
                  .updateConfig('CRON_LAST_RUN', {
                    ngay_da_chot: yesterdayStr,
                    thoi_gian_chay: new Date().toISOString(),
                    trang_thai: 'thanh_cong',
                  })
                  .catch((err) => logger.warn('[Cron Service] Không thể cập nhật CRON_LAST_RUN:', err.message));
              }
            }
          } catch (catchUpErr) {
            logger.warn('[Cron Service] Lỗi quét bù vắng mặt ngày hôm qua:', catchUpErr.message);
          }
        }

        logger.log('[Cron Service] Tự động kích hoạt lượt quét kiểm tra ca quá hạn ngay sau khi khởi động máy chủ...');
        await runExpiredScan();

        const retryRag = getRagRetry();
        if (typeof retryRag === 'function') {
          await retryRag().catch((ragErr) =>
            logger.warn('[Cron Service] Lỗi dọn tài liệu RAG pending_delete lúc khởi động:', ragErr.message)
          );
        }
        return { deletedCount };
      },
      { logPrefix: '[Cron Startup Lock]' }
    );
  };

  // Tác vụ định kỳ mỗi 5 phút: đánh vắng ca đã hết giờ + dọn tài liệu RAG treo
  const executePeriodicScan = async () => {
    return lockFn(
      CRON_LOCK_KEYS.DAILY_ABSENT_CHECK,
      CRON_LOCK_TTL_SECONDS.PERIODIC_SCAN,
      async () => {
        await runExpiredScan();
        const retryRag = getRagRetry();
        if (typeof retryRag === 'function') {
          await retryRag().catch((ragErr) =>
            logger.warn('[Cron Job 5m] Lỗi dọn tài liệu RAG pending_delete/delete_failed:', ragErr.message)
          );
        }
      },
      { logPrefix: '[Cron Job 5m Lock]' }
    );
  };

  // Tác vụ chốt ngày lúc 23:59: thiếu check-out -> quét vắng toàn trường -> dọn dữ liệu hết hạn lưu trữ -> cập nhật CRON_LAST_RUN
  const executeDailyCloseJob = async () => {
    return lockFn(
      CRON_LOCK_KEYS.DAILY_ABSENT_CHECK,
      CRON_LOCK_TTL_SECONDS.DAILY_ABSENT_CHECK,
      async () => {
        logger.log(`[Cron Job] Kích hoạt tác vụ quét vắng mặt tự động lúc 23:59 (${new Date().toISOString()})`);
        await runMissingCheckout();
        await runDailyAbsent();
        await runRetentionCleanup();
        const cfgSvc = getSystemConfig();
        if (cfgSvc && typeof cfgSvc.updateConfig === 'function') {
          await cfgSvc
            .updateConfig('CRON_LAST_RUN', {
              ngay_da_chot: getDayRange().dateStr,
              thoi_gian_chay: new Date().toISOString(),
              trang_thai: 'thanh_cong',
            })
            .catch((err) => logger.warn('[Cron Service] Không thể cập nhật CRON_LAST_RUN:', err.message));
        }
      },
      { logPrefix: '[Cron Job 23:59 Lock]' }
    );
  };

  // Đăng ký 3 lịch nền kèm Distributed Lock: quét khởi động (60s), quét mỗi 5 phút và chốt ngày 23:59 (UTC+7)
  const initCronJobs = () => {
    if (!cronLib) {
      logger.warn('[Cron Service] Bỏ qua initCronJobs vì node-cron không khả dụng.');
      return;
    }

    startupTimer = setTimeout(async () => {
      try {
        await executeStartupScan();
      } catch (e) {
        logger.error('[Cron Service] Lỗi quét khởi động máy chủ:', e.message);
      }
    }, startupDelayMs);
    if (typeof startupTimer?.unref === 'function') {
      startupTimer.unref();
    }

    scheduledCronTasks.push(
      cronLib.schedule('*/5 * * * *', executePeriodicScan, {
        scheduled: true,
        timezone: 'Asia/Ho_Chi_Minh',
      })
    );

    scheduledCronTasks.push(
      cronLib.schedule('59 23 * * *', executeDailyCloseJob, {
        scheduled: true,
        timezone: 'Asia/Ho_Chi_Minh',
      })
    );

    logger.log(
      '[Cron Service] Đã kích hoạt tiến trình nền kiểm tra vắng mặt tự động kèm Khóa Phân Tán (quét mỗi 5 phút & chốt 23:59 hàng ngày, Asia/Ho_Chi_Minh).'
    );
  };

  const stopCronJobs = () => {
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    for (const task of scheduledCronTasks) {
      try {
        task?.stop?.();
      } catch {}
    }
    scheduledCronTasks.length = 0;
  };

  return {
    executeStartupScan,
    executePeriodicScan,
    executeDailyCloseJob,
    initCronJobs,
    stopCronJobs,
    getScheduledTaskCount: () => scheduledCronTasks.length,
  };
};

const defaultOrchestrator = createCronOrchestrator();

module.exports = {
  createCronOrchestrator,
  executeStartupScan: defaultOrchestrator.executeStartupScan,
  executePeriodicScan: defaultOrchestrator.executePeriodicScan,
  executeDailyCloseJob: defaultOrchestrator.executeDailyCloseJob,
  initCronJobs: defaultOrchestrator.initCronJobs,
  stopCronJobs: defaultOrchestrator.stopCronJobs,
};
