// Xử lý lỗi tập trung (Sequelize, Multer, JWT, ServiceError) và phản hồi 404 chuẩn hóa
const { sendError } = require('../utils/phanHoiHttp');
const { FIELD_LABEL_MAP, normalizeHttpError } = require('../utils/loiNghiepVu');
const { trackPendingAuditWrite, getAuditRequestContext } = require('../utils/nguCanhKiemToan');

const getFailedAuditAction = (req) => {
  const path = String(req.originalUrl || req.path || '').split('?')[0];
  if (path.includes('/xac-thuc/dang-nhap')) return 'LOGIN_FAILED';
  if (path.includes('/xac-thuc/dang-xuat')) return 'LOGOUT_FAILED';
  if (path.includes('/xac-thuc/lam-moi-token')) return 'REFRESH_TOKEN_FAILED';
  if (path.includes('/xac-thuc/dat-lai-mat-khau')) return 'RESET_PASSWORD_FAILED';
  if (path.includes('/xac-thuc/quen-mat-khau')) return 'FORGOT_PASSWORD_FAILED';

  const segment = path
    .replace(/^\/api\/?/, '')
    .replace(/[^a-zA-Z0-9/_-]/g, '')
    .split('/')
    .filter(Boolean)
    .slice(-2)
    .join('_')
    .toUpperCase();
  return segment ? `${req.method}_${segment}_FAILED` : `${req.method}_REQUEST_FAILED`;
};

const defaultRecordFailedAuditLog = (req, statusCode, message, errorCode) => {
  if (!req?.originalUrl?.startsWith('/api')) return;

  const { NhatKyKiemToan } = require('../models');
  const context = getAuditRequestContext();
  const promise = NhatKyKiemToan.create({
    nguoi_thuc_hien_id: req.user?.id || null,
    loai_chu_the: req.user?.id ? 'user' : 'system',
    hanh_dong: getFailedAuditAction(req),
    doi_tuong_id: req.originalUrl?.split('?')[0]?.slice(0, 100) || null,
    loai_doi_tuong: 'he_thong',
    ket_qua: 'failed',
    ly_do_that_bai: String(message || 'Yêu cầu thất bại').slice(0, 500),
    dia_chi_ip: context?.ip || req.ip || req.socket?.remoteAddress || null,
    user_agent: context?.userAgent || req.headers?.['user-agent'] || null,
    chi_tiet: {
      method: req.method,
      path: req.originalUrl?.split('?')[0],
      statusCode,
      errorCode: errorCode || null,
    },
  }).catch((auditError) => {
    console.error('[AuditLog Error]:', auditError.message);
  });

  trackPendingAuditWrite(promise);
};

// Tạo bộ middleware xử lý lỗi và 404 có thể tiêm hàm ghi audit giả lập khi kiểm thử
const createErrorMiddleware = ({
  recordAudit = defaultRecordFailedAuditLog,
  getNodeEnv = () => process.env.NODE_ENV,
} = {}) => {
  const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    const isDevelopment = getNodeEnv() === 'development';
    if (isDevelopment) {
      console.error('[Error Handler]', err);
    }

    const { statusCode, message, errorCode, errorPayload } = normalizeHttpError(err, {
      isDevelopment,
      fieldLabelMap: FIELD_LABEL_MAP,
    });

    recordAudit(req, statusCode, message, errorCode);

    return sendError(res, message, errorPayload, statusCode, errorCode);
  };

  const notFoundHandler = (req, res) => {
    if (req.originalUrl?.startsWith('/api')) {
      recordAudit(req, 404, `Đường dẫn ${req.originalUrl} không tồn tại`, 'RESOURCE_NOT_FOUND');
    }
    return sendError(
      res,
      `Đường dẫn ${req.originalUrl} không tồn tại trên máy chủ.`,
      null,
      404,
      'RESOURCE_NOT_FOUND'
    );
  };

  return {
    errorHandler,
    notFoundHandler,
  };
};

const { errorHandler, notFoundHandler } = createErrorMiddleware();

module.exports = {
  errorHandler,
  notFoundHandler,
  createErrorMiddleware,
  FIELD_LABEL_MAP,
};
