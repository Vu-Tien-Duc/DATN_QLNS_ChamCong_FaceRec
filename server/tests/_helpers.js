// Bộ tiện ích dùng chung cho toàn bộ unit & integration tests (không phụ thuộc DB thật)
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit-test-jwt-secret-key';
process.env.REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || 'unit-test-refresh-secret-key';
process.env.BIOMETRIC_ENCRYPTION_KEY = process.env.BIOMETRIC_ENCRYPTION_KEY || 'unit-test-biometric-aes256-key';
process.env.TERMINAL_SECRET = process.env.TERMINAL_SECRET || 'unit-test-terminal-secret-key';

const http = require('node:http');
const crypto = require('node:crypto');
const { PassThrough } = require('node:stream');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { errorHandler } = require('../middlewares/xuLyLoi.middleware');
const { sequelize } = require('../config/db');
const { NguoiDung } = require('../models');

const UUIDS = {
  ADMIN: '11111111-1111-4111-8111-111111111101',
  BGH: '11111111-1111-4111-8111-111111111102',
  TCCB: '11111111-1111-4111-8111-111111111103',
  DAO_TAO: '11111111-1111-4111-8111-111111111104',
  KE_TOAN: '11111111-1111-4111-8111-111111111105',
  TRUONG_KHOA: '11111111-1111-4111-8111-111111111106',
  PHO_KHOA: '11111111-1111-4111-8111-111111111107',
  GIANG_VIEN: '11111111-1111-4111-8111-111111111108',
  NHAN_VIEN: '11111111-1111-4111-8111-111111111109',
  DEPT_CNTT: '22222222-2222-4222-8222-222222222201',
  DEPT_KHAC: '22222222-2222-4222-8222-222222222202',
  SHIFT_1: '33333333-3333-4333-8333-333333333301',
  SHIFT_2: '33333333-3333-4333-8333-333333333302',
  SUBJECT_1: '44444444-4444-4444-8444-444444444401',
  SCHEDULE_1: '55555555-5555-4555-8555-555555555501',
  ATTENDANCE_1: '66666666-6666-4666-8666-666666666601',
  LEAVE_1: '77777777-7777-4777-8777-777777777701',
  PAYROLL_1: '88888888-8888-4888-8888-888888888801',
};

const createStubManager = () => {
  const restores = [];
  const stub = (obj, prop, replacement) => {
    const existed = Object.prototype.hasOwnProperty.call(obj, prop);
    const original = obj[prop];
    obj[prop] = replacement;
    restores.push(() => {
      if (existed) obj[prop] = original;
      else delete obj[prop];
    });
    return replacement;
  };
  const restoreAll = () => {
    while (restores.length > 0) {
      restores.pop()();
    }
  };
  return { stub, restoreAll };
};

const makeUser = (overrides = {}) => ({
  id: UUIDS.GIANG_VIEN,
  ho_ten: 'Nguyễn Văn Giảng Viên',
  email: 'gv@ntu-edu.vn',
  ma_can_bo: 'GV001',
  vai_tro_chinh: 'giang_vien',
  don_vi_chinh_id: UUIDS.DEPT_CNTT,
  kich_hoat: true,
  trang_thai_lam_viec: 'dang_lam_viec',
  phien_ban_token: 1,
  danh_sach_vai_tro: [],
  toJSON() {
    return { ...this };
  },
  ...overrides,
});

const signAccessToken = (user) =>
  jwt.sign(
    {
      jti: crypto.randomUUID(),
      id: user.id,
      vai_tro_chinh: user.vai_tro_chinh,
      phien_ban_token: user.phien_ban_token || 1,
    },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

const stubAuthAndTx = (stub, userResolver) => {
  stub(NguoiDung, 'findByPk', async (id) => {
    if (typeof userResolver === 'function') return userResolver(id);
    if (userResolver && String(userResolver.id) === String(id)) return userResolver;
    return null;
  });
  stub(sequelize, 'transaction', async (cb) => {
    const fakeTx = {
      commit: async () => {},
      rollback: async () => {},
      afterCommit: (fn) => { if (typeof fn === 'function') fn(); },
      LOCK: { UPDATE: 'UPDATE' },
    };
    if (typeof cb === 'function') {
      return cb(fakeTx);
    }
    return fakeTx;
  });
};

const createMountedApp = (mountPath, router) => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(mountPath, router);
  app.use(errorHandler);
  return app;
};

const dispatchRequest = (app, { method = 'GET', url, headers = {}, body = null }) =>
  new Promise((resolve, reject) => {
    const rawBody = body === null || body === undefined
      ? null
      : typeof body === 'string' || Buffer.isBuffer(body)
        ? body
        : JSON.stringify(body);

    const normalizedHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }
    if (rawBody !== null) {
      normalizedHeaders['content-length'] = String(Buffer.byteLength(rawBody));
      if (!normalizedHeaders['content-type']) {
        normalizedHeaders['content-type'] = 'application/json';
      }
    }

    const noop = () => {};
    const fakeSocket = {
      remoteAddress: '127.0.0.1',
      writable: true,
      on: noop,
      once: noop,
      off: noop,
      removeListener: noop,
      emit: noop,
      destroy: noop,
      resume: noop,
      pause: noop,
    };
    const req = new PassThrough();
    req._destroy = (err, cb) => cb && cb(err);
    req.url = url;
    req.method = method;
    req.headers = normalizedHeaders;
    req.connection = fakeSocket;
    req.socket = fakeSocket;
    if (rawBody !== null) {
      req.end(rawBody);
    } else {
      req.end();
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch (_) {}
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        text,
        body: json,
      });
    };

    app.handle(req, res, (err) => {
      if (err) return reject(err);
      res.statusCode = 404;
      res.end(JSON.stringify({ success: false, message: 'Route not found' }));
    });
  });

module.exports = {
  UUIDS,
  createStubManager,
  makeUser,
  signAccessToken,
  stubAuthAndTx,
  createMountedApp,
  dispatchRequest,
};
