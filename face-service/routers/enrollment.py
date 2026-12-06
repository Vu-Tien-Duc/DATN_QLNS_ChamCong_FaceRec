"""
Router Đăng ký khuôn mặt đa góc và trích xuất vector ArcFace (Enrollment)
"""
from typing import Annotated, Any, Dict, Optional
from fastapi import APIRouter, Depends, File, Form, UploadFile

from dependencies import get_enrollment_use_case
from services.use_cases import EnrollmentUseCase

router = APIRouter(tags=["Enrollment"])


@router.post("/v1/face/enroll")
async def enroll_single_face(
    image: Annotated[UploadFile, File()],
    employee_id: Annotated[str, Form()],
    full_name: Annotated[Optional[str], Form()] = None,
    use_case: EnrollmentUseCase = Depends(get_enrollment_use_case),
) -> Dict[str, Any]:
    """Đăng ký khuôn mặt đơn lẻ và trích xuất vector ArcFace 512D."""
    return await use_case.enroll_single(image=image, employee_id=employee_id, full_name=full_name)


@router.post("/v1/face/enroll-multi-angle")
async def enroll_multi_angle(
    image_straight: Optional[UploadFile] = File(None),
    image_left: Optional[UploadFile] = File(None),
    image_right: Optional[UploadFile] = File(None),
    image_up: Optional[UploadFile] = File(None),
    image_down: Optional[UploadFile] = File(None),
    image: Optional[UploadFile] = File(None),
    employee_id: Optional[str] = Form(None),
    full_name: Optional[str] = Form(None),
    use_case: EnrollmentUseCase = Depends(get_enrollment_use_case),
) -> Dict[str, Any]:
    """Đăng ký 5 góc khuôn mặt (Chính diện, Trái, Phải, Ngửa lên, Cúi xuống) kèm kiểm tra đồng nhất danh tính chéo."""
    _ = (employee_id, full_name)
    return await use_case.enroll_multi_angle(
        {
            "straight": image_straight or image,
            "left": image_left,
            "right": image_right,
            "up": image_up,
            "down": image_down,
        }
    )


@router.post("/v1/faces/extract")
async def extract_face(
    image: Annotated[UploadFile, File()],
    use_case: EnrollmentUseCase = Depends(get_enrollment_use_case),
) -> Dict[str, Any]:
    """Trích xuất vector ArcFace 512D kèm góc pose và chất lượng."""
    return await use_case.extract_embedding(image)
