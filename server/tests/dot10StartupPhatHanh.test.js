const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const {
  parseDotEnvContent,
  isLocalHostname,
  loadStartupConfig,
} = require('../../startup/lib/startupConfig');
const {
  checkTcpPortAvailable,
  checkPortsAndEnvironment,
} = require('../../startup/lib/portAndEnvCheck');
const {
  waitForServicesReady,
} = require('../../startup/lib/serviceHealth');
const {
  registerOwnedPid,
  setMinioStartedBySession,
  readSessionState,
  shutdownManagedSession,
} = require('../../startup/lib/processLifecycle');
const { runBrowserOpener } = require('../../startup/open-browser');

const repoRoot = path.resolve(__dirname, '..', '..');

test('Đợt 10 — startupConfig: đọc .env an toàn (bỏ comment #, dấu nháy) và sinh health URL chuẩn', () => {
  const parsed = parseDotEnvContent([
    '# Comment',
    'PORT=5050 # inline comment',
    'DB_NAME="DATN_QLNS_ChamCong_FaceRec"',
    "DB_INSTANCE='VUDUC'",
    'MINIO_USE_SSL=true',
    'MINIO_PORT=9443',
  ].join('\n'));

  assert.equal(parsed.PORT, '5050');
  assert.equal(parsed.DB_NAME, 'DATN_QLNS_ChamCong_FaceRec');
  assert.equal(parsed.DB_INSTANCE, 'VUDUC');
  assert.equal(parsed.MINIO_USE_SSL, 'true');

  assert.equal(isLocalHostname('localhost'), true);
  assert.equal(isLocalHostname('127.0.0.1'), true);
  assert.equal(isLocalHostname('minio.internal'), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dot10-cfg-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, '.env'),
      'PORT=5100\nMINIO_ENDPOINT=minio\nMINIO_PORT=9000\nMINIO_USE_SSL=false\n',
      'utf8'
    );
    const cfg = loadStartupConfig({ projectRoot: tmpDir, env: {} });
    assert.equal(cfg.backendPort, 5100);
    assert.equal(cfg.minioIsLocal, false);
    assert.equal(cfg.urls.backendHealthUrl, 'http://127.0.0.1:5100/api/health');
    assert.equal(cfg.urls.minioHealthUrl, 'http://minio:9000/minio/health/live');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Đợt 10 — portAndEnvCheck: phát hiện cổng bị chiếm thật (TCP listener) và thiếu điều kiện tiên quyết', async () => {
  // Mở 1 TCP server tạm trên port ngẫu nhiên để kiểm chứng phát hiện xung đột cổng thật
  const busyServer = net.createServer();
  await new Promise((resolve) => busyServer.listen(0, '127.0.0.1', resolve));
  const { port: occupiedPort } = busyServer.address();

  try {
    const busyProbe = await checkTcpPortAvailable(occupiedPort, '127.0.0.1');
    assert.equal(busyProbe.free, false);

    const cfg = loadStartupConfig({ projectRoot: repoRoot, env: {} });
    cfg.backendPort = occupiedPort;
    cfg.frontendPort = 0; // ephemeral free check mock below

    const resultWithConflict = await checkPortsAndEnvironment({
      config: cfg,
      execFn: () => 'v22.0.0',
      portProbe: async (port) => (port === occupiedPort ? { free: false, code: 'EADDRINUSE' } : { free: true, code: null }),
    });
    assert.equal(resultWithConflict.ok, false);
    assert.equal(resultWithConflict.conflicts.length, 1);
    assert.equal(resultWithConflict.conflicts[0].name, 'Backend');
    assert.equal(resultWithConflict.conflicts[0].port, occupiedPort);

    // Kiểm tra gọi thật npm.cmd trên Windows (Node 24 không được văng EINVAL)
    if (process.platform === 'win32') {
      const realNpmCheck = await checkPortsAndEnvironment({
        config: cfg,
        execFn: (cmd, args, opts) => {
          if (String(cmd).toLowerCase().includes('python')) return 'ok';
          return execFileSync(cmd, args, opts);
        },
        portProbe: async () => ({ free: true, code: null }),
      });
      assert.equal(realNpmCheck.missing.includes('npm CLI'), false);
    }

    // Kiểm tra báo thiếu dependencies khi thiếu Python FastAPI
    const missingDeps = await checkPortsAndEnvironment({
      config: cfg,
      execFn: (cmd) => {
        if (String(cmd).includes('python')) {
          throw new Error('No module named fastapi');
        }
        return 'ok';
      },
      portProbe: async () => ({ free: true, code: null }),
    });
    assert.equal(missingDeps.ok, false);
    assert.ok(missingDeps.missing.some((m) => m.includes('fastapi')));
  } finally {
    await new Promise((resolve) => busyServer.close(resolve));
  }
});

test('Đợt 10 — serviceHealth: kiểm tra Backend/DB 503, MinIO chưa sẵn sàng, timeout và hủy ngay khi Ctrl+C', async () => {
  const baseUrls = {
    backendHealthUrl: 'http://127.0.0.1:5000/api/health',
    backendDataProbeUrl: 'http://127.0.0.1:5000/api/cong-khai/giang-vien/thong-ke',
    frontendUrl: 'http://localhost:5173',
    minioHealthUrl: 'http://localhost:9002/minio/health/live',
    aiHealthUrl: 'http://127.0.0.1:8001/health',
  };

  // 1. Backend trả 503 (DB DISCONNECTED) -> báo exitCode=1 với lý do DB
  const dbDownRes = await waitForServicesReady({
    urls: baseUrls,
    timeoutMs: 30,
    pollIntervalMs: 5,
    fetchImpl: async (url) => {
      if (url === baseUrls.backendHealthUrl) {
        return { ok: false, status: 503, json: async () => ({ status: 'ERROR', database: 'DISCONNECTED' }) };
      }
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(dbDownRes.ready, false);
  assert.equal(dbDownRes.exitCode, 1);
  assert.match(dbDownRes.error, /Database is DISCONNECTED/);

  // 2. Backend/DB/Frontend đều OK nhưng MinIO chưa sẵn sàng -> báo exitCode=3
  const minioDownRes = await waitForServicesReady({
    urls: baseUrls,
    timeoutMs: 30,
    pollIntervalMs: 5,
    fetchImpl: async (url) => {
      if (url === baseUrls.backendHealthUrl) {
        return { ok: true, status: 200, json: async () => ({ status: 'OK', database: 'CONNECTED' }) };
      }
      if (url === baseUrls.backendDataProbeUrl) {
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url === baseUrls.frontendUrl) {
        return { ok: true, status: 200, text: async () => '<html><div id="root"></div></html>' };
      }
      throw new Error('MinIO connection refused');
    },
  });
  assert.equal(minioDownRes.ready, false);
  assert.equal(minioDownRes.exitCode, 3);
  assert.match(minioDownRes.error, /MinIO/);

  // 3. AbortSignal (Ctrl+C) dừng ngay lập tức không đợi timeout dài
  const abortController = new AbortController();
  setTimeout(() => abortController.abort(), 15);
  const abortedRes = await waitForServicesReady({
    urls: baseUrls,
    timeoutMs: 10000,
    pollIntervalMs: 5000,
    signal: abortController.signal,
    fetchImpl: async () => {
      throw new Error('still starting');
    },
  });
  assert.equal(abortedRes.aborted, true);
  assert.equal(abortedRes.exitCode, 130);

  // 4. open-browser không mở trình duyệt khi bị abort
  let browserSpawned = false;
  const openAbort = new AbortController();
  openAbort.abort();
  const browserRes = await runBrowserOpener({
    urls: baseUrls,
    signal: openAbort.signal,
    spawnImpl: () => {
      browserSpawned = true;
      return { on: () => {}, unref: () => {} };
    },
  });
  assert.equal(browserRes.aborted, true);
  assert.equal(browserSpawned, false);
});

test('Đợt 10 — processLifecycle: chỉ dừng đúng PID do startup sinh ra, bảo toàn volume & ghi log đầy đủ', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dot10-life-'));
  const stateFilePath = path.join(tmpDir, 'session-pids.json');
  const logFilePath = path.join(tmpDir, 'startup.log');

  try {
    const foreignPid = 99999;
    registerOwnedPid({ stateFilePath, name: 'backend', pid: 41001, port: 5000 });
    registerOwnedPid({ stateFilePath, name: 'frontend', pid: 41002, port: 5173 });
    setMinioStartedBySession({ stateFilePath, startedHere: true });

    const killed = [];
    let minioStoppedWith = null;
    const stopRes = shutdownManagedSession({
      projectRoot: tmpDir,
      stateFilePath,
      logFilePath,
      signalName: 'CTRL_C',
      killPid: (pid) => {
        if (pid === 41002) throw new Error('process already crashed');
        killed.push(pid);
      },
      stopMinioCompose: (root) => {
        minioStoppedWith = root;
      },
    });

    assert.equal(killed.includes(41001), true);
    assert.equal(killed.includes(foreignPid), false, 'Tuyệt đối không được dừng tiến trình ngoại lai');
    assert.equal(stopRes.failedPids.length, 1);
    assert.equal(stopRes.failedPids[0].pid, 41002);
    assert.equal(stopRes.minioStopped, true);
    assert.equal(stopRes.volumePreserved, true);
    assert.equal(minioStoppedWith, tmpDir);

    const clearedState = readSessionState(stateFilePath);
    assert.deepEqual(clearedState.processes, []);
    assert.equal(clearedState.minioStartedHere, false);

    const logContent = fs.readFileSync(logFilePath, 'utf8');
    assert.match(logContent, /\[STOP:CTRL_C\] Terminated owned process "backend"/);
    assert.match(logContent, /volumes preserved/);

    // Nếu minioStartedHere=false thì không được phép dừng MinIO đang chạy từ trước
    registerOwnedPid({ stateFilePath, name: 'backend', pid: 42001, port: 5000 });
    let touchedPreExistingMinio = false;
    shutdownManagedSession({
      projectRoot: tmpDir,
      stateFilePath,
      logFilePath,
      signalName: 'STOP_SYSTEM',
      killPid: () => {},
      stopMinioCompose: () => {
        touchedPreExistingMinio = true;
      },
    });
    assert.equal(touchedPreExistingMinio, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Đợt 10 — Đối soát Docker Compose, Dockerfile, .env mẫu & bat scripts an toàn dữ liệu', () => {
  const composeMain = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
  const composeMinio = fs.readFileSync(path.join(repoRoot, 'docker-compose.minio.yml'), 'utf8');
  const dockerfile = fs.readFileSync(path.join(repoRoot, 'Dockerfile'), 'utf8');
  const envExample = fs.readFileSync(path.join(repoRoot, '.env.example'), 'utf8');
  const envDocker = fs.readFileSync(path.join(repoRoot, '.env.docker.example'), 'utf8');
  const checkBat = fs.readFileSync(path.join(repoRoot, 'startup/01_check_environment.bat'), 'utf8');
  const startBat = fs.readFileSync(path.join(repoRoot, 'startup/START_SYSTEM.bat'), 'utf8');
  const minioBat = fs.readFileSync(path.join(repoRoot, 'startup/02_start_minio.bat'), 'utf8');

  // Healthcheck trong Docker khớp route /suc-khoe, /health, /minio/health/live
  assert.match(dockerfile, /http:\/\/localhost:5000\/suc-khoe/);
  assert.match(composeMain, /http:\/\/localhost:5000\/suc-khoe/);
  assert.match(composeMain, /http:\/\/localhost:8001\/health/);
  assert.match(composeMain, /http:\/\/localhost:9000\/minio\/health\/live/);
  assert.match(composeMain, /qlns_sqlserver_data/);
  assert.match(composeMain, /qlns_minio_data/);
  assert.match(composeMinio, /qlns_minio_data/);

  // Bảo toàn dữ liệu: tuyệt đối không có lệnh docker compose down -v hay taskkill bừa bãi trong startup/
  assert.doesNotMatch(startBat, /down\s+-v|volume\s+rm/i);
  assert.doesNotMatch(minioBat, /down\s+-v|volume\s+rm/i);
  assert.doesNotMatch(startBat, /taskkill\s+\/im\s+node\.exe/i);
  assert.doesNotMatch(checkBat, /BACKEND_RUNNING=1/);

  // Đồng bộ các biến môi trường AI & sinh trắc học thực tế
  assert.match(envExample, /BIOMETRIC_ENCRYPTION_KEY=/);
  assert.match(envDocker, /AI_DEFAULT_PROVIDER=/);
  assert.match(envDocker, /GROQ_API_KEY=/);
  assert.match(composeMain, /BIOMETRIC_ENCRYPTION_KEY/);
  assert.match(composeMain, /GEMINI_API_KEY/);
});
