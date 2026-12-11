// Mã hóa và giải mã dữ liệu vector sinh trắc học khuôn mặt bằng AES-256-GCM (hỗ trợ đọc dữ liệu JSON cũ).
const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const ENVELOPE_VERSION = 'v1';

const DEV_FALLBACK_SECRET = 'datn-qlns-biometric-aes256-gcm-dev-key';

const hashKey = (secret) => crypto.createHash('sha256').update(String(secret)).digest();

// Tạo khóa AES-256 từ biến môi trường BIOMETRIC_ENCRYPTION_KEY (fail-fast trên production nếu thiếu)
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

// Danh sách khóa giải mã ưu tiên: khóa chính trước, sau đó khóa xoay vòng (BIOMETRIC_ENCRYPTION_KEY_PREVIOUS) và khóa cũ (JWT_SECRET / dev)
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

// Kiểm tra dữ liệu đã ở định dạng phong bì mã hóa hay chưa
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

// Mã hóa chuỗi hoặc JSON sang phong bì AES-256-GCM
const encryptBiometricJson = (value) => {
  if (value === null || value === undefined) return null;
  if (isEncryptedEnvelope(value)) return JSON.stringify(value);

  const plaintext = typeof value === 'string' ? value : JSON.stringify(value);
  const key = deriveAes256Key();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return JSON.stringify({
    _enc: ENVELOPE_VERSION,
    alg: ALGORITHM,
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    data: encrypted.toString('base64'),
  });
};

// Giải mã phong bì AES-256-GCM kèm metadata để phát hiện bản ghi cần mã hóa lại bằng khóa hiện tại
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

  // Tương thích ngược với bản ghi JSON thuần chưa mã hóa cũ (cần mã hóa lại sang khóa hiện tại)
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

// Giải mã phong bì AES-256-GCM về dữ liệu gốc (hỗ trợ đọc JSON cũ chưa mã hóa)
const decryptBiometricJson = (raw, fallback = null) => decryptBiometricJsonWithMeta(raw, fallback).value;

module.exports = {
  ALGORITHM,
  ENVELOPE_VERSION,
  isEncryptedEnvelope,
  encryptBiometricJson,
  decryptBiometricJson,
  decryptBiometricJsonWithMeta,
};
