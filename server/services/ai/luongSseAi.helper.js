// Quản lý vòng đời kết nối SSE streaming (headers, keepalive, hủy luồng khi client đóng) và header tải tệp RAG
const RAG_CONTENT_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
};
const RAG_INLINE_SAFE_TYPES = new Set(['pdf', 'txt', 'md']);

const createSseStreamSession = (res, { keepaliveMs = 10000 } = {}) => {
  const abortController = new AbortController();
  let headersSent = false;
  let keepaliveTimer = null;

  const ensureHeaders = () => {
    if (headersSent || res.headersSent) return;
    headersSent = true;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }
  };

  const writeEvent = (event, payload) => {
    if (res.writableEnded || abortController.signal.aborted) return false;
    ensureHeaders();
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    return true;
  };

  const ensureKeepaliveActive = () => {
    if (keepaliveTimer || res.writableEnded || abortController.signal.aborted) return;
    ensureHeaders();
    res.write(': stream-open\n\n');
    keepaliveTimer = setInterval(() => {
      if (!res.writableEnded && !abortController.signal.aborted) {
        res.write(': keepalive\n\n');
      }
    }, keepaliveMs);
  };

  const cleanup = () => {
    if (keepaliveTimer) {
      clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
  };

  const end = () => {
    cleanup();
    if (!res.writableEnded) {
      res.end();
    }
  };

  if (typeof res.on === 'function') {
    res.on('close', () => {
      if (!res.writableEnded && !res.writableFinished) {
        abortController.abort();
      }
      cleanup();
    });
  }

  return {
    signal: abortController.signal,
    hasStartedStreaming: () => headersSent || Boolean(res.headersSent),
    isAborted: () => abortController.signal.aborted,
    ensureKeepaliveActive,
    writeEvent,
    end,
    cleanup,
  };
};

const buildRagFileResponseHeaders = ({ doc, fileStream, isInlineRequested = false }) => {
  const fileType = String(doc.loai_tep || '').toLowerCase();
  const disposition = isInlineRequested && RAG_INLINE_SAFE_TYPES.has(fileType) ? 'inline' : 'attachment';
  const contentType = RAG_CONTENT_TYPES[fileType] || doc.mime_type || fileStream.contentType || 'application/octet-stream';
  const rawFileName = String(doc.ten_tep_goc || `${doc.tieu_de || 'tai-lieu'}.${fileType || 'bin'}`);
  const fallbackAsciiName = rawFileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  const encodedName = encodeURIComponent(rawFileName);

  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Type': contentType,
    'Content-Disposition': `${disposition}; filename="${fallbackAsciiName}"; filename*=UTF-8''${encodedName}`,
  };
  if (fileStream.size) {
    headers['Content-Length'] = String(fileStream.size);
  }
  return headers;
};

module.exports = {
  RAG_CONTENT_TYPES,
  RAG_INLINE_SAFE_TYPES,
  createSseStreamSession,
  buildRagFileResponseHeaders,
};
