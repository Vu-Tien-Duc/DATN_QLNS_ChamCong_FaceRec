"""
Router Kiểm tra tình trạng sức khỏe dịch vụ (Health Check)
"""
from typing import Any, Dict
from fastapi import APIRouter, Depends

from config import DETECTION_SIZE, MODEL_NAME
from dependencies import get_face_engine, get_vector_index

router = APIRouter(tags=["Health"])


@router.get("/health")
@router.get("/v1/health")
def health(
    engine: Any = Depends(get_face_engine),
    index: Any = Depends(get_vector_index),
) -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "InsightFace Attendance Microservice",
        "model": MODEL_NAME,
        "detection_size": DETECTION_SIZE,
        "ready": engine.is_ready(),
        "index": index.stats(),
    }
