# Báo Cáo Nghiệm Thu Đợt 7 — Auth, Tệp, Audit và Thông Báo

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 6 `refactor/dot-6-luong-va-bao-cao` (`5c4ec92`)
- **Nhánh làm việc:** `refactor/dot-7-auth-tep-audit-thong-bao`
- **Phạm vi:** `server/services/heThong/chinhSachQuyenTep.helper.js`, `server/services/heThong/taiTep.service.js`, `server/controllers/taiTep.controller.js`, `server/services/heThong/dieuPhoiGuiEmail.helper.js`, `server/services/heThong/guiEmail.service.js`, `server/services/heThong/xacThuc.service.js`, `server/services/heThong/nhatKyKiemToan.service.js`, `server/services/heThong/thongBao.service.js`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Tách Quyết Định Quyền Tải Tệp Khỏi Adapter Lưu Trữ & Phân Loại Tệp Nhạy Cảm
1. **Tạo `server/services/heThong/chinhSachQuyenTep.helper.js` (không phụ thuộc MinIO / storage adapter):**
   - Định nghĩa phân loại độ nhạy cảm chuẩn `FILE_SENSITIVITY_LEVELS`: `public` (duy nhất tiền tố `avatar-`), `sensitive_biometric` (`face-`), `sensitive_attendance` (`attendance-`), `sensitive_leave` (đính kèm đơn nghỉ phép), `private_pending` (đính kèm tạm thời của người tải lên), `restricted_internal` (tệp nội bộ chưa liên kết).
   - Cung cấp 1 điểm quyết định quyền duy nhất (**Single Policy Enforcement Point**): `authorizeDownloadPolicy(currentUser, policy, { checkDeanScope })` bao quát đầy đủ owner, vai trò (`admin`, `bgh`, `tccb`), phạm vi đơn vị/khoa (`checkDeanScope`) và ủy quyền phó đơn vị (`PERMISSIONS.DON_TU_DUYET_CAP_1`).
2. **Làm sạch adapter `server/services/heThong/taiTep.service.js` & làm mỏng `server/controllers/taiTep.controller.js` (`172 → 128` dòng, `-25.6%`, `dupBlocks 5 → 0`):**
   - Gom 5 nhánh lặp `verifyToken` trong `downloadFile` về 1 cổng duy nhất gọi `authorizeDownloadPolicy`.
   - Bổ sung `readStoredFileStream(objectKey)` + `isStorageNotFoundError(err)` phân biệt rạch ròi **`404 FILE_NOT_FOUND`** (`NoSuchKey` / `NotFound` / `ENOENT`) với **`503 STORAGE_UNAVAILABLE`** (khi MinIO offline / `ECONNREFUSED`), chấm dứt việc che giấu lỗi hạ tầng thành 404.
   - Đã kiểm toán toàn bộ `server/app.js` và `server/routes/`: cả 5 tuyến tải tệp (`/uploads/:filename`, `/uploads/faces/:filename`, `/api/uploads/:filename`, `/api/uploads/faces/:filename`, `/api/tai-tep/tep/:filename`) đều đi qua `downloadFile` và không có `express.static` nào phục vụ thư mục tải lên.

### 1.2 Tách Điều Phối Gửi Email (Retry / Idempotency) & Xử Lý Lỗi Hậu Kỳ Sau SQL Commit
1. **Tạo `server/services/heThong/dieuPhoiGuiEmail.helper.js`:**
   - `sendMailWithRetryAndIdempotency`: hỗ trợ khóa chống gửi trùng `idempotencyKey` (qua `cache.seam.js` → trả `{ deduplicated: true, status: 'deduplicated' }`), thử lại có kiểm soát (`maxRetries`, `retryDelayMs`) cho lỗi mạng/SMTP tạm thời; khi thất bại toàn bộ số lần thử sẽ ném `ServiceError(503, 'EMAIL_DELIVERY_FAILED')` — **tuyệt đối không báo thành công giả khi hạ tầng lỗi**.
   - `executePostCommitSideEffect`: chuẩn hóa trạng thái sau khi SQL đã commit nhưng hạ tầng ngoài lỗi (`completed` vs `degraded` + callback `onFailure`).
2. **Nối `server/services/heThong/guiEmail.service.js`:** `sendHtmlMail` ủy thác qua `sendMailWithRetryAndIdempotency`, giữ 100% chữ ký hàm cũ cho toàn bộ caller.

### 1.3 Auth Compensation, Audit & Thông Báo
1. **`server/services/heThong/xacThuc.service.js` (`updateAvatar`):** upload lên MinIO trước khi `user.save()` (lỗi MinIO sẽ fail-fast, không ghi DB sai) và bổ sung **compensation** `minioStorage.removeObject(uploadedObjectKey)` nếu `user.save()` thất bại để tránh rác object storage.
2. **Kiểm chứng Runtime SQL Server:** Login → `/api/xac-thuc/ho-so` → Refresh Token Rotation → Audit RBAC (`403` cho giảng viên, `200` cho `admin`/`bgh` kể cả `/xac-minh-toan-ven`) → Thông báo (`401` khi chưa đăng nhập, `200` phạm vi bản thân) → Logout thu hồi access token ngay lập tức (`401`).

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `5c4ec92` vs Đợt 7)

### 2.1 Kích Thước, Độ Phức Tạp & Trùng Lặp

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Imports | Duplicate 5-line Blocks |
|---|---:|---:|---:|---:|
| `server/controllers/taiTep.controller.js` | 172 → 128 (-25.6%) | 46 → 36 (-21.7%) | 7 → 5 | 5 → 0 (-100%) |
| `server/services/heThong/taiTep.service.js` | 206 → 203 | 49 → 46 | 11 → 10 | 0 → 0 |
| `server/services/heThong/chinhSachQuyenTep.helper.js` *(mới)* | 0 → 178 | 0 → 45 | 4 | 0 |
| `server/services/heThong/guiEmail.service.js` | 466 → 472 | 48 → 44 | 1 → 2 | 0 → 0 |
| `server/services/heThong/dieuPhoiGuiEmail.helper.js` *(mới)* | 0 → 113 | 0 → 25 | 3 | 0 |
| `server/services/heThong/xacThuc.service.js` | 542 → 552 | 93 → 97 | 15 → 15 | 19 → 19 |
| **Trung bình Complexity trên tập module Đợt 7** | — | **59.0 → 48.8 (-17.2%)** | — | **24 → 19 (-20.8%)** |

### 2.2 Độ Phủ Kiểm Thử (`dot7AuthTepAuditThongBaoUnit.test.js` & `dot7AuthTepAuditThongBaoRuntime.test.js`)

| Module | Line % | Branch % | Funcs % |
|---|---:|---:|---:|
| `server/services/heThong/dieuPhoiGuiEmail.helper.js` *(unit)* | **95.54%** | 79.17% | 57.14% |
| `server/services/heThong/chinhSachQuyenTep.helper.js` *(unit)* | **93.22%** | 83.33% | 100.00% |
| `server/controllers/nhatKyKiemToan.controller.js` & `thongBao.controller.js` *(runtime)* | **100.00%** | 50–100% | 100.00% |
| `server/routes/nhatKyKiemToan.routes.js` & `thongBao.routes.js` *(runtime)* | **100.00%** | 100.00% | 100.00% |
| `server/services/heThong/nhatKyKiemToan.service.js` *(runtime)* | **72.26%** | 16.67% | 100.00% |
| `server/services/heThong/phienVaKhoaXacThuc.helper.js` *(runtime)* | **71.14%** | 27.08% | 42.86% |
| `server/services/heThong/xacThuc.service.js` *(runtime)* | **63.16%** | 20.51% | 38.89% |

---

## 3. Bằng Chứng Kiểm Thử & Cổng Nghiệm Thu

| Cổng kiểm soát | Lệnh thực thi | Exit Code | Kết quả |
|---|---|---:|---|
| Node Đợt 7 unit & seam tests | `node --test --experimental-test-coverage server/tests/dot7AuthTepAuditThongBaoUnit.test.js` | `0` | **PASS — 3/3 tests** |
| Node Đợt 7 SQL Server runtime integration | `$env:NODE_ENV='test'; node --test --experimental-test-coverage server/tests/dot7AuthTepAuditThongBaoRuntime.test.js` | `0` | **PASS — 2/2 tests** (`DATN_QLNS_ChamCong_FaceRec_test`) |
| Node Backend toàn bộ test suite | `npm test` | `0` | **PASS — 67/67 tests** (11 suites, 101.9s, 0 fail) |
| Frontend Vitest hook tests | `npm run test:client` | `0` | **PASS — 8/8 tests** (3 test files) |
| TypeScript typecheck & Vite build | `npm run build` | `0` | **PASS** (`tsc` + `vite build` 5.67s) |
| Static lint (`oxlint`) | `npm run lint` | `0` | **PASS — 0 errors, 40 warnings** (0 cảnh báo mới) |
| Diff hygiene | `git diff --check` | `0` | **PASS** |

---

## 4. Giới Hạn Trung Thực (Không Giả Lập PASS)

- **MinIO & SMTP & Redis live:** Không chạy MinIO server, SMTP server thật hoặc Redis server cục bộ trong quá trình kiểm thử CI; hành vi phân biệt `404` vs `503` của MinIO và retry/idempotency/fail-503 của SMTP được kiểm chứng bằng DI seam (`createFileStorageService`, `sendMailWithRetryAndIdempotency`, `createInMemoryCacheAdapter`), Redis chạy bằng `In-Memory Fallback`.
- **Mở/duyệt PR độc lập:** Cần mở và duyệt PR riêng cho nhánh `refactor/dot-7-auth-tep-audit-thong-bao` trước khi sang Đợt 8.

---

## 5. Hướng Rollback Độc Lập

- Để quay lại trạng thái trước Đợt 7 (cuối Đợt 6 `5c4ec92`):
  ```bash
  git checkout refactor/dot-6-luong-va-bao-cao
  # Hoặc revert riêng commit Đợt 7 trên nhánh hiện tại:
  git revert <commit-sha-dot-7>
  ```
- Không có thay đổi lược đồ CSDL, không có migration và không có breaking change nào ở API hay frontend.
