# Báo cáo nghiệm thu Đợt 1 — Nền tảng lỗi, cấu hình và dependency seam (2026-12-06)

## 1. Phạm vi và cơ sở đối chiếu

- **Baseline ref:** `baseline/solid-2026-12-05` (`b654e0a5b26a2986a88a0cf08eeca00ad71e3f1a`), HEAD trước Đợt 1: `f70b194`.
- **Module trong phạm vi Đợt 1:**
  - Chuẩn hóa lỗi & middleware: `server/utils/loiNghiepVu.js`, `server/middlewares/xuLyLoi.middleware.js`
  - Cấu hình & composition root: `server/config/env.js`, `server/app.js`
  - Transaction seam: `server/utils/giaoDichDb.js`
  - Storage factory & seams hạ tầng: `server/config/minio.js`, `server/seams/storage.seam.js`, `server/seams/cache.seam.js`, `server/seams/eventPublisher.seam.js`, `server/seams/mailer.seam.js`
  - Nghiệp vụ mục tiêu gắn seam: `server/services/khuonMat/thuThachLiveness.service.js`, `server/services/heThong/taiTep.service.js`, `server/services/heThong/guiEmail.service.js`
- **Kiểm thử mới bổ sung:**
  - `server/tests/errorAndAppFoundation.test.js`
  - `server/tests/envConfig.test.js`
  - `server/tests/dependencySeams.test.js`
  - `server/tests/dot1RuntimeContract.test.js` (runtime contract trên Express app thật + SQL Server test DB `DATN_QLNS_ChamCong_FaceRec_test`)

---

## 2. So sánh chỉ số Trước / Sau (Baseline `b654e0a` → Đợt 1)

### 2.1. Độ phủ kiểm thử (Node `--experimental-test-coverage`)

So sánh giữa **Baseline (3 suite: 7 unit tests)** và **Đợt 1 (7 suite: 19 tests gồm runtime contract trên SQL Server test DB)**:

| File trong phạm vi Đợt 1 | Baseline Line % | Đợt 1 Line % | Ghi chú |
|---|---:|---:|---|
| `server/utils/loiNghiepVu.js` | **100.00%** | **100.00%** | Baseline chỉ có constructor `ServiceError`; sau refactor phủ `normalizeHttpError` (branch 92.68%). |
| `server/middlewares/xuLyLoi.middleware.js` | Chưa nạp | **95.19%** | Kiểm thử cả `createErrorMiddleware` giả lập lẫn `errorHandler`/`notFoundHandler` thật |
| `server/config/env.js` | Chưa nạp | **88.30%** | Phủ `validateEnvironment`, `resolveCorsOrigins`, `resolveRuntimeConfig` |
| `server/app.js` | Chưa nạp | **80.42%** | Phủ `createApp` qua seam và qua Express app thật |
| `server/utils/giaoDichDb.js` | **76.92%** | **91.67%** | Phủ `createTransactionRunner` & `runInTransaction` |
| `server/config/minio.js` | **36.41%** | **45.08%** | Phủ `createObjectStorage`, `putObject`, `getObjectStream` 404 path |
| `server/seams/cache.seam.js` | N/A *(module mới)* | **79.34%** | Phủ `createCacheAdapter` & `createInMemoryCacheAdapter` |
| `server/seams/mailer.seam.js` | — *(mới)* | **87.88%** | Phủ `createMailerAdapter` & `createFakeMailerAdapter` |
| `server/seams/eventPublisher.seam.js` | — *(mới)* | **77.50%** | Phủ `createEventPublisher` & `createRecordingEventPublisher` |
| `server/seams/storage.seam.js` | — *(mới)* | **66.97%** | Phủ `createStorageAdapter` & `createInMemoryStorageAdapter` |
| `server/services/khuonMat/thuThachLiveness.service.js` | **83.49%** | **84.78%** | Luồng mục tiêu chạy với fake seam |
| `server/services/heThong/taiTep.service.js` | Chưa nạp | **62.44%** | Phủ `saveUploadedAttachment` & `resolveDownloadPolicy` với storage/cache giả |
| `server/services/heThong/guiEmail.service.js` | Chưa nạp | **38.92%** | Phủ luồng `createEmailService` + `sendLeaveApprovedEmail` với fake mailer |

### 2.2. Complexity, Coupling và Duplication (đo tĩnh trên tập file Đợt 1)

*Phương pháp đo:* đọc snapshot `baseline/solid-2026-12-05` bằng `git show` và file hiện tại; đếm LOC không rỗng/không comment, điểm nhánh cyclomatic (`if`/`else if`/`for`/`while`/`case`/`catch`/`?:`/`&&`/`||`), số lượng `require(...)` trực tiếp vào hạ tầng (`config/db|redis|minio|mailer|socket`, `models`, `minio`, `ioredis`, `nodemailer`, `socket.io`), và tỷ lệ trùng lặp khối 5 dòng chuẩn hóa.

Coverage đối chiếu được chạy lại trên commit baseline trong worktree tách biệt bằng đúng 3 suite unit có ở baseline (7 tests), không gọi database; coverage Đợt 1 chạy 7 suite (19 tests), gồm runtime contract. Các tệp không được nạp ở baseline được ghi `Chưa nạp` thay vì xem đó là độ phủ 0% của một implementation đã thực thi. Kết quả coverage hiện tại được xác minh lại ngày 2026-12-06; số `app.js` là 80.42%.

| File | LOC (Trước → Sau) | Complexity (Trước → Sau) | Direct Infra `require` (Trước → Sau) |
|---|---:|---:|---:|
| `server/app.js` | 148 → 145 | 35 → 43 | 0 → 0 |
| `server/config/env.js` | 108 → 169 | 50 → 72 | 0 → 0 |
| `server/config/minio.js` | 362 → 375 | 114 → 114 | 1 → 1 |
| `server/middlewares/xuLyLoi.middleware.js` | 151 → 88 | 64 → 40 | 1 → 1 *(lazy trong default)* |
| `server/utils/loiNghiepVu.js` | 10 → 149 | 1 → 37 | 0 → 0 |
| `server/utils/giaoDichDb.js` | 9 → 18 | 1 → 7 | 1 → 1 |
| `server/services/heThong/guiEmail.service.js` | 399 → 424 | 47 → 47 | **1 → 0** |
| `server/services/heThong/taiTep.service.js` | 163 → 176 | 47 → 47 | **3 → 1** *(tách MinIO & Redis)* |
| `server/services/khuonMat/thuThachLiveness.service.js` | 187 → 203 | 88 → 91 | **1 → 0** |
| `server/seams/*.js` *(4 file mới)* | — → 277 | — → 62 | — → 4 *(chỉ nằm ở default adapter)* |

- **Duplication (khối 5 dòng trên toàn phạm vi Đợt 1):** giảm từ **2.95%** (34 dòng trùng / 9 khối trên 1.153 dòng) xuống **1.19%** (18 dòng trùng / 5 khối trên 1.507 dòng).
- **Coupling:** các service nghiệp vụ mục tiêu (`guiEmail.service.js`, `thuThachLiveness.service.js`, `taiTep.service.js`) không còn phụ thuộc trực tiếp vào `config/mailer`, `config/redis`, `config/minio` ở tầng logic khi kiểm thử; toàn bộ khởi tạo phụ thuộc mặc định được gom vào `server/seams/`.

---

## 3. Kiểm thử Contract Runtime trên API thật & Test Database

Thực thi `server/tests/dot1RuntimeContract.test.js` qua HTTP thật tới Express app (`server/app.js`) kết nối `DATN_QLNS_ChamCong_FaceRec_test` (được xác minh an toàn qua `createRealTestContext()`):

- Trước integration test, đặt `NODE_ENV=test`; kiểm tra cấu hình xác nhận `DB_TEST_NAME=DATN_QLNS_ChamCong_FaceRec_test` khác `DB_NAME=DATN_QLNS_ChamCong_FaceRec`. Kết nối chỉ đọc chạy `SELECT DB_NAME()` và xác nhận database đang dùng đúng bằng `DB_TEST_NAME`; không hiển thị thông tin xác thực.
- `GET /suc-khoe`, `GET /api/suc-khoe`, `GET /api/health` → `200`, `database: 'CONNECTED'`, `databaseConnected: true`; `/api/*` trả header `Cache-Control: no-store...`, không có `ETag`.
- `GET /api/duong-dan-khong-ton-tai-dot1` → `404` `{ success: false, data: null, errorCode: 'RESOURCE_NOT_FOUND' }`.
- `POST /api/xac-thuc/dang-nhap` với JSON lỗi cú pháp → `400` `{ success: false, errorCode: 'INVALID_JSON_BODY' }`.
- `GET /api/nguoi-dung` không token / token giả → `401`.
- `GET /api/he-thong/cau-hinh` bằng token `giang_vien` → `403`.
- `POST /api/xac-thuc/dang-nhap` thật → `200` `{ success: true, data: { token, ma_lam_moi, nguoi_dung }, errorCode: null }`; token cũ trước khi login bị vô hiệu hóa (`401`) theo cơ chế `phien_ban_token`.
- `GET /api/xac-thuc/ho-so`, `/api/nguoi-dung`, `/api/phong-ban`, `/api/ca-lam-viec`, `/api/cong-khai/giang-vien`, `/api/khuon-mat/trang-thai-dang-ky` → `200` đúng shape thực tế (ghi nhận `/api/cong-khai/giang-vien` trả `{ success: true, data }` không có `errorCode` đúng theo baseline).
- `GET /api/nguoi-dung/not-a-uuid` → `400`; `GET /api/nguoi-dung/00000000-0000-4000-8000-000000000000` → `404`; `POST /api/ca-lam-viec` trùng tên → `409 SHIFT_004`; `GET /api/tai-tep/tep/khong-ton-tai-dot1.pdf` → `404`; `GET /api/khuon-mat/suc-khoe` → `503` (Face Service không chạy trong phiên unit/contract).

---

## 4. Lệnh kiểm chứng và kết quả

| Lệnh | Kết quả | Phạm vi |
|---|---|---|
| `NODE_ENV=test`, `DISABLE_REDIS=true`, `NODE_OPTIONS=--require dotenv/config`; sau đó `node --test --experimental-test-coverage --test-coverage-include="server/**/*.js" server/tests/dot1RuntimeContract.test.js server/tests/errorAndAppFoundation.test.js server/tests/envConfig.test.js server/tests/dependencySeams.test.js server/tests/chamCongDauVao.utils.test.js server/tests/livenessChallenge.test.js server/tests/minio.test.js` | **PASS 19/19** | Unit tests + seam tests + runtime HTTP/SQL contract trên test DB đã xác minh |
| Read-only `connectDB()` + `SELECT DB_NAME()` với `NODE_ENV=test` | **PASS** | Kết quả thực tế khớp `DB_TEST_NAME`; không chạy nghiệp vụ ghi trước khi kiểm tra này thành công |
| `npm run lint` | **PASS (0 errors, 46 warnings)** | Khớp đúng 46 baseline warnings, không phát sinh warning mới |
| `npm run build` | **PASS** | `tsc --noEmit` (client + node) và Vite production build |
| `git diff --check` | **PASS** | Không có lỗi whitespace/conflict marker |
