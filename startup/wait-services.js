// Script chờ readiness cho 06_wait_services.bat, tái sử dụng serviceHealth.js dùng chung
const { loadStartupConfig } = require('./lib/startupConfig');
const { waitForServicesReady } = require('./lib/serviceHealth');
const { appendStartupLog } = require('./lib/processLifecycle');

const runWaitCli = async () => {
  const config = loadStartupConfig();
  const timeoutSec = Number(process.env.WAIT_TIMEOUT_SEC || 45);
  const pollSec = Number(process.env.POLL_INTERVAL_SEC || 1);
  const controller = new AbortController();

  process.on('SIGINT', () => controller.abort());
  process.on('SIGTERM', () => controller.abort());

  appendStartupLog(config.startupLogPath, `[STEP] Polling service readiness (timeout=${timeoutSec}s)...`);
  const res = await waitForServicesReady({
    urls: config.urls,
    timeoutMs: timeoutSec * 1000,
    pollIntervalMs: pollSec * 1000,
    signal: controller.signal,
  });

  if (res.ready) {
    console.log(`OK|${res.elapsedSeconds}|${res.aiState}`);
    appendStartupLog(config.startupLogPath, `[PASS] All core services ready in ${res.elapsedSeconds}s (AI=${res.aiState}).`);
    process.exit(0);
  }

  console.error(`ERROR|${res.error}`);
  appendStartupLog(config.startupLogPath, `[FAIL] Readiness failed (exit=${res.exitCode}): ${res.error}`);
  process.exit(res.exitCode || 1);
};

if (require.main === module) {
  runWaitCli().catch((err) => {
    console.error(`ERROR|${err.message}`);
    process.exit(1);
  });
}

module.exports = { runWaitCli };
