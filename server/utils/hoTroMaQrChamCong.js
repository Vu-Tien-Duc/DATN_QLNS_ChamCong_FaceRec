// Tiện ích sinh và xác minh mã QR động (HMAC-SHA256 kèm nonce và thời hạn 20 giây).
const crypto = require('crypto');

const QR_LIFETIME_SECONDS = 20;

// Lấy khóa bí mật dùng để ký và xác minh mã QR động
const getQrSecret = () => {
  if (process.env.QR_SECRET) {
    return process.env.QR_SECRET;
  }
  if (process.env.JWT_SECRET) {
    return crypto.createHmac('sha256', process.env.JWT_SECRET).update('attendance-qr').digest();
  }
  throw new Error('Cần cấu hình QR_SECRET hoặc JWT_SECRET để ký mã QR.');
};

// Tạo mã QR động ký HMAC có thời hạn 20 giây kèm thông tin khuôn viên
const createDynamicQRCode = (meta = {}, campusConfig = null) => {
  const timestamp = Date.now();
  const nonce = crypto.randomBytes(4).toString('hex');
  const payload = {
    type: 'ATT_QR',
    timestamp,
    expiresIn: QR_LIFETIME_SECONDS,
    nonce,
    room: meta.phong_hoc || 'MAY_CHAM_CONG',
  };

  const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', getQrSecret()).update(payloadBase64).digest('hex').substring(0, 32);
  const qrToken = `${payloadBase64}.${signature}`;

  return {
    qrToken,
    qrPayload: payload,
    expiresIn: QR_LIFETIME_SECONDS,
    expiresAt: new Date(timestamp + QR_LIFETIME_SECONDS * 1000).toISOString(),
    campus: campusConfig,
  };
};

// Xác minh chữ ký và thời hạn của mã QR động
const verifyDynamicQRCode = (token) => {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, message: 'Mã QR không đúng định dạng hoặc bị lỗi khi quét.' };
  }

  const [payloadBase64, signature] = token.split('.');
  const fullSignature = crypto.createHmac('sha256', getQrSecret()).update(payloadBase64).digest('hex');
  const expectedSignature = Buffer.from(
    signature.length === fullSignature.length ? fullSignature : fullSignature.substring(0, 32)
  );
  const suppliedSignature = Buffer.from(signature);
  const isValidSig =
    suppliedSignature.length === expectedSignature.length &&
    crypto.timingSafeEqual(suppliedSignature, expectedSignature);
  if (!isValidSig) {
    return { valid: false, message: 'Chữ ký mã QR không hợp lệ (Mã giả mạo).' };
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadBase64, 'base64url').toString('utf8'));
    const ts = Number(payload.timestamp);
    if (!Number.isFinite(ts)) {
      return { valid: false, message: 'Mã QR thiếu dấu thời gian hợp lệ.' };
    }
    const now = Date.now();
    const elapsedSeconds = (now - ts) / 1000;
    const MAX_ALLOWED_SECONDS = QR_LIFETIME_SECONDS + 10;

    if (elapsedSeconds < -5) {
      return { valid: false, message: 'Dấu thời gian mã QR không hợp lệ (ở tương lai).' };
    }

    if (elapsedSeconds > MAX_ALLOWED_SECONDS) {
      return {
        valid: false,
        message: `Mã QR đã hết hạn (${Math.round(elapsedSeconds)}s trước). Vui lòng quét mã QR mới nhất hiển thị trên màn hình!`,
      };
    }

    return { valid: true, data: payload };
  } catch {
    return { valid: false, message: 'Không thể giải mã nội dung mã QR.' };
  }
};

module.exports = {
  QR_LIFETIME_SECONDS,
  createDynamicQRCode,
  verifyDynamicQRCode,
};
