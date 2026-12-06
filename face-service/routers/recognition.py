"""
Router Chấm công nhận diện 1:N và Xác thực 1:1 (Recognition & Verification)
"""
from typing import Annotated, Any, Dict
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile

from config import MARGIN_TOP1_TOP2, MATCH_THRESHOLD
from dependencies import get_recognition_use_case
from schemas import FaceRecognizeResponse, FaceVerifyResponse
from services.use_cases import RecognitionUseCase

router = APIRouter(tags=["Recognition"])


@router.post(
    "/v1/face/recognize",
    response_model=FaceRecognizeResponse,
    summary="Chấm công nhận diện 1:N (Face Recognition)",
)
async def recognize_face(
    image: Annotated[UploadFile, File(description="Ảnh chụp camera chấm công")],
    threshold: float = Query(MATCH_THRESHOLD, ge=0.0, le=1.0, description="Ngưỡng tương đồng cosine"),
    margin: float = Query(
        MARGIN_TOP1_TOP2, ge=0.0, le=1.0, description="Biên độ chênh lệch tối thiểu Top 1 - Top 2"
    ),
    check_liveness: bool = Query(True, description="Kiểm tra chống giả mạo liveness"),
    check_quality: bool = Query(True, description="Kiểm tra chất lượng ảnh"),
    use_case: RecognitionUseCase = Depends(get_recognition_use_case),
) -> FaceRecognizeResponse:
    """Nhận diện khuôn mặt chấm công 1:N."""
    return await use_case.recognize(
        image=image,
        threshold=threshold,
        margin=margin,
        check_liveness=check_liveness,
        check_quality=check_quality,
    )


@router.post(
    "/v1/face/verify",
    response_model=FaceVerifyResponse,
    summary="Xác thực khuôn mặt 1:1 theo mã NV (Face Verification)",
)
async def verify_face(
    image: Annotated[UploadFile, File(description="Ảnh chụp")],
    employee_id: Annotated[str, Form(description="Mã nhân viên cần đối soát")],
    threshold: float = Query(MATCH_THRESHOLD, description="Ngưỡng tương đồng"),
    check_liveness: bool = Query(True, description="Kiểm tra liveness"),
    use_case: RecognitionUseCase = Depends(get_recognition_use_case),
) -> FaceVerifyResponse:
    """Xác thực 1:1 khuôn mặt người trong ảnh có đúng là nhân viên `employee_id` hay không."""
    return await use_case.verify(
        image=image,
        employee_id=employee_id,
        threshold=threshold,
        check_liveness=check_liveness,
    )


@router.post("/v1/faces/identify")
async def identify_face(
    image: Annotated[UploadFile, File()],
    templates_json: Annotated[str, Form(alias="templates")],
    use_case: RecognitionUseCase = Depends(get_recognition_use_case),
) -> Dict[str, Any]:
    """So khớp khuôn mặt trực tiếp với danh sách templates gửi kèm."""
    return await use_case.identify_with_templates(image=image, templates_json=templates_json)
