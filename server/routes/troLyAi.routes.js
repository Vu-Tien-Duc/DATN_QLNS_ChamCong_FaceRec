// Định tuyến API Trợ lý AI: trò chuyện đa phương thức (ảnh OCR, PDF/Word) và kho tài liệu RAG (/api/tro-ly-ai)

const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const {
  chat,
  chatStream,
  getModes,
  getProviders,
  getDocuments,
  uploadDocument,
  getDocumentDetail,
  downloadOrViewDocumentFile,
  removeDocument,
} = require('../controllers/troLyAi.controller');
const { verifyToken, authorizeRoles } = require('../middlewares/xacThuc.middleware');
const { aiChatRateLimit } = require('../middlewares/gioiHanTruyCap.middleware');
const { ROLES } = require('../utils/vaiTro.utils');

const MAX_AI_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const RAG_DOCUMENT_MIME_MAP = {
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt'],
  'text/markdown': ['.md'],
};

const CHAT_ATTACHMENT_MIME_MAP = {
  ...RAG_DOCUMENT_MIME_MAP,
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};

// Tạo middleware Multer kiểm tra định dạng tệp cho trợ lý AI
const createAiUploader = (allowedMap, errorMessage) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_AI_FILE_SIZE,
      files: 1,
    },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const allowedExts = allowedMap[String(file.mimetype || '').toLowerCase()];
      // Hỗ trợ một số trình duyệt gửi .md dưới dạng application/octet-stream hoặc text/plain
      const isMarkdownOctet = ext === '.md' && 'text/markdown' in allowedMap;
      if ((allowedExts && allowedExts.includes(ext)) || isMarkdownOctet) {
        return cb(null, true);
      }
      const err = new Error(errorMessage);
      err.statusCode = 400;
      return cb(err);
    },
  });

const chatUpload = createAiUploader(
  CHAT_ATTACHMENT_MIME_MAP,
  'Tệp đính kèm không hợp lệ. Chỉ chấp nhận Ảnh (PNG, JPG, WEBP) hoặc Tài liệu (PDF, DOCX, DOC, TXT, MD).'
);

const ragUpload = createAiUploader(
  RAG_DOCUMENT_MIME_MAP,
  'Tài liệu RAG không hợp lệ. Chỉ chấp nhận tệp PDF, DOCX, DOC, TXT hoặc MD.'
);

// Chuẩn hóa thông báo lỗi khi tải tệp lên vượt giới hạn hoặc sai định dạng
const formatMulterError = (err, res) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      message: 'Dung lượng tệp vượt quá giới hạn cho phép (tối đa 10MB).',
    });
  }
  return res.status(err?.statusCode || 400).json({
    success: false,
    message: err?.message || 'Không thể tải tệp lên.',
  });
};

// Middleware cho phép đính kèm tùy chọn tệp khi gửi tin nhắn AI
const handleOptionalChatUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  return chatUpload.single('file')(req, res, (err) => {
    if (err) return formatMulterError(err, res);
    return next();
  });
};

// Middleware bắt buộc tải 1 tệp tài liệu khi nạp vào kho tri thức RAG
const handleRagDocumentUpload = (req, res, next) => {
  return ragUpload.single('file')(req, res, (err) => {
    if (err) return formatMulterError(err, res);
    return next();
  });
};

// Danh mục chế độ và nhà cung cấp AI
router.get('/che-do', verifyToken, getModes);
router.get('/nha-cung-cap', verifyToken, getProviders);

// Endpoint trò chuyện AI (JSON hoặc multipart/form-data đính kèm ảnh/PDF/Word)
router.post('/tro-chuyen', verifyToken, aiChatRateLimit, handleOptionalChatUpload, chat);
router.post('/tro-chuyen-stream', verifyToken, aiChatRateLimit, handleOptionalChatUpload, chatStream);

// Các endpoint quản lý Kho tài liệu RAG (chỉ Admin, BGH, TCCB, Đào tạo được nạp/xóa; mọi tài khoản được xem/đọc tài liệu toàn trường)
router.get('/tai-lieu', verifyToken, getDocuments);
router.post(
  '/tai-lieu',
  verifyToken,
  authorizeRoles(ROLES.ADMIN, ROLES.BGH, ROLES.TCCB, ROLES.DAO_TAO),
  aiChatRateLimit,
  handleRagDocumentUpload,
  uploadDocument
);
router.get('/tai-lieu/:id', verifyToken, getDocumentDetail);
router.get('/tai-lieu/:id/tep', verifyToken, downloadOrViewDocumentFile);
router.delete(
  '/tai-lieu/:id',
  verifyToken,
  authorizeRoles(ROLES.ADMIN, ROLES.BGH, ROLES.TCCB, ROLES.DAO_TAO),
  removeDocument
);

module.exports = router;
