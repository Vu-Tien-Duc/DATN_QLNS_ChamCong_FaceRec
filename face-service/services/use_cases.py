"""
Use Cases nghiệp vụ cho Face Service: Enrollment, Recognition 1:N, Verification 1:1, Liveness & Pose.
Tách hoàn toàn khỏi FastAPI router và không phụ thuộc singleton ngầm để dễ kiểm thử không cần model thật.
"""
import asyncio
import json
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, UploadFile
import numpy as np

from config import (
    CROSS_ANGLE_MIN_SIMILARITY,
    MARGIN_TOP1_TOP2,
    MATCH_THRESHOLD,
    MAX_TEMPLATES,
    MAX_TEMPLATES_JSON_BYTES,
)
from schemas import BoundingBoxDict, CandidateItem, FaceRecognizeResponse, FaceVerifyResponse
from services.liveness import FaceQualityChecker, LivenessChecker
from services.pose_estimator import HeadPose3DEstimator


class EnrollmentUseCase:
    """Điều phối đăng ký khuôn mặt đơn góc / 5 góc và trích xuất vector 512D."""

    POSE_LABELS = {
        "straight": "góc chính diện",
        "left": "góc nghiêng trái",
        "right": "góc nghiêng phải",
        "up": "góc ngửa lên",
        "down": "góc cúi xuống",
    }

    def __init__(self, engine: Any, index: Any):
        self._engine = engine
        self._index = index

    def validate_enrollment_face(self, decoded: np.ndarray, faces: list, label: str = "ảnh"):
        """Kiểm tra chặt chẽ 1 khuôn mặt duy nhất, liveness và chất lượng ảnh trước khi trích xuất vector đăng ký."""
        if not faces:
            raise HTTPException(status_code=400, detail=f"FACE_NOT_FOUND: Không tìm thấy khuôn mặt trong {label}.")

        primary = self._engine.select_dominant_face(faces)
        if primary is None and len(faces) > 1:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"MULTIPLE_FACES: Phát hiện nhiều khuôn mặt cùng kích thước trong {label}. "
                    "Vui lòng chỉ để 1 người trong khung hình."
                ),
            )

        face = primary or faces[0]
        meta = self._engine.build_face_metadata(decoded, face)

        if not LivenessChecker.is_live_metadata(meta):
            raise HTTPException(
                status_code=400,
                detail=f"SPOOF_DETECTED: {label.capitalize()} có dấu hiệu ảnh in / màn hình hoặc không phải người thật.",
            )

        if not meta["quality"].get("valid", True):
            reasons = "; ".join(meta["quality"].get("reasons", [])) or "chất lượng ảnh kém"
            raise HTTPException(
                status_code=400,
                detail=f"POOR_QUALITY: {label.capitalize()} không đạt chuẩn ({reasons}).",
            )

        emb = self._engine.get_embedding(face)
        return emb, meta

    async def enroll_single(
        self,
        image: UploadFile,
        employee_id: str,
        full_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)
        emb, meta = self.validate_enrollment_face(decoded, faces, "ảnh đăng ký")

        self._index.add_user_template(
            user_id=employee_id,
            embedding=emb.tolist(),
            full_name=full_name,
            employee_id=employee_id,
        )

        return {
            "success": True,
            "employee_id": employee_id,
            "full_name": full_name,
            "face_detected": True,
            "embedding": emb.tolist(),
            **meta,
        }

    async def enroll_multi_angle(self, angle_files: Dict[str, Optional[UploadFile]]) -> Dict[str, Any]:
        submitted = {k: v for k, v in angle_files.items() if v is not None}
        if not submitted:
            raise HTTPException(status_code=400, detail="Vui lòng tải lên ít nhất một ảnh khuôn mặt.")

        results: Dict[str, Any] = {}
        embeddings_by_pose: Dict[str, np.ndarray] = {}

        for pose_key, img_file in submitted.items():
            decoded = await self._engine.read_image_file(img_file)
            faces = await asyncio.to_thread(self._engine.detect_faces, decoded)
            emb, meta = self.validate_enrollment_face(
                decoded,
                faces,
                self.POSE_LABELS.get(pose_key, pose_key),
            )
            embeddings_by_pose[pose_key] = emb
            results[pose_key] = {
                "status": "success",
                "embedding": emb.tolist(),
                **meta,
            }

        # Kiểm tra Cross-Angle Consistency: mọi góc phụ phải khớp cùng 1 người với góc chuẩn
        ref_pose = "straight" if "straight" in embeddings_by_pose else next(iter(embeddings_by_pose))
        ref_vec = embeddings_by_pose[ref_pose]
        for pose_key, emb in embeddings_by_pose.items():
            if pose_key == ref_pose:
                continue
            cross_sim = float(np.dot(ref_vec, emb))
            results[pose_key]["cross_angle_similarity"] = round(cross_sim, 4)
            if cross_sim < CROSS_ANGLE_MIN_SIMILARITY:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"CROSS_ANGLE_IDENTITY_MISMATCH: Ảnh {self.POSE_LABELS.get(pose_key, pose_key)} "
                        f"không cùng một người với {self.POSE_LABELS.get(ref_pose, ref_pose)} "
                        f"(độ tương đồng {cross_sim:.3f} < {CROSS_ANGLE_MIN_SIMILARITY})."
                    ),
                )

        registered_vectors = [emb.tolist() for emb in embeddings_by_pose.values()]
        avg_embedding = None
        if registered_vectors:
            vecs_arr = np.asarray(registered_vectors, dtype=np.float32)
            mean_vec = np.mean(vecs_arr, axis=0)
            norm = np.linalg.norm(mean_vec)
            if norm > 0:
                mean_vec = mean_vec / norm
            avg_embedding = mean_vec.tolist()

        return {
            "status": "success",
            "processedAngles": list(results.keys()),
            "angles": results,
            "average_embedding": avg_embedding,
            "total_vectors": len(registered_vectors),
        }

    async def extract_embedding(self, image: UploadFile) -> Dict[str, Any]:
        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)
        if not faces:
            return {"status": "no_face", "faceCount": 0, "embedding": None}

        primary_face = self._engine.select_dominant_face(faces)
        if primary_face is None and len(faces) > 1:
            return {"status": "multiple_faces", "faceCount": len(faces), "embedding": None}

        face = primary_face or faces[0]
        emb = self._engine.get_embedding(face)
        meta = self._engine.build_face_metadata(decoded, face)

        return {
            "status": "face_detected",
            "faceCount": 1,
            **meta,
            "embedding": emb.tolist(),
            "embeddingDimensions": int(emb.size),
        }


class RecognitionUseCase:
    """Điều phối nhận diện khuôn mặt 1:N, xác thực 1:1 và nhận diện nhanh RAM."""

    def __init__(self, engine: Any, index: Any):
        self._engine = engine
        self._index = index

    @staticmethod
    def _to_bbox_dict(box: List[Any]) -> BoundingBoxDict:
        return BoundingBoxDict(
            x=int(box[0]),
            y=int(box[1]),
            width=int(box[2] - box[0]),
            height=int(box[3] - box[1]),
        )

    async def recognize(
        self,
        image: UploadFile,
        threshold: float = MATCH_THRESHOLD,
        margin: float = MARGIN_TOP1_TOP2,
        check_liveness: bool = True,
        check_quality: bool = True,
    ) -> FaceRecognizeResponse:
        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)

        if not faces:
            return FaceRecognizeResponse(
                matched=False,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=False,
                liveness_score=0.0,
                reasons=["FACE_NOT_FOUND: Không tìm thấy khuôn mặt trong ảnh."],
            )

        primary_face = self._engine.select_dominant_face(faces)
        if primary_face is None and len(faces) > 1:
            return FaceRecognizeResponse(
                matched=False,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=False,
                liveness_score=0.0,
                reasons=["MULTIPLE_FACES: Phát hiện nhiều người trong khung hình chấm công."],
            )

        face = primary_face or faces[0]
        meta = self._engine.build_face_metadata(decoded, face)
        bbox_dict = self._to_bbox_dict(meta["box"])

        reasons: List[str] = []
        liveness_metadata = meta.get("liveness")
        liveness_score = (
            float(liveness_metadata.get("score", 0.0))
            if isinstance(liveness_metadata, dict)
            else 0.0
        )
        liveness_passed = not check_liveness or LivenessChecker.is_live_metadata(meta)
        if check_liveness and not liveness_passed:
            reasons.append(f"SPOOF_DETECTED: Phát hiện ảnh giả mạo hoặc màn hình (Score: {liveness_score})")

        quality_passed = True
        if check_quality and not meta["quality"].get("valid", True):
            quality_passed = False
            reasons.extend(meta["quality"].get("reasons", []))

        if not liveness_passed or not quality_passed:
            return FaceRecognizeResponse(
                matched=False,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=liveness_passed,
                liveness_score=liveness_score,
                candidates=[],
                face_box=bbox_dict,
                reasons=reasons or ["FACE_CHECK_FAILED: Ảnh không đạt kiểm tra Liveness hoặc chất lượng."],
            )

        query_emb = self._engine.get_embedding(face)
        candidates_raw = self._index.search(query_emb, top_k=5)
        candidates = [CandidateItem(**c) for c in candidates_raw]

        if not candidates:
            return FaceRecognizeResponse(
                matched=False,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=liveness_passed,
                liveness_score=liveness_score,
                face_box=bbox_dict,
                candidates=[],
                reasons=reasons or ["NO_MATCH: Chưa có dữ liệu nhân sự trong hệ thống."],
            )

        best_match = candidates[0]
        is_matched = bool(best_match.similarity >= threshold and liveness_passed and quality_passed)

        # Kiểm tra Margin Top 1 - Top 2 chống nhận diện nhầm người
        if is_matched and len(candidates) > 1:
            second_match = candidates[1]
            if second_match.userId != best_match.userId and second_match.employee_id != best_match.employee_id:
                top_gap = best_match.similarity - second_match.similarity
                if top_gap < margin:
                    is_matched = False
                    reasons.append(
                        f"AMBIGUOUS_MATCH: Độ chênh lệch giữa Top 1 ({best_match.similarity:.3f}) và "
                        f"Top 2 ({second_match.similarity:.3f}) là {top_gap:.3f} < ngưỡng {margin}. "
                        "Hệ thống từ chối để chống nhận diện nhầm người."
                    )

        if not is_matched and best_match.similarity < threshold:
            reasons.append("Khuôn mặt không khớp với hồ sơ nhân sự nào.")

        return FaceRecognizeResponse(
            matched=is_matched,
            employee_id=best_match.employee_id if is_matched else None,
            userId=best_match.userId if is_matched else None,
            full_name=best_match.full_name if is_matched else None,
            similarity=best_match.similarity,
            threshold=threshold,
            liveness_passed=liveness_passed,
            liveness_score=liveness_score,
            candidates=candidates,
            face_box=bbox_dict,
            reasons=reasons,
        )

    async def verify(
        self,
        image: UploadFile,
        employee_id: str,
        threshold: float = MATCH_THRESHOLD,
        check_liveness: bool = True,
    ) -> FaceVerifyResponse:
        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)

        if not faces:
            return FaceVerifyResponse(
                matched=False,
                employee_id=employee_id,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=False,
                liveness_score=0.0,
                reasons=["FACE_NOT_FOUND: Không tìm thấy khuôn mặt trong ảnh."],
            )

        primary_face = self._engine.select_dominant_face(faces)
        if primary_face is None and len(faces) > 1:
            return FaceVerifyResponse(
                matched=False,
                employee_id=employee_id,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=False,
                liveness_score=0.0,
                reasons=["MULTIPLE_FACES: Phát hiện nhiều người trong khung hình."],
            )

        face = primary_face or faces[0]
        meta = self._engine.build_face_metadata(decoded, face)
        bbox_dict = self._to_bbox_dict(meta["box"])

        reasons: List[str] = []
        liveness_metadata = meta.get("liveness")
        liveness_score = (
            float(liveness_metadata.get("score", 0.0))
            if isinstance(liveness_metadata, dict)
            else 0.0
        )
        liveness_passed = not check_liveness or LivenessChecker.is_live_metadata(meta)
        if check_liveness and not liveness_passed:
            reasons.append("SPOOF_DETECTED: Phát hiện ảnh giả mạo.")

        query_emb = self._engine.get_embedding(face)
        matched_candidate = self._index.verify_user(employee_id, query_emb)

        if not matched_candidate:
            return FaceVerifyResponse(
                matched=False,
                employee_id=employee_id,
                similarity=0.0,
                threshold=threshold,
                liveness_passed=liveness_passed,
                liveness_score=liveness_score,
                face_box=bbox_dict,
                reasons=reasons or ["EMPLOYEE_NOT_MATCH: Không khớp với mã nhân viên yêu cầu."],
            )

        similarity = matched_candidate["similarity"]
        is_matched = bool(similarity >= threshold and liveness_passed)

        return FaceVerifyResponse(
            matched=is_matched,
            employee_id=employee_id,
            full_name=matched_candidate.get("full_name"),
            similarity=similarity,
            threshold=threshold,
            liveness_passed=liveness_passed,
            liveness_score=liveness_score,
            face_box=bbox_dict,
            reasons=reasons,
        )

    async def identify_with_templates(self, image: UploadFile, templates_json: str) -> Dict[str, Any]:
        if len(templates_json.encode("utf-8")) > MAX_TEMPLATES_JSON_BYTES:
            raise HTTPException(status_code=413, detail="templates payload exceeds size limit.")
        try:
            raw_templates = await asyncio.to_thread(json.loads, templates_json)
        except Exception as e:
            raise HTTPException(status_code=400, detail="templates phải là chuỗi JSON hợp lệ.") from e

        if isinstance(raw_templates, list) and len(raw_templates) > MAX_TEMPLATES:
            raise HTTPException(status_code=413, detail="templates count exceeds limit.")
        if not isinstance(raw_templates, list) or not raw_templates:
            raise HTTPException(status_code=400, detail="templates không được rỗng.")

        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)
        if not faces:
            return {"status": "no_face", "faceCount": 0, "matched": False, "match": None}

        primary_face = self._engine.select_dominant_face(faces)
        if primary_face is None and len(faces) > 1:
            return {
                "status": "multiple_faces",
                "faceCount": len(faces),
                "matched": False,
                "match": None,
                "reasons": ["MULTIPLE_FACES: Phát hiện nhiều người trong khung hình."],
            }

        face = primary_face or faces[0]
        bbox = face.bbox.astype(float).tolist() if hasattr(face, "bbox") else [0, 0, 0, 0]
        liveness_res = LivenessChecker.check_liveness(decoded, bbox)
        if not liveness_res.get("is_live", False):
            return {
                "status": "spoof_detected",
                "faceCount": len(faces),
                "matched": False,
                "match": None,
                "liveness": liveness_res,
                "reasons": ["SPOOF_DETECTED"],
            }

        query_emb = self._engine.get_embedding(face)
        expected_dim = int(query_emb.shape[0])

        user_ids = []
        matrix_rows = []
        for t in raw_templates:
            uid = str(t.get("userId", "")).strip()
            emb = t.get("embedding")
            if uid and isinstance(emb, list) and len(emb) == expected_dim:
                user_ids.append(uid)
                matrix_rows.append(emb)

        if not matrix_rows:
            raise HTTPException(status_code=400, detail=f"Không có vector mẫu hợp lệ {expected_dim} chiều.")

        candidates = np.asarray(matrix_rows, dtype=np.float32)
        valid_mask = np.isfinite(candidates).all(axis=1)
        if not valid_mask.any():
            raise HTTPException(status_code=400, detail="No finite candidate embeddings.")
        candidates = candidates[valid_mask]
        user_ids = [uid for uid, ok in zip(user_ids, valid_mask) if ok]
        norms = np.linalg.norm(candidates, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        normalized_candidates = candidates / norms

        scores = np.dot(normalized_candidates, query_emb)
        best_idx = int(np.argmax(scores))
        best_score = float(scores[best_idx])
        matched = best_score >= MATCH_THRESHOLD

        meta = self._engine.build_face_metadata(decoded, face)

        return {
            "status": "matched" if matched else "no_match",
            "faceCount": 1,
            **meta,
            "matched": matched,
            "match": {
                "userId": user_ids[best_idx] if matched else None,
                "score": round(best_score, 4),
                "threshold": MATCH_THRESHOLD,
            },
        }

    async def identify_faiss(self, image: UploadFile) -> Dict[str, Any]:
        if self._index.size() == 0:
            return {
                "status": "no_index",
                "message": "Bộ nhớ RAM chưa có vector nào. Cần đồng bộ dữ liệu trước.",
                "matched": False,
                "match": None,
            }

        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)
        if not faces:
            return {"status": "no_face", "faceCount": 0, "matched": False, "match": None}

        primary_face = self._engine.select_dominant_face(faces)
        if primary_face is None and len(faces) > 1:
            return {"status": "multiple_faces", "faceCount": len(faces), "matched": False, "match": None}

        face = primary_face or faces[0]
        query_emb = self._engine.get_embedding(face)
        meta = self._engine.build_face_metadata(decoded, face)

        candidates = self._index.search(query_emb, top_k=1)
        if not candidates:
            return {
                "status": "no_match",
                "faceCount": 1,
                **meta,
                "matched": False,
                "match": None,
            }

        best = candidates[0]
        matched = bool(
            best["similarity"] >= MATCH_THRESHOLD and LivenessChecker.is_live_metadata(meta)
        )

        return {
            "status": "matched" if matched else "no_match",
            "faceCount": 1,
            **meta,
            "matched": matched,
            "match": {
                "userId": best["userId"] if matched else None,
                "employee_id": best["employee_id"] if matched else None,
                "score": best["similarity"],
                "threshold": MATCH_THRESHOLD,
            },
            "searchEngine": "NumPy_Vectorized_RAM",
        }


class LivenessPoseUseCase:
    """Điều phối kiểm tra liveness độc lập và ước lượng tư thế 3D Euler."""

    def __init__(self, engine: Any):
        self._engine = engine

    async def check_liveness(self, image: UploadFile) -> Dict[str, Any]:
        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces, decoded)
        if not faces:
            raise HTTPException(status_code=400, detail="Không tìm thấy khuôn mặt trong ảnh.")

        face = self._engine.select_dominant_face(faces) or faces[0]
        box = [round(float(v), 2) for v in np.asarray(face.bbox, dtype=np.float32).tolist()]
        return LivenessChecker.check_liveness(decoded, box)

    async def detect_pose(self, image: UploadFile) -> Dict[str, Any]:
        decoded = await self._engine.read_image_file(image)
        faces = await asyncio.to_thread(self._engine.detect_faces_pose_fast, decoded)
        if not faces:
            return {"status": "no_face", "face_detected": False, "faceCount": 0, "detectedPose": None}

        faces_sorted = sorted(
            faces,
            key=lambda f: float((f["bbox"][2] - f["bbox"][0]) * (f["bbox"][3] - f["bbox"][1])),
            reverse=True,
        )
        face = faces_sorted[0]
        box = [round(float(v), 2) for v in np.asarray(face["bbox"], dtype=np.float32).tolist()]
        kps = face.get("kps")
        pose_result = HeadPose3DEstimator.calculate_euler_angles(kps)
        quality_result = FaceQualityChecker.check_quality(decoded, box)

        landmarks_dict = None
        if kps is not None and len(kps) >= 5:
            landmarks_dict = {
                "right_eye": {"x": round(float(kps[0][0]), 2), "y": round(float(kps[0][1]), 2)},
                "left_eye": {"x": round(float(kps[1][0]), 2), "y": round(float(kps[1][1]), 2)},
                "nose_tip": {"x": round(float(kps[2][0]), 2), "y": round(float(kps[2][1]), 2)},
                "mouth_right": {"x": round(float(kps[3][0]), 2), "y": round(float(kps[3][1]), 2)},
                "mouth_left": {"x": round(float(kps[4][0]), 2), "y": round(float(kps[4][1]), 2)},
            }

        return {
            "status": "face_detected",
            "face_detected": True,
            "faceCount": len(faces),
            "box": box,
            "detectionScore": round(float(face.get("det_score", 0.99)), 4),
            "detectedPose": pose_result["pose_en"],
            "detectedPoseVi": pose_result["pose"],
            "pose": pose_result,
            "pitch": pose_result["pitch_deg"],
            "yaw": pose_result["yaw_deg"],
            "roll": pose_result["roll_deg"],
            "landmarks": landmarks_dict,
            "quality": quality_result,
        }
