// Kiểm tra biến môi trường, khóa bảo mật và chuẩn hóa cấu hình runtime dùng chung
const WEAK_SECRETS = new Set([
  'university_attendance_secret_key_2026',
  'university_attendance_refresh_secret_key_2026',
  'terminal_secret_key_university_2026',
  'your_super_secret_jwt_access_key_university_2026',
  'your_super_secret_refresh_token_key_university_2026',
  'super_secret_jwt_key_university_attendance_2026',
  'super_refresh_token_secret_key_2026',
]);

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5500',
  'http://localhost:5000',
  'https://chamcongdh.io.vn',
  'http://chamcongdh.io.vn',
];

const validateEnvironment = (env = process.env) => {
  const errors = [];

  for (const name of ['JWT_SECRET', 'REFRESH_TOKEN_SECRET', 'TERMINAL_KEY']) {
    const value = env[name];
    if (!value) {
      errors.push(`${name} chưa được cấu hình.`);
    } else if (value.length < 32 || WEAK_SECRETS.has(value) || /^(replace_with|your_)/i.test(value)) {
      errors.push(`${name} phải là khóa riêng, không phải giá trị mẫu và dài tối thiểu 32 ký tự.`);
    }
  }

  if (env.JWT_SECRET && env.REFRESH_TOKEN_SECRET && env.JWT_SECRET === env.REFRESH_TOKEN_SECRET) {
    errors.push('JWT_SECRET và REFRESH_TOKEN_SECRET phải là hai khóa khác nhau.');
  }

  if (env.QR_SECRET) {
    if (
      env.QR_SECRET.length < 32 ||
      WEAK_SECRETS.has(env.QR_SECRET) ||
      /^(replace_with|your_)/i.test(env.QR_SECRET)
    ) {
      errors.push('QR_SECRET phải là khóa riêng, không phải giá trị mẫu và dài tối thiểu 32 ký tự.');
    } else if ([env.JWT_SECRET, env.REFRESH_TOKEN_SECRET].includes(env.QR_SECRET)) {
      errors.push('QR_SECRET phải khác JWT_SECRET và REFRESH_TOKEN_SECRET.');
    }
  }

  if (env.NODE_ENV === 'production') {
    if (!env.DB_PASSWORD || !env.DB_HOST) {
      errors.push('Cấu hình kết nối SQL Server (DB_HOST, DB_PASSWORD) bắt buộc phải được cấu hình trong production.');
    }
    if ((env.STORAGE_DRIVER || 'minio').toLowerCase() !== 'minio') {
      errors.push('STORAGE_DRIVER phải là minio để lưu ảnh và tệp trên object storage.');
    }
    for (const name of ['MINIO_ENDPOINT', 'MINIO_ACCESS_KEY', 'MINIO_SECRET_KEY', 'MINIO_BUCKET_NAME']) {
      if (!env[name]) {
        errors.push(`${name} bắt buộc phải được cấu hình trong production.`);
      }
    }
    if (
      env.MINIO_PORT &&
      (!Number.isInteger(Number(env.MINIO_PORT)) ||
        Number(env.MINIO_PORT) < 1 ||
        Number(env.MINIO_PORT) > 65535)
    ) {
      errors.push('MINIO_PORT phải là số nguyên từ 1 đến 65535.');
    }
    if (!env.FACE_SERVICE_API_KEY) {
      errors.push('FACE_SERVICE_API_KEY bắt buộc phải được cấu hình trong production.');
    } else if (/^(replace_with|your_)/i.test(env.FACE_SERVICE_API_KEY) || env.FACE_SERVICE_API_KEY.length < 16) {
      errors.push('FACE_SERVICE_API_KEY phải là khóa bảo mật thực tế dài tối thiểu 16 ký tự trong production.');
    }
    if (!env.BIOMETRIC_ENCRYPTION_KEY) {
      errors.push('BIOMETRIC_ENCRYPTION_KEY bắt buộc phải được cấu hình trong production để mã hóa dữ liệu khuôn mặt AES-256-GCM.');
    } else if (
      env.BIOMETRIC_ENCRYPTION_KEY.length < 32 ||
      WEAK_SECRETS.has(env.BIOMETRIC_ENCRYPTION_KEY) ||
      /^(replace_with|your_)/i.test(env.BIOMETRIC_ENCRYPTION_KEY)
    ) {
      errors.push('BIOMETRIC_ENCRYPTION_KEY phải là khóa riêng dài tối thiểu 32 ký tự trong production.');
    }
    if (!env.CORS_WHITELIST) {
      errors.push('CORS_WHITELIST bắt buộc phải liệt kê các nguồn được phép trong production.');
    }
    const origins = (env.CORS_WHITELIST || '').split(',').map((origin) => origin.trim());
    if (origins.includes('*')) {
      errors.push('CORS_WHITELIST không được chứa * trong môi trường production.');
    }
  }

  if (env.FACE_SERVICE_URL) {
    try {
      const url = new URL(env.FACE_SERVICE_URL);
      if (!['http:', 'https:'].includes(url.protocol)) {
        errors.push('FACE_SERVICE_URL phải có giao thức http:// hoặc https://.');
      }
    } catch {
      errors.push('FACE_SERVICE_URL không hợp lệ. Ví dụ: http://127.0.0.1:8001');
    }
  }

  if (env.REDIS_URL) {
    try {
      const url = new URL(env.REDIS_URL);
      if (!['redis:', 'rediss:'].includes(url.protocol)) {
        errors.push('REDIS_URL phải có giao thức redis:// hoặc rediss://.');
      }
    } catch {
      errors.push('REDIS_URL không hợp lệ. Ví dụ: redis://localhost:6379');
    }
  }

  const port = Number(env.PORT);
  if (env.PORT && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    errors.push('PORT phải là số nguyên từ 1 đến 65535.');
  }

  if (errors.length > 0) {
    throw new Error(`Cấu hình môi trường không hợp lệ:\n- ${errors.join('\n- ')}`);
  }
};

// Chuẩn hóa danh sách origin CORS hợp lệ từ biến môi trường (không làm thay đổi process.env)
const resolveCorsOrigins = (env = process.env) => {
  const allowedOrigins = env.CORS_WHITELIST
    ? String(env.CORS_WHITELIST)
        .split(',')
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean)
    : [...DEFAULT_CORS_ORIGINS];

  if (env.CLIENT_URL) {
    const clientUrl = String(env.CLIENT_URL).trim().replace(/\/$/, '');
    if (clientUrl && !allowedOrigins.includes(clientUrl)) {
      allowedOrigins.push(clientUrl);
    }
  }

  const allowWildcardInDev =
    env.NODE_ENV === 'development' && (!env.CORS_WHITELIST || allowedOrigins.includes('*'));

  return {
    allowedOrigins,
    allowWildcardInDev,
  };
};

// Trích xuất cấu hình runtime thuần phục vụ composition root và kiểm thử
const resolveRuntimeConfig = (env = process.env) => {
  const nodeEnv = env.NODE_ENV || 'development';
  const cors = resolveCorsOrigins(env);
  return {
    nodeEnv,
    isDevelopment: nodeEnv === 'development',
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port: parseInt(env.PORT, 10) || 5000,
    vitePort: parseInt(env.VITE_PORT, 10) || 5173,
    enableSwagger: nodeEnv !== 'production' || env.ENABLE_SWAGGER_PROD === 'true',
    cors,
    storage: {
      driver: String(env.STORAGE_DRIVER || 'minio').toLowerCase(),
      endpoint: env.MINIO_ENDPOINT || 'localhost',
      port: parseInt(env.MINIO_PORT, 10) || 9000,
      useSSL: env.MINIO_USE_SSL === 'true',
      accessKey: env.MINIO_ACCESS_KEY || 'minioadmin',
      secretKey: env.MINIO_SECRET_KEY || 'minioadmin',
      bucketName: env.MINIO_BUCKET_NAME || 'datn-qlns-storage',
      region: env.MINIO_REGION || 'us-east-1',
    },
    redis: {
      disabled: env.DISABLE_REDIS === 'true',
      url: env.REDIS_URL || env.REDIS_URI || null,
      host: env.REDIS_HOST || '127.0.0.1',
      port: parseInt(env.REDIS_PORT, 10) || 6379,
      db: parseInt(env.REDIS_DB, 10) || 0,
    },
  };
};

module.exports = {
  WEAK_SECRETS,
  DEFAULT_CORS_ORIGINS,
  validateEnvironment,
  resolveCorsOrigins,
  resolveRuntimeConfig,
};
