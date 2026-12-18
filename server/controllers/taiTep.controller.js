// Tải lên tệp đính kèm và phân quyền stream tải tệp qua một điểm kiểm tra chính sách duy nhất (không nuốt lỗi 503 hạ tầng).
const path = require('path');
const { sendSuccess, sendError, getBaseUrl } = require('../utils/phanHoiHttp');
const { verifyToken } = require('../middlewares/xacThuc.middleware');
const { validateFileMagicBytes } = require('../middlewares/taiTep.middleware');
const taiTepService = require('../services/heThong/taiTep.service');

// Tải lên một tệp đính kèm lên Object Storage
const uploadSingleFile = async (req, res, next) => {
  try {
    const file = req.file || (req.files && req.files.length > 0 ? req.files[0] : null);
    if (!file) {
      return sendError(res, 'Vui lòng chọn file cần tải lên.', null, 400);
    }
    if (!file.buffer || file.buffer.length === 0) {
      return sendError(res, 'Nội dung tệp rỗng hoặc không đọc được.', null, 400);
    }
    // Xác thực chữ ký nhị phân (Magic Bytes) để chặn tệp giả mạo phần mở rộng
    if (!validateFileMagicBytes(file.buffer, file.mimetype)) {
      return sendError(
        res,
        'Nội dung nhị phân của tệp không khớp với định dạng được khai báo (Magic Bytes không hợp lệ).',
        null,
        400,
        'INVALID_FILE_MAGIC_BYTES'
      );
    }

    const saved = await taiTepService.saveUploadedAttachment(file, req.user?.id || 'anonymous');
    const baseUrl = getBaseUrl(req);
    const fullUrl = `${baseUrl}${saved.fileUrl}`;

    return sendSuccess(
      res,
      'Tải lên file thành công.',
      {
        ten_goc: file.originalname,
        ten_tep: saved.filename,
        loai_tep: file.mimetype,
        kich_thuoc: saved.size,
        duong_dan_tep: saved.fileUrl,
        duong_dan_day_du: fullUrl,
        url: fullUrl,
        luu_tru: saved.storage,
      },
      201
    );
  } catch (error) {
    return next(error);
  }
};

// Đọc và truyền luồng dữ liệu tệp từ Storage về HTTP response (giữ nguyên status 404/503 từ adapter)
const streamStoredFile = async (res, objectKey, isPublic) => {
  try {
    const fileStream = await taiTepService.readStoredFileStream(objectKey);
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': fileStream.contentType || 'application/octet-stream',
      'Cache-Control': isPublic ? 'public, max-age=86400' : 'private, no-store',
    });

    const stream = fileStream.stream;
    stream.on('error', (streamError) => {
      console.error('[Stream MinIO Error]:', streamError?.message || streamError);
      if (!res.headersSent) {
        return sendError(res, 'Lỗi đọc luồng tệp từ hệ thống lưu trữ.', null, 500, 'STORAGE_STREAM_ERROR');
      }
      res.destroy(streamError);
    });
    res.on('close', () => {
      if (typeof stream.destroy === 'function' && !stream.destroyed) {
        stream.destroy();
      }
    });

    return stream.pipe(res);
  } catch (err) {
    const status = err?.statusCode || 503;
    return sendError(
      res,
      err?.message || 'Hệ thống lưu trữ Object Storage tạm thời không khả dụng.',
      null,
      status,
      err?.errorCode || 'STORAGE_UNAVAILABLE'
    );
  }
};

// Kiểm tra quyền truy cập qua 1 cổng chính sách duy nhất và tải tệp xuống
const downloadFile = async (req, res, next) => {
  try {
    const rawFilename = req.params.filename;
    if (
      typeof rawFilename !== 'string' ||
      !/^[A-Za-z0-9_-]+\.(?:jpe?g|png|webp|pdf|docx?)$/i.test(rawFilename)
    ) {
      return sendError(res, 'Tên file không hợp lệ.', null, 400);
    }

    // Chuẩn hóa tên tệp bằng path.basename để chống lỗ hổng Path Traversal
    const safeFilename = path.basename(rawFilename);
    const policy = await taiTepService.resolveDownloadPolicy(safeFilename);

    // Tệp công khai được stream trực tiếp; tệp nội bộ/nhạy cảm bắt buộc xác thực JWT và kiểm tra quyền
    if (policy.access === 'public') {
      return streamStoredFile(res, policy.objectKey, true);
    }

    return verifyToken(req, res, (authError) => {
      if (authError) return next(authError);
      taiTepService
        .authorizeDownloadPolicy(req.user, policy)
        .then((decision) => {
          if (!decision.allowed) {
            return sendError(res, decision.message, null, decision.status || 403);
          }
          return streamStoredFile(res, policy.objectKey, false);
        })
        .catch(next);
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  uploadSingleFile,
  downloadFile,
};
