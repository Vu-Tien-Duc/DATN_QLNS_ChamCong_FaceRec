const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const ServiceError = require('../utils/loiNghiepVu');
const { normalizeHttpError, FIELD_LABEL_MAP } = ServiceError;
const { createErrorMiddleware } = require('../middlewares/xuLyLoi.middleware');
const { createApp } = require('../app');

const startLoopbackServer = async (app) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

test('normalizeHttpError maps ServiceError, Sequelize, Multer, JWT, JSON syntax and 500 errors accurately', () => {
  const svc = normalizeHttpError(new ServiceError('Không đủ quyền', 403, 'FORBIDDEN_ACTION', { scope: 'dept' }));
  assert.deepEqual(svc, {
    statusCode: 403,
    message: 'Không đủ quyền',
    errorCode: 'FORBIDDEN_ACTION',
    errorPayload: { scope: 'dept' },
  });

  const jsonErr = new SyntaxError('Unexpected token');
  jsonErr.status = 400;
  jsonErr.type = 'entity.parse.failed';
  const badJson = normalizeHttpError(jsonErr, { isDevelopment: false });
  assert.equal(badJson.statusCode, 400);
  assert.equal(badJson.errorCode, 'INVALID_JSON_BODY');

  const multerTooBig = Object.assign(new Error('File too large'), { name: 'MulterError', code: 'LIMIT_FILE_SIZE' });
  assert.equal(normalizeHttpError(multerTooBig).statusCode, 413);

  const multerOther = Object.assign(new Error('Unexpected field'), { name: 'MulterError', code: 'LIMIT_UNEXPECTED_FILE' });
  assert.equal(normalizeHttpError(multerOther).statusCode, 400);

  const dupErr = Object.assign(new Error('Unique'), {
    name: 'SequelizeUniqueConstraintError',
    errors: [{ path: 'email' }],
  });
  const dupNorm = normalizeHttpError(dupErr);
  assert.equal(dupNorm.statusCode, 409);
  assert.equal(dupNorm.errorCode, 'DUPLICATE_KEY_ERROR');
  assert.ok(dupNorm.message.includes(FIELD_LABEL_MAP.email));

  const valErr = Object.assign(new Error('Validation'), {
    name: 'SequelizeValidationError',
    errors: [{ message: 'Email sai định dạng' }],
  });
  const valNorm = normalizeHttpError(valErr);
  assert.equal(valNorm.statusCode, 400);
  assert.equal(valNorm.errorCode, 'VALIDATION_ERROR');
  assert.ok(valNorm.message.includes('Email sai định dạng'));

  const fkErr = Object.assign(new Error('FK'), { name: 'SequelizeForeignKeyConstraintError' });
  assert.equal(normalizeHttpError(fkErr).errorCode, 'FOREIGN_KEY_CONSTRAINT_ERROR');

  const jwtInvalid = Object.assign(new Error('jwt malformed'), { name: 'JsonWebTokenError' });
  assert.deepEqual(normalizeHttpError(jwtInvalid), {
    statusCode: 401,
    message: 'Token không hợp lệ hoặc đã bị chỉnh sửa.',
    errorCode: 'AUTH_TOKEN_INVALID',
    errorPayload: null,
  });

  const jwtExp = Object.assign(new Error('jwt expired'), { name: 'TokenExpiredError' });
  assert.equal(normalizeHttpError(jwtExp).statusCode, 401);
  assert.equal(normalizeHttpError(jwtExp).errorCode, 'AUTH_TOKEN_EXPIRED');

  const internalErr = new Error('SQL connection string leaked');
  const prodInternal = normalizeHttpError(internalErr, { isDevelopment: false });
  assert.equal(prodInternal.statusCode, 500);
  assert.equal(prodInternal.message, 'Lỗi máy chủ nội bộ.');
  assert.equal(prodInternal.errorPayload, null);

  const devInternal = normalizeHttpError(internalErr, { isDevelopment: true });
  assert.equal(devInternal.statusCode, 500);
  assert.equal(devInternal.message, 'SQL connection string leaked');
  assert.ok(typeof devInternal.errorPayload === 'string');
});

test('createApp wires CORS, no-cache headers, health check, 404 and error middleware via seams', async (t) => {
  const auditEvents = [];
  const fakeErrorMiddleware = createErrorMiddleware({
    recordAudit: (req, statusCode, message, errorCode) => {
      auditEvents.push({ path: req.originalUrl, statusCode, message, errorCode });
    },
    getNodeEnv: () => 'production',
  });

  const router = express.Router();
  router.get('/ok', (req, res) => res.json({ success: true, ok: true }));
  router.post('/echo', (req, res) => res.json({ success: true, body: req.body }));
  router.get('/service-error', () => {
    throw new ServiceError('Dữ liệu đầu vào sai', 422, 'UNPROCESSABLE_ENTITY');
  });
  router.get('/unexpected', () => {
    throw new Error('Sensitive internal failure');
  });

  const app = createApp({
    env: {
      NODE_ENV: 'production',
      CORS_WHITELIST: 'https://allowed.example.com',
    },
    apiRouter: router,
    apiRateLimiter: (req, res, next) => next(),
    downloadHandler: (req, res) => res.status(200).send('stub-download'),
    healthCheckHandler: (req, res) => res.status(200).json({ status: 'OK', stub: true }),
    auditMiddleware: (req, res, next) => next(),
    errorMiddleware: fakeErrorMiddleware,
    distPath: '',
    enableViteFallback: false,
  });

  const srv = await startLoopbackServer(app);
  t.after(() => srv.close());

  const okRes = await fetch(`${srv.baseUrl}/api/ok`, {
    headers: { Origin: 'https://allowed.example.com' },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('access-control-allow-origin'), 'https://allowed.example.com');
  assert.ok(String(okRes.headers.get('cache-control')).includes('no-store'));

  const blockedCorsRes = await fetch(`${srv.baseUrl}/api/ok`, {
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(blockedCorsRes.headers.get('access-control-allow-origin'), null);

  const healthRes = await fetch(`${srv.baseUrl}/suc-khoe`);
  assert.equal(healthRes.status, 200);
  assert.deepEqual(await healthRes.json(), { status: 'OK', stub: true });

  const badJsonRes = await fetch(`${srv.baseUrl}/api/echo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"broken": ',
  });
  assert.equal(badJsonRes.status, 400);
  const badJsonBody = await badJsonRes.json();
  assert.equal(badJsonBody.errorCode, 'INVALID_JSON_BODY');

  const svcErrRes = await fetch(`${srv.baseUrl}/api/service-error`);
  assert.equal(svcErrRes.status, 422);
  const svcErrBody = await svcErrRes.json();
  assert.equal(svcErrBody.errorCode, 'UNPROCESSABLE_ENTITY');

  const unexpectedRes = await fetch(`${srv.baseUrl}/api/unexpected`);
  assert.equal(unexpectedRes.status, 500);
  const unexpectedBody = await unexpectedRes.json();
  assert.equal(unexpectedBody.message, 'Lỗi máy chủ nội bộ.');
  assert.equal(unexpectedBody.errors, null);

  const notFoundRes = await fetch(`${srv.baseUrl}/api/missing-endpoint`);
  assert.equal(notFoundRes.status, 404);
  const notFoundBody = await notFoundRes.json();
  assert.equal(notFoundBody.errorCode, 'RESOURCE_NOT_FOUND');

  assert.equal(auditEvents.length, 4);
  assert.deepEqual(
    auditEvents.map((e) => e.errorCode),
    ['INVALID_JSON_BODY', 'UNPROCESSABLE_ENTITY', 'INTERNAL_SERVER_ERROR', 'RESOURCE_NOT_FOUND']
  );
});
