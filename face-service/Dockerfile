# =============================================================================
# Dockerfile Multi-Stage cho Python FastAPI Face Service (InsightFace Microservice)
# Base: Python 3.12 slim (đồng bộ môi trường local), tối ưu dung lượng & non-root
# =============================================================================

# -------------------------------------------------------------
# Stage 1: Build Python Dependencies (có compiler build-essential & cmake)
# -------------------------------------------------------------
FROM python:3.12-slim AS builder

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir --prefix=/install -r requirements.txt

# -------------------------------------------------------------
# Stage 2: Production Runtime (không mang compiler, chạy non-root)
# -------------------------------------------------------------
FROM python:3.12-slim AS runner

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    FACE_SERVICE_ENV=production \
    FACE_SERVICE_REQUIRE_API_KEY=true \
    TZ=Asia/Ho_Chi_Minh \
    PORT=8001 \
    INSIGHTFACE_HOME=/app/.insightface \
    FACE_MODEL_NAME=buffalo_s \
    FACE_DETECTION_SIZE=320 \
    FACE_MATCH_THRESHOLD=0.45

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    curl \
    tzdata \
    && rm -rf /var/lib/apt/lists/*

# Sao chép toàn bộ thư viện Python đã biên dịch từ Stage 1
COPY --from=builder /install /usr/local

WORKDIR /app

# Tạo non-root user & thư mục model InsightFace có quyền ghi
RUN useradd -m -u 10001 appuser && \
    mkdir -p /app/.insightface && \
    chown -R appuser:appuser /app

COPY --chown=appuser:appuser . .

USER appuser

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
    CMD curl -f http://localhost:8001/health || exit 1

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8001"]
