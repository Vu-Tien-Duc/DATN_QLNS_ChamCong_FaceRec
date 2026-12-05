const { spawn } = require('child_process');
require('dotenv').config({ quiet: true });

const frontendUrl = 'http://localhost:5173';
const backendHealthUrl = `http://127.0.0.1:${process.env.PORT || 5000}/api/health`;
const timeoutMs = 120000;
const pollIntervalMs = 1000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
setInterval(() => {}, 60000);

async function waitForServices() {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const [frontend, backend] = await Promise.all([
        fetch(frontendUrl, { signal: AbortSignal.timeout(2000) }),
        fetch(backendHealthUrl, { signal: AbortSignal.timeout(2000) }),
      ]);
      const health = await backend.json();

      if (frontend.ok && backend.ok && health.status === 'OK' && health.database === 'CONNECTED') {
        return true;
      }
    } catch {}

    await wait(pollIntervalMs);
  }

  return false;
}

waitForServices().then((ready) => {
  if (!ready) {
    console.warn(`[BROWSER] Services did not become ready; open ${frontendUrl} manually.`);
    return;
  }

  const browser = spawn('cmd.exe', ['/c', 'start', '', frontendUrl], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  browser.on('error', (error) => console.error(`[BROWSER] Could not open browser: ${error.message}`));
  browser.unref();
  console.log(`[BROWSER] Opened ${frontendUrl}`);
});
