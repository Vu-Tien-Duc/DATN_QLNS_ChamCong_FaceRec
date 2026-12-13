import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  encryptBiometricJson,
  decryptBiometricJson,
  decryptBiometricJsonWithMeta,
  isEncryptedEnvelope,
} = require('../utils/maHoaSinhTrac');
const {
  QR_LIFETIME_SECONDS,
  createDynamicQRCode,
  verifyDynamicQRCode,
} = require('../utils/hoTroMaQrChamCong');

describe('Mã hóa sinh trắc học AES-256-GCM (maHoaSinhTrac.js)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.BIOMETRIC_ENCRYPTION_KEY = 'primary-biometric-test-secret-key-32chars-minimum';
    delete process.env.BIOMETRIC_ENCRYPTION_KEY_PREVIOUS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('mã hóa và giải mã chính xác vector khuôn mặt 512-D', () => {
    const vector = Array.from({ length: 512 }, (_, idx) => Number(((idx % 17) / 100).toFixed(4)));
    const encrypted = encryptBiometricJson(vector);

    expect(typeof encrypted).toBe('string');
    const envelope = JSON.parse(encrypted);
    expect(isEncryptedEnvelope(envelope)).toBe(true);

    const decoded = decryptBiometricJsonWithMeta(encrypted);
    expect(decoded.ok).toBe(true);
    expect(decoded.decryptedWithPrimary).toBe(true);
    expect(decoded.needsReencryption).toBe(false);
    expect(decoded.value).toEqual(vector);
  });

  it('phát hiện dữ liệu bị sửa đổi (tampered authTag/ciphertext) và từ chối giải mã', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const encrypted = encryptBiometricJson([0.1, 0.2, 0.3]);
    const envelope = JSON.parse(encrypted);
    envelope.data = Buffer.from('tampered-ciphertext').toString('base64');

    const decoded = decryptBiometricJsonWithMeta(JSON.stringify(envelope), null);
    expect(decoded.ok).toBe(false);
    expect(decoded.value).toBeNull();
  });

  it('hỗ trợ xoay vòng khóa qua BIOMETRIC_ENCRYPTION_KEY_PREVIOUS và đánh dấu needsReencryption', () => {
    process.env.BIOMETRIC_ENCRYPTION_KEY = 'old-key-before-rotation-32-characters-long';
    const legacyCipher = encryptBiometricJson({ angle: 'front', vec: [1, 2, 3] });

    process.env.BIOMETRIC_ENCRYPTION_KEY = 'new-key-after-rotation-32-characters-long';
    process.env.BIOMETRIC_ENCRYPTION_KEY_PREVIOUS = 'old-key-before-rotation-32-characters-long';

    const result = decryptBiometricJsonWithMeta(legacyCipher);
    expect(result.ok).toBe(true);
    expect(result.decryptedWithPrimary).toBe(false);
    expect(result.needsReencryption).toBe(true);
    expect(result.value).toEqual({ angle: 'front', vec: [1, 2, 3] });
  });

  it('tương thích ngược với JSON thuần cũ và yêu cầu mã hóa lại', () => {
    const plainLegacy = JSON.stringify([0.5, -0.5]);
    const result = decryptBiometricJsonWithMeta(plainLegacy);
    expect(result.ok).toBe(true);
    expect(result.needsReencryption).toBe(true);
    expect(decryptBiometricJson(plainLegacy)).toEqual([0.5, -0.5]);
  });
});

describe('Mã QR chấm công động HMAC-SHA256 (hoTroMaQrChamCong.js)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.QR_SECRET = 'test-qr-hmac-secret-key-at-least-32-characters';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.useRealTimers();
  });

  it('sinh và xác minh hợp lệ mã QR động kèm thông tin phòng học', () => {
    const qr = createDynamicQRCode({ phong_hoc: 'P.302-A1' });
    expect(qr.expiresIn).toBe(QR_LIFETIME_SECONDS);
    expect(qr.qrToken).toContain('.');

    const verified = verifyDynamicQRCode(qr.qrToken);
    expect(verified.valid).toBe(true);
    expect(verified.data.room).toBe('P.302-A1');
    expect(verified.data.type).toBe('ATT_QR');
  });

  it('từ chối mã QR bị giả mạo chữ ký hoặc sai định dạng', () => {
    const qr = createDynamicQRCode({ phong_hoc: 'P.101' });
    const [payload] = qr.qrToken.split('.');
    const forged = `${payload}.${'0'.repeat(32)}`;

    expect(verifyDynamicQRCode(forged).valid).toBe(false);
    expect(verifyDynamicQRCode('invalid-token-without-dot').valid).toBe(false);
    expect(verifyDynamicQRCode(null).valid).toBe(false);
  });

  it('từ chối mã QR đã hết hạn quá ngưỡng cho phép', () => {
    vi.useFakeTimers();
    const baseTime = new Date('2026-12-13T08:00:00Z');
    vi.setSystemTime(baseTime);

    const qr = createDynamicQRCode({ phong_hoc: 'MAY_CHAM_CONG' });
    expect(verifyDynamicQRCode(qr.qrToken).valid).toBe(true);

    // Quá 20s + 10s grace window
    vi.setSystemTime(new Date(baseTime.getTime() + 35_000));
    const expired = verifyDynamicQRCode(qr.qrToken);
    expect(expired.valid).toBe(false);
    expect(expired.message).toMatch(/hết hạn/i);
  });
});
