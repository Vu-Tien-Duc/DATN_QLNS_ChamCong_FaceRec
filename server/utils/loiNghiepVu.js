// Lớp lỗi nghiệp vụ và chuẩn hóa ánh xạ lỗi HTTP dùng chung.
class ServiceError extends Error {
  constructor(message, statusCode = 400, errorCode = null, data = null) {
    super(message);
    this.name = 'ServiceError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.data = data;
  }
}

// Quy đổi tên cột CSDL sang nhãn tiếng Việt khi trả thông báo lỗi trùng lặp dữ liệu
const FIELD_LABEL_MAP = {
  // Người dùng & Hồ sơ cán bộ
  email: 'Địa chỉ Email',
  ma_can_bo: 'Mã cán bộ / giảng viên',
  so_dien_thoai: 'Số điện thoại',
  so_cccd: 'Số CCCD/CMND',
  ma_so_thue: 'Mã số thuế',
  nguoi_dung_id: 'Cán bộ / Người dùng',

  // Chấm công & Ca làm việc
  ca_id: 'Ca làm việc',
  ma_ca: 'Mã ca làm việc',
  ten_ca: 'Tên ca làm việc',
  ngay_cong: 'Ngày công',
  lich_trinh_id: 'Lịch trình giảng dạy',

  // Môn học & Khoa / Phòng ban
  mon_hoc_id: 'Môn học',
  ma_mon: 'Mã môn học',
  ten_mon: 'Tên môn học',
  phong_ban_id: 'Khoa / Phòng ban',
  ma_phong_ban: 'Mã khoa / phòng ban',
  ten_phong_ban: 'Tên khoa / phòng ban',

  // Ngày nghỉ lễ, RBAC & Tham số
  ngay: 'Ngày',
  ngay_bat_dau: 'Ngày bắt đầu',
  ngay_ket_thuc: 'Ngày kết thúc',
  khoa_cau_hinh: 'Mã tham số cấu hình',
  ma_vai_tro: 'Mã vai trò',
  thang: 'Tháng',
  nam: 'Năm',
};

const buildNormalizedResult = (err, statusCode, message, errorCode, isDevelopment, isKnownServiceError) => {
  const safeMessage =
    !isKnownServiceError && statusCode >= 500 && !isDevelopment
      ? 'Lỗi máy chủ nội bộ.'
      : message;

  const errorPayload =
    err?.data !== undefined && err?.data !== null
      ? err.data
      : !isKnownServiceError && isDevelopment
        ? err?.stack || null
        : null;

  return {
    statusCode,
    message: safeMessage,
    errorCode: errorCode || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST'),
    errorPayload,
  };
};

// Chuẩn hóa mọi loại lỗi (ServiceError, Sequelize, Multer, JWT, JSON) về { statusCode, message, errorCode, errorPayload }
const normalizeHttpError = (
  err,
  {
    isDevelopment = process.env.NODE_ENV === 'development',
    fieldLabelMap = FIELD_LABEL_MAP,
  } = {}
) => {
  const safeErr = err && typeof err === 'object' ? err : new Error(String(err || 'Lỗi máy chủ nội bộ'));
  const isKnownServiceError = safeErr.name === 'ServiceError' || Boolean(safeErr.statusCode);

  if (safeErr.type === 'entity.parse.failed' || (safeErr instanceof SyntaxError && safeErr.status === 400)) {
    return buildNormalizedResult(
      safeErr,
      400,
      'Dữ liệu JSON gửi lên không hợp lệ.',
      'INVALID_JSON_BODY',
      isDevelopment,
      true
    );
  }

  if (safeErr.name === 'MulterError') {
    const statusCode = safeErr.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      safeErr.code === 'LIMIT_FILE_SIZE'
        ? 'Tệp tải lên vượt quá dung lượng cho phép.'
        : 'Yêu cầu tải tệp lên không hợp lệ hoặc vượt giới hạn.';
    return buildNormalizedResult(
      safeErr,
      statusCode,
      message,
      safeErr.code || 'INVALID_FILE_UPLOAD',
      isDevelopment,
      isKnownServiceError
    );
  }

  if (safeErr.name === 'SequelizeUniqueConstraintError') {
    const field = safeErr.errors && safeErr.errors[0] ? safeErr.errors[0].path : 'dữ liệu';
    const label = fieldLabelMap[field] || field;
    return buildNormalizedResult(
      safeErr,
      409,
      `Giá trị '${label}' đã tồn tại trên hệ thống. Vui lòng kiểm tra lại.`,
      'DUPLICATE_KEY_ERROR',
      isDevelopment,
      isKnownServiceError
    );
  }

  if (safeErr.name === 'SequelizeValidationError') {
    const errors = safeErr.errors ? safeErr.errors.map((e) => e.message) : [];
    return buildNormalizedResult(
      safeErr,
      400,
      `Dữ liệu không hợp lệ: ${errors.join(', ')}`,
      'VALIDATION_ERROR',
      isDevelopment,
      isKnownServiceError
    );
  }

  if (safeErr.name === 'SequelizeForeignKeyConstraintError') {
    return buildNormalizedResult(
      safeErr,
      400,
      'Dữ liệu tham chiếu hoặc liên kết không hợp lệ hoặc đang được sử dụng ở bảng khác.',
      'FOREIGN_KEY_CONSTRAINT_ERROR',
      isDevelopment,
      isKnownServiceError
    );
  }

  if (safeErr.name === 'JsonWebTokenError') {
    return buildNormalizedResult(
      safeErr,
      401,
      'Token không hợp lệ hoặc đã bị chỉnh sửa.',
      'AUTH_TOKEN_INVALID',
      isDevelopment,
      isKnownServiceError
    );
  }

  if (safeErr.name === 'TokenExpiredError') {
    return buildNormalizedResult(
      safeErr,
      401,
      'Token đã hết hạn. Vui lòng đăng nhập lại hoặc làm mới token.',
      'AUTH_TOKEN_EXPIRED',
      isDevelopment,
      isKnownServiceError
    );
  }

  const statusCode = safeErr.statusCode || 500;
  const message = safeErr.message || 'Lỗi máy chủ nội bộ';
  const errorCode = safeErr.errorCode || null;
  return buildNormalizedResult(safeErr, statusCode, message, errorCode, isDevelopment, isKnownServiceError);
};

module.exports = ServiceError;
module.exports.ServiceError = ServiceError;
module.exports.FIELD_LABEL_MAP = FIELD_LABEL_MAP;
module.exports.normalizeHttpError = normalizeHttpError;
