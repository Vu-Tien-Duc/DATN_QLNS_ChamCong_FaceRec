// Trợ lý AI HTTP Controller: nhận request, điều phối tới troLyAi.service và trả phản hồi JSON
const {
  isAiAdminUser,
  processAiChat,
  processAiChatStream,
  getAvailableModes,
  getAvailableProviders,
  getRagDocumentList,
  uploadRagDocument,
  getRagDocumentDetail,
  getRagDocumentFile,
  removeRagDocument,
} = require('../services/ai/troLyAi.service');

const RAG_CONTENT_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
};
const RAG_INLINE_SAFE_TYPES = new Set(['pdf', 'txt', 'md']);

const formatChatControllerError = (error, user) => {
  const status = error.statusCode || error.status || 500;
  const isAdmin = isAiAdminUser(user);
  return {
    status,
    body: {
      success: false,
      message:
        status >= 500 && !isAdmin
          ? 'Có lỗi xảy ra khi xử lý phản hồi từ Trợ lý AI. Vui lòng thử lại sau.'
          : error.message || 'Có lỗi xảy ra khi xử lý phản hồi từ Trợ lý AI.',
      ...(isAdmin ? { error: error.message } : {}),
    },
  };
};

// POST /api/tro-ly-ai/tro-chuyen - Trò chuyện AI (hỗ trợ JSON và ảnh / PDF / Word đính kèm)
const chat = async (req, res) => {
  try {
    const responseData = await processAiChat({ body: req.body, file: req.file || null, currentUser: req.user });
    return res.status(200).json({ success: true, data: responseData });
  } catch (error) {
    console.error('[AI Controller] Lỗi khi xử lý chat:', error);
    const { status, body } = formatChatControllerError(error, req.user);
    return res.status(status).json(body);
  }
};

// POST /api/tro-ly-ai/tro-chuyen-stream - Trò chuyện AI dạng SSE Streaming
const chatStream = async (req, res) => {
  const abortController = new AbortController();
  let headersSent = false;
  let keepaliveTimer = null;

  const ensureStreamHeaders = () => {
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

  const writeSseEvent = (event, payload) => {
    if (res.writableEnded || abortController.signal.aborted) return;
    ensureStreamHeaders();
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const ensureKeepaliveActive = () => {
    if (keepaliveTimer || res.writableEnded || abortController.signal.aborted) return;
    ensureStreamHeaders();
    res.write(': stream-open\n\n');
    keepaliveTimer = setInterval(() => {
      if (!res.writableEnded && !abortController.signal.aborted) {
        res.write(': keepalive\n\n');
      }
    }, 10000);
  };

  res.on('close', () => {
    if (!res.writableEnded && !res.writableFinished) {
      abortController.abort();
    }
  });

  try {
    const responseData = await processAiChatStream({
      body: req.body,
      file: req.file || null,
      currentUser: req.user,
      signal: abortController.signal,
      onStatus: (statusPayload) => {
        if (res.writableEnded || abortController.signal.aborted) return;
        ensureKeepaliveActive();
        writeSseEvent('status', statusPayload);
      },
      onReady: (prep) => {
        if (res.writableEnded || abortController.signal.aborted) return;
        ensureKeepaliveActive();
        writeSseEvent('status', {
          stage: 'generating',
          mode: prep?.selectedMode,
          ragMode: prep?.ragMode,
          sourceCount: Array.isArray(prep?.ragChunks) ? prep.ragChunks.length : 0,
          message: 'Đang tổng hợp câu trả lời...',
        });
      },
      onChunk: (delta) => writeSseEvent('chunk', { delta }),
    });
    if (!abortController.signal.aborted && !res.writableEnded) {
      writeSseEvent('done', { success: true, data: responseData });
      res.end();
    }
  } catch (error) {
    if (abortController.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    console.error('[AI Controller] Lỗi khi xử lý chat stream:', error);
    const { status, body } = formatChatControllerError(error, req.user);
    if (!headersSent && !res.headersSent) {
      return res.status(status).json(body);
    }
    writeSseEvent('error', body);
    if (!res.writableEnded) res.end();
  } finally {
    if (keepaliveTimer) {
      clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
  }
};

// GET /api/tro-ly-ai/che-do - Danh sách chế độ trợ lý AI
const getModes = (req, res) =>
  res.status(200).json({ success: true, data: getAvailableModes() });

// GET /api/tro-ly-ai/nha-cung-cap - Danh sách mô hình/nhà cung cấp AI khả dụng
const getProviders = async (req, res) =>
  res.status(200).json({ success: true, data: await getAvailableProviders() });

// GET /api/tro-ly-ai/tai-lieu - Danh sách tài liệu RAG được phép truy cập
const getDocuments = async (req, res) => {
  try {
    const data = await getRagDocumentList(req.user);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('[AI Controller] Lỗi tải danh sách tài liệu RAG:', error);
    return res.status(500).json({ success: false, message: 'Không thể tải danh sách tài liệu RAG.' });
  }
};

// POST /api/tro-ly-ai/tai-lieu - Tải lên và nạp tài liệu vào Kho tri thức RAG
const uploadDocument = async (req, res) => {
  try {
    const { tieu_de, pham_vi = 'toan_truong' } = req.body || {};
    const { document, isDuplicate } = await uploadRagDocument({
      file: req.file,
      tieu_de,
      pham_vi,
      currentUser: req.user,
      ip: req.ip || req.connection?.remoteAddress || '127.0.0.1',
    });
    return res.status(isDuplicate ? 200 : 201).json({
      success: true,
      message: isDuplicate
        ? `Tài liệu "${document.tieu_de}" đã có sẵn trong Kho tri thức AI.`
        : 'Đã đọc và nạp tài liệu vào Kho tri thức AI thành công.',
      data: document,
      isDuplicate,
    });
  } catch (error) {
    console.error('[AI Controller] Lỗi nạp tài liệu RAG:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Không thể xử lý tài liệu tải lên.',
    });
  }
};

// GET /api/tro-ly-ai/tai-lieu/:id - Chi tiết tài liệu RAG
const getDocumentDetail = async (req, res) => {
  try {
    const detail = await getRagDocumentDetail(req.params.id, req.user, { limit: req.query?.gioi_han });
    return res.status(200).json({ success: true, data: detail });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Không thể lấy chi tiết tài liệu.',
    });
  }
};

// GET /api/tro-ly-ai/tai-lieu/:id/tep - Xem trực tiếp (PDF/TXT/MD) hoặc tải tệp gốc (Word/PDF) từ MinIO
const downloadOrViewDocumentFile = async (req, res) => {
  try {
    const { doc, fileStream } = await getRagDocumentFile(req.params.id, req.user);
    const fileType = String(doc.loai_tep || '').toLowerCase();
    const isInlineRequested = String(req.query?.xem || '') === '1';
    const disposition = isInlineRequested && RAG_INLINE_SAFE_TYPES.has(fileType) ? 'inline' : 'attachment';
    const contentType = RAG_CONTENT_TYPES[fileType] || doc.mime_type || fileStream.contentType || 'application/octet-stream';
    const rawFileName = String(doc.ten_tep_goc || `${doc.tieu_de || 'tai-lieu'}.${fileType || 'bin'}`);
    const fallbackAsciiName = rawFileName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    const encodedName = encodeURIComponent(rawFileName);

    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Type': contentType,
      'Content-Disposition': `${disposition}; filename="${fallbackAsciiName}"; filename*=UTF-8''${encodedName}`,
    });
    if (fileStream.size) {
      res.set('Content-Length', String(fileStream.size));
    }

    const stream = fileStream.stream;
    stream.on('error', (streamError) => {
      console.error('[AI Controller] Lỗi đọc luồng tệp RAG từ MinIO:', streamError?.message || streamError);
      if (!res.headersSent) {
        return res.status(500).json({ success: false, message: 'Không thể đọc tệp từ hệ thống lưu trữ.' });
      }
      res.destroy(streamError);
    });
    res.on('close', () => {
      if (typeof stream.destroy === 'function' && !stream.destroyed) {
        stream.destroy();
      }
    });

    return stream.pipe(res);
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Không thể tải tệp tài liệu.',
    });
  }
};

// DELETE /api/tro-ly-ai/tai-lieu/:id - Xóa tài liệu khỏi kho tri thức RAG
const removeDocument = async (req, res) => {
  try {
    const deleted = await removeRagDocument({
      id: req.params.id,
      currentUser: req.user,
      ip: req.ip || req.connection?.remoteAddress || '127.0.0.1',
    });
    return res.status(200).json({
      success: true,
      message: `Đã xóa tài liệu "${deleted.tieu_de}" khỏi kho tri thức AI.`,
      data: deleted,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Không thể xóa tài liệu.',
    });
  }
};

module.exports = {
  chat,
  chatStream,
  getModes,
  getProviders,
  getDocuments,
  uploadDocument,
  getDocumentDetail,
  downloadOrViewDocumentFile,
  removeDocument,
};
