// Middleware xác thực JWT Bearer Token, Terminal Key (Kiosk) và phân quyền RBAC theo vai trò hoặc mã quyền
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { isTokenRevokedAsync } = require('../utils/thuHoiToken');
const { NguoiDung, VaiTroNguoiDung } = require('../models');
const { getEffectivePermissions } = require('../config/permissions');
const { isValidUuid } = require('../utils/hoTroSequelize');
const { normalizeRole } = require('../utils/vaiTro.utils');
const { sendError } = require('../utils/phanHoiHttp');

// Lấy khóa bí mật JWT từ biến môi trường (chặn chạy trên production nếu thiếu JWT_SECRET)
const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
    return 'secret-jwt-fallback-key';
  }
  throw new Error('JWT_SECRET chưa được cấu hình trên môi trường production.');
};

// Bộ đệm xác thực người dùng trên RAM (TTL 60 giây), hàng đợi gộp request trùng và biến đếm phiên bản chống race condition
const AUTH_USER_CACHE_TTL_MS = 60000;
const authUserCache = new Map();
const authUserInFlight = new Map();
const authCacheUserVersions = new Map();
let authCacheGlobalVersion = 0;

// Lấy số phiên bản cache hiện tại của một userId để phát hiện cache đã bị xóa trong lúc đang query DB
const getUserCacheVersion = (cacheKey) => authCacheUserVersions.get(cacheKey) || 0;

// Xóa cache xác thực của một tài khoản (hoặc toàn bộ) và tăng số phiên bản ngay khi dữ liệu quyền/trạng thái thay đổi
const invalidateAuthUserCache = (userId) => {
  if (!userId) {
    authCacheGlobalVersion += 1;
    authUserCache.clear();
    return;
  }
  const cacheKey = String(userId).toLowerCase();
  authCacheUserVersions.set(cacheKey, getUserCacheVersion(cacheKey) + 1);
  if (authCacheUserVersions.size > 1000) {
    authCacheUserVersions.clear();
    authCacheGlobalVersion += 1;
  }
  authUserCache.delete(cacheKey);
};

// Tải thông tin user kèm Cache 60s, In-Flight Deduplication (gộp request đồng thời) và Version Guard chống ghi đè cache cũ
const loadAuthUserWithCache = async (userId, loaderFn, options = {}) => {
  const useCache = Boolean(options.forceEnable) || process.env.NODE_ENV !== 'test';
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : AUTH_USER_CACHE_TTL_MS;
  const cacheKey = String(userId).toLowerCase();

  if (!useCache) {
    return loaderFn();
  }

  const cachedEntry = authUserCache.get(cacheKey);
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return cachedEntry.user;
  }

  // Nếu đang có một truy vấn DB chạy dở cho cùng userId thì dùng chung Promise thay vì query trùng
  const existingInFlight = authUserInFlight.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const startGlobalVersion = authCacheGlobalVersion;
  const startUserVersion = getUserCacheVersion(cacheKey);

  const loadPromise = (async () => {
    try {
      const loadedUser = await loaderFn();
      // Chỉ lưu vào cache nếu trong lúc chờ query DB không có lệnh invalidate nào xảy ra
      const versionUnchanged =
        authCacheGlobalVersion === startGlobalVersion &&
        getUserCacheVersion(cacheKey) === startUserVersion;

      if (loadedUser && versionUnchanged) {
        if (authUserCache.size > 500) authUserCache.clear();
        authUserCache.set(cacheKey, {
          user: loadedUser,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return loadedUser;
    } finally {
      if (authUserInFlight.get(cacheKey) === loadPromise) {
        authUserInFlight.delete(cacheKey);
      }
    }
  })();

  authUserInFlight.set(cacheKey, loadPromise);
  return loadPromise;
};

// Đăng ký Sequelize Hooks tự động xóa cache xác thực khi tài khoản hoặc bảng vai trò bị cập nhật/xóa
const registerAuthCacheInvalidationHooks = () => {
  if (NguoiDung && typeof NguoiDung.addHook === 'function') {
    NguoiDung.addHook('afterUpdate', 'invalidateAuthCacheOnUserUpdate', (instance) => {
      invalidateAuthUserCache(instance?.id);
    });
    NguoiDung.addHook('afterDestroy', 'invalidateAuthCacheOnUserDestroy', (instance) => {
      invalidateAuthUserCache(instance?.id);
    });
    NguoiDung.addHook('afterBulkUpdate', 'invalidateAuthCacheOnBulkUserUpdate', (options) => {
      const targetId = options?.where?.id;
      invalidateAuthUserCache(typeof targetId === 'string' ? targetId : null);
    });
  }
  if (VaiTroNguoiDung && typeof VaiTroNguoiDung.addHook === 'function') {
    const clearByRoleInstance = (instance) => invalidateAuthUserCache(instance?.nguoi_dung_id);
    VaiTroNguoiDung.addHook('afterCreate', 'invalidateAuthCacheOnRoleCreate', clearByRoleInstance);
    VaiTroNguoiDung.addHook('afterUpdate', 'invalidateAuthCacheOnRoleUpdate', clearByRoleInstance);
    VaiTroNguoiDung.addHook('afterDestroy', 'invalidateAuthCacheOnRoleDestroy', clearByRoleInstance);
    VaiTroNguoiDung.addHook('afterBulkCreate', 'invalidateAuthCacheOnBulkRoleCreate', () => invalidateAuthUserCache(null));
    VaiTroNguoiDung.addHook('afterBulkDestroy', 'invalidateAuthCacheOnBulkRoleDestroy', () => invalidateAuthUserCache(null));
  }
};
registerAuthCacheInvalidationHooks();

// Middleware xác thực JWT Bearer Token, kiểm tra Token Blacklist, phiên bản phiên và nạp user vào req.user
const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || null;

    if (!authHeader) {
      return sendError(res, 'Truy cập bị từ chối. Token không tồn tại.', null, 401);
    }

    const tokenMatch = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
    const token = tokenMatch?.[1];
    if (!token) {
      return sendError(res, 'Truy cập bị từ chối. Định dạng token không hợp lệ.', null, 401);
    }

    let jwtSecret;
    try {
      jwtSecret = getJwtSecret();
    } catch (secretErr) {
      console.error('[verifyToken Secret Error]:', secretErr.message);
      return sendError(res, 'Lỗi cấu hình bảo mật hệ thống.', null, 500);
    }

    let decoded;
    try {
      // Xác thực chữ ký số và thời hạn của JWT Access Token
      decoded = jwt.verify(token, jwtSecret);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return sendError(res, 'Token đã hết hạn. Vui lòng làm mới token hoặc đăng nhập lại.', null, 401);
      }
      return sendError(res, 'Token không hợp lệ hoặc đã bị giả mạo.', null, 401);
    }

    const tokenUserId = decoded?.id;
    if (!isValidUuid(tokenUserId)) {
      return sendError(res, 'Token không hợp lệ hoặc đã bị giả mạo.', null, 401);
    }

    // Kiểm tra Token Blacklist trên RAM và Redis để chặn token đã đăng xuất
    if (await isTokenRevokedAsync(token)) {
      return sendError(res, 'Token đã bị vô hiệu hóa do đăng xuất. Vui lòng đăng nhập lại.', null, 401);
    }

    const user = await loadAuthUserWithCache(tokenUserId, () =>
      NguoiDung.findByPk(tokenUserId, {
        attributes: [
          'id',
          'vai_tro_chinh',
          'don_vi_chinh_id',
          'kich_hoat',
          'trang_thai_lam_viec',
          'doi_mat_khau_luc',
          'phien_ban_token',
          'ho_ten',
          'email',
          'ma_can_bo',
          'anh_dai_dien',
        ],
        include: [
          {
            model: VaiTroNguoiDung,
            as: 'danh_sach_vai_tro',
            attributes: ['id', 'ma_vai_tro', 'pham_vi', 'don_vi_id', 'duoc_uy_quyen', 'tu_ngay', 'den_ngay'],
          },
        ],
      })
    );

    if (!user) {
      return sendError(res, 'Người dùng không tồn tại trên hệ thống.', null, 401);
    }

    if (user.kich_hoat === false || user.trang_thai_lam_viec === 'da_nghi_viec') {
      return sendError(
        res,
        'Tài khoản của bạn đã bị vô hiệu hóa hoặc đã nghỉ việc.',
        null,
        403,
        'ACCOUNT_DISABLED'
      );
    }

    // Kiểm tra phien_ban_token để thu hồi tức thì mọi phiên đăng nhập cũ (Single Active Session / đăng xuất toàn thiết bị)
    const userTokenVersion = user.phien_ban_token || 1;
    if (typeof decoded.phien_ban_token !== 'number' || decoded.phien_ban_token < userTokenVersion) {
      return sendError(
        res,
        'Phiên đăng nhập đã bị thu hồi hoặc đã đăng xuất. Vui lòng đăng nhập lại.',
        null,
        401,
        'SESSION_REVOKED'
      );
    }

    // Vô hiệu hóa mọi JWT có thời điểm phát hành (iat) trước thời điểm đổi mật khẩu gần nhất
    const passwordChangedAt = user.doi_mat_khau_luc;
    if (passwordChangedAt) {
      const changedTimestamp = Math.floor(new Date(passwordChangedAt).getTime() / 1000);
      if (decoded.iat && decoded.iat < changedTimestamp) {
        return sendError(
          res,
          'Mật khẩu đã được thay đổi gần đây. Vui lòng đăng nhập lại.',
          null,
          401,
          'PASSWORD_CHANGED'
        );
      }
    }

    req.user = user;
    req.token = token;
    return next();
  } catch (error) {
    console.error('[verifyToken Error]:', error.message);
    return sendError(res, 'Lỗi hệ thống khi xác thực token.', null, 500);
  }
};

// Giải mã tùy chọn JWT (bỏ qua lỗi hết hạn bằng ignoreExpiration) để luồng đăng xuất vẫn thu hồi được phiên
const attachOptionalUser = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const tokenMatch = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
    const token = tokenMatch?.[1];
    if (token) {
      const verified = jwt.verify(token, getJwtSecret(), { ignoreExpiration: true });
      const userId = verified?.id || verified?.userId;
      if (isValidUuid(userId)) {
        req.user = { id: userId };
      }
      req.token = token;
    }
  } catch {
    // Bỏ qua lỗi giải mã để thao tác đăng xuất vẫn tiếp tục xóa được cookie/refreshToken
  }
  return next();
};

// Chuẩn hóa mã vai trò về chữ thường snake_case thống nhất
const normalizeRoleKey = (r) => {
  return normalizeRole(r);
};

// Kiểm tra bản ghi vai trò kiêm nhiệm có đang nằm trong khoảng ngày hiệu lực (tu_ngay <= hôm nay <= den_ngay) không
const isRoleEntryActive = (entry, todayKey) => {
  if (!entry || typeof entry !== 'object') return false;
  const start = entry.tu_ngay || entry.startDate;
  const expiry = entry.den_ngay || entry.endDate;
  if (start && String(start).slice(0, 10) > todayKey) return false;
  if (expiry && String(expiry).slice(0, 10) < todayKey) return false;
  return true;
};

// Tổng hợp tập Set tất cả vai trò đang còn hiệu lực của user (vai trò chính + vai trò kiêm nhiệm theo giờ Việt Nam)
const getActiveRoles = (user) => {
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const roles = new Set();

  const addNorm = (r) => {
    const canonical = normalizeRoleKey(r);
    if (canonical) roles.add(canonical);
  };

  addNorm(user.vai_tro_chinh);

  if (Array.isArray(user.danh_sach_vai_tro)) {
    for (const v of user.danh_sach_vai_tro) {
      if (!v) continue;
      const roleName = typeof v === 'string' ? v : v.ma_vai_tro || '';
      if (!roleName) continue;
      if (typeof v === 'object' && !isRoleEntryActive(v, todayKey)) {
        continue;
      }
      addNorm(roleName);
    }
  }

  return roles;
};

// Lấy tập mã quyền RBAC chi tiết hiệu lực của người dùng từ ma trận phân quyền
const getUserPermissions = (user) => {
  return getEffectivePermissions(user);
};

// Middleware phân quyền RBAC theo vai trò: cho phép đi tiếp nếu user có ít nhất 1 vai trò trong allowedRoles
const verifyRole = (allowedRoles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Người dùng chưa được xác thực.', null, 401);
    }

    const rolesToCheck = (Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]).map(normalizeRoleKey);
    const userRoles = getActiveRoles(req.user);

    const hasRole = rolesToCheck.some((r) => userRoles.has(r));

    if (!hasRole) {
      return sendError(
        res,
        'Bạn không có quyền truy cập chức năng này.',
        null,
        403,
        'FORBIDDEN_ROLE'
      );
    }

    return next();
  };
};

// Wrapper gọi nhanh verifyRole bằng danh sách tham số vai trò rời
const authorizeRoles = (...roles) => verifyRole(roles.flat());

// Kiểm tra user có sở hữu một mã quyền RBAC cụ thể hay không
const userHasPerm = (user, perm) => {
  if (typeof user.hasPermission === 'function') {
    return user.hasPermission(perm);
  }
  const userPerms = getUserPermissions(user);
  return userPerms.has(perm);
};

// Middleware phân quyền RBAC yêu cầu user phải có đúng 1 mã quyền chi tiết chỉ định
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Người dùng chưa được xác thực.', null, 401);
    }

    if (!userHasPerm(req.user, permission)) {
      return sendError(
        res,
        `Bạn không có quyền thực hiện chức năng này. Yêu cầu quyền: ${permission}`,
        null,
        403,
        'PERMISSION_DENIED'
      );
    }

    return next();
  };
};

// Middleware phân quyền RBAC yêu cầu user có ít nhất 1 trong các mã quyền truyền vào
const requireAnyPermission = (...permissions) => {
  const permList = permissions.flat();
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Người dùng chưa được xác thực.', null, 401);
    }

    const hasAny = permList.some((p) => userHasPerm(req.user, p));

    if (!hasAny) {
      return sendError(
        res,
        `Bạn không có quyền truy cập chức năng này. Cần một trong các quyền: ${permList.join(', ')}`,
        null,
        403,
        'PERMISSION_DENIED'
      );
    }

    return next();
  };
};

// Middleware phân quyền RBAC yêu cầu user có đầy đủ toàn bộ các mã quyền truyền vào
const requireAllPermissions = (...permissions) => {
  const permList = permissions.flat();
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Người dùng chưa được xác thực.', null, 401);
    }

    const hasAll = permList.every((p) => userHasPerm(req.user, p));

    if (!hasAll) {
      return sendError(
        res,
        `Bạn không đủ các quyền thực hiện chức năng này. Yêu cầu: ${permList.join(', ')}`,
        null,
        403,
        'PERMISSION_DENIED'
      );
    }

    return next();
  };
};

// Middleware xác thực thiết bị Kiosk chấm công (ưu tiên JWT Bearer, fallback sang header x-terminal-key)
const verifyTerminalKey = async (req, res, next) => {
  if (req.headers.authorization) {
    return verifyToken(req, res, next);
  }

  const terminalKey = req.headers['x-terminal-key'];
  const validKey = process.env.TERMINAL_KEY;

  if (validKey && terminalKey) {
    const suppliedKey = Buffer.from(terminalKey);
    const configuredKey = Buffer.from(validKey);
    // So sánh chuỗi khóa theo thời gian hằng (timingSafeEqual) để chống tấn công dò khóa Timing Attack
    if (
      suppliedKey.length === configuredKey.length &&
      crypto.timingSafeEqual(suppliedKey, configuredKey)
    ) {
      return next();
    }
  }

  return sendError(res, 'Yêu cầu đăng nhập hoặc quyền truy cập máy chấm công camera.', null, 401);
};

module.exports = {
  verifyToken,
  attachOptionalUser,
  verifyRole,
  authorizeRoles,
  requirePermission,
  requireAnyPermission,
  requireAllPermissions,
  verifyTerminalKey,
  getActiveRoles,
  getUserPermissions,
  invalidateAuthUserCache,
  loadAuthUserWithCache,
};
