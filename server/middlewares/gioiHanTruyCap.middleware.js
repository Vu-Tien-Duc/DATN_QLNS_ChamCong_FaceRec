// Middleware giới hạn tần suất gọi API (Rate Limit) dùng Redis phân tán có fallback tự động sang MemoryStore
const rateLimit = require('express-rate-limit');
const { MemoryStore } = rateLimit;
const net = require('net');
const jwt = require('jsonwebtoken');

// Lấy khóa bí mật JWT dùng để xác thực userId ngay tại lớp Rate Limit
const getRateLimitJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
    return 'secret-jwt-fallback-key';
  }
  return null;
};

// Xác thực chữ ký JWT trực tiếp trên RAM (không query DB) để tính Rate Limit riêng theo userId thay vì đếm chung IP NAT
const extractVerifiedUserIdFromHeader = (req) => {
  if (req._rateLimitUserResolved) {
    return req._rateLimitUserId || null;
  }
  req._rateLimitUserResolved = true;
  if (req.user?.id) {
    req._rateLimitUserId = String(req.user.id).toLowerCase();
    return req._rateLimitUserId;
  }
  const authHeader = req.headers?.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!match?.[1]) return null;
  const secret = getRateLimitJwtSecret();
  if (!secret) return null;
  try {
    const decoded = jwt.verify(match[1], secret);
    if (decoded?.id) {
      req._rateLimitUserId = String(decoded.id).toLowerCase();
      return req._rateLimitUserId;
    }
  } catch {
    // Token không hợp lệ hoặc hết hạn sẽ tự động fallback về giới hạn theo IP
  }
  return null;
};

// Đọc ngưỡng Rate Limit từ biến môi trường và đảm bảo không nhỏ hơn mức tối thiểu cho phép
const parseLimitEnv = (rawValue, fallback, minAllowed = 10) => {
  const parsed = parseInt(String(rawValue ?? ''), 10);
  return Number.isFinite(parsed) && parsed >= minAllowed ? parsed : fallback;
};

// Lấy địa chỉ IP nguồn từ request Express
const extractClientIp = (req) => req.ip || req.socket?.remoteAddress || 'unknown';

// Chuẩn hóa IPv4-mapped (::ffff:) và gom địa chỉ IPv6 theo subnet /64 để chống lách Rate Limit bằng cách xoay IPv6
const getRateLimitIp = (req) => {
  const ip = extractClientIp(req);
  if (/^::ffff:\d{1,3}(?:\.\d{1,3}){3}$/i.test(ip)) {
    return ip.slice(7);
  }
  if (!net.isIPv6(ip)) {
    return ip;
  }

  const [left, right = ''] = ip.toLowerCase().split('::');
  const leftGroups = left ? left.split(':') : [];
  const rightGroups = right ? right.split(':') : [];
  const missingGroups = 8 - leftGroups.length - rightGroups.length;
  const groups = [...leftGroups, ...Array(missingGroups).fill('0'), ...rightGroups];
  return `${groups.slice(0, 4).join(':')}::/64`;
};

// Kiểm tra môi trường phát triển/kiểm thử hoặc địa chỉ localhost để nới rộng ngưỡng Rate Limit khi dev
const isLocalOrDev = (req) => {
  if (process.env.NODE_ENV === 'production') return false;
  if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') return true;
  const ip = getRateLimitIp(req);
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost';
};

let redisClientInitialized = false;
let sharedRedisClient = null;
let RedisStoreCtor = null;
let redisStoreHealthy = true;
const rateLimitStores = new Map();

// Khởi tạo Redis client dùng chung cho bộ đếm Rate Limit phân tán (hỗ trợ cả node-redis và ioredis)
const initRateLimitRedisClient = () => {
  if (redisClientInitialized) return sharedRedisClient;
  redisClientInitialized = true;

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;

  try {
    const { RedisStore } = require('rate-limit-redis');
    RedisStoreCtor = RedisStore;
    let client;
    try {
      const { createClient } = require('redis');
      client = createClient({ url: redisUrl });
      if (typeof client.on === 'function') {
        client.on('error', () => { redisStoreHealthy = false; });
        client.on('ready', () => { redisStoreHealthy = true; });
      }
      client.connect().catch((err) => {
        redisStoreHealthy = false;
        console.warn('[RateLimiter] Cảnh báo kết nối Redis server, fallback sang MemoryStore:', err.message);
      });
    } catch {
      const Redis = require('ioredis');
      client = new Redis(redisUrl, { lazyConnect: true });
      if (typeof client.on === 'function') {
        client.on('error', () => { redisStoreHealthy = false; });
        client.on('ready', () => { redisStoreHealthy = true; });
      }
    }
    sharedRedisClient = client;
    console.log('[RateLimiter] Đã khởi tạo thành công Redis Client phân tán cho Rate Limiter.');
    return sharedRedisClient;
  } catch {
    console.info('[RateLimiter] Driver Redis Store không khả dụng trong môi trường này, chuyển sang MemoryStore (In-Memory).');
    return null;
  }
};

// Tạo bộ lưu bộ đếm Rate Limit theo từng scope với cơ chế resilientStore tự động fallback sang MemoryStore khi Redis lỗi
const getRateLimitStore = (scope = 'default') => {
  const client = initRateLimitRedisClient();
  if (!client || !RedisStoreCtor) {
    return undefined;
  }
  const normalizedScope = String(scope || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  if (rateLimitStores.has(normalizedScope)) {
    return rateLimitStores.get(normalizedScope);
  }
  const fallbackMemoryStore = new MemoryStore();
  const redisStore = new RedisStoreCtor({
    sendCommand: (...args) =>
      typeof client.sendCommand === 'function' ? client.sendCommand(args) : client.call(...args),
    prefix: `rl:${normalizedScope}:`,
  });
  const resilientStore = {
    prefix: redisStore.prefix,
    init(options) {
      if (typeof fallbackMemoryStore.init === 'function') fallbackMemoryStore.init(options);
      if (typeof redisStore.init === 'function') redisStore.init(options);
    },
    async increment(key) {
      if (!redisStoreHealthy) return fallbackMemoryStore.increment(key);
      try {
        return await redisStore.increment(key);
      } catch {
        return fallbackMemoryStore.increment(key);
      }
    },
    async decrement(key) {
      if (!redisStoreHealthy) return fallbackMemoryStore.decrement(key);
      try {
        return await redisStore.decrement(key);
      } catch {
        return fallbackMemoryStore.decrement(key);
      }
    },
    async resetKey(key) {
      if (!redisStoreHealthy) return fallbackMemoryStore.resetKey(key);
      try {
        return await redisStore.resetKey(key);
      } catch {
        return fallbackMemoryStore.resetKey(key);
      }
    },
  };
  rateLimitStores.set(normalizedScope, resilientStore);
  return resilientStore;
};

// Tạo khóa Rate Limit đăng nhập theo cặp IP và tài khoản (email hoặc mã cán bộ) để tránh khóa lan sang người dùng khác
const getLoginRateKey = (req) => {
  const ip = getRateLimitIp(req);
  const rawIdentifier = req.body?.email || req.body?.ma_can_bo || '';
  const identifier = rawIdentifier ? String(rawIdentifier).toLowerCase().trim().slice(0, 254) : 'anonymous';
  return `login_${ip}_${identifier}`;
};

// Tạo khóa Rate Limit cho Trợ lý AI ưu tiên theo ID người dùng đã đăng nhập
const getAiChatRateKey = (req) => {
  const userId = req.user?.id || req.user?.ma_can_bo;
  if (userId) return `ai_chat_user_${userId}`;
  return `ai_chat_ip_${getRateLimitIp(req)}`;
};

// Rate Limit cho quét chấm công khuôn mặt Face ID: tối đa 30 lượt/phút trên production (dev/local: 200)
const faceCheckInRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: (req) => (isLocalOrDev(req) ? 200 : 30),
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('face_checkin'),
  handler: (req, res) =>
    res.status(429).json({
      success: false,
      message: 'Máy chấm công Face ID đã vượt giới hạn quét/phút. Vui lòng thử lại sau ít phút.',
      errorCode: 'FACE_CHECKIN_RATE_LIMIT_EXCEEDED',
      data: null,
    }),
});

// Rate Limit riêng cho luồng phát hiện tư thế khuôn mặt 3D realtime (600 lượt/phút trên production)
const facePoseRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: (req) => (isLocalOrDev(req) ? 1500 : 600),
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('face_pose'),
  handler: (req, res) =>
    res.status(429).json({
      success: false,
      message: 'Luồng phân tích tư thế khuôn mặt đang quá tải, vui lòng chờ giây lát.',
      errorCode: 'FACE_POSE_RATE_LIMIT_EXCEEDED',
      data: null,
    }),
});

// Rate Limit chống tấn công Brute-Force đăng nhập: tối đa 5 lần thất bại / 15 phút (skipSuccessfulRequests không đếm lần đúng)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req) => (isLocalOrDev(req) ? 50 : 5),
  skipSuccessfulRequests: true,
  keyGenerator: getLoginRateKey,
  validate: { keyGenerator: false, xForwardedForHeader: false, default: false },
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('login'),
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Tài khoản này đã đăng nhập sai quá số lần quy định (5 lần). Vui lòng thử lại sau 15 phút để đảm bảo an toàn.',
      errorCode: 'AUTH_RATE_LIMIT_EXCEEDED',
      data: null,
    });
  },
});

// Rate Limit cho endpoint hỏi đáp Trợ lý AI: tối đa 30 câu/phút trên production (dev/local: 100)
const aiChatRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: (req) => (isLocalOrDev(req) ? 100 : 30),
  keyGenerator: getAiChatRateKey,
  validate: { keyGenerator: false, xForwardedForHeader: false, default: false },
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('ai_chat'),
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Bạn đã gửi yêu cầu quá nhanh tới Trợ lý AI (vượt ngưỡng 30 câu hỏi/phút). Vui lòng chờ 1 phút.',
      errorCode: 'AI_CHAT_RATE_LIMIT_EXCEEDED',
      data: null,
    });
  },
});

// Rate Limit cho luồng tải tệp lên hệ thống: tối đa 30 tệp/phút theo userId hoặc IP
const uploadRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: (req) => (isLocalOrDev(req) ? 200 : 30),
  keyGenerator: (req) => (req.user?.id ? `upload_user_${req.user.id}` : `upload_ip_${getRateLimitIp(req)}`),
  validate: { keyGenerator: false, xForwardedForHeader: false, default: false },
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('file_upload'),
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Bạn tải tệp lên quá nhanh. Vui lòng thử lại sau ít phút.',
      errorCode: 'UPLOAD_RATE_LIMIT_EXCEEDED',
      data: null,
    });
  },
});

// Rate Limit cho thao tác đổi mật khẩu và yêu cầu mã OTP: tối đa 5 lần / 15 phút trên production
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req) => (isLocalOrDev(req) ? 30 : 5),
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('password_reset'),
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Bạn đã thực hiện thao tác đổi mật khẩu quá số lần cho phép. Vui lòng thử lại sau 15 phút.',
      errorCode: 'PASSWORD_RESET_RATE_LIMIT_EXCEEDED',
      data: null,
    });
  },
});

// Rate Limit chung toàn API: tách quota theo userId (400 req/15p) khi đã đăng nhập và theo IP (150 req/15p) cho khách chưa đăng nhập
const apiGeneralLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  keyGenerator: (req) => {
    const verifiedUserId = extractVerifiedUserIdFromHeader(req);
    return verifiedUserId ? `api_user_${verifiedUserId}` : `api_ip_${getRateLimitIp(req)}`;
  },
  max: (req) => {
    if (isLocalOrDev(req)) return 3000;
    const verifiedUserId = extractVerifiedUserIdFromHeader(req);
    return verifiedUserId
      ? parseLimitEnv(process.env.API_GENERAL_USER_LIMIT, 400, 50)
      : parseLimitEnv(process.env.API_GENERAL_IP_LIMIT, 150, 30);
  },
  skip: (req) =>
    req.path === '/khuon-mat/phat-hien-tu-the' ||
    req.path === '/health' ||
    req.path === '/suc-khoe',
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('api_general'),
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Lưu lượng yêu cầu vượt mức cho phép. Vui lòng thử lại sau ít phút.',
      errorCode: 'API_RATE_LIMIT_EXCEEDED',
      data: null,
    });
  },
});

// Rate Limit tách riêng cho đọc ảnh/tệp bảo mật (600 req/15p/user) để tải nhiều avatar không ăn vào quota API nghiệp vụ
const mediaReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  keyGenerator: (req) => {
    const verifiedUserId = extractVerifiedUserIdFromHeader(req);
    return verifiedUserId ? `media_user_${verifiedUserId}` : `media_ip_${getRateLimitIp(req)}`;
  },
  max: (req) => {
    if (isLocalOrDev(req)) return 5000;
    const verifiedUserId = extractVerifiedUserIdFromHeader(req);
    return verifiedUserId
      ? parseLimitEnv(process.env.MEDIA_READ_USER_LIMIT, 600, 100)
      : parseLimitEnv(process.env.MEDIA_READ_IP_LIMIT, 200, 50);
  },
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: getRateLimitStore('media_read'),
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: 'Lưu lượng tải ảnh/tệp vượt mức cho phép. Vui lòng thử lại sau ít phút.',
      errorCode: 'MEDIA_RATE_LIMIT_EXCEEDED',
      data: null,
    });
  },
});

module.exports = {
  getRateLimitIp,
  getRateLimitStore,
  isLocalOrDev,
  loginLimiter,
  faceCheckInRateLimit,
  facePoseRateLimit,
  aiChatRateLimit,
  uploadRateLimit,
  passwordResetLimiter,
  apiGeneralLimiter,
  mediaReadLimiter,
};
