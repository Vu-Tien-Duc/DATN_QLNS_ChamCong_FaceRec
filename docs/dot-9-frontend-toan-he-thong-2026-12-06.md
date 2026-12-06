# Báo Cáo Nghiệm Thu Đợt 9 — Frontend Toàn Hệ Thống

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 8 `refactor/dot-8-ai-va-rag` (`72d2ff6`)
- **Nhánh làm việc:** `refactor/dot-9-frontend-toan-du-an`
- **Phạm vi:** `src/hooks/useTrangTongQuan.ts`, `src/utils/thongKeTongQuan.utils.ts`, `src/pages/tongQuan/components/MucDuoiTongQuan.tsx`, `src/services/chamCong.api.ts`, `src/hooks/useDiemDanhTrucTuyenVaQr.ts`, `src/hooks/useKioskQrDong.ts`, `src/hooks/useHopThoaiAi.ts`, `src/components/troLyAi/troLyAi.helpers.ts`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Tách Logic Thuần Khỏi Hook Tổng Quan & Ép Kiểu DTO (`useTrangTongQuan.ts` + `thongKeTongQuan.utils.ts`)
1. **Tạo `src/utils/thongKeTongQuan.utils.ts` (0 phụ thuộc React/API):**
   - Tách toàn bộ hàm tính toán & lọc dữ liệu thuần ra khỏi `useTrangTongQuan.ts`: `splitActiveDashboardUsers`, `filterUsersByDepartmentScope` (lọc đa cấp cả đơn vị chính lẫn vai trò kiêm nhiệm), `createScopedRecordPredicate`, `countAttendanceStatuses`, `computeTodayAttendanceStats`, `computeDonutStats`, `computePersonalSevenDayStats`, `computeWeeklyTrend`, `getPunchMethodFlags`, `countPunchMethods`, `filterPunches`, `pickPreferredRecordForUser`, `resolveMyCurrentRecord` (hỗ trợ ca qua đêm còn mở), `filterRecordsOfUser`, `resolvePayrollStatusLabel`.
2. **Làm mỏng `src/hooks/useTrangTongQuan.ts` (`642 → 425` LOC, `-33.8%`, CC `202 → 106`, `-47.5%`, `any` `29 → 0`):**
   - Chuẩn hóa payload Socket (`NewPunchSocketPayload`, `FraudAlertSocketPayload`), payload API (`LeaveRequestsPayload`, `PayrollSummaryPayload`) và lỗi HTTP qua `readHttpErrorMessage`.
   - Loại bỏ toàn bộ `any` trong `useTrangTongQuan.ts`, cập nhật prop DTO cho `src/pages/tongQuan/components/MucDuoiTongQuan.tsx` (`UserProfile`, `ScheduleItem`, `LeaveRequestData`, `NhanSuTongQuan`, `any` giảm `7 → 1`).

### 1.2 Giữ API Service Thuần Giao Tiếp & Typed DTO (`src/services/chamCong.api.ts`)
- Bổ sung hệ thống interface DTO tường minh: `CampusConfigResponse`, `AttendancePunchRecordSummary`, `AttendanceManualActionPayload`, `AttendanceActionResponse`, `DynamicQrResponse`, `LivenessChallengeResponse`, `LivenessVerifyResponse`, `AbsentCronResult`, `VectorIndexStatsResponse`, `VectorIndexSyncResponse`, `QueueStatsResponse`, `KhoiHomNayResponse`.
- Chuẩn hóa helper nội bộ `unwrapEnvelope`, `mergeEnvelopeStatus`, `appendCommonPunchFields`, `parseHistoryResult` giúp **loại bỏ hoàn toàn `32 → 0` `any`** và giảm khối lặp (`dupBlocks` `34 → 6`, `-82.4%`) trong `chamCong.api.ts`, giữ nguyên 100% contract trả về cho mọi component/hook.

### 1.3 Tách Vòng Đời Kiosk QR Động Khỏi Điểm Danh GPS/Quét QR
1. **Tạo `src/hooks/useKioskQrDong.ts` (0 `any`, 0 dupBlocks):**
   - Tách riêng vòng đời Kiosk QR động (tải danh sách phòng học từ lịch hôm nay, sinh mã QR 20s, exponential backoff retry tối đa 3 lần khi lỗi mạng, đếm ngược theo timestamp thực, sao chép token, chế độ toàn màn hình).
2. **Rút gọn `src/hooks/useDiemDanhTrucTuyenVaQr.ts` (`675 → 471` LOC, `-30.2%`, CC `209 → 136`, `-34.9%`, `any` `7 → 0`):**
   - Chuyển lời gọi trực tiếp `apiClient.post('/cham-cong/vao-ca'|'/cham-cong/tan-ca')` sang `attendanceApi.manualCheckIn` / `attendanceApi.manualCheckOut` để gom toàn bộ giao tiếp API chấm công về lớp service thuần.

### 1.4 Dọn Trùng Lặp Từ Đợt 8 (`useHopThoaiAi.ts`)
- Bổ sung `formatChatTimeLabel` và `buildAssistantChatMessage` trong `src/components/troLyAi/troLyAi.helpers.ts`, dùng chung cho tạo tin nhắn streaming/final/error trong `src/hooks/useHopThoaiAi.ts` (`409 → 401` LOC).

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `72d2ff6` vs Đợt 9)

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Imports | Duplicate 5-line Blocks | Số lượng `any` |
|---|---:|---:|---:|---:|---:|
| `src/hooks/useTrangTongQuan.ts` | 642 → 425 (-33.8%) | 202 → 106 (-47.5%) | 13 → 14 | 6 → 0 (-100%) | **29 → 0** |
| `src/utils/thongKeTongQuan.utils.ts` *(mới)* | 0 → 301 | 0 → 131 | 2 | 0 | **0** |
| `src/pages/tongQuan/components/MucDuoiTongQuan.tsx` | 340 → 343 | 68 → 68 | 5 → 8 | 4 → 4 | **7 → 1** |
| `src/services/chamCong.api.ts` | 499 → 599 | 312 → 304 | 1 → 2 | 34 → 6 (-82.4%) | **32 → 0** |
| `src/hooks/useDiemDanhTrucTuyenVaQr.ts` | 675 → 471 (-30.2%) | 209 → 136 (-34.9%) | 14 → 12 | 4 → 3 | **7 → 0** |
| `src/hooks/useKioskQrDong.ts` *(mới)* | 0 → 220 | 0 → 59 | 7 | 0 | **0** |
| `src/hooks/useHopThoaiAi.ts` | 409 → 401 | 90 → 90 | 6 → 6 | 6 → 6 | **0** |
| `src/components/troLyAi/troLyAi.helpers.ts` | 151 → 162 | 30 → 32 | 1 → 1 | 0 → 0 | **0** |
| **Tổng vùng refactor Đợt 9** | — | — | — | **54 → 19 (-64.8%)** | **75 → 1 (-98.7%)** |

---

## 3. Bằng Chứng Kiểm Thử & Cổng Chất Lượng

| Cổng kiểm soát | Lệnh thực thi | Kết quả | Ghi chú |
|---|---|---|---|
| **Vitest Client Tests (Đợt 2, 5, 6, 8, 9)** | `npm run test:client` | **PASS (13/13, 5 suites)** | Gồm 3 test mới Đợt 9: pure dashboard stats + `useTrangTongQuan` (loading/error/retry/RBAC/no-duplicate API calls) + `useKioskQrDong` (retry + reload) |
| **Typecheck & Vite Build** | `npm run build` | **PASS (6.24s)** | `tsc --noEmit` (client + node) & `vite build` 0 lỗi |
| **Static Lint** | `npm run lint` | **PASS (0 errors, 40 warnings)** | Không phát sinh thêm warning nào |
| **Backend Test Suite** | `npm test` | **NOT RE-RUN ở Đợt 9** *(không sửa file `server/` nào ở Đợt 9; giữ kết quả 74/74 PASS từ `72d2ff6`)* | Tuân thủ nguyên tắc kiểm thử trọng tâm cho nhánh chỉ sửa `src/` & `docs/` |
| **Diff Hygiene** | `git diff --check` | **PASS (exit 0)** | Không có lỗi whitespace/conflict |

---

## 4. Giới Hạn & Hạng Mục Giữ Nguyên

- **Test môi trường JSDOM vs Trình duyệt thật:** Vitest chạy trong JSDOM với API/Socket được mock qua seam; hành vi WebRTC camera, Canvas/jsQR trên trình duyệt thật và Socket realtime end-to-end với server chạy thật ở Đợt 9 giữ trạng thái **`NOT RUN`** tại tầng UI component, được bảo toàn bằng `tsc --noEmit`, `vite build` và giữ nguyên 100% contract props/hooks.
- **Một số hook lớn đặc thù camera/WebGL (`useDangKyKhuonMat.ts` 865 dòng, `useQuetChamCong.ts` 644 dòng) & `any` ngoài vùng Đợt 9:** Tạm giữ nguyên để không xáo trộn vòng đời canvas/requestAnimationFrame của nhận diện khuôn mặt vừa ổn định từ Đợt 4.

---

## 5. Hướng Dẫn Rollback Độc Lập

```bash
git revert <commit-sha-dot-9>
# Hoặc quay lại cuối Đợt 8
git checkout refactor/dot-8-ai-va-rag
```
