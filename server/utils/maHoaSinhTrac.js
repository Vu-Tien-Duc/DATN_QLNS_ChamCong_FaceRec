// Mã hóa và giải mã vector sinh trắc học khuôn mặt theo chuẩn AES-256-GCM có xác thực toàn vẹn
const crypto = require('crypto');

// Thuật toán AES-256-GCM (AEAD) kèm vector khởi tạo IV 12 byte theo chuẩn NIST
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const ENVELOPE_VERSION = 'v1';

const DEV_FALLBACK_SECRET = 'datn-qlns-biometric-aes256-gcm-dev-key';

// Băm SHA-256 chuỗi bí mật để chuẩn hóa thành khóa nhị phân đúng 32 byte (256 bit) cho AES-256
const hashKey = (secret) => crypto.createHash('sha256').update(String(secret)).digest();

// Suy xuất khóa AES-256 từ BIOMETRIC_ENCRYPTION_KEY và chặn khởi chạy trên production nếu thiếu khóa
const deriveAes256Key = () => {
  const envKey = String(process.env.BIOMETRIC_ENCRYPTION_KEY || '').trim();
  if (envKey) {
    return hashKey(envKey);
  }

  if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
    throw new Error('[BiometricCipher] Thiếu biến môi trường BIOMETRIC_ENCRYPTION_KEY trong môi trường production.');
  }

  const rawSecret = process.env.JWT_SECRET || DEV_FALLBACK_SECRET;
  return hashKey(rawSecret);
};

// Tạo danh sách khóa ứng viên hỗ trợ Key Rotation (ưu tiên khóa chính rồi tới khóa cũ trong BIOMETRIC_ENCRYPTION_KEY_PREVIOUS)
const getDecryptionCandidateKeys = () => {
  const primary = deriveAes256Key();
  const seen = new Set([primary.toString('hex')]);
  const keys = [{ key: primary, isPrimary: true }];

  const addCandidate = (secret) => {
    const trimmed = String(secret || '').trim();
    if (!trimmed) return;
    const key = hashKey(trimmed);
    const hex = key.toString('hex');
    if (!seen.has(hex)) {
      seen.add(hex);
      keys.push({ key, isPrimary: false });
    }
  };

  if (process.env.BIOMETRIC_ENCRYPTION_KEY_PREVIOUS) {
    String(process.env.BIOMETRIC_ENCRYPTION_KEY_PREVIOUS)
      .split(',')
      .forEach((item) => addCandidate(item));
  }
  if (process.env.JWT_SECRET) {
    addCandidate(process.env.JWT_SECRET);
  }
  if (String(process.env.NODE_ENV || '').toLowerCase() !== 'production') {
    addCandidate(DEV_FALLBACK_SECRET);
  }
  return keys;
};

// Kiểm tra đối tượng đã đúng cấu trúc phong bì mã hóa AES-256-GCM (gồm _enc, alg, iv, tag, data) hay chưa
const isEncryptedEnvelope = (value) =>
  Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      value._enc === ENVELOPE_VERSION &&
      value.alg === ALGORITHM &&
      typeof value.iv === 'string' &&
      typeof value.tag === 'string' &&
      typeof value.data === 'string'
  );

// Mã hóa chuỗi hoặc JSON sang phong bì AES-256-GCM kèm IV ngẫu nhiên và AuthTag chống giả mạo
const encryptBiometricJson = (value) => {
  if (value === null || value === undefined) return null;
  if (isEncryptedEnvelope(value)) return JSON.stringify(value);

  const plaintext = typeof value === 'string' ? value : JSON.stringify(value);
  const key = deriveAes256Key();
  // Sinh IV 12 byte ngẫu nhiên mỗi lần mã hóa để cùng một dữ liệu luôn tạo bản mã khác nhau
  const iv = crypto.randomBytes(IV_LENGTH);
  // Khởi tạo bộ mã hóa đối xứng AES-256-GCM từ khóa 256-bit và IV
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  // Lấy thẻ xác thực AuthTag 16 byte để phát hiện mọi chỉnh sửa trái phép trên bản mã
  const authTag = cipher.getAuthTag();

  return JSON.stringify({
    _enc: ENVELOPE_VERSION,
    alg: ALGORITHM,
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    data: encrypted.toString('base64'),
  });
};

// Giải mã phong bì AES-256-GCM kèm cờ needsReencryption để nhận biết bản ghi cần mã hóa lại bằng khóa mới
const decryptBiometricJsonWithMeta = (raw, fallback = null) => {
  if (raw === null || raw === undefined || raw === '') {
    return { value: fallback, ok: true, decryptedWithPrimary: true, needsReencryption: false };
  }

  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { value: fallback, ok: false, decryptedWithPrimary: false, needsReencryption: false };
    }
  }

  // Cho phép đọc ngược bản ghi JSON thuần chưa mã hóa và đánh dấu cần mã hóa lại
  if (!isEncryptedEnvelope(parsed)) {
    return { value: parsed, ok: true, decryptedWithPrimary: false, needsReencryption: true };
  }

  const iv = Buffer.from(parsed.iv, 'base64');
  const tag = Buffer.from(parsed.tag, 'base64');
  const ciphertext = Buffer.from(parsed.data, 'base64');

  let lastErr = null;
  for (const { key, isPrimary } of getDecryptionCandidateKeys()) {
    try {
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      // Gắn AuthTag để AES-GCM xác thực toàn vẹn dữ liệu trước khi trả kết quả giải mã
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      return {
        value: JSON.parse(decrypted),
        ok: true,
        decryptedWithPrimary: isPrimary,
        needsReencryption: !isPrimary,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  console.error('[BiometricCipher] Giải mã vector sinh trắc học thất bại:', lastErr?.message || 'Unknown error');
  return { value: fallback, ok: false, decryptedWithPrimary: false, needsReencryption: false };
};

// Giải mã phong bì AES-256-GCM và trả trực tiếp giá trị dữ liệu gốc
const decryptBiometricJson = (raw, fallback = null) => decryptBiometricJsonWithMeta(raw, fallback).value;

module.exports = {
  ALGORITHM,
  ENVELOPE_VERSION,
  isEncryptedEnvelope,
  encryptBiometricJson,
  decryptBiometricJson,
  decryptBiometricJsonWithMeta,
};
