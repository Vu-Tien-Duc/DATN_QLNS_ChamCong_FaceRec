// Thăm dò readiness dùng chung cho Backend/DB, Frontend, MinIO và AI Face Service (dùng bởi 06_wait_services và open-browser)
const sleep = (ms, signal = null) =>
  new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });

const safeFetch = (fetchImpl, url, timeoutMs, signal) => {
  const timeoutSig = AbortSignal.timeout(timeoutMs);
  const combined =
    signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([timeoutSig, signal]) : timeoutSig;
  return fetchImpl(url, { signal: combined });
};

const probeAllServices = async ({ urls, state, fetchImpl = fetch, signal = null }) => {
  if (!state.backendOk || !state.dbOk) {
    try {
      const resp = await safeFetch(fetchImpl, urls.backendHealthUrl, 3000, signal);
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.status === 'OK' && json.database === 'CONNECTED') {
        state.backendOk = true;
        state.dbOk = true;
      } else if (resp.status === 503) {
        state.backendOk = true;
        state.dbOk = false;
        state.lastBackendErr = 'Backend is up (503) but Database is DISCONNECTED';
      } else {
        state.lastBackendErr = `Backend responded with HTTP ${resp.status} (status=${json.status}, database=${json.database})`;
      }
    } catch {
      state.lastBackendErr = 'Backend is not responding';
    }
  }

  if (state.backendOk && state.dbOk && !state.dataProbeOk) {
    try {
      const probeUrl = urls.backendDataProbeUrl;
      if (!probeUrl) {
        state.dataProbeOk = true;
      } else {
        const probe = await safeFetch(fetchImpl, probeUrl, 3000, signal);
        const pJson = await probe.json().catch(() => ({}));
        if (probe.ok && pJson.success === true) {
          state.dataProbeOk = true;
        } else {
          state.lastBackendErr = 'Backend health OK but data query probe failed';
        }
      }
    } catch {
      state.lastBackendErr = 'Backend health OK but data query probe failed';
    }
  }

  if (!state.frontendOk) {
    try {
      const fe = await safeFetch(fetchImpl, urls.frontendUrl, 3000, signal);
      const html = await fe.text();
      if (fe.ok && /root/i.test(html)) {
        state.frontendOk = true;
      }
    } catch {
      // Frontend chưa sẵn sàng
    }
  }

  if (!state.minioOk && urls.minioHealthUrl) {
    try {
      const minio = await safeFetch(fetchImpl, urls.minioHealthUrl, 3000, signal);
      if (minio.ok) {
        state.minioOk = true;
      }
    } catch {
      // MinIO chưa sẵn sàng
    }
  } else if (!urls.minioHealthUrl) {
    state.minioOk = true;
  }

  if (!state.aiOk && urls.aiHealthUrl) {
    try {
      const ai = await safeFetch(fetchImpl, urls.aiHealthUrl, 2000, signal);
      const aiJson = await ai.json().catch(() => ({}));
      if (ai.ok && aiJson.ready === true) {
        state.aiOk = true;
      }
    } catch {
      // Face AI đang warmup hoặc tùy chọn
    }
  }
};

const waitForServicesReady = async ({
  urls,
  timeoutMs = 45000,
  pollIntervalMs = 1000,
  aiGraceMs = 4000,
  fetchImpl = fetch,
  signal = null,
  requireMinio = true,
  requireDataProbe = true,
} = {}) => {
  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;
  const state = {
    backendOk: false,
    dbOk: false,
    dataProbeOk: !requireDataProbe,
    frontendOk: false,
    minioOk: !requireMinio,
    aiOk: false,
    lastBackendErr: 'Backend not responding',
  };
  let coreReadyAt = null;

  while (Date.now() < deadline) {
    if (signal?.aborted) {
      return {
        ready: false,
        aborted: true,
        exitCode: 130,
        error: 'Readiness polling aborted by signal.',
        elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
        aiState: 'ABORTED',
      };
    }

    await probeAllServices({ urls, state, fetchImpl, signal });

    if (state.backendOk && state.dbOk && state.dataProbeOk && state.frontendOk && state.minioOk) {
      if (state.aiOk || aiGraceMs <= 0 || !urls.aiHealthUrl) {
        return {
          ready: true,
          aborted: false,
          exitCode: 0,
          error: null,
          elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
          aiState: state.aiOk ? 'READY' : 'WARMING_UP',
        };
      }
      if (coreReadyAt === null) coreReadyAt = Date.now();
      if (Date.now() - coreReadyAt >= aiGraceMs) {
        return {
          ready: true,
          aborted: false,
          exitCode: 0,
          error: null,
          elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
          aiState: 'WARMING_UP',
        };
      }
    }

    await sleep(pollIntervalMs, signal);
  }

  if (signal?.aborted) {
    return {
      ready: false,
      aborted: true,
      exitCode: 130,
      error: 'Readiness polling aborted by signal.',
      elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
      aiState: 'ABORTED',
    };
  }

  let exitCode = 1;
  let error = state.lastBackendErr;
  if (state.backendOk && state.dbOk && state.dataProbeOk) {
    if (!state.frontendOk) {
      exitCode = 2;
      error = `Frontend is not responding at ${urls.frontendUrl}`;
    } else if (!state.minioOk) {
      exitCode = 3;
      error = `MinIO is not responding at ${urls.minioHealthUrl}`;
    }
  }

  return {
    ready: false,
    aborted: false,
    exitCode,
    error,
    elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    aiState: state.aiOk ? 'READY' : 'UNAVAILABLE',
  };
};

module.exports = {
  probeAllServices,
  waitForServicesReady,
};
