const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateEnvironment,
  resolveCorsOrigins,
  resolveRuntimeConfig,
} = require('../config/env');

const STRONG_PROD_ENV = {
  NODE_ENV: 'production',
  PORT: '5000',
  JWT_SECRET: 'prod_jwt_secret_key_with_sufficient_entropy_123456',
  REFRESH_TOKEN_SECRET: 'prod_refresh_secret_key_with_sufficient_entropy_7890',
  TERMINAL_KEY: 'prod_terminal_key_with_sufficient_entropy_abcdef',
  QR_SECRET: 'prod_qr_secret_key_with_sufficient_entropy_ghijkl',
  DB_HOST: 'sql.internal',
  DB_PASSWORD: 'StrongDbPassword!23',
  STORAGE_DRIVER: 'minio',
  MINIO_ENDPOINT: 'minio.internal',
  MINIO_PORT: '9000',
  MINIO_ACCESS_KEY: 'minio_prod_user',
  MINIO_SECRET_KEY: 'minio_prod_secret_key',
  MINIO_BUCKET_NAME: 'attendance-prod',
  FACE_SERVICE_API_KEY: 'face_internal_prod_api_key_1234',
  BIOMETRIC_ENCRYPTION_KEY: 'aes_256_gcm_biometric_key_with_32_plus_chars',
  CORS_WHITELIST: 'https://hr.example.edu.vn,https://kiosk.example.edu.vn',
  FACE_SERVICE_URL: 'http://127.0.0.1:8001',
  REDIS_URL: 'redis://127.0.0.1:6379',
};

test('validateEnvironment accepts valid development and production configs without mutating process.env', () => {
  assert.doesNotThrow(() =>
    validateEnvironment({
      NODE_ENV: 'development',
      JWT_SECRET: 'dev_jwt_secret_key_with_sufficient_entropy_123456',
      REFRESH_TOKEN_SECRET: 'dev_refresh_secret_key_with_sufficient_entropy_7890',
      TERMINAL_KEY: 'dev_terminal_key_with_sufficient_entropy_abcdef',
    })
  );

  assert.doesNotThrow(() => validateEnvironment({ ...STRONG_PROD_ENV }));
});

test('validateEnvironment enforces secrets, URLs, ports and strict production guards', () => {
  assert.throws(
    () =>
      validateEnvironment({
        NODE_ENV: 'development',
        JWT_SECRET: 'university_attendance_secret_key_2026',
        REFRESH_TOKEN_SECRET: 'dev_refresh_secret_key_with_sufficient_entropy_7890',
        TERMINAL_KEY: 'dev_terminal_key_with_sufficient_entropy_abcdef',
      }),
    /JWT_SECRET/
  );

  assert.throws(
    () =>
      validateEnvironment({
        ...STRONG_PROD_ENV,
        REFRESH_TOKEN_SECRET: STRONG_PROD_ENV.JWT_SECRET,
      }),
    /hai khóa khác nhau/
  );

  assert.throws(
    () =>
      validateEnvironment({
        ...STRONG_PROD_ENV,
        CORS_WHITELIST: '*',
      }),
    /CORS_WHITELIST không được chứa \*/
  );

  assert.throws(
    () =>
      validateEnvironment({
        ...STRONG_PROD_ENV,
        BIOMETRIC_ENCRYPTION_KEY: 'short',
      }),
    /BIOMETRIC_ENCRYPTION_KEY/
  );

  assert.throws(
    () =>
      validateEnvironment({
        ...STRONG_PROD_ENV,
        STORAGE_DRIVER: 'local',
      }),
    /STORAGE_DRIVER phải là minio/
  );

  assert.throws(
    () =>
      validateEnvironment({
        ...STRONG_PROD_ENV,
        FACE_SERVICE_URL: 'ftp://bad-protocol',
        REDIS_URL: 'http://bad-redis',
        PORT: '99999',
      }),
    /FACE_SERVICE_URL[\s\S]*REDIS_URL[\s\S]*PORT/
  );
});

test('resolveCorsOrigins and resolveRuntimeConfig normalize environment settings cleanly', () => {
  const devCors = resolveCorsOrigins({
    NODE_ENV: 'development',
    CLIENT_URL: 'http://localhost:5173/',
  });
  assert.equal(devCors.allowWildcardInDev, true);
  assert.ok(devCors.allowedOrigins.includes('http://localhost:5173'));

  const prodRuntime = resolveRuntimeConfig(STRONG_PROD_ENV);
  assert.equal(prodRuntime.isProduction, true);
  assert.equal(prodRuntime.enableSwagger, false);
  assert.equal(prodRuntime.cors.allowWildcardInDev, false);
  assert.deepEqual(prodRuntime.cors.allowedOrigins, [
    'https://hr.example.edu.vn',
    'https://kiosk.example.edu.vn',
  ]);
  assert.equal(prodRuntime.storage.bucketName, 'attendance-prod');
  assert.equal(prodRuntime.redis.url, 'redis://127.0.0.1:6379');
});
