"""
Router Ước lượng tư thế khuôn mặt 3D Euler (Pose Detection)
"""
from typing import Annotated, Any, Dict
from fastapi import APIRouter, Depends, File, UploadFile

from dependencies import get_liveness_pose_use_case
from services.use_cases import LivenessPoseUseCase

router = APIRouter(tags=["Head Pose"])


@router.post("/v1/face/detect-pose")
@router.post("/v1/faces/detect")
async def detect_face_pose(
    image: Annotated[UploadFile, File()],
    use_case: LivenessPoseUseCase = Depends(get_liveness_pose_use_case),
) -> Dict[str, Any]:
    """Phát hiện Bounding Box và 5 góc tư thế đầu thời gian thực siêu tốc (< 15ms) cho camera client."""
    return await use_case.detect_pose(image)
