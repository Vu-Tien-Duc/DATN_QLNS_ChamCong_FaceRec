"""
Bộ kiểm thử tự động cho Face Recognition Service (Python FastAPI / NumPy Vector Index).
Chạy độc lập không yêu cầu GPU hay nạp model ONNX nặng.
"""
import compileall
import os
import sys
import unittest
from pathlib import Path

FACE_SERVICE_DIR = Path(__file__).resolve().parent.parent
if str(FACE_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(FACE_SERVICE_DIR))

import numpy as np
from pydantic import ValidationError

from schemas import (
    AddTemplateRequest,
    BoundingBoxDict,
    FaceRecognizeResponse,
    RemoveRequest,
    SyncRequest,
    TemplateItem,
)
from services.vector_index import MemoryVectorIndex


class TestFaceServiceSyntaxAndSchemas(unittest.TestCase):
    def test_compile_all_python_sources(self):
        """Toàn bộ tệp Python trong face-service phải biên dịch không có lỗi cú pháp."""
        ok = compileall.compile_dir(
            str(FACE_SERVICE_DIR),
            quiet=1,
            force=False,
        )
        self.assertTrue(ok)

    def test_pydantic_schemas_validation(self):
        """Pydantic schemas kiểm tra đúng định dạng và ràng buộc đầu vào."""
        box = BoundingBoxDict(x=10, y=20, width=120, height=140)
        resp = FaceRecognizeResponse(
            matched=True,
            employee_id="CB001",
            userId="u-1",
            full_name="Nguyễn Văn A",
            similarity=0.82,
            threshold=0.45,
            liveness_passed=True,
            liveness_score=0.95,
            face_box=box,
        )
        self.assertTrue(resp.matched)
        self.assertEqual(resp.face_box.width, 120)

        sync_req = SyncRequest(
            templates=[TemplateItem(userId="u-1", embedding=[0.1] * 512, employeeId="CB001")]
        )
        self.assertEqual(len(sync_req.templates), 1)

        add_req = AddTemplateRequest(userId="u-2", embedding=[0.2] * 512)
        self.assertEqual(add_req.userId, "u-2")

        rem_req = RemoveRequest(userId="u-1")
        self.assertEqual(rem_req.userId, "u-1")

        with self.assertRaises(ValidationError):
            RemoveRequest(userId="")


class TestMemoryVectorIndex(unittest.TestCase):
    def setUp(self):
        self.index = MemoryVectorIndex(dimension=512)
        self.vec_a = np.zeros(512, dtype=np.float32)
        self.vec_a[0] = 1.0
        self.vec_b = np.zeros(512, dtype=np.float32)
        self.vec_b[1] = 1.0

    def test_sync_search_verify_and_remove(self):
        stats = self.index.sync_templates([
            {
                "userId": "u-a",
                "employeeId": "CB001",
                "fullName": "Giảng Viên A",
                "embedding": self.vec_a.tolist(),
            },
            {
                "userId": "u-b",
                "employeeId": "CB002",
                "fullName": "Giảng Viên B",
                "embedding": self.vec_b.tolist(),
            },
        ])
        self.assertEqual(stats["total_users"], 2)
        self.assertEqual(stats["total_vectors"], 2)

        # Tìm kiếm gần nhất với vec_a
        query = self.vec_a.copy()
        query[2] = 0.05
        candidates = self.index.search(query, top_k=2)
        self.assertEqual(len(candidates), 2)
        self.assertEqual(candidates[0]["userId"], "u-a")
        self.assertGreater(candidates[0]["similarity"], 0.99)
        self.assertEqual(candidates[1]["userId"], "u-b")

        # Xác minh 1:1
        verified = self.index.verify_user("u-a", query)
        self.assertIsNotNone(verified)
        self.assertGreater(verified["similarity"], 0.99)

        # Xóa người dùng u-a
        after_remove = self.index.remove_user("u-a")
        self.assertEqual(after_remove["total_users"], 1)
        self.assertEqual(self.index.users_count(), 1)

    def test_reject_invalid_or_nan_query_vectors(self):
        self.index.sync_templates([
            {"userId": "u-a", "employeeId": "CB001", "fullName": "A", "embedding": self.vec_a.tolist()}
        ])
        bad_nan = np.full(512, np.nan, dtype=np.float32)
        bad_zero = np.zeros(512, dtype=np.float32)
        bad_dim = np.ones(128, dtype=np.float32)

        self.assertEqual(self.index.search(bad_nan), [])
        self.assertEqual(self.index.search(bad_zero), [])
        self.assertEqual(self.index.search(bad_dim), [])


if __name__ == "__main__":
    unittest.main()
