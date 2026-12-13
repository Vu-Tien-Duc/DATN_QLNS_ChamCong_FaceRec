// Khởi tạo ứng dụng Express cùng middleware bảo mật, route API, Swagger UI, tệp tĩnh và xử lý lỗi.
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const { resolveRuntimeConfig } = require('./config/env');

let cookieParser;
try {
  cookieParser = require('cookie-parser');
} catch {
  cookieParser = () => (req, res, next) => {
    req.cookies = {};
    if (req.headers && req.headers.cookie) {
      req.headers.cookie.split(';').forEach((cookie) => {
        const parts = cookie.split('=');
        if (parts.length >= 2) {
          req.cookies[parts[0].trim()] = decodeURIComponent(parts.slice(1).join('=').trim());
        }
      });
    }
    next();
  };
}

const isBrowserPageRequest = (req) => {
  const accept = String(req.headers.accept || '').toLowerCase();
  return req.method === 'GET' && !req.headers.authorization && accept.includes('text/html');
};

const isInternalNonSpaPath = (reqPath) =>
  reqPath.startsWith('/api') ||
  reqPath.startsWith('/uploads') ||
  reqPath.startsWith('/tai-lieu-api') ||
  reqPath.startsWith('/suc-khoe') ||
  reqPath.startsWith('/socket.io');

// Tạo Express app với dependency seam cho router, download, error middleware và cấu hình môi trường
const createApp = (options = {}) => {
  const env = options.env || process.env;
  const runtime = resolveRuntimeConfig(env);

  const apiRouter = options.apiRouter || require('./routes');
  const errorMiddleware = options.errorMiddleware || require('./middlewares/xuLyLoi.middleware');
  const rateLimitMiddleware = require('./middlewares/gioiHanTruyCap.middleware');
  const apiRateLimiter = options.apiRateLimiter || rateLimitMiddleware.apiGeneralLimiter;
  const mediaRateLimiter =
    options.mediaRateLimiter !== undefined
      ? options.mediaRateLimiter
      : options.apiRateLimiter || rateLimitMiddleware.mediaReadLimiter;
  const downloadHandler =
    options.downloadHandler || require('./controllers/taiTep.controller').downloadFile;
  const healthCheckHandler = options.healthCheckHandler || apiRouter.healthCheckHandler;
  const auditMiddleware =
    options.auditMiddleware || require('./utils/nguCanhKiemToan').auditRequestContextMiddleware;
  const swaggerDocument = options.swaggerSpec || (runtime.enableSwagger ? require('./config/swagger') : null);

  const app = express();

  // Tin tưởng reverse proxy để nhận đúng giao thức HTTPS
  app.set('trust proxy', 1);

  // Thiết lập bảo mật HTTP header và CORS
  app.use(
    helmet({
      contentSecurityPolicy: false, // Tắt CSP để Swagger UI hoạt động bình thường
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const { allowedOrigins, allowWildcardInDev } = runtime.cors;

  app.use(
    cors({
      origin: function (origin, callback) {
        // Cho phép request không gửi header Origin
        if (!origin) {
          return callback(null, true);
        }

        // Chỉ mở mọi nguồn khi chạy development không giới hạn whitelist
        if (allowWildcardInDev) {
          return callback(null, true);
        }

        const cleanOrigin = origin.replace(/\/$/, '');
        const isAllowed = allowedOrigins.some((allowed) => allowed.replace(/\/$/, '') === cleanOrigin);

        if (isAllowed) {
          return callback(null, true);
        }

        return callback(null, false);
      },
      credentials: true,
    })
  );

  // Ghi log HTTP và đọc dữ liệu body, cookie
  if (runtime.isDevelopment) {
    app.use(
      morgan('dev', {
        // Chỉ log request lỗi hoặc thao tác thay đổi dữ liệu
        skip: (req, res) => req.method === 'GET' && res.statusCode < 400,
      })
    );
  }
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());
  if (auditMiddleware) {
    app.use(auditMiddleware);
  }

  // Phục vụ tệp tải lên qua controller để kiểm tra quyền (dùng mediaRateLimiter riêng, không trừ quota API nghiệp vụ)
  if (downloadHandler) {
    const downloadMiddlewares = mediaRateLimiter ? [mediaRateLimiter, downloadHandler] : [downloadHandler];
    app.get('/uploads/:filename', ...downloadMiddlewares);
    app.get('/uploads/faces/:filename', ...downloadMiddlewares);
    app.get('/api/uploads/:filename', ...downloadMiddlewares);
    app.get('/api/uploads/faces/:filename', ...downloadMiddlewares);
    app.get('/api/tai-tep/tep/:filename', ...downloadMiddlewares);
  }

  // Tài liệu API (Swagger UI): chỉ mở ngoài production hoặc khi bật tường minh ENABLE_SWAGGER_PROD=true
  if (runtime.enableSwagger && swaggerDocument) {
    const swaggerUiOptions = {
      customSiteTitle: 'Tài Liệu API - Hệ Thống Quản Lý Chấm Công',
      swaggerOptions: {
        persistAuthorization: true,
      },
    };
    app.use('/tai-lieu-api', swaggerUi.serve, swaggerUi.setup(swaggerDocument, swaggerUiOptions));
  }

  // Kiểm tra trạng thái hoạt động của máy chủ và CSDL (dùng chung handler an toàn từ routes/index.js)
  if (healthCheckHandler) {
    app.get('/suc-khoe', healthCheckHandler);
  }

  // Vô hiệu hóa ETag & cache HTTP cho toàn bộ API để tránh trình duyệt dùng lại dữ liệu cũ sau khi cập nhật/đổi tài khoản
  app.set('etag', false);
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Gắn toàn bộ API chính dưới tiền tố /api (đã áp dụng apiGeneralLimiter)
  if (apiRateLimiter) {
    app.use('/api', apiRateLimiter, apiRouter);
  } else {
    app.use('/api', apiRouter);
  }

  // Phục vụ giao diện React đã build từ thư mục dist
  const distPath = options.distPath !== undefined ? options.distPath : path.join(__dirname, '../dist');
  const indexHtml = distPath ? path.join(distPath, 'index.html') : '';

  if (distPath && fs.existsSync(distPath) && fs.existsSync(indexHtml)) {
    const assetsPath = path.join(distPath, 'assets');
    if (fs.existsSync(assetsPath)) {
      app.use('/assets', express.static(assetsPath, { maxAge: '1y', immutable: true }));
    }
    app.use(express.static(distPath, { setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }}));

    // Trả về index.html cho các đường dẫn trang phía trình duyệt
    app.use((req, res, next) => {
      if (!isBrowserPageRequest(req) || isInternalNonSpaPath(req.path)) {
        return next();
      }
      return res.sendFile(indexHtml);
    });
  } else if (options.enableViteFallback !== false) {
    // Khi chưa build dist thì chuyển hướng về Vite dev server
    app.use((req, res, next) => {
      if (!isBrowserPageRequest(req) || isInternalNonSpaPath(req.path)) {
        return next();
      }
      return res.redirect(`http://localhost:${runtime.vitePort}${req.originalUrl}`);
    });
  }

  // Xử lý 404 và lỗi tập trung (không mount trùng apiRoutes ngoài /api để tránh vượt rào Rate Limit)
  app.use(errorMiddleware.notFoundHandler);
  app.use(errorMiddleware.errorHandler);

  return app;
};

const app = createApp();

module.exports = app;
module.exports.createApp = createApp;
