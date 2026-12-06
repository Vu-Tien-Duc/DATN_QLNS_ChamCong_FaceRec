# Báo Cáo Nghiệm Thu Đợt 10 — Startup và Phát Hành

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 9 `refactor/dot-9-frontend-toan-he-thong` (`a218984`)
- **Nhánh làm việc:** `refactor/dot-10-startup-va-phat-hanh`
- **Phạm vi:** `startup/lib/startupConfig.js`, `startup/lib/portAndEnvCheck.js`, `startup/lib/serviceHealth.js`, `startup/lib/processLifecycle.js`, `startup/wait-services.js`, `startup/open-browser.js`, `startup/01_check_environment.bat`, `startup/03_start_backend.bat`, `startup/04_start_ai_service.bat`, `startup/05_start_frontend.bat`, `startup/06_wait_services.bat`, `startup/STOP_SYSTEM.bat`, `docker-compose.yml`, `.env.example`, `.env.docker.example`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Tách Mỗi Trách Nhiệm Thành Một Module Độc Lập Trong `startup/`
1. **`startup/lib/startupConfig.js` (98.45% coverage):**
   - Tách riêng bước đọc cấu hình `.env` an toàn (`parseDotEnvContent`, `loadStartupConfig`): bỏ chú thích `#` cuối dòng, bỏ dấu nháy `"`/`'`, chuẩn hóa URL kiểm tra sức khỏe và nhận diện MinIO cục bộ vs ngoài host (`isLocalHostname`).
2. **`startup/lib/portAndEnvCheck.js` (74.80% coverage) & làm sạch `startup/01_check_environment.bat` (`135 → 22` dòng):**
   - Loại bỏ **40 dòng dead code không bao giờ chạy tới** (các nhánh kiểm tra sau khi đã `exit /b 1` ở `01_check_environment.bat`).
   - Tập trung kiểm tra điều kiện tiên quyết (`node`, `npm`, `python` + `fastapi`/`uvicorn`, `.env`, `node_modules/vite`) và thăm dò xung đột cổng TCP (`checkTcpPortAvailable` trên Backend `5000`, Frontend `5173`, AI `8001`). Khi bất kỳ cổng nào đang bị chiếm, script dừng ngay và ghi log rõ cổng/dịch vụ xung đột — không dùng chung hay giết tiến trình ngoại lai.
3. **`startup/lib/serviceHealth.js` (75.12% coverage), `startup/wait-services.js` & `startup/06_wait_services.bat` (`137 → 37` dòng):**
   - Gom logic poll readiness về 1 nguồn duy nhất dùng chung giữa `06_wait_services.bat` và `startup/open-browser.js` (xóa bỏ đoạn PowerShell dài 75 dòng dễ lỗi escape và URL hardcode `localhost:5173`).
   - Phân biệt rõ lỗi giữa chừng theo mã thoát chuẩn: `exitCode=1` (Backend chưa chạy hoặc trả HTTP 503 DB `DISCONNECTED` / data probe lỗi), `exitCode=2` (Frontend lỗi), `exitCode=3` (MinIO chưa sẵn sàng), `exitCode=130` (hủy ngay qua `AbortSignal` / `Ctrl+C`).
4. **`startup/lib/processLifecycle.js` (75.00% coverage) & `startup/STOP_SYSTEM.bat`:**
   - Tracking PID sở hữu thực sự qua `startup/logs/session-pids.json` (`registerOwnedPid`, `setMinioStartedBySession`) trong các script `03_start_backend.bat`, `04_start_ai_service.bat`, `05_start_frontend.bat`.
   - `shutdownManagedSession` và `STOP_SYSTEM.bat` **chỉ dừng đúng PID đã được ghi nhận do phiên startup khởi tạo**, đồng thời chỉ chạy `docker compose -f docker-compose.minio.yml stop minio` khi chính phiên này đã bật MinIO (`minioStartedHere === true`); tuyệt đối **không chạy `taskkill /im node.exe`** hay `docker compose down -v` xóa volume (`qlns_sqlserver_data`, `qlns_minio_data`, `qlns_redis_data`).
   - Sửa lỗi trong `startup/open-browser.js`: chỉ khởi tạo `keepAliveTimer` khi chạy CLI trực tiếp (tránh rò rỉ timer khi import), bổ sung handler `SIGINT`/`SIGTERM` để hủy poll và thoát `0` ngay khi bấm `Ctrl+C`, có ghi log vào `startup/logs/startup.log`.

### 1.2 Rà Soát Docker Compose, Dockerfile & Cấu Hình Môi Trường Mẫu
1. **Đối soát Healthcheck & Volumes:**
   - Khớp healthcheck giữa `Dockerfile` + `docker-compose.yml` (`http://localhost:5000/suc-khoe`), `face-service` (`http://localhost:8001/health`), `minio` (`http://localhost:9000/minio/health/live`) và named volumes (`qlns_sqlserver_data`, `qlns_redis_data`, `qlns_minio_data`, `qlns_insightface_models`).
2. **Đồng bộ biến môi trường mẫu:**
   - Bổ sung `BIOMETRIC_ENCRYPTION_KEY`, `AI_DEFAULT_PROVIDER`, `GROQ_API_KEY`, `DEEPSEEK_API_KEY` vào `.env.example` khớp `server/config/env.js`.
   - Cập nhật `.env.docker.example` và `docker-compose.yml` (`QR_SECRET`, `AI_DEFAULT_PROVIDER`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `DEEPSEEK_API_KEY`), loại bỏ khóa không dùng (`ANTHROPIC_API_KEY`, `LOCAL_LLM_URL`).

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `a218984` vs Đợt 10)

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Duplicate 5-line Blocks | Coverage (Line %) |
|---|---:|---:|---:|---:|
| `startup/01_check_environment.bat` | 135 → 22 (-83.7%) | 32 → 4 (-87.5%) | 0 → 0 | — |
| `startup/06_wait_services.bat` | 137 → 37 (-73.0%) | 34 → 9 (-73.5%) | 0 → 0 | — |
| `startup/open-browser.js` | 49 → 72 | 9 → 7 (-22.2%) | 0 → 0 | 59.15% |
| `startup/wait-services.js` *(mới)* | 0 → 42 | 0 → 7 | 0 | — |
| `startup/lib/startupConfig.js` *(mới)* | 0 → 130 | 0 → 35 | 0 | **98.45%** |
| `startup/lib/portAndEnvCheck.js` *(mới)* | 0 → 128 | 0 → 25 | 0 | **74.80%** |
| `startup/lib/serviceHealth.js` *(mới)* | 0 → 206 | 0 → 61 | 8 | **75.12%** |
| `startup/lib/processLifecycle.js` *(mới)* | 0 → 161 | 0 → 29 | 0 | **75.00%** |
| `startup/STOP_SYSTEM.bat` *(mới)* | 0 → 9 | 0 → 1 | 0 | — |

---

## 3. Bằng Chứng Kiểm Thử Toàn Dự Án (Milestone Kết Thúc 10/10 Đợt)

| Cổng kiểm soát | Lệnh thực thi | Kết quả | Ghi chú |
|---|---|---|---|
| **Startup & Docker Đợt 10 (`node --test`)** | `node --test --experimental-test-coverage server/tests/dot10StartupPhatHanh.test.js` | **PASS (5/5, 77.75% avg cov)** | Kiểm chứng đọc `.env`, chiếm cổng TCP thật (`net.createServer`), DB 503, MinIO timeout, `AbortSignal` (Ctrl+C), chỉ dừng đúng PID sở hữu & giữ volume |
| **Toàn bộ Backend Test Suite** | `npm test` | **PASS (79/79, 12 suites)** | Chạy tuần tự trên `DATN_QLNS_ChamCong_FaceRec_test` |
| **Python Face Service Tests** | `py -3.12 -m unittest discover -s face-service/tests -v` | **PASS (6/6, 0.179s)** | Toàn bộ use cases & ASGI API contract Face Service |
| **Frontend Vitest Hooks & Utils** | `npm run test:client` | **PASS (13/13, 5 suites)** | Đạt toàn bộ suite client |
| **Typecheck & Vite Build** | `npm run build` | **PASS (7.23s)** | `tsc --noEmit` + `vite build` |
| **Static Lint** | `npm run lint` | **PASS (0 errors, 40 warnings)** | Không phát sinh cảnh báo mới |
| **Diff Hygiene** | `git diff --check` | **PASS (exit 0)** | Không có lỗi whitespace/conflict |

---

## 4. Giới Hạn & Hạng Mục Không Chạy Trực Tiếp (`NOT RUN`)

- **Docker Compose full stack (`docker compose up`) & Python FastAPI live startup (`START_SYSTEM.bat` mở phiên Windows CMD đầy đủ):** Không khởi chạy cả cụm container SQL Server + MinIO + Redis + Face Service + Node thật trong CI (**`NOT RUN`**). Các cơ chế bảo vệ (kiểm tra cổng TCP thật bằng `net.createServer`, giả lập DB 503/MinIO timeout/AbortSignal, kiểm tra PID sở hữu, ghi log và đối soát healthcheck/volume trên `docker-compose*.yml` & `startup/*.bat`) đã được kiểm chứng tự động qua `dot10StartupPhatHanh.test.js`.
- **Kiểm tra chạy live Windows `.bat`:** Các thay đổi trong `01_check_environment.bat` và `06_wait_services.bat` chuyển logic phức tạp sang Node JS đã test; việc chạy end-to-end bằng cách double-click `START_SYSTEM.bat` trên Windows Desktop phụ thuộc SQL Server / Docker Desktop đang bật tại máy triển khai.

---

## 5. Hướng Dẫn Rollback Độc Lập

```bash
git revert <commit-sha-dot-10>
# Hoặc quay lại cuối Đợt 9
git checkout refactor/dot-9-frontend-toan-he-thong
```
