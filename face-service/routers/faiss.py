"""
Router Quản lý chỉ mục Vector trong RAM và Đồng bộ dữ liệu từ Node.js Backend (In-Memory Index)
"""
import asyncio
from typing import Annotated, Any, Dict
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from config import FACE_SERVICE_ENV
from dependencies import get_recognition_use_case, get_vector_index
from schemas import AddTemplateRequest, RemoveRequest, SyncRequest
from services.use_cases import RecognitionUseCase

router = APIRouter(tags=["RAM Vector Index"])


@router.get("/v1/faiss/stats")
def get_faiss_stats(index: Any = Depends(get_vector_index)) -> Dict[str, Any]:
    return {"status": "ok", "data": index.stats()}


@router.get("/v1/faiss/users")
def get_faiss_users(index: Any = Depends(get_vector_index)) -> Dict[str, Any]:
    if FACE_SERVICE_ENV == "production":
        raise HTTPException(status_code=404, detail="Not found")
    return index.snapshot_users()


@router.post("/v1/faiss/sync")
@router.post("/v1/face/sync")
async def sync_faiss_index(
    payload: SyncRequest,
    index: Any = Depends(get_vector_index),
) -> Dict[str, Any]:
    """Đồng bộ template vector do Node.js Backend cung cấp vào RAM index."""
    raw = [
        {
            "userId": item.userId,
            "embedding": item.embedding,
            "fullName": item.fullName,
            "employeeId": item.employeeId,
        }
        for item in payload.templates
    ]
    stats = await asyncio.to_thread(index.sync_templates, raw)
    return {
        "status": "ok",
        "message": f"Đã đồng bộ {stats['total_vectors']} vector cho {stats['total_users']} nhân sự vào RAM.",
        "data": stats,
    }


@router.post("/v1/faiss/add")
async def add_faiss_template(
    payload: AddTemplateRequest,
    index: Any = Depends(get_vector_index),
) -> Dict[str, Any]:
    emb = payload.embeddings or payload.embedding
    if emb is None:
        raise HTTPException(status_code=400, detail="Cần cung cấp vector khuôn mặt (embedding).")

    stats = await asyncio.to_thread(
        index.add_user_template,
        payload.userId,
        emb,
        payload.fullName,
        payload.employeeId,
    )
    return {
        "status": "ok",
        "message": f"Đã nạp vector của nhân sự {payload.userId} vào bộ nhớ RAM.",
        "data": stats,
    }


@router.post("/v1/faiss/remove")
async def remove_faiss_user(
    payload: RemoveRequest,
    index: Any = Depends(get_vector_index),
) -> Dict[str, Any]:
    stats = await asyncio.to_thread(index.remove_user, payload.userId)
    return {
        "status": "ok",
        "message": f"Đã gỡ bỏ dữ liệu khuôn mặt của nhân sự {payload.userId}.",
        "data": stats,
    }


@router.post("/v1/faces/identify-faiss")
async def identify_face_faiss(
    image: Annotated[UploadFile, File()],
    use_case: RecognitionUseCase = Depends(get_recognition_use_case),
) -> Dict[str, Any]:
    """Endpoint nhận diện nhanh qua RAM cho backend Node.js."""
    return await use_case.identify_faiss(image)
