// Tiện ích JWT, khóa đăng nhập thất bại, cooldown OTP, grace cache và định dạng hồ sơ người dùng.
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { deleteGraceToken, redisSet, redisGet } = require('../../config/redis');
const { normalizeRole, getActiveUserRoles } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');

// Băm token bằng SHA-256 trước khi lưu hoặc tra cứu
const hashToken = (tokenStr) => crypto.createHash('sha256').update(String(tokenStr).trim()).digest('hex');

const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const UNIFIED_OTP_ERROR_MESSAGE = 'Email hoặc mã OTP không hợp lệ hoặc đã hết hạn.';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000;
const OTP_COOLDOWN_SECONDS = 60;

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
    return 'secret-jwt-fallback-key';
  }
  throw new ServiceError('Lỗi cấu hình bảo mật JWT_SECRET.', 500);
};

const getRefreshTokenSecret = () => {
  if (process.env.REFRESH_TOKEN_SECRET) return process.env.REFRESH_TOKEN_SECRET;
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
    return 'secret-refresh-fallback-key';
  }
  throw new ServiceError('Lỗi cấu hình bảo mật REFRESH_TOKEN_SECRET.', 500);
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Kiểm tra chữ ký nhị phân (Magic Bytes) để xác thực đúng định dạng ảnh JPG, PNG hoặc WebP
const detectImageSignature = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mimeType: 'image/png' };
  }
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', mimeType: 'image/webp' };
  }
  return null;
};

const LOGIN_FAIL_PREFIX = 'LOGIN_FAIL_USER:';
const OTP_COOLDOWN_PREFIX = 'OTP_REQ_COOLDOWN:';
const loginFailureMap = new Map();
const otpCooldownMap = new Map();

const getMaxLoginFailures = () => {
  const envLimit = Number(process.env.MAX_LOGIN_FAILURES);
  if (Number.isFinite(envLimit) && envLimit > 0) return envLimit;
  return 5;
};

// Kiểm tra tài khoản có đang bị tạm khóa do đăng nhập sai quá 5 lần trong 15 phút (RAM + Redis)
const checkUserLoginLockout = async (userId) => {
  const uid = String(userId);
  const now = Date.now();
  const localEntry = loginFailureMap.get(uid);
  if (localEntry && localEntry.expiresAt > now && localEntry.count >= getMaxLoginFailures()) {
    return true;
  }
  const remoteRaw = await redisGet(`${LOGIN_FAIL_PREFIX}${uid}`).catch(() => null);
  if (remoteRaw && Number(remoteRaw) >= getMaxLoginFailures()) {
    return true;
  }
  return false;
};

const recordUserLoginFailure = async (userId) => {
  const uid = String(userId);
  const now = Date.now();
  const existing = loginFailureMap.get(uid);
  const nextCount = existing && existing.expiresAt > now ? existing.count + 1 : 1;
  const expiresAt = existing && existing.expiresAt > now ? existing.expiresAt : now + LOGIN_FAIL_WINDOW_MS;
  loginFailureMap.set(uid, { count: nextCount, expiresAt });
  const ttlSec = Math.max(1, Math.ceil((expiresAt - now) / 1000));
  await redisSet(`${LOGIN_FAIL_PREFIX}${uid}`, String(nextCount), ttlSec).catch(() => {});
};

const clearUserLoginFailures = async (userId) => {
  const uid = String(userId);
  loginFailureMap.delete(uid);
  await redisSet(`${LOGIN_FAIL_PREFIX}${uid}`, '0', 1).catch(() => {});
};

// Áp dụng thời gian chờ 60 giây giữa các lần yêu cầu gửi mã OTP (chống spam email)
const checkAndMarkOtpCooldown = async (emailHash) => {
  const now = Date.now();
  const localUntil = otpCooldownMap.get(emailHash);
  if (localUntil && localUntil > now) {
    return Math.max(1, Math.ceil((localUntil - now) / 1000));
  }
  const remoteUntil = await redisGet(`${OTP_COOLDOWN_PREFIX}${emailHash}`).catch(() => null);
  if (remoteUntil && Number(remoteUntil) > now) {
    return Math.max(1, Math.ceil((Number(remoteUntil) - now) / 1000));
  }
  const nextUntil = now + OTP_COOLDOWN_SECONDS * 1000;
  otpCooldownMap.set(emailHash, nextUntil);
  await redisSet(`${OTP_COOLDOWN_PREFIX}${emailHash}`, String(nextUntil), OTP_COOLDOWN_SECONDS).catch(() => {});
  return 0;
};

const GRACE_REVOKED_USER_PREFIX = 'TOKEN_GRACE_REVOKED:';
const revokedGraceUserMap = new Map();
const rotationGraceCache = new Map();

// Vô hiệu hóa các token đang nằm trong grace period của người dùng khi đăng xuất hoặc bị thu hồi
const revokeUserGraceTokens = async (userId, specificRefreshToken = null) => {
  const now = Date.now();
  if (specificRefreshToken) {
    const tokenHash = hashToken(specificRefreshToken);
    rotationGraceCache.delete(tokenHash);
    rotationGraceCache.delete(specificRefreshToken);
    await deleteGraceToken(tokenHash).catch(() => {});
  }
  if (userId) {
    const uid = String(userId);
    revokedGraceUserMap.set(uid, now);
    await redisSet(`${GRACE_REVOKED_USER_PREFIX}${uid}`, String(now), 30).catch(() => {});
    for (const [key, value] of rotationGraceCache.entries()) {
      if (value && String(value.userId) === uid) {
        rotationGraceCache.delete(key);
        deleteGraceToken(key).catch(() => {});
      }
    }
  }
};

// Kiểm tra bản ghi grace period của token đã bị thu hồi hay chưa
const isGraceItemRevoked = async (graceItem) => {
  if (!graceItem || !graceItem.userId) return false;
  const uid = String(graceItem.userId);
  const createdAt = Number(graceItem.createdAt || 0);
  const localRevokedAt = revokedGraceUserMap.get(uid);
  if (localRevokedAt && localRevokedAt >= createdAt) return true;
  const remoteRevokedAt = await redisGet(`${GRACE_REVOKED_USER_PREFIX}${uid}`).catch(() => null);
  if (remoteRevokedAt && Number(remoteRevokedAt) >= createdAt) return true;
  return false;
};

if (process.env.NODE_ENV !== 'test') {
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of rotationGraceCache.entries()) {
      if (value.expiresAt <= now) rotationGraceCache.delete(key);
    }
    for (const [uid, revokedAt] of revokedGraceUserMap.entries()) {
      if (now - revokedAt > 30000) revokedGraceUserMap.delete(uid);
    }
    for (const [uid, entry] of loginFailureMap.entries()) {
      if (entry.expiresAt <= now) loginFailureMap.delete(uid);
    }
    for (const [emailHash, until] of otpCooldownMap.entries()) {
      if (until <= now) otpCooldownMap.delete(emailHash);
    }
  }, 30000);
  if (cleanupTimer.unref) cleanupTimer.unref();
}

// Ký và cấp Access Token chứa vai trò và phiên bản token hiện tại
const generateAccessToken = (user) => {
  const roleVal = normalizeRole(user.vai_tro_chinh);
  const activeRoles = Array.from(getActiveUserRoles(user));
  const deptId = user.don_vi_chinh_id ? String(user.don_vi_chinh_id) : null;
  const userIdStr = String(user.id);

  const payload = {
    jti: crypto.randomUUID(),
    id: userIdStr,
    email: user.email,
    ho_ten: user.ho_ten || '',
    vai_tro_chinh: roleVal,
    danh_sach_vai_tro: activeRoles.length > 0 ? activeRoles : (roleVal ? [roleVal] : []),
    don_vi_chinh_id: deptId,
    phien_ban_token: user.phien_ban_token || 1,
  };

  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
};

// Ký và cấp Refresh Token thuộc cùng họ token (tokenFamily)
const generateRefreshToken = (user, existingFamily = null) => {
  const tokenFamily = existingFamily || crypto.randomBytes(16).toString('hex');
  const expiresDays = parseInt(process.env.REFRESH_TOKEN_EXPIRES_DAYS || '7', 10);

  const tokenString = jwt.sign(
    {
      jti: crypto.randomUUID(),
      id: String(user.id),
      tokenFamily,
      type: 'refresh',
    },
    getRefreshTokenSecret(),
    { expiresIn: `${expiresDays}d` }
  );

  return { tokenString, tokenFamily };
};

// Chuẩn hóa thông tin người dùng trả về client (ẩn mật khẩu băm, gộp hồ sơ cán bộ và trạng thái Face ID)
const formatUserResponse = (userInstance, faceTemplate) => {
  const raw =
    typeof userInstance.get === 'function'
      ? userInstance.get({ plain: true })
      : userInstance.toJSON
        ? userInstance.toJSON()
        : { ...userInstance };
  delete raw.mat_khau_ma_hoa;
  const rawProfile =
    raw.ho_so && typeof raw.ho_so === 'object'
      ? typeof raw.ho_so.get === 'function'
        ? raw.ho_so.get({ plain: true })
        : typeof raw.ho_so.toJSON === 'function'
          ? raw.ho_so.toJSON()
          : { ...raw.ho_so }
      : {};
  const profile = { ...rawProfile };
  delete profile.id;
  delete profile.nguoi_dung_id;
  delete profile.tao_luc;
  delete profile.cap_nhat_luc;

  const userObj = {
    ...profile,
    ...raw,
    tham_nien_nam: userInstance.ho_so?.tham_nien_nam ?? 0,
  };

  const isRegistered = Boolean(faceTemplate);
  const roleVal = normalizeRole(userObj.vai_tro_chinh);
  const deptObj = userObj.don_vi_chinh || null;

  userObj.da_dang_ky_face = isRegistered;
  userObj.ngay_dang_ky_face = isRegistered ? (faceTemplate?.ngay_dang_ky || null) : null;
  userObj.so_luong_mau = isRegistered ? (faceTemplate?.so_luong_mau || 0) : 0;
  userObj.mo_hinh_ai = isRegistered ? (faceTemplate?.mo_hinh_ai || 'buffalo_s') : null;
  userObj.so_chieu_vector = isRegistered ? (faceTemplate?.so_chieu_vector || 512) : null;
  userObj.mac_dinh = isRegistered ? Boolean(faceTemplate?.mac_dinh ?? true) : false;
  userObj.trang_thai_khuon_mat = isRegistered ? (faceTemplate?.trang_thai || 'hoat_dong') : null;
  userObj.anh_khuon_mat = isRegistered ? (faceTemplate?.anh_dai_dien || null) : null;

  userObj.ho_ten = userObj.ho_ten || '';
  userObj.ma_can_bo = userObj.ma_can_bo || '';
  userObj.so_dien_thoai = userObj.so_dien_thoai || '';
  userObj.vai_tro_chinh = roleVal;
  userObj.don_vi_chinh = deptObj || userObj.don_vi_chinh || null;
  userObj.don_vi_chinh_id = deptObj?.id || (typeof userObj.don_vi_chinh_id === 'string' ? userObj.don_vi_chinh_id : null);
  userObj.ten_phong_ban = deptObj?.ten_phong_ban || '';
  userObj.anh_dai_dien = userObj.anh_dai_dien || null;

  return userObj;
};

module.exports = {
  hashToken,
  DUMMY_BCRYPT_HASH,
  UNIFIED_OTP_ERROR_MESSAGE,
  MAX_AVATAR_BYTES,
  getJwtSecret,
  getRefreshTokenSecret,
  escapeHtml,
  detectImageSignature,
  loginFailureMap,
  otpCooldownMap,
  OTP_COOLDOWN_PREFIX,
  checkUserLoginLockout,
  recordUserLoginFailure,
  clearUserLoginFailures,
  checkAndMarkOtpCooldown,
  rotationGraceCache,
  revokeUserGraceTokens,
  isGraceItemRevoked,
  generateAccessToken,
  generateRefreshToken,
  formatUserResponse,
};
