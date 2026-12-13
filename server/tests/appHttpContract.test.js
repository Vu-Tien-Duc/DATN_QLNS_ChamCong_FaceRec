import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import http from 'http';

const require = createRequire(import.meta.url);
const express = require('express');
const { createApp } = require('../app');

const startEphemeralServer = (app) =>
  new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

describe('HTTP Contract & Security Middleware (server/app.js)', () => {
  let activeServer = null;

  afterEach(async () => {
    if (activeServer) {
      await new Promise((resolve) => activeServer.close(resolve));
      activeServer = null;
    }
  });

  const buildTestApp = ({ dbHealthy = true } = {}) => {
    const mockRouter = express.Router();
    const healthCheckHandler = (_req, res) =>
      res.status(dbHealthy ? 200 : 503).json({
        status: dbHealthy ? 'OK' : 'DEGRADED',
        backend: 'RUNNING',
        database: dbHealthy ? 'CONNECTED' : 'DISCONNECTED',
        databaseConnected: dbHealthy,
      });

    mockRouter.get('/health', healthCheckHandler);
    mockRouter.get('/suc-khoe', healthCheckHandler);
    mockRouter.get('/boom', () => {
      throw new Error('Synthetic internal failure');
    });

    return createApp({
      env: {
        NODE_ENV: 'test',
        CORS_WHITELIST: 'http://localhost:5173',
        JWT_SECRET: 'test-jwt-secret-key-at-least-32-characters-long',
      },
      apiRouter: mockRouter,
      healthCheckHandler,
      apiRateLimiter: (_req, _res, next) => next(),
      downloadHandler: (_req, res) => res.status(200).send('ok'),
      auditMiddleware: (_req, _res, next) => next(),
      swaggerSpec: null,
    });
  };

  it('trả về 200 OK cho /api/health và gắn header bảo mật từ Helmet', async () => {
    const { server, baseUrl } = await startEphemeralServer(buildTestApp({ dbHealthy: true }));
    activeServer = server;

    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe('OK');
    expect(body.databaseConnected).toBe(true);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('trả về 503 DEGRADED khi database mất kết nối', async () => {
    const { server, baseUrl } = await startEphemeralServer(buildTestApp({ dbHealthy: false }));
    activeServer = server;

    const res = await fetch(`${baseUrl}/api/suc-khoe`);
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body.status).toBe('DEGRADED');
    expect(body.databaseConnected).toBe(false);
  });

  it('trả về 404 JSON chuẩn cho API route không tồn tại và 500 JSON khi có lỗi nội bộ', async () => {
    const { server, baseUrl } = await startEphemeralServer(buildTestApp({ dbHealthy: true }));
    activeServer = server;

    const res404 = await fetch(`${baseUrl}/api/khong-ton-tai`);
    expect(res404.status).toBe(404);

    const res500 = await fetch(`${baseUrl}/api/boom`);
    expect(res500.status).toBe(500);
    const errBody = await res500.json();
    expect(errBody.success).toBe(false);
  });
});
