const { spawn } = require('child_process');
require('dotenv').config({ quiet: true });
const { loadStartupConfig } = require('./lib/startupConfig');
const { waitForServicesReady } = require('./lib/serviceHealth');
const { appendStartupLog } = require('./lib/processLifecycle');

const config = loadStartupConfig();
const controller = new AbortController();
let keepAliveTimer = null;

const shutdown = (signal) => {
  controller.abort();
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
  appendStartupLog(config.startupLogPath, `[BROWSER] Received ${signal}; exiting cleanly.`);
  process.exit(0);
};

async function runBrowserOpener({
  frontendUrl = config.urls.frontendUrl,
  urls = config.urls,
  spawnImpl = spawn,
  fetchImpl = fetch,
  signal = controller.signal,
} = {}) {
  const result = await waitForServicesReady({
    urls: {
      backendHealthUrl: urls.backendHealthUrl,
      frontendUrl: urls.frontendUrl,
    },
    timeoutMs: 120000,
    pollIntervalMs: 1000,
    aiGraceMs: 0,
    requireMinio: false,
    requireDataProbe: false,
    fetchImpl,
    signal,
  });

  if (result.aborted) {
    return { opened: false, aborted: true };
  }

  if (!result.ready) {
    console.warn(`[BROWSER] Services did not become ready (${result.error}); open ${frontendUrl} manually.`);
    appendStartupLog(config.startupLogPath, `[BROWSER] Timed out waiting for services: ${result.error}`);
    return { opened: false, aborted: false };
  }

  const browser = spawnImpl('cmd.exe', ['/c', 'start', '', frontendUrl], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  browser.on('error', (error) => console.error(`[BROWSER] Could not open browser: ${error.message}`));
  if (typeof browser.unref === 'function') browser.unref();
  console.log(`[BROWSER] Opened ${frontendUrl}`);
  appendStartupLog(config.startupLogPath, `[BROWSER] Opened ${frontendUrl}`);
  return { opened: true, aborted: false };
}

if (require.main === module) {
  keepAliveTimer = setInterval(() => {}, 60000);
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  void runBrowserOpener();
}

module.exports = { runBrowserOpener };
