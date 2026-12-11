# =============================================================================
# Dockerfile Multi-Stage Build cho Hệ Thống Quản Lý Chấm Công Trường Đại Học
# Giai đoạn 1: Biên dịch Frontend React + Vite + TailwindCSS
# Giai đoạn 2: Máy chủ Node.js Express (Non-root user, TZ Asia/Ho_Chi_Minh)
# =============================================================================

# -------------------------------------------------------------
# Stage 1: Build Frontend (Vite + TypeScript)
# -------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

# Cài đặt toàn bộ dependencies bao gồm cả devDependencies để biên dịch
COPY package*.json ./
RUN npm ci

# Sao chép mã nguồn frontend và cấu hình build
COPY index.html ./
COPY tsconfig*.json ./
COPY vite.config.mts ./
COPY tailwind.config.js ./
COPY postcss.config.js ./
COPY public ./public
COPY src ./src

# Biên dịch mã nguồn React sang thư mục dist
RUN npm run build

# -------------------------------------------------------------
# Stage 2: Production Server (Node.js Express)
# -------------------------------------------------------------
FROM node:22-alpine AS runner

WORKDIR /app

# Cài đặt curl (healthcheck) và tzdata (múi giờ Việt Nam)
RUN apk add --no-cache curl tzdata

ENV NODE_ENV=production \
    PORT=5000 \
    TZ=Asia/Ho_Chi_Minh

# Chỉ cài đặt dependencies dành cho production runtime
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Sao chép mã nguồn backend & bản build frontend tĩnh từ Stage 1
COPY --chown=node:node server ./server
COPY --from=builder --chown=node:node /app/dist ./dist

# Tạo thư mục uploads thuộc quyền sở hữu của user không đặc quyền (node)
RUN mkdir -p /app/uploads/storage-fallback /app/uploads/attendance-evidence \
    && chown -R node:node /app/uploads

USER node

EXPOSE 5000

# Kiểm tra sức khỏe container định kỳ
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://localhost:5000/suc-khoe || exit 1

# Khởi chạy máy chủ Express
CMD ["node", "server/server.js"]
