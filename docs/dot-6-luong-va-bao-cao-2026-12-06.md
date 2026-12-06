# Báo Cáo Nghiệm Thu Đợt 6 — Lương và Báo Cáo

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 5 `refactor/dot-5-nghi-phep-day-bu-doi-ca` (`b3cbb37`)
- **Nhánh làm việc:** `refactor/dot-6-luong-va-bao-cao`
- **Phạm vi:** `server/services/phieuLuong/*`, `server/services/baoCao/*`, `server/controllers/phieuLuong.controller.js`, `server/controllers/baoCao.controller.js`, `src/hooks/useTrangPhieuLuong.ts`, `src/hooks/useThaoTacPhieuLuong.ts`, `src/hooks/useTrangBaoCao.ts`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Phân Hệ Lương (`server/services/phieuLuong/`)
1. **Tách Pure Calculator hoàn toàn độc lập khỏi DB (`server/services/phieuLuong/mayTinhLuongThue.utils.js` — 0 import hạ tầng):**
   - Tách `DEFAULT_TAX_BRACKETS`, `normalizePositionCode`, `normalizeTaxBrackets`, `calculatePersonalIncomeTax5Brackets`, `countPaidWeekdayHolidaysInMonth`, `aggregateAttendanceMetricsForPayroll` và `computePayrollFinancials` ra module tính toán thuần túy.
   - Đảm bảo 100% quy tắc làm tròn (`Math.round`), trần BHXH/BHYT (20× lương cơ sở) & BHTN (20× lương tối thiểu vùng), biểu thuế TNCN lũy tiến 5 bậc 2026, khấu trừ 10% cho giảng viên thỉnh giảng ≥ 2.000.000 đ và loại trừ ca gian lận khỏi giờ dạy/ngày công khớp tuyệt đối baseline.
   - `tinhThueVaLuong.helper.js` giảm từ `640 → 415` dòng (`-35.2%`), chỉ còn nạp tham số cấu hình và dữ liệu từ SQL Server rồi ủy thác cho calculator thuần.
2. **Tách vòng đời kỳ lương khỏi tính lương (`server/services/phieuLuong/trangThaiKyLuong.service.js`):**
   - Tách `runWithPayrollPeriodLock`, `getPeriodDateRange`, `lockMonthlyPayroll`, `unlockMonthlyPayroll`, `markPayrollAsPaid` kèm helper dùng chung `resolvePayrollTransitionScope`.
   - Ranh giới transaction rõ ràng: khóa kỳ (`nhap → da_duyet` + chốt `NhatKyChamCong.da_chot = true`), mở khóa (`da_duyet → nhap` + mở chốt `da_chot = false`), chi trả (`da_duyet → da_chi_tra`) chạy nguyên tử trong `runInTransaction` dưới khóa phân tán theo kỳ (`PAYROLL_PERIOD_${year}_${month}`); `NhatKyKiemToan` chỉ ghi sau khi SQL commit.
   - **Phát hiện & sửa lỗi thực tế có sẵn trong hệ thống nhờ runtime test SQL Server:** khi khóa/mở khóa kỳ lương, `NhatKyChamCong.update({ da_chot: true/false }, ...)` trước đó không truyền `validate: false` nên bị model-level validator `thoiGianHopLe()` của Sequelize ném lỗi `400 SequelizeValidationError` (do instance cập nhật hàng loạt không mang `thoi_gian_vao`). Đã thêm `validate: false` cho 2 lệnh cập nhật cờ `da_chot` này.
3. **Làm mỏng `phieuLuong.service.js` (`545 → 173` dòng, `-68.3%`):**
   - Tập trung vào `generateMonthlyPayroll` (retry tính lại hoàn toàn idempotent bằng `findOne` + `update` + xóa/tạo lại `PhuCapLuong`/`GiamTruLuong` trong cùng `runInTransaction`, không bao giờ nhân đôi bản ghi) và làm facade re-export giữ nguyên 100% contract cũ.

### 1.2 Phân Hệ Báo Cáo (`server/services/baoCao/`)
1. **Tách lớp phân quyền phạm vi & truy vấn nhân sự sang `server/services/baoCao/truyVanDuLieuBaoCao.helper.js`:**
   - Gom chung `resolveReportPermissions`, `validateReportFilterParams`, `fetchActiveNonAdminUserIds`, `resolveAttendanceReportTargetUserIds`, `resolveDepartmentAndUserScope` dùng cho cả `baoCao.service.js` (`398 → 283` dòng, `-28.9%`; xóa sạch trùng lặp `7 → 0`) và `xuatBaoCaoExcel.service.js` (`530 → 474` dòng, `-10.6%`).
   - Giữ riêng `dinhDangBaoCao.helper.js` làm lớp định dạng thuần & chống Excel Formula Injection (`sanitizeExcelCell`, `sanitizeExcelRow`).

### 1.3 Frontend (`src/hooks/`)
1. **Tách `src/hooks/useThaoTacPhieuLuong.ts` (344 dòng)** khỏi `src/hooks/useTrangPhieuLuong.ts` (`526 → 230` dòng, `-56.3%`; Complexity `158 → 54`, `-65.8%`): tách hoàn toàn thao tác tạo/khóa/mở khóa/chi trả/in PDF/xuất Excel khỏi luồng tải dữ liệu, chọn kỳ, lọc và phân trang, giữ 100% return shape cũ.
2. **Dọn 2 setter chưa dùng (`setSummaryData`, `setMonthlyData`) trong `src/hooks/useTrangBaoCao.ts`:** giảm cảnh báo `oxlint` từ `42 → 40` warnings.

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `b3cbb37` vs Đợt 6)

### 2.1 Kích Thước, Độ Phức Tạp & Trùng Lặp

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Imports | Duplicate 5-line Blocks |
|---|---:|---:|---:|---:|
| `server/services/phieuLuong/phieuLuong.service.js` | 545 → 173 (-68.3%) | 72 → 16 (-77.8%) | 8 → 8 | 31 → 0 (-100%) |
| `server/services/phieuLuong/tinhThueVaLuong.helper.js` | 640 → 415 (-35.2%) | 231 → 142 (-38.5%) | 5 → 6 | 0 → 0 |
| `server/services/phieuLuong/mayTinhLuongThue.utils.js` *(mới)* | 0 → 323 | 0 → 98 | 0 | 0 |
| `server/services/phieuLuong/trangThaiKyLuong.service.js` *(mới)* | 0 → 376 | 0 → 46 | 7 | 9 |
| `server/services/baoCao/baoCao.service.js` | 398 → 283 (-28.9%) | 112 → 66 (-41.1%) | 11 → 8 | 7 → 0 (-100%) |
| `server/services/baoCao/xuatBaoCaoExcel.service.js` | 530 → 474 (-10.6%) | 151 → 123 (-18.5%) | 10 → 6 | 6 → 6 |
| `server/services/baoCao/truyVanDuLieuBaoCao.helper.js` *(mới)* | 0 → 186 | 0 → 50 | 8 | 1 |
| `src/hooks/useTrangPhieuLuong.ts` | 526 → 230 (-56.3%) | 158 → 54 (-65.8%) | 10 → 9 | 3 → 0 (-100%) |
| `src/hooks/useThaoTacPhieuLuong.ts` *(mới)* | 0 → 344 | 0 → 105 | 6 | 5 |
| `src/hooks/useTrangBaoCao.ts` | 387 → 387 | 109 → 109 | 8 → 8 | 4 → 4 |
| **Tổng / Trung bình tập module Đợt 6** | — | **Avg CC: 138.8 → 80.9 (-41.7%)** | — | **51 → 25 (-51.0%)** |

### 2.2 Độ Phủ Kiểm Thử (`dot6LuongVaBaoCaoUnit.test.js` & `dot6LuongVaBaoCaoRuntime.test.js`)

| Module | Line % | Branch % | Funcs % |
|---|---:|---:|---:|
| `server/controllers/baoCao.controller.js` | **100.00%** | 100.00% | 100.00% |
| `server/routes/baoCao.routes.js` & `phieuLuong.routes.js` | **100.00%** | 100.00% | 100.00% |
| `server/services/phieuLuong/phieuLuong.service.js` | **95.93%** | 62.50% | 100.00% |
| `server/services/phieuLuong/mayTinhLuongThue.utils.js` *(unit)* | **94.41%** | 65.18% | 100.00% |
| `server/services/phieuLuong/tinhThueVaLuong.helper.js` | **88.89%** | 33.68% | 84.62% |
| `server/services/baoCao/baoCao.service.js` | **86.52%** | 49.25% | 84.62% |
| `server/services/phieuLuong/trangThaiKyLuong.service.js` | **83.20%** | 60.94% | 100.00% |
| `server/services/phieuLuong/xuatPhieuLuong.service.js` | **79.76%** | 37.21% | 87.50% |
| `server/services/baoCao/xuatBaoCaoExcel.service.js` | **74.21%** | 45.83% | 77.42% |
| `server/services/baoCao/dinhDangBaoCao.helper.js` | **72.59%** | 46.25% | 78.26% |
| `server/services/baoCao/truyVanDuLieuBaoCao.helper.js` | **66.49%** | 43.59% | 100.00% |

---

## 3. Bằng Chứng Kiểm Thử & Cổng Nghiệm Thu

| Cổng kiểm soát | Lệnh thực thi | Exit Code | Kết quả |
|---|---|---:|---|
| Node Đợt 6 pure calculator & formatter unit tests | `node --test --experimental-test-coverage server/tests/dot6LuongVaBaoCaoUnit.test.js` | `0` | **PASS — 3/3 tests** |
| Node Đợt 6 SQL Server runtime integration | `$env:NODE_ENV='test'; node --test --experimental-test-coverage server/tests/dot6LuongVaBaoCaoRuntime.test.js` | `0` | **PASS — 1/1 suite** (`DATN_QLNS_ChamCong_FaceRec_test`) |
| Node Backend toàn bộ test suite | `npm test` | `0` | **PASS — 62/62 tests** (10 suites, 82.1s, 0 fail) |
| Frontend Vitest hook tests | `npm run test:client` | `0` | **PASS — 8/8 tests** (3 test files) |
| TypeScript typecheck & Vite build | `npm run build` | `0` | **PASS** (`tsc` + `vite build` 6.01s) |
| Static lint (`oxlint`) | `npm run lint` | `0` | **PASS — 0 errors, 40 warnings** (-2 warnings so với Đợt 5) |
| Diff hygiene | `git diff --check` | `0` | **PASS** |

---

## 4. Giới Hạn Trung Thực (Không Giả Lập PASS)

- **Redis cục bộ:** Chưa bật dịch vụ Redis trong quá trình chạy test (`ECONNREFUSED` → sử dụng `In-Memory Fallback` cho khóa phân tán kỳ lương).
- **Xuất file binary Excel/PDF phía trình duyệt:** Backend kiểm thử đầy đủ JSON payload xuất Excel/PDF và kiểm soát công thức `sanitizeExcelCell`; đóng gói file `.xlsx` bằng `SheetJS`/`XLSX.writeFile` và in HTML qua iframe ẩn phía trình duyệt là thao tác UI không chạy headless browser trong đợt này.
- **Mở/duyệt PR độc lập:** Cần mở và duyệt PR riêng cho nhánh `refactor/dot-6-luong-va-bao-cao` trước khi sang Đợt 7.

---

## 5. Hướng Rollback Độc Lập

- Để quay lại trạng thái trước Đợt 6 (cuối Đợt 5 `b3cbb37`):
  ```bash
  git checkout refactor/dot-5-nghi-phep-day-bu-doi-ca
  # Hoặc revert riêng commit Đợt 6 trên nhánh hiện tại:
  git revert <commit-sha-dot-6>
  ```
- Không có thay đổi lược đồ CSDL, không có migration và không thay đổi bất kỳ endpoint HTTP, công thức làm tròn hay hợp đồng dữ liệu frontend nào.
