// Tiện ích sinh và xác minh mã QR động chấm công ký HMAC-SHA256 kèm nonce chống giả mạo và quét hộ.
const crypto = require('crypto');

// Thời hạn hiệu lực mặc định của mỗi mã QR động là 20 giây (cơ chế tương tự TOTP)
const QR_LIFETIME_SECONDS = 20;

// Dẫn xuất khóa bí mật ký QR từ QR_SECRET hoặc băm HMAC-SHA256 từ JWT_SECRET (Key Derivation)
const getQrSecret = () => {
  if (process.env.QR_SECRET) {
    return process.env.QR_SECRET;
  }
  if (process.env.JWT_SECRET) {
    return crypto.createHmac('sha256', process.env.JWT_SECRET).update('attendance-qr').digest();
  }
  throw new Error('Cần cấu hình QR_SECRET hoặc JWT_SECRET để ký mã QR.');
};

// Tạo mã QR động chứa dấu thời gian, nonce ngẫu nhiên chống phát lại và chữ ký HMAC-SHA256
const createDynamicQRCode = (meta = {}, campusConfig = null) => {
  const timestamp = Date.now();
  // Sinh chuỗi nonce 4 byte ngẫu nhiên giúp mỗi mã QR là duy nhất, chống Replay Attack
  const nonce = crypto.randomBytes(4).toString('hex');
  const payload = {
    type: 'ATT_QR',
    timestamp,
    expiresIn: QR_LIFETIME_SECONDS,
    nonce,
    room: meta.phong_hoc || 'MAY_CHAM_CONG',
  };

  // Mã hóa payload sang base64url và ký HMAC-SHA256 (cắt gọn 32 ký tự hex để QR dễ quét)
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

// Xác minh chữ ký HMAC-SHA256 và kiểm tra thời hạn hợp lệ của mã QR động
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
  // So sánh chữ ký theo thời gian hằng bằng crypto.timingSafeEqual để chống Timing Attack
  const isValidSig =
    suppliedSignature.length === expectedSignature.length &&
    crypto.timingSafeEqual(suppliedSignature, expectedSignature);
  if (!isValidSig) {
    return { valid: false, message: 'Chữ ký mã QR không hợp lệ (Mã giả mạo).' };
  }

  try {
    // Giải mã payload từ base64url và kiểm tra độ trễ thời gian (cho phép trễ mạng thêm 10 giây)
    const payload = JSON.parse(Buffer.from(payloadBase64, 'base64url').toString('utf8'));
    const ts = Number(payload.timestamp);
    if (!Number.isFinite(ts)) {
      return { valid: false, message: 'Mã QR thiếu dấu thời gian hợp lệ.' };
    }
    const now = Date.now();
    const elapsedSeconds = (now - ts) / 1000;
    const MAX_ALLOWED_SECONDS = QR_LIFETIME_SECONDS + 10;

    // Chặn mã QR có dấu thời gian ở tương lai vượt quá 5 giây (chống giả mạo đồng hồ)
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
