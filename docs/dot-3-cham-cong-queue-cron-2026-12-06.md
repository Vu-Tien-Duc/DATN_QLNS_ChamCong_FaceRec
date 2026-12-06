# Báo cáo nghiệm thu Đợt 3 — Chấm công, queue và cron (2026-12-06)

## 1. Phạm vi và cơ sở đối chiếu

- **Baseline gốc:** `baseline/solid-2026-12-05` (`b654e0a5b26a2986a88a0cf08eeca00ad71e3f1a`).
- **Base commit trước Đợt 3:** `28c590e` (nhánh `refactor/dot-2-nhan-su-danh-muc`).
- **Phạm vi refactor trong Đợt 3:**
  - **Chuẩn hóa Idempotency Key & Khóa phân tán (`server/services/chamCong/khoaIdempotencyChamCong.helper.js` — mới):**
    - Nguồn chuẩn duy nhất cho `buildPunchLockKey` (`attendance_punch:<userId>`, TTL 15s), `buildQrReplayKey` (`qr_replay:<nonce>:<userId>`, TTL 45s), `buildPunchIdempotencyKey` (jobId BullMQ an toàn không chứa `:`, gom theo cửa sổ 30s), `CRON_LOCK_KEYS` (`cron_startup_scan`, `cron_periodic_scan`, `cron_daily_absent_check`) và `isDuplicateKeyError` (`SequelizeUniqueConstraintError` / SQL Server `2627` / `2601`).
  - **Tách Hậu xử lý & Phát sự kiện sau Commit (`server/services/chamCong/hauXuLyChamCong.helper.js` — mới):**
    - Factory `createAttendancePostProcessor(deps)` thống nhất phát sự kiện realtime (`emitNewPunch`, `emitAttendanceUpdate`, `emitFraudAlert`), ghi `NhatKyKiemToan` và gửi email thông báo **chỉ sau khi SQL transaction đã commit**; cô lập hoàn toàn lỗi socket/audit/SMTP để không làm hỏng bản ghi đã commit.
    - Thay thế 4 khối trùng lặp hậu xử lý ở `thucThiQuetChamCong.service.js`, `vaoCa.service.js`, `tanCa.service.js` và `chamCongQr.service.js`.
  - **Làm mỏng Controller chấm công (`server/services/chamCong/dauVaoChamCong.helper.js` — mới & `server/controllers/chamCong.controller.js`):**
    - Tách parse GPS (`parseCoordinatesFromBody`), ảnh base64 (`extractImageBuffer`), kiểm tra vai trò không chấm công cá nhân (`assertPersonalAttendanceAllowed` — bỏ 4 nhánh trùng lặp), quyền phát QR (`assertDynamicQrGenerationAllowed`), phạm vi chấm công hộ (`resolveAttendanceTarget`) và chuẩn hóa loại thao tác khuôn mặt (`resolveFaceAttendanceAction`).
    - Thu gọn `chamCong.controller.js` từ **523 → 401 dòng** (Complexity giảm gần nửa: `160 → 83`).
  - **Tách Queue Session/Drain Monitor & thêm DI seam (`server/queues/giamSatHangDoiChamCong.helper.js` — mới & `server/queues/hangDoiChamCong.js`):**
    - Tách trạng thái theo dõi phiên kiểm thử, đếm tác vụ in-flight, `BullMqDrainError` và `waitForSessionPunchJobs` khỏi `hangDoiChamCong.js` (**641 → 395 dòng**).
    - Chuẩn hóa `addPunchJob` tự gán `jobId` từ `idempotencyKey` / `buildPunchIdempotencyKey`, fallback đồng bộ khi queue timeout/lỗi, hủy `lateJob` đến trễ, và phân biệt rõ lỗi nghiệp vụ (`UnrecoverableError` không retry) với lỗi hạ tầng thoáng qua (retryable theo cấu hình 3 attempts exponential backoff).
  - **Tách Cron Orchestration khỏi Use Case nghiệp vụ (`server/services/heThong/dieuPhoiCron.service.js` — mới & `server/services/heThong/tacVuDinhKy.service.js`):**
    - Tách lập lịch `node-cron` (`*/5 * * * *`, `59 23 * * *`, startup timer, `stopCronJobs`) vào `createCronOrchestrator(deps)` bảo vệ bởi khóa phân tán `CRON_LOCK_KEYS`.
    - `tacVuDinhKy.service.js` (**475 → 363 dòng**) chỉ còn use case nghiệp vụ, không còn phụ thuộc trực tiếp `node-cron`, và re-export `initCronJobs`/`stopCronJobs` tương thích ngược 100%.
  - **Sửa lỗi teardown helper test (`server/tests/hoTroKiemThu.js`):**
    - Bổ sung `validate: false` ở bước ngắt liên kết `NhatKyChamCong.update({ don_tu_id: null })` khi dọn dữ liệu kiểm thử để không vướng validator instance `thoiGianHopLe` lúc teardown.
- **Kiểm thử mới bổ sung:**
  - `server/tests/dot3ChamCongQueueCron.test.js` (8 pure unit / seam / concurrency tests).
  - `server/tests/dot3ChamCongRuntime.test.js` (3 kịch bản tích hợp HTTP + SQL Server thật trên `DATN_QLNS_ChamCong_FaceRec_test`).

---

## 2. Giao thức Transaction, Idempotency & Retry

| Luồng | Transaction / Rollback | Khóa / Idempotency | Hành vi Retry / Fallback |
|---|---|---|---|
| GPS Check-in / Check-out (`vaoCa`, `tanCa`) | `runInTransaction` ghi đồng thời `NhatKyChamCong` + `LuotQuetChamCong`; lỗi rollback toàn bộ; hậu xử lý socket/audit/email chỉ chạy sau commit. | `attendance_punch:<userId>` (15s, `throwOnBusy: true` → 409) + kiểm tra đã check-in + unique index DB. | Quét lặp bị chặn `400`/`409`, không sinh bản ghi trùng; concurrency 2 luồng chỉ 1 luồng thành công. |
| Quét QR động (`chamCongQr`) | `runInTransaction` ghi `NhatKyChamCong` + `LuotQuetChamCong`; chỉ đánh dấu `qr_replay` sau khi qua toàn bộ validate ngay trước khi ghi DB. | `qr_replay:<nonce>:<userId>` (45s, kiểm tra trước và trong lock) + `attendance_punch:<userId>` (15s). | Replay cùng `qrToken` bị chặn `409 QR_REPLAY_DETECTED`. |
| Hàng đợi BullMQ (`hangDoiChamCong`) | Worker ủy quyền cho `thucThiQuetChamCong.service.js` (mỗi lượt chạy trong 1 SQL transaction). | `jobId = idempotencyKey || buildPunchIdempotencyKey(...)` (không chứa `:`). | Lỗi nghiệp vụ → `UnrecoverableError` (dừng retry); lỗi hạ tầng → retry tối đa 3 lần (backoff 1s); timeout/offline Redis → fallback đồng bộ (`PROCESSED_SYNC` / `FAILED_SYNC`) + hủy `lateJob`. |
| Cron 5 phút & 23:59 (`dieuPhoiCron`, `tacVuDinhKy`) | `danhDauThieuCheckOut` & `processScheduleAttendanceCheck` kiểm tra trạng thái hiện hữu + bắt lỗi trùng khóa SQL `2627`/`2601` → `SKIPPED`. | `cron_startup_scan` (60s), `cron_periodic_scan` (240s), `cron_daily_absent_check` (600s). | Chạy lặp nhiều lần hoàn toàn idempotent (không nhân đôi bản ghi vắng / thiếu check-out); khóa đang bận sẽ bỏ qua an toàn. |

---

## 3. So sánh chỉ số Trước / Sau (`28c590e` → Đợt 3)

### 3.1. Độ phủ kiểm thử Backend (Node `--experimental-test-coverage`)

Chạy `node --test --test-concurrency=1 --experimental-test-coverage server/tests/dot3ChamCongQueueCron.test.js server/tests/dot3ChamCongRuntime.test.js` (11/11 PASS trên `DATN_QLNS_ChamCong_FaceRec_test`):

| File trong phạm vi Đợt 3 | Line % | Branch % | Func % |
|---|---:|---:|---:|
| `server/services/chamCong/khoaIdempotencyChamCong.helper.js` *(mới)* | **100.00%** | 66.67% | 100.00% |
| `server/services/chamCong/dauVaoChamCong.helper.js` *(mới)* | **97.69%** | 88.00% | 100.00% |
| `server/utils/gomKhoiCaDay.utils.js` | **97.26%** | 52.17% | 90.00% |
| `server/services/chamCong/hauXuLyChamCong.helper.js` *(mới)* | **96.90%** | 81.25% | 85.71% |
| `server/services/heThong/dieuPhoiCron.service.js` *(mới)* | **93.22%** | 72.22% | 47.62% |
| `server/utils/hoTroMaQrChamCong.js` | **80.43%** | 30.77% | 100.00% |
| `server/queues/giamSatHangDoiChamCong.helper.js` *(mới)* | **75.08%** | 50.82% | 81.82% |
| `server/services/chamCong/tanCa.service.js` | **73.13%** | 12.82% | 100.00% |
| `server/services/chamCong/vaoCa.service.js` | **70.68%** | 32.26% | 100.00% |
| `server/queues/hangDoiChamCong.js` | **64.21%** | 66.67% | 68.42% |
| `server/services/chamCong/khoiCaDay.service.js` | **63.95%** | 26.32% | 100.00% |
| `server/services/chamCong/chamCongQr.service.js` | **61.61%** | 28.57% | 66.67% |
| `server/utils/khoaPhanTan.js` | **59.68%** | 60.00% | 75.00% |
| `server/services/heThong/quetVangDiemDanh.helper.js` | **52.96%** | 48.57% | 60.00% |
| `server/services/heThong/tacVuHetCaVaDonDep.helper.js` | **51.37%** | 33.33% | 33.33% |

### 3.2. Complexity, Coupling và Duplication (đo tĩnh trên tập file sửa/tạo Đợt 3)

| File | LOC (Trước → Sau) | Complexity (Trước → Sau) | Direct Infra `require` (Trước → Sau) |
|---|---:|---:|---:|
| `server/queues/hangDoiChamCong.js` | **641 → 395** | **164 → 97** | 2 → 2 |
| `server/queues/giamSatHangDoiChamCong.helper.js` *(mới)* | — → 298 | — → 77 | — → 0 |
| `server/controllers/chamCong.controller.js` | **523 → 401** | **160 → 83** | 0 → 0 |
| `server/services/chamCong/dauVaoChamCong.helper.js` *(mới)* | — → 131 | — → 76 | — → 0 |
| `server/services/chamCong/thucThiQuetChamCong.service.js` | 449 → 414 | 150 → 127 | **1 → 0** |
| `server/services/chamCong/vaoCa.service.js` | 322 → 308 | 111 → 95 | **1 → 0** |
| `server/services/chamCong/tanCa.service.js` | 283 → 269 | 76 → 60 | **1 → 0** |
| `server/services/chamCong/chamCongQr.service.js` | 479 → 462 | 138 → 111 | **3 → 1** |
| `server/services/chamCong/khoaIdempotencyChamCong.helper.js` *(mới)* | — → 66 | — → 22 | — → 0 |
| `server/services/chamCong/hauXuLyChamCong.helper.js` *(mới)* | — → 130 | — → 51 | — → 1 *(tập trung duy nhất)* |
| `server/services/heThong/tacVuDinhKy.service.js` | **475 → 363** | 83 → 72 | **1 → 0** |
| `server/services/heThong/dieuPhoiCron.service.js` *(mới)* | — → 178 | — → 31 | — → 1 *(node-cron)* |

- **Max LOC:** `641 → 462` (-27.9%).
- **Max Cyclomatic Complexity:** `164 → 127` (-22.6%).
- **Avg Cyclomatic Complexity / file:** `126.0 → 75.2` (**-40.3%**).
- **Direct Infra Coupling:** `9 → 5` (**-44.4%**).
- **Duplication (khối 5 dòng):** `4.81% → 3.82%` (**-20.6% tương đối**).

---

## 4. Cổng chất lượng & Giới hạn còn lại

- `npm test` (`DATN_QLNS_ChamCong_FaceRec_test`): **46/46 PASS** (0 fail).
- `npm run test:client` (Vitest): **5/5 PASS**.
- `npm run build` (`tsc --noEmit` + `vite build`): **PASS**.
- `npm run lint` (`oxlint src server`): **0 errors, 43 warnings** (giữ nguyên -3 warnings so với 46 baseline).
- `git diff --check`: **PASS**.
- **Giới hạn môi trường giữ rõ:** Redis server cục bộ chưa bật (`ECONNREFUSED`) nên queue BullMQ thật kết nối Redis sống chưa chạy trực tiếp (đã kiểm chứng đầy đủ bằng fake Queue/Worker seam cho enqueue, timeout fallback, late-job cleanup, retry vs `UnrecoverableError`, và drain guard); luồng nhận diện khuôn mặt Face Service (`nhanDienKhuonMat.service.js` / `thucThiQuetChamCong.service.js` end-to-end với Python FastAPI) thuộc cổng kiểm thử riêng của Đợt 4.
- **Hướng rollback:** Revert commit Đợt 3 hoặc checkout `28c590e` (cuối Đợt 2) — không có thay đổi schema CSDL hay API contract.
