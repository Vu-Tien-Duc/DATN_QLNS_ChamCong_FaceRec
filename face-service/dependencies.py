"""
Container quản lý vòng đời phụ thuộc (FaceEngine, VectorIndex và các Use Case) tại composition root.
Tránh router truy cập trực tiếp vào singleton ngầm ở mức module.
"""
from typing import Any
from fastapi import Request

from services.use_cases import EnrollmentUseCase, LivenessPoseUseCase, RecognitionUseCase


class FaceServiceContainer:
    """Tập trung toàn bộ phụ thuộc runtime của Face Service gắn với vòng đời ứng dụng FastAPI."""

    def __init__(self, face_engine: Any, vector_index: Any):
        self.face_engine = face_engine
        self.vector_index = vector_index
        self.enrollment_use_case = EnrollmentUseCase(face_engine, vector_index)
        self.recognition_use_case = RecognitionUseCase(face_engine, vector_index)
        self.liveness_pose_use_case = LivenessPoseUseCase(face_engine)


def get_container(request: Request) -> FaceServiceContainer:
    return request.app.state.container


def get_face_engine(request: Request) -> Any:
    return get_container(request).face_engine


def get_vector_index(request: Request) -> Any:
    return get_container(request).vector_index


def get_enrollment_use_case(request: Request) -> EnrollmentUseCase:
    return get_container(request).enrollment_use_case


def get_recognition_use_case(request: Request) -> RecognitionUseCase:
    return get_container(request).recognition_use_case


def get_liveness_pose_use_case(request: Request) -> LivenessPoseUseCase:
    return get_container(request).liveness_pose_use_case
