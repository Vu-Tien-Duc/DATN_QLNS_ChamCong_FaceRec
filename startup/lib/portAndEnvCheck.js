// Kiểm tra điều kiện tiên quyết & xung đột cổng TCP (1 trách nhiệm: không sinh tiến trình, không sửa dữ liệu)
const fs = require('fs');
const net = require('net');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadStartupConfig } = require('./startupConfig');

const checkTcpPortAvailable = (port, host = '127.0.0.1') =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', (err) => {
      resolve({ free: false, code: err.code || 'EADDRINUSE' });
    });
    server.once('listening', () => {
      server.close(() => resolve({ free: true, code: null }));
    });
    try {
      server.listen(port, host);
    } catch (err) {
      resolve({ free: false, code: err.code || 'LISTEN_ERROR' });
    }
  });

const checkBinaryOrModule = (execSyncFn, command, args = []) => {
  try {
    const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(String(command || ''));
    const execCmd = isWinCmd ? 'cmd.exe' : command;
    const execArgs = isWinCmd ? ['/d', '/s', '/c', String(command).replace(/\.cmd$/i, ''), ...args] : args;
    const out = execSyncFn(execCmd, execArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000 });
    return { ok: true, output: String(out || '').trim() };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
};

const checkPortsAndEnvironment = async ({
  config = loadStartupConfig(),
  fsImpl = fs,
  execFn = execFileSync,
  portProbe = checkTcpPortAvailable,
} = {}) => {
  const missing = [];
  const conflicts = [];

  const requiredPaths = [
    { rel: 'server/server.js', label: 'Backend entry (server/server.js)' },
    { rel: 'src', label: 'Frontend directory (src)' },
    { rel: 'node_modules/vite/bin/vite.js', label: 'Vite binary (run npm install first)' },
    { rel: '.env', label: '.env configuration file' },
    { rel: 'face-service/app.py', label: 'Face Service entry (face-service/app.py)' },
  ];

  for (const item of requiredPaths) {
    const absPath = path.join(config.projectRoot, item.rel);
    if (!fsImpl.existsSync(absPath)) {
      missing.push(item.label);
    }
  }

  const nodeCheck = checkBinaryOrModule(execFn, 'node', ['-v']);
  if (!nodeCheck.ok) missing.push('Node.js runtime');

  const npmCheck = checkBinaryOrModule(execFn, process.platform === 'win32' ? 'npm.cmd' : 'npm', ['-v']);
  if (!npmCheck.ok) missing.push('npm CLI');

  const pythonCmd = config.pythonExe || 'python';
  const pyCheck = checkBinaryOrModule(execFn, pythonCmd, ['-c', 'import fastapi, uvicorn']);
  if (!pyCheck.ok) {
    missing.push('Python Face Service dependencies (fastapi, uvicorn)');
  }

  const portsToCheck = [
    { name: 'Backend', port: config.backendPort },
    { name: 'Frontend', port: config.frontendPort },
    { name: 'Face Service', port: config.aiPort },
  ];

  for (const item of portsToCheck) {
    const probe = await portProbe(item.port, '127.0.0.1');
    if (!probe.free) {
      conflicts.push({
        name: item.name,
        port: item.port,
        reason: probe.code || 'EADDRINUSE',
      });
    }
  }

  return {
    ok: missing.length === 0 && conflicts.length === 0,
    nodeVersion: nodeCheck.ok ? nodeCheck.output : null,
    missing,
    conflicts,
  };
};

if (require.main === module) {
  const { appendStartupLog } = require('./processLifecycle');
  const config = loadStartupConfig();
  checkPortsAndEnvironment({ config })
    .then((result) => {
      for (const item of result.missing) {
        console.error(`[ERROR] Missing prerequisite: ${item}`);
        appendStartupLog(config.startupLogPath, `[ERROR] Missing prerequisite: ${item}`);
      }
      for (const c of result.conflicts) {
        console.error(`[ERROR] ${c.name} port ${c.port} is already occupied (${c.reason}).`);
        appendStartupLog(config.startupLogPath, `[ERROR] ${c.name} port ${c.port} conflict (${c.reason}).`);
      }
      if (!result.ok) {
        process.exit(1);
      }
      appendStartupLog(
        config.startupLogPath,
        `[PASS] Environment and ports (${config.backendPort}, ${config.frontendPort}, ${config.aiPort}) OK (Node ${result.nodeVersion}).`
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error(`[ERROR] Environment check failed: ${err.message}`);
      appendStartupLog(config.startupLogPath, `[ERROR] Environment check threw: ${err.message}`);
      process.exit(1);
    });
}

module.exports = {
  checkTcpPortAvailable,
  checkPortsAndEnvironment,
};
