"""
=============================================================================
HỆ THỐNG ĐIỂM DANH & QUẢN LÝ NHÂN SỰ - THỊ GIÁC MÁY TÍNH
Module AI: FastAPI InsightFace Microservice (Lightweight & High-Performance)
Kiến trúc: Composition Root + Lifespan DI + Thin Routers + Use Cases
=============================================================================
"""
import hmac
import sys
from contextlib import asynccontextmanager
from typing import Any, Optional
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from config import (
    FACE_SERVICE_ENV,
    CORS_ALLOW_ORIGINS,
    DETECTION_SIZE,
    INTERNAL_API_KEY,
    MODEL_NAME,
    REQUIRE_INTERNAL_API_KEY,
)
from dependencies import FaceServiceContainer
from routers import (
    enrollment_router,
    faiss_router,
    health_router,
    liveness_router,
    pose_router,
    recognition_router,
)
from services.face_engine import face_engine as default_face_engine
from services.vector_index import vector_index as default_vector_index

# Thiết lập encoding utf-8 cho terminal
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
if hasattr(sys.stderr, "reconfigure"):
    try:
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def create_app(
    *,
    engine: Optional[Any] = None,
    index: Optional[Any] = None,
    init_engine_on_startup: bool = True,
    internal_api_key: Optional[str] = None,
    require_internal_api_key: Optional[bool] = None,
) -> FastAPI:
    """Factory khởi tạo ứng dụng FastAPI kèm container phụ thuộc rõ ràng (hỗ trợ tiêm mock khi test)."""
    active_engine = engine if engine is not None else default_face_engine
    active_index = index if index is not None else default_vector_index
    active_api_key = INTERNAL_API_KEY if internal_api_key is None else internal_api_key.strip()
    active_require_key = (
        REQUIRE_INTERNAL_API_KEY if require_internal_api_key is None else bool(require_internal_api_key)
    )

    container = FaceServiceContainer(active_engine, active_index)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if init_engine_on_startup:
            active_engine.initialize()
            print(
                f"[Face AI] [OK] Ready! Model: {MODEL_NAME} ({DETECTION_SIZE}x{DETECTION_SIZE}) | Modular Microservice | http://127.0.0.1:8001/docs",
                flush=True,
            )
        yield
        if init_engine_on_startup:
            active_engine.shutdown()

    application = FastAPI(
        title="Face Recognition & Attendance Service (InsightFace)",
        description="Dịch vụ nhận diện khuôn mặt chấm công và xử lý thị giác máy tính.",
        version="2.5.0",
        lifespan=lifespan,
        docs_url=None if FACE_SERVICE_ENV == "production" else "/docs",
        redoc_url=None if FACE_SERVICE_ENV == "production" else "/redoc",
        openapi_url=None if FACE_SERVICE_ENV == "production" else "/openapi.json",
    )
    application.state.container = container

    allow_wildcard_cors = "*" in CORS_ALLOW_ORIGINS
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if allow_wildcard_cors else CORS_ALLOW_ORIGINS,
        allow_credentials=not allow_wildcard_cors,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "x-internal-api-key", "Authorization"],
    )

    @application.middleware("http")
    async def verify_internal_api_key(request: Request, call_next):
        """Bảo vệ các endpoint /v1/* bằng INTERNAL_API_KEY (fail-closed khi production hoặc bắt buộc)."""
        if request.method != "OPTIONS" and request.url.path not in {"/", "/health"}:
            key_lower = active_api_key.lower()
            is_invalid_key = (
                not active_api_key
                or key_lower.startswith("replace_with_")
                or key_lower.startswith("change_me")
                or (active_require_key and len(active_api_key) < 16)
            )
            if is_invalid_key:
                if active_require_key:
                    return JSONResponse(
                        status_code=503,
                        content={"detail": "Face Service chưa cấu hình FACE_SERVICE_API_KEY."},
                    )
            else:
                provided_key = request.headers.get("x-internal-api-key", "")
                if not provided_key or not hmac.compare_digest(provided_key, active_api_key):
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "Unauthorized internal access to Face Service."},
                    )
        return await call_next(request)

    @application.get("/", include_in_schema=False)
    def root_redirect():
        return RedirectResponse(url="/docs")

    application.include_router(health_router)
    application.include_router(pose_router)
    application.include_router(enrollment_router)
    application.include_router(recognition_router)
    application.include_router(faiss_router)
    application.include_router(liveness_router)

    return application


app = create_app()

# Biến tương thích ngược cho các module bên ngoài
face_engine = default_face_engine
vector_index = default_vector_index
model = default_face_engine.model
