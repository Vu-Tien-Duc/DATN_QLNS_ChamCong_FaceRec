// Quản lý vòng đời tiến trình thuộc sở hữu của phiên startup: chỉ ghi và dừng đúng PID đã khởi tạo, bảo toàn volume/dữ liệu
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadStartupConfig } = require('./startupConfig');

const appendStartupLog = (logPath, message, fsImpl = fs) => {
  try {
    fsImpl.mkdirSync(path.dirname(logPath), { recursive: true });
    const stamp = new Date().toISOString();
    fsImpl.appendFileSync(logPath, `[${stamp}] ${message}\n`, 'utf8');
  } catch {
    // Bỏ qua lỗi ghi log nếu hệ thống tệp tạm thời bị khóa
  }
};

const readSessionState = (stateFilePath, fsImpl = fs) => {
  try {
    if (!fsImpl.existsSync(stateFilePath)) {
      return { processes: [], minioStartedHere: false };
    }
    const parsed = JSON.parse(fsImpl.readFileSync(stateFilePath, 'utf8'));
    return {
      processes: Array.isArray(parsed.processes) ? parsed.processes : [],
      minioStartedHere: Boolean(parsed.minioStartedHere),
    };
  } catch {
    return { processes: [], minioStartedHere: false };
  }
};

const writeSessionState = (stateFilePath, state, fsImpl = fs) => {
  fsImpl.mkdirSync(path.dirname(stateFilePath), { recursive: true });
  fsImpl.writeFileSync(stateFilePath, JSON.stringify(state, null, 2), 'utf8');
};

const registerOwnedPid = ({ stateFilePath, name, pid, port = null, fsImpl = fs }) => {
  const numPid = Number(pid);
  if (!Number.isInteger(numPid) || numPid <= 0) {
    throw new Error(`PID không hợp lệ: ${pid}`);
  }
  const state = readSessionState(stateFilePath, fsImpl);
  const filtered = state.processes.filter((p) => Number(p.pid) !== numPid);
  filtered.push({
    name: String(name || 'service'),
    pid: numPid,
    port: port || null,
    startedAt: new Date().toISOString(),
  });
  state.processes = filtered;
  writeSessionState(stateFilePath, state, fsImpl);
  return state;
};

const setMinioStartedBySession = ({ stateFilePath, startedHere, fsImpl = fs }) => {
  const state = readSessionState(stateFilePath, fsImpl);
  state.minioStartedHere = Boolean(startedHere);
  writeSessionState(stateFilePath, state, fsImpl);
  return state;
};

const defaultKillPidTree = (pid) => {
  if (process.platform === 'win32') {
    execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    process.kill(Number(pid), 'SIGTERM');
  }
};

const defaultStopMinioCompose = (projectRoot) => {
  // Chỉ dùng "stop minio" (tuyệt đối không dùng "down -v" để bảo toàn volume qlns_minio_data)
  execFileSync('docker', ['compose', '-f', 'docker-compose.minio.yml', 'stop', 'minio'], {
    cwd: projectRoot,
    stdio: 'ignore',
  });
};

// Dừng đúng các PID đã được ghi nhận thuộc phiên startup và chỉ dừng MinIO nếu phiên này đã khởi tạo
const shutdownManagedSession = ({
  projectRoot,
  stateFilePath,
  logFilePath,
  minioStartedOverride = null,
  signalName = 'MANUAL_STOP',
  fsImpl = fs,
  killPid = defaultKillPidTree,
  stopMinioCompose = defaultStopMinioCompose,
} = {}) => {
  const state = readSessionState(stateFilePath, fsImpl);
  const stoppedPids = [];
  const failedPids = [];

  for (const proc of [...state.processes].reverse()) {
    const pid = Number(proc.pid);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    try {
      killPid(pid);
      stoppedPids.push({ name: proc.name, pid });
      if (logFilePath) {
        appendStartupLog(logFilePath, `[STOP:${signalName}] Terminated owned process "${proc.name}" (PID=${pid}).`, fsImpl);
      }
    } catch (err) {
      failedPids.push({ name: proc.name, pid, error: err?.message || 'already exited' });
      if (logFilePath) {
        appendStartupLog(logFilePath, `[WARN:${signalName}] Process "${proc.name}" (PID=${pid}) already exited or unreachable.`, fsImpl);
      }
    }
  }

  const shouldStopMinio = minioStartedOverride !== null ? Boolean(minioStartedOverride) : state.minioStartedHere;
  let minioStopped = false;
  if (shouldStopMinio) {
    try {
      stopMinioCompose(projectRoot);
      minioStopped = true;
      if (logFilePath) {
        appendStartupLog(logFilePath, `[STOP:${signalName}] Stopped local MinIO container (volumes preserved).`, fsImpl);
      }
    } catch (err) {
      if (logFilePath) {
        appendStartupLog(logFilePath, `[WARN:${signalName}] Could not stop MinIO cleanly: ${err?.message}`, fsImpl);
      }
    }
  }

  writeSessionState(stateFilePath, { processes: [], minioStartedHere: false }, fsImpl);
  return { stoppedPids, failedPids, minioStopped, volumePreserved: true };
};

if (require.main === module) {
  const args = process.argv.slice(2);
  const config = loadStartupConfig();
  if (args[0] === '--register') {
    const [, name, pid, port] = args;
    registerOwnedPid({ stateFilePath: config.stateFilePath, name, pid, port });
    appendStartupLog(config.startupLogPath, `[START] Recorded owned process "${name}" (PID=${pid}, port=${port || '-'}).`);
  } else if (args[0] === '--minio-started') {
    setMinioStartedBySession({ stateFilePath: config.stateFilePath, startedHere: args[1] === '1' });
  } else if (args[0] === '--stop') {
    const res = shutdownManagedSession({
      projectRoot: config.projectRoot,
      stateFilePath: config.stateFilePath,
      logFilePath: config.startupLogPath,
      signalName: 'STOP_SYSTEM',
    });
    console.log(
      `[STOP] Stopped ${res.stoppedPids.length} owned process(es); minioStopped=${res.minioStopped}; volumes preserved.`
    );
  }
}

module.exports = {
  appendStartupLog,
  readSessionState,
  writeSessionState,
  registerOwnedPid,
  setMinioStartedBySession,
  defaultStopMinioCompose,
  shutdownManagedSession,
};
