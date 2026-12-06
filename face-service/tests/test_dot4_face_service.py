"""
Kiểm thử đơn vị & ASGI contract cho Face Service (Đợt 4) — hoàn toàn không cần tải model InsightFace thật.
Bao phủ: Use Cases (Enrollment, Recognition 1:N, Verification 1:1, Liveness/Pose), VectorIndex và Internal API Key Middleware.
"""
import asyncio
import json
import sys
import unittest
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
import numpy as np

FACE_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(FACE_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(FACE_SERVICE_DIR))

from app import create_app
from services.use_cases import EnrollmentUseCase, LivenessPoseUseCase, RecognitionUseCase
from services.vector_index import MemoryVectorIndex as VectorIndex


def make_unit_vector(seed_index: int, dim: int = 512) -> np.ndarray:
    vec = np.zeros(dim, dtype=np.float32)
    vec[seed_index % dim] = 1.0
    return vec


class FakeFace:
    def __init__(self, emb: np.ndarray, bbox: Optional[List[float]] = None):
        self.embedding = emb
        self.bbox = np.asarray(bbox or [10.0, 20.0, 110.0, 140.0], dtype=np.float32)


class FakeUpload:
    def __init__(self, payload: bytes = b"fake-jpeg"):
        self._payload = payload

    async def read(self, _size: int = -1) -> bytes:
        return self._payload


class FakeFaceEngine:
    """Engine giả cho kiểm thử không cần ONNX / InsightFace."""

    def __init__(
        self,
        *,
        faces_queue: Optional[List[List[FakeFace]]] = None,
        is_live: bool = True,
        quality_valid: bool = True,
        dominant_none: bool = False,
        ready: bool = True,
    ):
        self._faces_queue = list(faces_queue or [])
        self._is_live = is_live
        self._quality_valid = quality_valid
        self._dominant_none = dominant_none
        self._ready = ready
        self.initialized = False
        self.shutdown_called = False

    def initialize(self):
        self.initialized = True
        self._ready = True

    def shutdown(self):
        self.shutdown_called = True
        self._ready = False

    def is_ready(self) -> bool:
        return self._ready

    async def read_image_file(self, image: Any) -> np.ndarray:
        raw = await image.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Ảnh tải lên đang trống.")
        return np.zeros((160, 160, 3), dtype=np.uint8)

    def detect_faces(self, _decoded: np.ndarray) -> List[FakeFace]:
        if self._faces_queue:
            return self._faces_queue.pop(0)
        return []

    def detect_faces_pose_fast(self, _decoded: np.ndarray) -> List[Dict[str, Any]]:
        if not self._faces_queue:
            return []
        faces = self._faces_queue.pop(0)
        if not faces:
            return []
        # 5 điểm mốc đối xứng chính diện (right_eye, left_eye, nose, mouth_right, mouth_left)
        kps = np.asarray(
            [[55.0, 60.0], [105.0, 60.0], [80.0, 88.0], [62.0, 115.0], [98.0, 115.0]],
            dtype=np.float32,
        )
        return [{"bbox": f.bbox, "kps": kps, "det_score": 0.99} for f in faces]

    def select_dominant_face(self, faces: List[FakeFace]) -> Optional[FakeFace]:
        if self._dominant_none and len(faces) > 1:
            return None
        return faces[0] if faces else None

    def get_embedding(self, face: FakeFace) -> np.ndarray:
        return face.embedding

    def build_face_metadata(self, _decoded: np.ndarray, face: FakeFace) -> Dict[str, Any]:
        return {
            "box": [float(v) for v in face.bbox.tolist()],
            "pose": {"pose_en": "straight", "pose": "Chính diện", "pitch_deg": 0.0, "yaw_deg": 0.0, "roll_deg": 0.0},
            "quality": {
                "valid": self._quality_valid,
                "reasons": [] if self._quality_valid else ["Ảnh bị mờ"],
            },
            "liveness": {
                "is_live": self._is_live,
                "score": 0.95 if self._is_live else 0.12,
            },
        }


async def invoke_asgi(
    asgi_app: Any,
    method: str,
    path: str,
    *,
    headers: Optional[Dict[str, str]] = None,
    body: bytes = b"",
) -> Tuple[int, Dict[str, str], Any]:
    """Gọi trực tiếp FastAPI ASGI app không cần httpx hay mở port mạng."""
    raw_headers = [(k.lower().encode("latin-1"), v.encode("latin-1")) for k, v in (headers or {}).items()]
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("latin-1"),
        "query_string": b"",
        "headers": raw_headers,
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8001),
    }

    sent_body = False

    async def receive():
        nonlocal sent_body
        if not sent_body:
            sent_body = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    status_code = 500
    response_headers: Dict[str, str] = {}
    chunks: List[bytes] = []

    async def send(message: Dict[str, Any]):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
            for k, v in message.get("headers", []):
                response_headers[k.decode("latin-1").lower()] = v.decode("latin-1")
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await asgi_app(scope, receive, send)
    raw = b"".join(chunks).decode("utf-8")
    try:
        parsed = json.loads(raw) if raw else None
    except Exception:
        parsed = raw
    return status_code, response_headers, parsed


class Dot4FaceServiceUseCaseTests(unittest.TestCase):
    def test_enrollment_multi_angle_success_and_cross_angle_mismatch(self) -> None:
        v_main = make_unit_vector(1)
        v_near = (0.9 * make_unit_vector(1) + 0.4358899 * make_unit_vector(2)).astype(np.float32)
        v_near /= np.linalg.norm(v_near)

        engine_ok = FakeFaceEngine(faces_queue=[[FakeFace(v_main)], [FakeFace(v_near)]])
        index = VectorIndex()
        uc = EnrollmentUseCase(engine_ok, index)

        res = asyncio.run(
            uc.enroll_multi_angle({"straight": FakeUpload(), "left": FakeUpload()})
        )
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["total_vectors"], 2)
        self.assertEqual(len(res["average_embedding"]), 512)
        self.assertAlmostEqual(float(np.linalg.norm(np.asarray(res["average_embedding"]))), 1.0, places=4)

        # Khác người giữa 2 góc (vector trực giao -> dot = 0.0 < CROSS_ANGLE_MIN_SIMILARITY)
        engine_bad = FakeFaceEngine(faces_queue=[[FakeFace(make_unit_vector(1))], [FakeFace(make_unit_vector(9))]])
        uc_bad = EnrollmentUseCase(engine_bad, index)
        with self.assertRaises(HTTPException) as ctx:
            asyncio.run(uc_bad.enroll_multi_angle({"straight": FakeUpload(), "left": FakeUpload()}))
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("CROSS_ANGLE_IDENTITY_MISMATCH", str(ctx.exception.detail))

    def test_recognition_1_to_n_match_ambiguous_and_spoof(self) -> None:
        index = VectorIndex()
        u1_vec = make_unit_vector(0)
        u2_vec = (0.98 * make_unit_vector(0) + 0.199 * make_unit_vector(1)).astype(np.float32)
        u2_vec /= np.linalg.norm(u2_vec)
        index.sync_templates(
            [
                {"userId": "user-1", "employeeId": "GV001", "fullName": "GV A", "embedding": u1_vec.tolist()},
                {"userId": "user-2", "employeeId": "GV002", "fullName": "GV B", "embedding": u2_vec.tolist()},
            ]
        )

        # Top1-Top2 quá sát nhau (1.0 vs 0.98 -> gap 0.02 < margin 0.05) -> AMBIGUOUS_MATCH
        engine_amb = FakeFaceEngine(faces_queue=[[FakeFace(u1_vec)]])
        uc_amb = RecognitionUseCase(engine_amb, index)
        amb_res = asyncio.run(uc_amb.recognize(FakeUpload(), threshold=0.45, margin=0.05))
        self.assertFalse(amb_res.matched)
        self.assertTrue(any("AMBIGUOUS_MATCH" in r for r in amb_res.reasons))

        # Margin 0.01 -> khớp user-1 rõ ràng
        engine_ok = FakeFaceEngine(faces_queue=[[FakeFace(u1_vec)]])
        uc_ok = RecognitionUseCase(engine_ok, index)
        ok_res = asyncio.run(uc_ok.recognize(FakeUpload(), threshold=0.45, margin=0.01))
        self.assertTrue(ok_res.matched)
        self.assertEqual(ok_res.userId, "user-1")
        self.assertEqual(ok_res.employee_id, "GV001")

        # Spoof detected -> từ chối
        engine_spoof = FakeFaceEngine(faces_queue=[[FakeFace(u1_vec)]], is_live=False)
        uc_spoof = RecognitionUseCase(engine_spoof, index)
        spoof_res = asyncio.run(uc_spoof.recognize(FakeUpload(), threshold=0.45, margin=0.01, check_liveness=True))
        self.assertFalse(spoof_res.matched)
        self.assertFalse(spoof_res.liveness_passed)
        self.assertTrue(any("SPOOF_DETECTED" in r for r in spoof_res.reasons))

    def test_verify_1_to_1_and_extract_edge_cases(self) -> None:
        index = VectorIndex()
        v1 = make_unit_vector(5)
        index.add_user_template("GV005", v1.tolist(), full_name="GV 5", employee_id="GV005")

        engine = FakeFaceEngine(faces_queue=[[FakeFace(v1)], [FakeFace(v1)], []])
        rec_uc = RecognitionUseCase(engine, index)
        enr_uc = EnrollmentUseCase(engine, index)

        res_ok = asyncio.run(rec_uc.verify(FakeUpload(), employee_id="GV005", threshold=0.45))
        self.assertTrue(res_ok.matched)
        self.assertEqual(res_ok.employee_id, "GV005")

        res_wrong = asyncio.run(rec_uc.verify(FakeUpload(), employee_id="GV999", threshold=0.45))
        self.assertFalse(res_wrong.matched)
        self.assertTrue(any("EMPLOYEE_NOT_MATCH" in r for r in res_wrong.reasons))

        res_no_face = asyncio.run(enr_uc.extract_embedding(FakeUpload()))
        self.assertEqual(res_no_face["status"], "no_face")

    def test_asgi_internal_api_key_auth_and_faiss_sync_contract(self) -> None:
        fake_engine = FakeFaceEngine(ready=True)
        fresh_index = VectorIndex()
        test_app = create_app(
            engine=fake_engine,
            index=fresh_index,
            init_engine_on_startup=False,
            internal_api_key="dot4-secret-key",
            require_internal_api_key=True,
        )

        # /health không yêu cầu internal API key
        status, _, body = asyncio.run(invoke_asgi(test_app, "GET", "/health"))
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ok")
        self.assertTrue(body["ready"])

        # /v1/faiss/stats thiếu key -> 401
        status_no_key, _, _ = asyncio.run(invoke_asgi(test_app, "GET", "/v1/faiss/stats"))
        self.assertEqual(status_no_key, 401)

        # /v1/faiss/stats sai key -> 401
        status_bad_key, _, _ = asyncio.run(
            invoke_asgi(test_app, "GET", "/v1/faiss/stats", headers={"x-internal-api-key": "wrong"})
        )
        self.assertEqual(status_bad_key, 401)

        # /v1/faiss/sync với key hợp lệ -> 200 và cập nhật RAM index
        sync_payload = json.dumps(
            {
                "templates": [
                    {
                        "userId": "u-sync-1",
                        "employeeId": "GV100",
                        "fullName": "GV Sync",
                        "embedding": make_unit_vector(3).tolist(),
                    }
                ]
            }
        ).encode("utf-8")
        status_sync, _, sync_body = asyncio.run(
            invoke_asgi(
                test_app,
                "POST",
                "/v1/faiss/sync",
                headers={"x-internal-api-key": "dot4-secret-key", "content-type": "application/json"},
                body=sync_payload,
            )
        )
        self.assertEqual(status_sync, 200)
        self.assertEqual(sync_body["data"]["total_users"], 1)
        self.assertEqual(sync_body["data"]["total_vectors"], 1)

        # Fail-closed khi bật require_internal_api_key=True nhưng thiếu key cấu hình -> 503
        fail_closed_app = create_app(
            engine=fake_engine,
            index=VectorIndex(),
            init_engine_on_startup=False,
            internal_api_key="",
            require_internal_api_key=True,
        )
        status_503, _, _ = asyncio.run(invoke_asgi(fail_closed_app, "GET", "/v1/faiss/stats"))
        self.assertEqual(status_503, 503)

    def test_liveness_pose_use_case_and_lifespan_lifecycle(self) -> None:
        vec = make_unit_vector(4)
        engine = FakeFaceEngine(faces_queue=[[FakeFace(vec)], [FakeFace(vec)], []], is_live=True)
        lp_uc = LivenessPoseUseCase(engine)

        live_res = asyncio.run(lp_uc.check_liveness(FakeUpload()))
        self.assertIn("is_live", live_res)
        self.assertIn("score", live_res)

        pose_res = asyncio.run(lp_uc.detect_pose(FakeUpload()))
        self.assertEqual(pose_res["status"], "face_detected")
        self.assertTrue(pose_res["face_detected"])
        self.assertIn("detectedPose", pose_res)
        self.assertIn("landmarks", pose_res)

        no_face_pose = asyncio.run(lp_uc.detect_pose(FakeUpload()))
        self.assertEqual(no_face_pose["status"], "no_face")
        self.assertFalse(no_face_pose["face_detected"])

        # Kiểm tra lifespan quản lý vòng đời FaceEngine không cần singleton toàn cục
        lifecycle_engine = FakeFaceEngine(ready=False)
        lifecycle_app = create_app(
            engine=lifecycle_engine,
            index=VectorIndex(),
            init_engine_on_startup=True,
            internal_api_key="k",
            require_internal_api_key=False,
        )

        async def run_lifespan():
            async with lifecycle_app.router.lifespan_context(lifecycle_app):
                self.assertTrue(lifecycle_engine.initialized)
                self.assertTrue(lifecycle_app.state.container.face_engine.is_ready())

        asyncio.run(run_lifespan())
        self.assertTrue(lifecycle_engine.shutdown_called)


if __name__ == "__main__":
    unittest.main()
