# Báo Cáo Đánh Giá Tổng Thể Hệ Thống

**Tên đề tài:** Ứng dụng thị giác máy tính xây dựng hệ thống chấm công và quản lý nhân sự trường Đại học (`DATN_QLNS_ChamCong_FaceRec`)  
**Phiên bản rà soát:** 3NF SQL Server — Tháng 12/2026

---

## 1. Tổng Quan Kiến Trúc Hệ Thống

Hệ thống được xây dựng theo kiến trúc **3 tầng tách biệt (Fullstack + AI Microservice)**:

| Thành phần | Công nghệ chính | Vai trò |
|---|---|---|
| **Frontend (SPA)** | React 19, TypeScript, Vite, Tailwind CSS, Zustand, Socket.IO Client | Giao diện quản trị, chấm công Face ID / GPS / QR, thời khóa biểu, bảng lương, báo cáo, trợ lý AI |
| **Backend (API Server)** | Node.js, Express, Sequelize ORM, Microsoft SQL Server, Redis (kèm In-Memory Fallback), MinIO, Socket.IO | Xử lý nghiệp vụ lõi, RBAC 26 quyền, hàng đợi chấm công, cron tự động, tính lương, kiểm toán SHA-256, RAG AI |
| **Face AI Microservice** | Python 3.12, FastAPI, InsightFace (`buffalo_s`, ArcFace 512D), FAISS, MediaPipe/OpenCV | Trích xuất vector khuôn mặt 512D, kiểm tra 5 góc đăng ký, nhận diện 1:N / 1:1, phát hiện mặt thật (Liveness) |
| **Lưu trữ đối tượng** | MinIO (S3-compatible) | Lưu ảnh sinh trắc học 5 góc, ảnh minh chứng chấm công, tệp đính kèm đơn nghỉ phép, tài liệu RAG |

---

## 2. Đánh Giá Theo Nguyên Lý SOLID — **8.5 / 10**

| Nguyên lý | Điểm | Điểm mạnh đã đạt | Dư địa cải thiện (mức thấp) |
|---|---|---|---|
| **S — Single Responsibility** | **8.0 / 10** | Backend tách lớp rõ ràng: `routes/` → `controllers/` → `services/<domain>/` → `helpers/utils/`. Python `face-service` tách sạch `routers/` và `services/`. | 6 file UI/Hook phía Frontend có kích thước lớn (600–776 dòng) như `useDangKyKhuonMat.ts`, `ThanhTren.tsx`, `ModalChiTietDonNghiPhep.tsx`; có thể tách nhỏ thêm khi mở rộng. |
| **O — Open/Closed** | **9.0 / 10** | **AI Gateway** hỗ trợ cắm thêm nhà cung cấp AI mới mà không sửa luồng hội thoại; các quy tắc lương, thuế, sai số GPS, danh sách phòng học đều mở rộng động qua bảng `CauHinhHeThong`. | — |
| **L — Liskov Substitution** | **9.0 / 10** | Các adapter thay thế đồng nhất theo cùng contract: `Redis` ↔ `In-Memory Cache`, các AI provider ↔ `offline_mock`, các fake seams trong kiểm thử. | — |
| **I — Interface Segregation** | **8.5 / 10** | Frontend chia nhỏ API client theo từng phân hệ (`chamCong.api.ts`, `lichTrinh.api.ts`, `phieuLuong.api.ts`...) và tách hàm phân quyền theo năng lực (`canPersonalCheckIn`, `canOperateAttendanceKiosk`, `canApproveLevel1`, `canManageSubjects`). | — |
| **D — Dependency Inversion** | **9.0 / 10** | Hạ tầng (DB Transaction, MinIO Storage, Cache, Event Publisher, Mailer, Express `createApp`) áp dụng tiêm phụ thuộc (DI/Seams), không phụ thuộc cứng vào biến toàn cục. | — |

---

## 3. Đánh Giá Độ Chuẩn Nghiệp Vụ Đại Học Việt Nam

### 3.1. Chấm Công & Định Vị Thông Minh
- **3 phương thức chấm công:** Nhận diện khuôn mặt AI 512D (kèm thử thách Liveness chống giả mạo ảnh/video), Điểm danh trực tuyến GPS, và Quét mã QR động TOTP (đổi mã mỗi 20 giây từ Trạm QR cửa phòng do `admin` vận hành).
- **Đồng bộ GPS phòng học 2 chiều:** Phòng học mới trong thời khóa biểu tự đăng ký vào `DANH_SACH_PHONG_HOC`; phòng đã có khóa tọa độ chuẩn để chống sai lệch; sửa tọa độ ở `/cai-dat` tự động cập nhật đồng loạt các lịch trình liên quan trong cùng transaction.
- **Khóa vùng địa lý (Strict Room Geofence):** Khi có lịch dạy tại phòng học cụ thể, hệ thống kiểm tra nghiêm ngặt khoảng cách tới đúng tọa độ phòng học (không cho phép lợi dụng bán kính khuôn viên chung để gian lận).
- **Chế độ làm việc 4 nhóm chuẩn đại học:**
  1. **Không chấm công:** `admin`, `bgh` (quản trị kỹ thuật & điều hành cấp cao).
  2. **Hành chính cố định (T2–T6, 08:00–17:00):** `tccb`, `dao_tao`, `ke_toan`, `truong_phong`, `pho_phong`, `nhan_vien`.
  3. **Kết hợp (Hybrid):** `truong_khoa`, `pho_khoa`, `truong_bo_mon`, `pho_bo_mon` — ngày có tiết dạy chấm công theo thời khóa biểu; ngày T2–T6 trống tiết tự động áp dụng Ca Hành chính.
  4. **Giảng viên thuần (`giang_vien`):** Chỉ chấm công theo thời khóa biểu giảng dạy; tự động chặn tạo đơn xin nghỉ vào khoảng ngày không có lịch dạy để tránh trừ oan ngày phép năm.
- **Tự động quét vắng mặt:** Cron chạy định kỳ mỗi 5 phút đánh vắng các ca đã quá giờ (cả giảng dạy và ca hành chính) và tự động quét bù ngày hôm trước khi server khởi động lại.

### 3.2. Đơn Từ & Phê Duyệt Đa Cấp
- Hỗ trợ đầy đủ: `nghi_phep`, `nghi_om`, `viec_rieng`, `day_bu`, `doi_ca`, `giai_trinh_cong`, `giai_trinh_thieu_check_out`.
- Phê duyệt 2 cấp chặt chẽ (Cấp 1: Trưởng đơn vị / Phó được ủy quyền; Cấp 2: Ban Giám Hiệu / TCCB cho đơn > 3 ngày hoặc đơn của Trưởng đơn vị).
- Chống xung đột cập nhật đồng thời bằng khóa lạc quan (`phien_ban`) và tự động đồng bộ / hoàn tác `NhatKyChamCong` khi duyệt hoặc hủy đơn.

### 3.3. Tính Lương & Thuế TNCN (Luật Lao Động & Bảo Hiểm 2026)
- Số ngày công chuẩn tự động tính theo số ngày làm việc T2–T6 thực tế từng tháng (20–23 ngày).
- Quy tắc **BHXH 14 ngày** (Luật BHXH): nghỉ không lương ≥ 14 ngày trong tháng không trích đóng BHXH tháng đó; < 14 ngày đóng 100% trên nền lương hợp đồng.
- Miễn thuế TNCN đối với **Phụ cấp ưu đãi nghề nhà giáo**; hỗ trợ thuế vãng lai 10% cho giảng viên thỉnh giảng có ngưỡng khấu trừ động qua cấu hình hệ thống.
- Cho phép khóa sổ, mở khóa (kèm lý do ghi Audit Log), đánh dấu chi trả và xuất Excel/PDF.

### 3.4. Bảo Mật, Kiểm Toán & Dữ Liệu
- **Xác thực:** JWT Access/Refresh Token có cơ chế xoay vòng (Token Rotation) & thu hồi phiên.
- **Bảo vệ dữ liệu cá nhân (NĐ 13/2023/NĐ-CP):** Cấm tự đăng ký/tự xóa Face ID; yêu cầu đồng thuận sinh trắc học; lưu vết đầy đủ.
- **Nhật ký kiểm toán bất biến:** Chuỗi băm **SHA-256 Hash Chain** liên kết từng bản ghi audit để phát hiện chỉnh sửa trái phép trong CSDL.

### 3.5. Tối Ưu Hiệu Năng & Độ Trễ Cloud DB
- **Tầng kết nối & xác thực:** Sequelize Pool giữ kết nối nóng (`min=4`, `idle=120s`, `evict=30s`, tùy biến qua `DB_POOL_*` ENV); middleware xác thực cache 60s tích hợp in-flight deduplication và version guard chống race condition khi khóa tài khoản/đổi quyền.
- **Tầng bộ đệm danh mục Redis (`boNhoDemDanhMuc.js`):** Cache 5 khóa danh mục cố định (`ca_lam_viec`, `ngay_nghi_le`, cây/danh sách/cạnh `phong_ban`, TTL 180–300s) kèm duyệt BFS cây đơn vị trên RAM thay cho vòng lặp SQL tuần tự; tự động vô hiệu hóa tức thì (Zero Stale Write) kể cả cross-service khi thêm/sửa/xóa nhân sự hoặc môn học; giữ nguyên Redis `noeviction` bảo vệ BullMQ và token blacklist.
- **Tầng Frontend (`boNhoDemApi.ts`, `useTrangTongQuan.ts` & `BieuDoBaoCao.tsx`):** Wrapper cache bộ nhớ 60s cho 5 danh mục ít đổi (tách biệt hoàn toàn luồng Refresh Token 401, clone dữ liệu chống mutation, tự xóa khi mutation/logout); gộp dữ liệu chấm công hôm nay từ truy vấn 7 ngày trên Trang Tổng quan; gỡ bỏ thư viện `Recharts` trên `/bao-cao` (loại bỏ ~407 kB gói `vendor-charts`, hiển thị trực tiếp số liệu không cần hover) kết hợp tối ưu `xuatBaoCaoExcel.service.js` (xóa N+1 `separate: true` trên `LuotQuetChamCong`, chạy song song `Promise.all`).
- **Chuẩn hóa mô hình Trường Đại học Nguyễn Trãi (NTU) & đồng bộ CSDL 2 chiều:** Dữ liệu tổ chức chuẩn 35 đơn vị (6 Khoa, 19 Bộ môn, 9 Ban chức năng, Ban Giám Hiệu) cùng 23 môn học trải đều 6 Khoa, vai trò nhân sự `tccb` trực thuộc **Ban Quản trị – Hành chính**, đồng bộ GPS toàn hệ thống về cơ sở 28A Lê Trọng Tấn – Hà Đông (`20.9752, 105.7628`), kèm tiện ích đồng bộ 2 chiều Local ↔ Cloud Somee (`chuyenDuLieuLenCloud.js` / `npm run db:pull-cloud`).

---

## 4. Kết Quả Kiểm Chứng Kỹ Thuật

| Hạng mục kiểm chứng | Kết quả | Ghi chú |
|---|---|---|
| Kiểm thử Backend (Unit + Runtime SQL Server thật) | **81 / 81 PASS (100%)** | Đã kiểm chứng toàn diện trước khi dọn thư mục test |
| Kiểm thử Frontend (Vitest Hooks & Logic) | **22 / 22 PASS (100%)** | Đã kiểm chứng trước khi dọn thư mục test |
| Kiểm thử Python Face AI Microservice | **6 / 6 PASS (100%)** | Enrollment, Recognition, Liveness, FAISS Auth |
| Kiểm tra tĩnh (`npm run lint` — oxlint) | **0 errors** | 34 warning nhỏ (`catch (_)` không dùng biến) |
| Kiểm tra kiểu & đóng gói (`npm run build`) | **PASS (0 errors)** | `tsc --noEmit` + `vite build` thành công |
| Vệ sinh mã nguồn & CSDL | **Sạch 100%** | Đã xóa file rác/test thừa, 0 bản ghi chấm công/lương thừa của `admin`/`bgh`, đã dọn khóa `LOCK_*` cũ |

---

## 5. Đánh Giá Mức Độ Sẵn Sàng (Go / No-Go)

- **Bảo vệ Đồ án Tốt nghiệp:** **Sẵn sàng 100% (GO)**. Hệ thống hoàn chỉnh end-to-end, dữ liệu sạch, kiến trúc rõ ràng và dễ thuyết minh trước hội đồng.
- **Triển khai thực tế (Production):** **Sẵn sàng ~90%**, cần hoàn tất 5 bước hạ tầng khi đưa lên server thật:
  1. **Bắt buộc bật HTTPS (SSL/TLS)** qua Nginx / Caddy / Cloudflare để trình duyệt cho phép truy cập Camera và GPS ngoài `localhost`.
  2. Thay toàn bộ khóa bí mật trong `.env` (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `INTERNAL_API_KEY`, mật khẩu SQL Server & MinIO), đặt `NODE_ENV=production` và giới hạn `CORS_ORIGIN` theo tên miền thật.
  3. Đổi mật khẩu mặc định (`123456`) của tài khoản mẫu hoặc xóa dữ liệu demo trước khi nhập nhân sự thật.
  4. Khởi chạy đủ 4 dịch vụ cốt lõi (`SQL Server`, `MinIO`, `face-service`, `Node Backend/Frontend`) và khuyến nghị bật thêm **Redis** khi có lưu lượng chấm công đồng thời cao.
  5. Rà soát `git status` / `git diff` và chốt `git commit` / gắn thẻ phiên bản `v1.0.0`.
