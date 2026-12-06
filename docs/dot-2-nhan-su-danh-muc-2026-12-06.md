# Báo cáo nghiệm thu Đợt 2 — Nhân sự và danh mục (2026-12-06)

## 1. Phạm vi và cơ sở đối chiếu

- **Baseline gốc:** `baseline/solid-2026-12-05` (`b654e0a5b26a2986a88a0cf08eeca00ad71e3f1a`).
- **Base commit trước Đợt 2:** `1b031db` (nhánh `refactor/dot-1-loi-cau-hinh-seam`, sau commit code Đợt 1 `a38f0a5`).
- **Nhánh Đợt 2:** `refactor/dot-2-nhan-su-danh-muc`.
- **Phạm vi refactor trong Đợt 2:**
  - **Lịch trình (SRP — tách quy tắc domain thuần khỏi DB/xung đột):**
    - Tách mới `server/services/nhanSu/lichTrinhValidation.helper.js` (0 phụ thuộc Sequelize/models): chuẩn hóa phòng, giao nhau giờ/tiết/tuần, kiểm tra ngày dương lịch, ca hành chính/dải tiết, điều kiện đối tượng giảng dạy & môn học, ngày đơn không lặp, lịch dạy bù, khung giờ/tiết theo ca, năm học/học kỳ.
    - Thu gọn `server/services/nhanSu/lichTrinhXungDot.helper.js` (743 → 414 dòng) tập trung vào kiểm tra xung đột DB, RBAC phạm vi khoa và định dạng dữ liệu (re-export đầy đủ để tương thích ngược).
    - Cập nhật `server/services/nhanSu/lichTrinh.service.js` và `server/services/nhanSu/lichTrinhNgoaiLe.helper.js` import trực tiếp từ `lichTrinhValidation.helper.js`, gỡ phụ thuộc vào `ngayNghiLe.service.js` và bỏ 3 import thừa từ baseline.
  - **Nhập Excel nhân sự (SRP + DIP seam):**
    - Tách mới `server/services/nhanSu/nguoiDungNhapExcel.helper.js` (0 phụ thuộc CSDL): chuẩn hóa dấu tiếng Việt, sinh mã cán bộ duy nhất, kiểm tra giới hạn đợt nhập, đối chiếu trùng lặp.
    - Refactor `server/services/nhanSu/nguoiDungNhapExcel.service.js` (264 → 176 dòng) với factory `createExcelUserImporter(deps)` (giữ nguyên export mặc định `importUsersFromExcel`).
  - **Controller mỏng:**
    - Chuyển quy tắc đồng thuận sinh trắc học theo Nghị định 13/2023/NĐ-CP (`assertBiometricConsentND13`) từ `server/controllers/nguoiDung.controller.js` sang `server/services/nhanSu/nguoiDungValidation.helper.js` (giữ nguyên mã `400 BIOMETRIC_CONSENT_REQUIRED_ND13` và không can thiệp logic Đợt 4).
    - Rà soát các controller danh mục (`phongBan`, `monHoc`, `caLamViec`, `ngayNghiLe`, `lichTrinh`) đã mỏng, không tạo wrapper `BaseRepository` thừa.
  - **Frontend hooks (tách vòng đời form/modal độc lập khỏi tải dữ liệu/lọc/phân trang):**
    - Tách `src/hooks/useBieuMauNguoiDung.ts` khỏi `src/hooks/useTrangNguoiDung.ts` (650 → 267 dòng).
    - Tách `src/hooks/useBieuMauLichTrinh.ts` khỏi `src/hooks/useTrangLichTrinh.ts` (622 → 387 dòng).
    - Tách `src/hooks/useBieuMauNgayNghiLe.ts` khỏi `src/hooks/useTrangNgayNghiLe.ts` (403 → 274 dòng).
    - Giữ nguyên 100% API trả về của 3 hook trang để các page không phát sinh breaking change.
- **Kiểm thử mới bổ sung:**
  - Backend pure unit tests: `server/tests/dot2NhanSuValidation.test.js` (8 tests, không phụ thuộc CSDL).
  - Backend runtime API contract & scoping tests trên SQL Server test DB (`DATN_QLNS_ChamCong_FaceRec_test`): `server/tests/dot2NhanSuCrudContract.test.js` (8 kịch bản end-to-end).
  - Frontend React hook tests (Vitest + `@testing-library/react` + `jsdom`): `vitest.config.mts`, script `npm run test:client` trong `package.json`, và `src/hooks/__tests__/dot2NhanSuHooks.test.ts` (5 tests cho 3 hook mới tách).

---

## 2. So sánh chỉ số Trước / Sau (`1b031db` → Đợt 2)

### 2.1. Độ phủ kiểm thử Backend (Node `--experimental-test-coverage`)

Chạy `node --test --test-concurrency=1 --experimental-test-coverage server/tests/dot2NhanSuValidation.test.js server/tests/dot2NhanSuCrudContract.test.js` (16/16 PASS trên `DATN_QLNS_ChamCong_FaceRec_test`). Trước Đợt 2, các file trong `server/services/nhanSu/` chưa có bộ test riêng (chỉ có 1 smoke probe `GET /api/ca-lam-viec` ở Đợt 1).

| File `server/services/nhanSu/` | Line % | Branch % | Func % |
|---|---:|---:|---:|
| `nguoiDungNhapExcel.helper.js` *(mới)* | **100.00%** | 80.00% | 100.00% |
| `lichTrinhValidation.helper.js` *(mới)* | **93.27%** | 66.92% | 100.00% |
| `giangVienCongKhai.service.js` | **92.65%** | 52.17% | 90.00% |
| `nguoiDungNhapExcel.service.js` | **91.43%** | 72.41% | 83.33% |
| `lichTrinhXungDot.helper.js` | **90.31%** | 50.00% | 94.44% |
| `nguoiDungTaoVaDinhDang.helper.js` | **87.58%** | 19.05% | 100.00% |
| `phongBanHoTro.helper.js` | **85.58%** | 58.72% | 91.67% |
| `nguoiDung.service.js` | **78.90%** | 43.75% | 55.56% |
| `nguoiDungCapNhat.helper.js` | **77.17%** | 15.63% | 63.64% |
| `caLamViec.service.js` | **75.31%** | 36.67% | 75.00% |
| `lichTrinh.service.js` | **74.71%** | 26.61% | 66.67% |
| `monHoc.service.js` | **71.33%** | 33.96% | 75.00% |
| `ngayNghiLe.service.js` | **70.79%** | 51.52% | 77.78% |
| `lichTrinhNgoaiLe.helper.js` | **70.41%** | 41.18% | 66.67% |
| `phongBan.service.js` | **70.13%** | 49.52% | 68.75% |
| `nguoiDungValidation.helper.js` | **65.66%** | 25.00% | 77.78% |

### 2.2. Complexity, Coupling và Duplication (đo tĩnh trên tập file sửa/tạo Đợt 2)

| File | LOC (Trước → Sau) | Complexity (Trước → Sau) | DB/Model Deps (Trước → Sau) |
|---|---:|---:|---:|
| `server/controllers/nguoiDung.controller.js` | 159 → 151 | 27 → 25 | 0 → 0 |
| `server/services/nhanSu/nguoiDungValidation.helper.js` | 451 → 464 | 167 → 169 | 2 → 2 |
| `server/services/nhanSu/lichTrinhXungDot.helper.js` | **743 → 414** | **249 → 121** | 2 → 2 |
| `server/services/nhanSu/lichTrinhValidation.helper.js` *(mới)* | — → 402 | — → 133 | **— → 0** |
| `server/services/nhanSu/lichTrinh.service.js` | 614 → 614 | 141 → 141 | 2 → 2 |
| `server/services/nhanSu/lichTrinhNgoaiLe.helper.js` | 436 → 437 | 115 → 115 | 2 → 2 |
| `server/services/nhanSu/nguoiDungNhapExcel.service.js` | **264 → 176** | **46 → 27** | 2 → 2 |
| `server/services/nhanSu/nguoiDungNhapExcel.helper.js` *(mới)* | — → 158 | — → 28 | **— → 0** |
| `src/hooks/useTrangNguoiDung.ts` | **650 → 267** | **148 → 58** | 0 → 0 |
| `src/hooks/useBieuMauNguoiDung.ts` *(mới)* | — → 407 | — → 91 | 0 → 0 |
| `src/hooks/useTrangLichTrinh.ts` | **622 → 387** | **84 → 41** | 0 → 0 |
| `src/hooks/useBieuMauLichTrinh.ts` *(mới)* | — → 324 | — → 44 | 0 → 0 |
| `src/hooks/useTrangNgayNghiLe.ts` | **403 → 274** | **70 → 53** | 0 → 0 |
| `src/hooks/useBieuMauNgayNghiLe.ts` *(mới)* | — → 138 | — → 18 | 0 → 0 |

- **Max LOC:** `743 → 614`.
- **Max Cyclomatic Complexity:** `249 → 169` (-32.1%).
- **Avg Cyclomatic Complexity / file:** `116.3 → 76.0` (-34.7%).
- **Duplication (khối 5 dòng trên tập file Đợt 2):** `1.81% → 1.86%` (+0.05%, ổn định < 2%).

---

## 3. Bằng chứng kiểm thử và cổng chất lượng

| Lệnh / Cổng | Kết quả | Chi tiết |
|---|---|---|
| `npm test` (`DB_TEST_NAME=DATN_QLNS_ChamCong_FaceRec_test`) | **PASS (35/35)** | Gồm 19 test Đợt 0/1 + 8 unit test Đợt 2 + 8 runtime SQL Server integration tests Đợt 2; xác minh đúng test DB trước request & teardown. |
| `npm run test:client` (Vitest + RTL + jsdom) | **PASS (5/5)** | Kiểm thử `useBieuMauNguoiDung`, `useBieuMauLichTrinh`, `useBieuMauNgayNghiLe` (mở modal, RBAC role options, validate form, xử lý 409 conflict, ngoại lệ lịch, CRUD ngày nghỉ lễ). |
| `npm run build` (`tsc --noEmit` + `vite build`) | **PASS** | 0 lỗi TypeScript trên cả `tsconfig.json` & `tsconfig.node.json`; Vite build thành công (3.88s). |
| `npm run lint` (`oxlint src server`) | **PASS** | **0 errors, 43 warnings** (giảm 3 warnings so với 46 baseline do dọn 3 import thừa trong file Đợt 2). |
| `git diff --check` | **PASS** | Không có lỗi whitespace/conflict marker. |

---

## 4. Giới hạn còn lại & Hướng rollback

- **Giới hạn môi trường kiểm thử:** Redis cục bộ không chạy (`ECONNREFUSED` → chạy bằng In-Memory Fallback); Python Face Service không bật trong phiên chạy test Đợt 2 (chỉ ảnh hưởng cảnh báo ở health probe Đợt 1; kiểm thử luồng Node ↔ Python thuộc Đợt 4).
- **Phạm vi giữ nguyên có chủ đích:** 2 hook danh mục nhỏ hơn (`useTrangMonHoc.ts` 293 dòng, `useTrangCaLamViec.ts` 278 dòng) không tách cơ học theo LOC; không thay đổi schema CSDL, API contract hay quyền.
- **Cổng PR:** Nhánh `refactor/dot-2-nhan-su-danh-muc` cần được mở PR review độc lập (sau hoặc nối tiếp PR Đợt 1 `refactor/dot-1-loi-cau-hinh-seam`).
- **Hướng rollback độc lập:** Có thể quay lại trạng thái trước Đợt 2 bằng `git revert <dot2-commit-sha>` hoặc checkout `1b031db` (cuối Đợt 1) / `baseline/solid-2026-12-05` mà không cần migration CSDL ngược.
