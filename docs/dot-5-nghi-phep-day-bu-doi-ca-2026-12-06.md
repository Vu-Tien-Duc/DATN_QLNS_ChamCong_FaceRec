# Báo Cáo Nghiệm Thu Đợt 5 — Nghỉ Phép, Dạy Bù, Đổi Ca

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 4 `refactor/dot-4-face-service-node-python` (`baa5481`)
- **Nhánh làm việc:** `refactor/dot-5-nghi-phep-day-bu-doi-ca`
- **Phạm vi:** `server/services/donNghiPhep/*`, `server/controllers/donNghiPhep.controller.js`, `server/routes/donNghiPhep.routes.js`, `src/hooks/useTrangDonNghiPhep.ts`, `src/hooks/useBieuMauDonNghiPhep.ts`, `src/hooks/useThaoTacDuyetDon.ts`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Backend (`server/services/donNghiPhep/`) — Tách CQRS & Quy Tắc Theo Loại Đơn
1. **Tách hoàn toàn Query chỉ đọc sang `server/services/donNghiPhep/truyVanDonNghiPhep.service.js`:**
   - Gom chung kiểm tra phạm vi xem theo vai trò/đơn vị (`assertCanViewUserLeaveScope`) và chứa 4 truy vấn độc lập: `fetchLeaveRequests`, `fetchLeaveRequestById`, `fetchLeaveBalance`, `fetchSubstituteLecturers`.
2. **Tách quy tắc đặc thù theo loại đơn & đầu vào sang `server/services/donNghiPhep/quyTacTaoDon.helper.js`:**
   - Chuẩn hóa hằng số loại đơn chữ thường `snake_case`: `VALID_LEAVE_TYPES` (`nghi_phep`, `day_bu`, `doi_ca`, `nghi_om`, `viec_rieng`, `giai_trinh_cong`, `giai_trinh_thieu_check_out`), `TIME_OFF_LEAVE_TYPES`, `SCHEDULE_CHANGE_TYPES`.
   - Tách rõ từng hàm quy tắc có thể unit test độc lập: `validateBaseLeaveDates`, `validateMissingCheckoutExplanation`, `validateScheduleChangeRule`, `validateSubstituteLecturerRule`, `resolveLeaveAttachment` (hỗ trợ DI MinIO storage seam), `assertNoOverlappingLeaveInTx`, `assertAnnualLeaveQuotaInTx`.
3. **Tách thẩm quyền duyệt & Optimistic Locking sang `server/services/donNghiPhep/quyenVaPhienBanDon.helper.js`:**
   - Tách `validateLeaveApprovalPermission` (hỗ trợ DI seam `findApplicant` / `isUserInDeanScope`), `assertExpectedVersion`, `formatAndEmitLeaveUpdate`, `assertSufficientAnnualLeaveQuota` khỏi `dongBoChamCongDonTu.helper.js` (và re-export tại `dongBoChamCongDonTu.helper.js` để bảo toàn 100% tương thích ngược).
4. **Làm mỏng `donNghiPhep.service.js` & chuẩn hóa `pheDuyetDon.service.js`:**
   - `donNghiPhep.service.js` giảm từ `613 → 260` dòng (`-57.6%`), đóng vai trò điều phối `createLeaveRequestDomain` (Distributed Lock → validate quy tắc → SQL transaction nguyên tử → Audit & Socket sau commit) và facade re-export Query + Command phê duyệt giữ nguyên 100% hợp đồng API.
   - `pheDuyetDon.service.js` gom chung `loadAndValidatePendingForApprover`, `recordLeaveAudit` và `notifyApplicantLeaveEmail`, giảm trùng lặp khối mã từ `25 → 11` (`-56.0%`), đảm bảo atomicity hoàn toàn trong `runInTransaction` cho: khóa bản ghi (`LOCK.UPDATE`), kiểm tra `expectedVersion`, kiểm tra quỹ phép năm, cập nhật `DonNghiPhep` kèm điều kiện `where: { id, trang_thai }`, ghi `LichSuDuyetDon`, đồng bộ hoặc hoàn tác `NhatKyChamCong` & `NgoaiLeLichTrinh`. Audit, email và Socket.IO chỉ chạy sau khi SQL commit.

### 1.2 Frontend (`src/hooks/`) — Tách Hook Theo Ranh Giới Thực Tế
1. **`src/hooks/useBieuMauDonNghiPhep.ts` (161 dòng):** Quản lý modal tạo đơn, state `createFormData`, `createReasonRef`, tính số ngày nghỉ làm việc trừ Chủ nhật/ngày lễ (`calculatedFormDays`), validation đặc thù `nghi_phep`/`day_bu`/`doi_ca` và gửi đơn.
2. **`src/hooks/useThaoTacDuyetDon.ts` (328 dòng):** Quản lý modal chi tiết & tải số dư người nộp (`selectedApplicantBalance`), modal duyệt/từ chối (`expectedVersion`, `soTietXacNhan`), hủy đơn (`handleCancelRequest`), xử lý tệp đính kèm an toàn (`isValidAttachmentUrl`, `handleOpenAttachment`) và quyền thao tác theo từng đơn.
3. **`src/hooks/useTrangDonNghiPhep.ts` (`800 → 386` dòng, `-51.8%`):** Tập trung tải danh sách/metadata, bộ lọc, KPI, phân trang, lắng nghe socket realtime và kết hợp 2 hook con — giữ nguyên 100% return contract với `TrangDonNghiPhep.tsx`.

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `baa5481` vs Đợt 5)

### 2.1 Kích Thước, Độ Phức Tạp & Trùng Lặp

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Imports | Duplicate 5-line Blocks |
|---|---:|---:|---:|---:|
| `server/services/donNghiPhep/donNghiPhep.service.js` | 613 → 260 (-57.6%) | 163 → 48 (-70.6%) | 14 → 10 | 2 → 0 |
| `server/services/donNghiPhep/dongBoChamCongDonTu.helper.js` | 556 → 380 (-31.7%) | 152 → 116 (-23.7%) | 10 → 8 | 5 → 5 |
| `server/services/donNghiPhep/pheDuyetDon.service.js` | 356 → 349 (-2.0%) | 84 → 62 (-26.2%) | 8 → 9 | 25 → 11 (-56.0%) |
| `src/hooks/useTrangDonNghiPhep.ts` | 800 → 386 (-51.8%) | 243 → 96 (-60.5%) | 15 → 16 | 3 → 0 |
| `server/services/donNghiPhep/truyVanDonNghiPhep.service.js` *(mới)* | 0 → 184 | 0 → 36 | 6 | 0 |
| `server/services/donNghiPhep/quyTacTaoDon.helper.js` *(mới)* | 0 → 381 | 0 → 76 | 7 | 2 |
| `server/services/donNghiPhep/quyenVaPhienBanDon.helper.js` *(mới)* | 0 → 199 | 0 → 39 | 6 | 0 |
| `src/hooks/useBieuMauDonNghiPhep.ts` *(mới)* | 0 → 161 | 0 → 35 | 4 | 0 |
| `src/hooks/useThaoTacDuyetDon.ts` *(mới)* | 0 → 328 | 0 → 114 | 7 | 2 |
| **Trung bình Complexity trên tập module** | — | **160.5 → 69.1 (-56.9%)** | — | — |

### 2.2 Độ Phủ Kiểm Thử Runtime (`dot5DonNghiPhepRuntime.test.js` trên SQL Server test)

| Module | Line % | Branch % | Funcs % |
|---|---:|---:|---:|
| `server/routes/donNghiPhep.routes.js` | **92.21%** | 66.67% | 50.00% |
| `server/controllers/donNghiPhep.controller.js` | **91.34%** | 56.25% | 62.50% |
| `server/services/donNghiPhep/tinhPhepNam.helper.js` | **89.26%** | 56.14% | 100.00% |
| `server/services/donNghiPhep/pheDuyetDon.service.js` | **87.36%** | 60.56% | 76.92% |
| `server/services/donNghiPhep/donNghiPhep.service.js` | **86.87%** | 65.45% | 75.00% |
| `server/services/donNghiPhep/quyenVaPhienBanDon.helper.js` | **73.23%** | 57.89% | 100.00% |
| `server/services/donNghiPhep/quyTacTaoDon.helper.js` | **65.26%** | 54.90% | 85.71% |
| `server/services/donNghiPhep/dongBoChamCongDonTu.helper.js` | **50.13%** | 22.39% | 80.00% |
| `server/services/donNghiPhep/hoanTacChamCongDonTu.helper.js` | **49.10%** | 20.83% | 40.00% |
| `server/services/donNghiPhep/truyVanDonNghiPhep.service.js` | **40.98%** | 25.00% | 20.00% |

---

## 3. Bằng Chứng Kiểm Thử & Cổng Nghiệm Thu

| Cổng kiểm soát | Lệnh thực thi | Exit Code | Kết quả |
|---|---|---:|---|
| Node Đợt 5 unit & seam tests | `node --test --experimental-test-coverage server/tests/dot5DonNghiPhepUnit.test.js` | `0` | **PASS — 4/4 tests** |
| Node Đợt 5 SQL Server runtime integration | `$env:NODE_ENV='test'; node --test --experimental-test-coverage server/tests/dot5DonNghiPhepRuntime.test.js` | `0` | **PASS — 2/2 tests** (`DATN_QLNS_ChamCong_FaceRec_test`) |
| Node Backend toàn bộ test suite | `npm test` | `0` | **PASS — 58/58 tests** (9 suites, 75.1s, 0 fail) |
| Frontend Vitest hook tests | `npm run test:client` | `0` | **PASS — 7/7 tests** (2 test files, gồm 2 tests Đợt 5) |
| TypeScript typecheck & Vite build | `npm run build` | `0` | **PASS** (`tsc` + `vite build` 5.75s) |
| Static lint (`oxlint`) | `npm run lint` | `0` | **PASS — 0 errors, 42 warnings** (-1 warning so với Đợt 4) |
| Diff hygiene | `git diff --check` | `0` | **PASS** |

---

## 4. Giới Hạn Trung Thực (Không Giả Lập PASS)

- **Dịch vụ ngoại vi trong phiên test:** Redis cục bộ chưa bật (`ECONNREFUSED` → chạy bằng `In-Memory Fallback`), SMTP thật và MinIO live không gọi ra mạng trong integration test (upload MinIO được xác thực bằng DI seam trong `dot5DonNghiPhepUnit.test.js`).
- **Độ phủ nhánh phụ:** Các nhánh `giai_trinh_thieu_check_out` (liên kết bản ghi thiếu check-out + `so_tiet_xac_nhan`), `GET /api/don-nghi-phep`, `GET /api/don-nghi-phep/:id` và `GET /api/don-nghi-phep/giang-vien-day-thay` (`truyVanDonNghiPhep.service.js` đang ở `40.98%`) chưa có bài test runtime HTTP riêng trong Đợt 5; được ghi nhận rõ để mở rộng nếu cần.
- **Mở/duyệt PR độc lập:** Cần mở và duyệt PR riêng cho nhánh `refactor/dot-5-nghi-phep-day-bu-doi-ca` trước khi chuyển sang Đợt 6.

---

## 5. Hướng Rollback Độc Lập

- Để quay lại trạng thái trước Đợt 5 (cuối Đợt 4 `baa5481`):
  ```bash
  git checkout refactor/dot-4-face-service-node-python
  # Hoặc revert riêng commit Đợt 5 trên nhánh hiện tại:
  git revert <commit-sha-dot-5>
  ```
- Không có thay đổi lược đồ CSDL, không có migration và không thay đổi bất kỳ endpoint HTTP, mã lỗi hay hợp đồng dữ liệu frontend nào.
