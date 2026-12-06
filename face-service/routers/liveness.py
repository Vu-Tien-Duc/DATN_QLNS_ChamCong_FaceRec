"""
Router Kiểm tra tính sống Liveness độc lập (Anti-Spoofing)
"""
from typing import Annotated, Any, Dict
from fastapi import APIRouter, Depends, File, UploadFile

from dependencies import get_liveness_pose_use_case
from services.use_cases import LivenessPoseUseCase

router = APIRouter(tags=["Liveness"])


@router.post("/v1/face/liveness")
async def check_face_liveness(
    image: Annotated[UploadFile, File()],
    use_case: LivenessPoseUseCase = Depends(get_liveness_pose_use_case),
) -> Dict[str, Any]:
    """Kiểm tra độc lập liveness / chống giả mạo."""
    return await use_case.check_liveness(image)
