// Đọc cấu hình môi trường khởi động hệ thống an toàn (không chứa secret, hỗ trợ chú thích # và dấu nháy)
const fs = require('fs');
const path = require('path');

const stripQuotes = (val) => {
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1);
  }
  return val;
};

const parseDotEnvContent = (content = '') => {
  const parsed = {};
  const lines = String(content || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let rawVal = trimmed.slice(eqIdx + 1).trim();
    const isQuoted =
      (rawVal.startsWith('"') && rawVal.endsWith('"')) ||
      (rawVal.startsWith("'") && rawVal.endsWith("'"));
    if (!isQuoted) {
      const commentIdx = rawVal.search(/\s+#/);
      if (commentIdx !== -1) {
        rawVal = rawVal.slice(0, commentIdx).trim();
      }
    }
    parsed[key] = stripQuotes(rawVal);
  }
  return parsed;
};

const isLocalHostname = (host = '') => {
  const normalized = String(host || '').trim().toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
};

const resolvePythonExecutable = ({ projectRoot, existsSync = fs.existsSync, whichPython = null } = {}) => {
  const venvPy = path.join(projectRoot, '.venv', 'Scripts', 'python.exe');
  if (existsSync(venvPy)) {
    return venvPy;
  }
  if (typeof whichPython === 'function') {
    return whichPython() || '';
  }
  return 'python';
};

const loadStartupConfig = ({
  projectRoot = path.resolve(__dirname, '..', '..'),
  env = process.env,
  fsImpl = fs,
  whichPython = null,
} = {}) => {
  const envPath = path.join(projectRoot, '.env');
  let fileVars = {};
  if (fsImpl.existsSync(envPath)) {
    fileVars = parseDotEnvContent(fsImpl.readFileSync(envPath, 'utf8'));
  }

  const readVar = (key, fallback) => {
    if (env && env[key] !== undefined && String(env[key]).trim() !== '') {
      return String(env[key]).trim();
    }
    if (fileVars[key] !== undefined && String(fileVars[key]).trim() !== '') {
      return String(fileVars[key]).trim();
    }
    return fallback;
  };

  const backendPort = Number(readVar('PORT', '5000')) || 5000;
  const frontendPort = Number(readVar('FRONTEND_PORT', '5173')) || 5173;
  const aiPort = Number(readVar('AI_PORT', '8001')) || 8001;
  const dbHost = readVar('DB_HOST', 'localhost');
  const dbPort = Number(readVar('DB_PORT', '1433')) || 1433;
  const dbInstance = readVar('DB_INSTANCE', '');
  const dbName = readVar('DB_NAME', 'DATN_QLNS_ChamCong_FaceRec');
  const minioEndpoint = readVar('MINIO_ENDPOINT', 'localhost');
  const minioPort = Number(readVar('MINIO_PORT', '9002')) || 9002;
  const minioUseSsl = readVar('MINIO_USE_SSL', 'false').toLowerCase() === 'true';
  const minioScheme = minioUseSsl ? 'https' : 'http';

  const startupDir = path.join(projectRoot, 'startup');
  const logDir = path.join(startupDir, 'logs');

  return {
    projectRoot,
    startupDir,
    logDir,
    envPath,
    hasEnvFile: fsImpl.existsSync(envPath),
    startupLogPath: path.join(logDir, 'startup.log'),
    stateFilePath: path.join(logDir, 'session-pids.json'),
    backendPort,
    frontendPort,
    aiPort,
    dbHost,
    dbPort,
    dbInstance,
    dbName,
    minioEndpoint,
    minioPort,
    minioUseSsl,
    minioScheme,
    minioIsLocal: isLocalHostname(minioEndpoint),
    pythonExe: resolvePythonExecutable({ projectRoot, existsSync: fsImpl.existsSync, whichPython }),
    urls: {
      backendUrl: `http://127.0.0.1:${backendPort}`,
      backendHealthUrl: `http://127.0.0.1:${backendPort}/api/health`,
      backendDataProbeUrl: `http://127.0.0.1:${backendPort}/api/cong-khai/giang-vien/thong-ke`,
      frontendUrl: `http://localhost:${frontendPort}`,
      aiHealthUrl: `http://127.0.0.1:${aiPort}/health`,
      minioHealthUrl: `${minioScheme}://${minioEndpoint}:${minioPort}/minio/health/live`,
    },
  };
};

module.exports = {
  parseDotEnvContent,
  isLocalHostname,
  resolvePythonExecutable,
  loadStartupConfig,
};
