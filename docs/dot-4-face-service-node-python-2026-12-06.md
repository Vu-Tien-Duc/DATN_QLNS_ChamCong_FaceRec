# Báo Cáo Nghiệm Thu Đợt 4 — Face Service và Luồng Node ↔ Python

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 3 `refactor/dot-3-cham-cong-queue-cron` (`e07edd2`)
- **Nhánh làm việc:** `refactor/dot-4-face-service-node-python`
- **Phạm vi:** `face-service/app.py`, `face-service/dependencies.py`, `face-service/services/use_cases.py`, `face-service/routers/*.py`, `face-service/tests/test_dot4_face_service.py`, `server/services/khuonMat/hopDongDichVuKhuonMat.js`, `server/services/khuonMat/ketNoiDichVuKhuonMat.js`, `server/services/chamCong/nhanDienKhuonMat.service.js`, `server/controllers/khuonMat.controller.js`, `server/tests/dot4FaceContractAndSecurity.test.js`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Python FastAPI Face Service (`face-service/`)
1. **Tách Use Case rõ ràng khỏi Router HTTP (`face-service/services/use_cases.py`):**
   - `EnrollmentUseCase`: điều phối `extract_embedding` và `enroll_multi_angle` (5 góc chụp, kiểm tra chất lượng, đối chiếu độ tương đồng chéo giữa các góc ≥ `0.35`, chuẩn hóa L2 vector trung bình, tự cập nhật RAM vector index).
   - `RecognitionUseCase`: điều phối nhận diện 1:N (`recognize` — kiểm tra liveness, phát hiện nhiều người, biên độ Top1-Top2 `AMBIGUOUS_MATCH`), xác minh 1:1 (`verify`) và nhận diện theo danh sách mẫu truyền vào (`identify_with_templates`).
   - `LivenessPoseUseCase`: điều phối kiểm tra người thật (`check_liveness`) và ước lượng tư thế đầu 3D Euler (`detect_pose`).
2. **Quản lý vòng đời phụ thuộc tại Composition Root / Lifespan (`face-service/dependencies.py`, `face-service/app.py`):**
   - Tạo `FaceServiceContainer` gắn vào `app.state.container` cùng các FastAPI `Depends(...)` provider (`get_container`, `get_face_engine`, `get_vector_index`, `get_enrollment_use_case`, `get_recognition_use_case`, `get_liveness_pose_use_case`).
   - Tạo nhà máy `create_app(engine=None, index=None, init_engine_on_startup=True, internal_api_key=None, require_internal_api_key=None)` quản lý `engine.initialize()` / `engine.shutdown()` trong `lifespan`, đồng thời giữ tương thích ngược cho biến module `app = create_app()` và `face_engine` / `vector_index` / `model`.
   - Loại bỏ **100% (10 → 0)** import singleton ngầm ở mức module khỏi toàn bộ 6 router (`health.py`, `liveness.py`, `pose.py`, `enrollment.py`, `recognition.py`, `faiss.py`). Các router chỉ còn xử lý định tuyến HTTP, validation tham số/schema và ủy thác sang Use Case qua `Depends(...)`.

### 1.2 Hợp Đồng Hai Chiều Node.js ↔ Python (`v2.5.0`)
1. **Chuẩn hóa hợp đồng trong `server/services/khuonMat/hopDongDichVuKhuonMat.js`:**
   - **Phiên bản:** `FACE_CONTRACT_VERSION = '2.5.0'`
   - **Header xác thực nội bộ:** `x-internal-api-key` (Fail-closed `503` khi bật bắt buộc nhưng thiếu key phía Python; từ chối `401` khi thiếu/sai key).
   - **Danh sách endpoint chuẩn (`FACE_ENDPOINTS`):**
     - `GET /health` (công khai nội bộ, không yêu cầu internal API key)
     - `POST /v1/faces/extract`
     - `POST /v1/face/detect-pose`
     - `POST /v1/face/enroll-multi-angle`
     - `POST /v1/face/recognize?threshold=&margin=&check_liveness=&check_quality=`
     - `POST /v1/face/verify`
     - `POST /v1/face/liveness`
     - `POST /v1/faiss/sync`, `POST /v1/faiss/add`, `POST /v1/faiss/remove`, `GET /v1/faiss/stats`
   - **Mã lỗi chuẩn (`FACE_ERROR_CODES`):**
     - `401` / `403` → `FACE_SERVICE_AUTH_ERROR`
     - `TimeoutError` / `AbortError` → `504 FACE_SERVICE_TIMEOUT`
     - Lỗi mạng / dịch vụ ngoại tuyến → `503 FACE_SERVICE_UNAVAILABLE`
     - Phản hồi sai cấu trúc JSON hoặc vector không đủ 512 chiều hữu hạn → `502 FACE_SERVICE_SCHEMA_INVALID`
     - Lỗi nghiệp vụ khác từ Face Service → `FACE_SERVICE_ERROR`
   - **Bộ kiểm tra schema runtime:** `validateRecognizeResponse`, `validateEnrollMultiAngleResponse`, `validateExtractResponse`, `validateDetectPoseResponse`, `validateFaissStatsResponse`, `isValidEmbeddingVector`.
2. **DI Factory cho Client Node (`server/services/khuonMat/ketNoiDichVuKhuonMat.js`):**
   - Bổ sung `createFaceServiceClient(deps)` cho phép tiêm `baseUrl`, `fetchImpl`, `getApiKey`, `getConfigSync`, `cacheFaceVectors`, `invalidateFaceCache`, `getModels`, `logger` trong kiểm thử hợp đồng mà không chạm mạng/DB thật; vẫn giữ nguyên 100% export mặc định để không phá vỡ caller hiện tại.
3. **Bảo toàn bảo mật & dọn dẹp tài nguyên:**
   - Giữ nguyên mã hóa sinh trắc học AES-256-GCM (`server/utils/maHoaSinhTrac.js`, fail-fast trên `production` khi thiếu `BIOMETRIC_ENCRYPTION_KEY`), kiểm tra quyền cấp trên/phạm vi quản lý và đồng ý Nghị định 13/2023/NĐ-CP.
   - Bổ sung khối `finally` dọn ảnh tạm (`req.file.path`) trong `detectPose` (`server/controllers/khuonMat.controller.js`) khi dùng lưu trữ đĩa.
   - Export bổ sung `mapAiMismatchResponse` từ `server/services/chamCong/nhanDienKhuonMat.service.js` để kiểm thử trực tiếp ánh xạ lỗi AI (`AMBIGUOUS_MATCH`, `SPOOF_DETECTED → LIVENESS_FAILED`, `MULTIPLE_FACES`, `FACE_NOT_MATCHED`).
   - Xác minh kiểm soát GPS/geofence và độ chính xác GPS (`validateGeofence`, `assertReliableGpsAccuracy`) hoàn toàn ở backend.

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `e07edd2` vs Đợt 4)

### 2.1 Độ Phức Tạp, Kích Thước & Coupling (Python Routers & Use Cases)

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Singleton Imports | Duplicate 5-line Blocks |
|---|---:|---:|---:|---:|
| `face-service/routers/recognition.py` | 318 → 69 (-78.3%) | 56 → 1 (-98.2%) | 2 → 0 | 27 → 0 |
| `face-service/routers/enrollment.py` | 179 → 56 (-68.7%) | 24 → 2 (-91.7%) | 2 → 0 | 0 → 0 |
| `face-service/routers/pose.py` | 61 → 21 (-65.6%) | 5 → 1 (-80.0%) | 1 → 0 | 0 → 0 |
| `face-service/routers/faiss.py` | 132 → 92 (-30.3%) | 14 → 4 (-71.4%) | 2 → 0 | 0 → 0 |
| `face-service/routers/liveness.py` | 25 → 20 (-20.0%) | 4 → 1 (-75.0%) | 1 → 0 | 0 → 0 |
| `face-service/routers/health.py` | 24 → 27 (+12.5%) | 1 → 1 (0%) | 2 → 0 | 0 → 0 |
| **Tổng 6 FastAPI Routers** | **739 → 285 (-61.4%)** | **104 → 10 (-90.4%)** | **10 → 0 (-100%)** | **27 → 0 (-100%)** |
| `face-service/app.py` | 111 → 134 | 12 → 18 | 2 (composition root) | 0 → 0 |
| `face-service/dependencies.py` *(mới)* | 0 → 44 | 0 → 1 | 0 | 0 |
| `face-service/services/use_cases.py` *(mới)* | 0 → 567 | 0 → 95 | 0 | 25 *(khung response)* |

### 2.2 Độ Phủ Kiểm Thử (Node Đợt 4 — `node --test --experimental-test-coverage`)

| Module Node.js | Line % | Branch % | Funcs % |
|---|---:|---:|---:|
| `server/services/khuonMat/ketNoiDichVuKhuonMat.js` | **96.82%** | 68.18% | 71.43% |
| `server/utils/maHoaSinhTrac.js` | **95.00%** | 70.83% | 100.00% |
| `server/services/khuonMat/hopDongDichVuKhuonMat.js` | **87.50%** | 72.73% | 100.00% |

---

## 3. Bằng Chứng Kiểm Thử & Cổng Nghiệm Thu

| Cổng kiểm soát | Lệnh thực thi | Exit Code | Kết quả |
|---|---|---:|---|
| Python compile check | `py -3.12 -m py_compile face-service/app.py face-service/dependencies.py face-service/services/use_cases.py face-service/routers/*.py face-service/tests/test_dot4_face_service.py` | `0` | **PASS** (0 lỗi cú pháp) |
| Python Face Service unit + ASGI contract (không tải InsightFace) | `$env:PYTHONPATH='face-service'; py -3.12 -m unittest discover -s face-service/tests -v` | `0` | **PASS — 6/6 tests** (gồm `test_dot4_face_service.py` 5/5 + `test_liveness_metadata.py` 1/1) |
| Node Đợt 4 contract & security tests | `node --test --experimental-test-coverage server/tests/dot4FaceContractAndSecurity.test.js` | `0` | **PASS — 6/6 tests** |
| Node Backend toàn bộ test suite (`DATN_QLNS_ChamCong_FaceRec_test`) | `npm test` | `0` | **PASS — 52/52 tests** (8 suites, 45.0s, 0 fail) |
| Frontend Vitest unit/hook tests | `npm run test:client` | `0` | **PASS — 5/5 tests** |
| TypeScript typecheck & Vite build | `npm run build` | `0` | **PASS** (`tsc` + `vite build` 6.00s) |
| Static lint (`oxlint`) | `npm run lint` | `0` | **PASS — 0 errors, 43 warnings** (0 cảnh báo mới) |
| Diff hygiene | `git diff --check` | `0` | **PASS** |

---

## 4. Giới Hạn Trung Thực (Không Giả Lập PASS)

- **InsightFace ONNX runtime thật (`buffalo_s`):** Không khởi chạy inference model thật trên GPU/CPU trong quá trình chạy unit test CI; toàn bộ đường ống Use Case, VectorIndex, Middleware xác thực `x-internal-api-key`, `lifespan` và schema JSON được kiểm chứng bằng `FakeFaceEngine` + trực tiếp FastAPI ASGI app. Trạng thái live ONNX inference: `NOT RUN` (yêu cầu môi trường chạy `face-service` kèm bộ trọng số model).
- **Redis cục bộ:** Không bật dịch vụ Redis trong phiên kiểm thử (`ECONNREFUSED`), hệ thống tự chuyển sang `In-Memory Fallback` như thiết kế.
- **Mở/duyệt PR độc lập:** Cần mở và duyệt PR riêng cho nhánh `refactor/dot-4-face-service-node-python` trước khi sang Đợt 5.

---

## 5. Hướng Rollback Độc Lập

- Để quay lại trạng thái trước Đợt 4 (cuối Đợt 3 `e07edd2`):
  ```bash
  git checkout refactor/dot-3-cham-cong-queue-cron
  # Hoặc revert riêng commit của Đợt 4 trên nhánh hiện tại:
  git revert <commit-sha-dot-4>
  ```
- Không có thay đổi lược đồ CSDL, không có migration và không thay đổi bất kỳ endpoint HTTP hay hợp đồng JSON công khai nào với frontend.
