# Đặc Tả Chi Tiết Phân Quyền & Vai Trò Hệ Thống (RBAC)

Tài liệu này mô tả chính xác quyền hạn, phạm vi dữ liệu và hành vi của **13 vai trò chuẩn (`snake_case`)** trong hệ thống, đối chiếu trực tiếp từ `server/config/permissions.js`, `src/utils/phanQuyen.ts`, `src/layouts/ThanhBen.tsx` và các tuyến API Backend.

---

## 1. Phân Nhóm 13 Vai Trò & Chế Độ Làm Việc

| Nhóm | Mã vai trò chuẩn | Tên hiển thị | Chấm công cá nhân | Chế độ làm việc |
|---|---|---|---|---|
| **Điều hành & Quản trị** | `admin` | Quản trị viên Hệ thống (IT) | **Không** | Không chấm công, không tính lương |
| | `bgh` | Ban Giám Hiệu | **Không** | Không chấm công, không tính lương |
| **Ban chức năng** | `tccb` | Tổ chức Cán bộ *(Ban Quản trị – Hành chính)* | **Có** | Ca Hành chính (T2–T6, 08:00–17:00) |
| | `dao_tao` | Đào tạo *(Ban Đào tạo và Khoa học công nghệ)* | **Có** | Ca Hành chính (T2–T6, 08:00–17:00) |
| | `ke_toan` | Kế toán – Tài vụ *(Ban Tài chính – Kế toán)* | **Có** | Ca Hành chính (T2–T6, 08:00–17:00) |
| **Lãnh đạo Khoa / Bộ môn (Hybrid)** | `truong_khoa` | Trưởng Khoa | **Có** | **Hybrid:** Có tiết theo TKB; trống tiết T2–T6 trực Ca Hành chính |
| | `pho_khoa` | Phó Trưởng Khoa | **Có** | **Hybrid** (như trên) |
| | `truong_bo_mon` | Trưởng Bộ môn | **Có** | **Hybrid** (như trên) |
| | `pho_bo_mon` | Phó Trưởng Bộ môn | **Có** | **Hybrid** (như trên) |
| **Lãnh đạo Phòng ban** | `truong_phong` | Trưởng Phòng | **Có** | Ca Hành chính (T2–T6, 08:00–17:00) |
| | `pho_phong` | Phó Trưởng Phòng | **Có** | Ca Hành chính (T2–T6, 08:00–17:00) |
| **Nhân sự trực tiếp** | `giang_vien` | Giảng viên | **Có** | Chỉ theo Thời khóa biểu giảng dạy |
| | `nhan_vien` | Chuyên viên / Nhân viên | **Có** | Ca Hành chính (T2–T6, 08:00–17:00) |

---

## 2. Ma Trận Quyền Hạn Tổng Quan

| Chức năng / Phân hệ | `admin` | `bgh` | `tccb` | `dao_tao` | `ke_toan` | `truong_khoa` / `truong_bo_mon` | `pho_khoa` / `pho_bo_mon` | `truong_phong` / `pho_phong` | `giang_vien` | `nhan_vien` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Dashboard: Chế độ Quản lý** | Toàn trường | Toàn trường | Toàn trường | ❌ | Toàn trường | Khoa / BM | Khoa / BM | Phòng | ❌ | ❌ |
| **Dashboard: Tab Cá nhân** | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Điểm danh cá nhân (Face/GPS/QR)** | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Phát mã QR động (Trạm Kiosk)** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Quản lý chấm công & Xem công** | Toàn trường | Toàn trường | Toàn trường | ❌ | Toàn trường | Khoa / BM | Khoa / BM | Phòng | Cá nhân | Cá nhân |
| **Điều chỉnh công / Điểm danh bù** | ✅ | ✅ | ❌ | ❌ | ❌ | Trưởng khoa | ❌ | ❌ | ❌ | ❌ |
| **Tạo đơn nghỉ phép / giải trình** | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ *(có lịch)* | ✅ |
| **Duyệt đơn Cấp 1** | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ *(đơn vị)* | Khi ủy quyền | Trưởng / Phó UQ | ❌ | ❌ |
| **Duyệt đơn Cấp 2 (`pending_bgh`)** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Xếp Thời khóa biểu (Thêm/Sửa/Xóa)** | Toàn trường | Toàn trường | ❌ | Toàn trường | ❌ | Đơn vị *(trừ lịch mình)* | Khi ủy quyền | ❌ | ❌ | ❌ |
| **Quản lý Ca làm việc & Môn học** | ✅ | ✅ | ❌ | ✅ | ❌ | Môn học đơn vị | Khi ủy quyền | ❌ | ❌ | ❌ |
| **Quản lý Nhân sự (Thêm/Sửa/Excel)** | ✅ | ✅ | ✅ | ❌ | ❌ | Chỉ xem đơn vị | Chỉ xem đơn vị | Chỉ xem phòng | ❌ | ❌ |
| **Đăng ký / Xóa Face ID (cho người khác)** | ✅ | ✅ | ✅ | ❌ | ❌ | Đơn vị | Đơn vị | Phòng | ❌ | ❌ |
| **Lập / Tính bảng lương tháng** | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Duyệt / Khóa / Chi trả bảng lương** | ✅ | ✅ | ❌ | ❌ | ✅ | Xem khoa | Xem khoa | Xem phòng | Xem cá nhân | Xem cá nhân |
| **Báo cáo & Thống kê** | Toàn trường | Toàn trường | Toàn trường | ❌ | Toàn trường | Khoa / BM | Khoa / BM | Phòng | ❌ | ❌ |
| **Nhật ký kiểm toán (Audit Log)** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Cấu hình hệ thống (`/cai-dat`)** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 3. Chi Tiết Từng Vai Trò (Được Làm Gì & Không Được Làm Gì)

### 3.1. `admin` — Quản trị viên Hệ thống (IT)
- **Được làm:**
  - Toàn bộ 26 quyền hệ thống (`Object.values(PERMISSIONS)`): quản trị tham số động (`/cai-dat`), tọa độ khuôn viên & danh sách phòng học, đồng bộ vector FAISS, bật màn hình **Trạm QR Cửa Phòng** (`/diem-danh-khuon-mat?tab=qr`).
  - Xem Dashboard toàn trường (có bộ lọc đơn vị), quản lý nhân sự, phòng ban, thời khóa biểu, ca làm việc, ngày nghỉ lễ, bảng lương, báo cáo và **Nhật ký kiểm toán** (`/nhat-ky-kiem-toan` + xác minh chuỗi SHA-256).
  - Kích hoạt quét vắng tự động, điều chỉnh bản ghi chấm công (ghi Audit Log).
- **Không được làm:**
  - **Không chấm công cá nhân**, không có phiếu lương cá nhân, không tạo đơn nghỉ phép cá nhân (ẩn khỏi menu `/cham-cong-ca-nhan`, tab Cá nhân và danh sách điểm danh bổ sung).
  - **Không được xóa hoặc vô hiệu hóa tài khoản `bgh`** (bảo vệ cấp cao, trả lỗi `403`).

### 3.2. `bgh` — Ban Giám Hiệu
- **Được làm:**
  - Điều hành và giám sát toàn trường tương đương `admin`: Dashboard toàn trường (có lọc đơn vị), xem & điều chỉnh chấm công toàn trường, kích hoạt quét vắng mặt, quản lý nhân sự/phòng ban/môn học/ca làm việc/lịch trình/ngày nghỉ lễ.
  - **Phê duyệt đơn Cấp 2** (`DON_TU:DUYET_CAP_2`): duyệt đơn > 3 ngày (`pending_bgh`) và duyệt đơn của Trưởng đơn vị.
  - **Phê duyệt, khóa/mở khóa và xác nhận chi trả bảng lương** toàn trường (`LUONG:DUYET`, `LUONG:KHOA`), xem báo cáo toàn trường và xem **Nhật ký kiểm toán**.
- **Không được làm:**
  - **Không chấm công cá nhân**, không tạo đơn nghỉ phép cá nhân, không tính lương cá nhân (đã ẩn `/diem-danh-khuon-mat`, `/cham-cong-ca-nhan`, tab Cá nhân và loại đơn vị `Ban Giám Hiệu` khỏi bộ lọc Dashboard).
  - **Không vào Cấu hình hệ thống (`/cai-dat`)**, không đồng bộ vector AI, không vận hành Trạm QR Kiosk.
  - **Không lập/tính bảng lương nháp** (nghiệp vụ lập bảng thuộc `ke_toan`).

### 3.3. `tccb` — Tổ Chức Cán Bộ *(Ban Quản trị – Hành chính)*
- **Đơn vị công tác theo mô hình ĐH Nguyễn Trãi:** Do cơ cấu Trường Đại học Nguyễn Trãi không tách riêng "Phòng Tổ chức Cán bộ", cán bộ giữ vai trò `tccb` trực thuộc **Ban Quản trị – Hành chính** (`loai_don_vi = 'phong_ban'`). Mã vai trò RBAC `tccb` tách biệt hoàn toàn với tên đơn vị để phân tách cán bộ phụ trách nhân sự toàn trường với nhân viên hành chính thường (`nhan_vien`) trong cùng Ban.
- **Được làm:**
  - **Nghiệp vụ cá nhân:** Chấm công Ca Hành chính (T2–T6), xem lịch sử công, xem phiếu lương cá nhân, tạo/hủy đơn nghỉ phép (chỉ hiện các loại đơn hành chính, ẩn dạy bù/đổi ca).
  - **Nghiệp vụ quản lý toàn trường:** Chuyển đổi Dashboard `[Quản lý | Cá nhân]` (có lọc đơn vị); thêm/sửa/nhập Excel hồ sơ nhân sự (`NHAN_SU:QUAN_LY`), bổ nhiệm/chuyển giao chức vụ (`NHAN_SU:BO_NHIEM`), đăng ký/xóa Face ID cho cán bộ, xem chấm công toàn trường, duyệt đơn cấp 2 (`DON_TU:DUYET_CAP_2`), xem báo cáo toàn trường.
- **Không được làm:**
  - Không xếp thời khóa biểu giảng dạy, không tính/khóa bảng lương toàn trường, không vào `/cai-dat`, không xem `/nhat-ky-kiem-toan` trên menu quản trị.

### 3.4. `dao_tao` — Đào Tạo *(Ban Đào tạo và Khoa học công nghệ)*
- **Được làm:**
  - **Nghiệp vụ cá nhân:** Chấm công Ca Hành chính (T2–T6), xem công/lương cá nhân, tạo đơn nghỉ phép hành chính.
  - **Nghiệp vụ đào tạo toàn trường:** Toàn quyền xem, thêm, sửa, xóa **Thời khóa biểu** (`LICH:XEP_LICH`), quản lý **Danh mục môn học**, quản lý **Ca làm việc & Giờ học**, và xử lý ngoại lệ dạy bù/đổi ca.
- **Không được làm:**
  - Không quản lý hồ sơ nhân sự, không duyệt đơn nghỉ phép của đơn vị khác, không quản lý chấm công hay bảng lương toàn trường, không vào `/cai-dat`.

### 3.5. `ke_toan` — Kế Toán – Tài Vụ *(Ban Tài chính – Kế toán)*
- **Được làm:**
  - **Nghiệp vụ cá nhân:** Chấm công Ca Hành chính (T2–T6), xem công/lương cá nhân, tạo đơn nghỉ phép hành chính.
  - **Nghiệp vụ tài chính & công toàn trường:** Chuyển đổi Dashboard `[Quản lý | Cá nhân]` (có lọc đơn vị); xem danh sách nhân sự (chỉ đọc) & chấm công toàn trường, **chốt công tháng** (`CONG:CHOT_CONG`), **lập/tính bảng lương toàn trường** (`LUONG:LAP_BANG`), **khóa/mở khóa/xác nhận chi trả** (`LUONG:KHOA`), xuất Excel/PDF bảng lương và xem báo cáo toàn trường.
- **Không được làm:**
  - Không thêm/sửa/xóa hồ sơ nhân sự, không đăng ký Face ID, không duyệt đơn nghỉ phép, không xếp thời khóa biểu, không vào `/cai-dat`.

### 3.6. `truong_khoa`, `truong_bo_mon` — Lãnh Đạo Khoa / Bộ Môn
- **Được làm:**
  - **Chế độ cá nhân (Hybrid):** Ngày có tiết dạy chấm công theo TKB (tính công + cộng tiết dạy); ngày T2–T6 không có tiết tự động áp dụng **Ca Hành chính (08:00–17:00)**. Trên Dashboard và `/lich-trinh` hiển thị rõ từng ngày dạy vs. ngày trực hành chính.
  - **Quản lý đơn vị:** Chuyển đổi Dashboard `[Quản lý | Cá nhân]` trong phạm vi Khoa/Bộ môn; xem nhân sự & chấm công đơn vị; đăng ký/xóa Face ID cho giảng viên cùng đơn vị; **duyệt đơn Cấp 1** cho nhân sự thuộc đơn vị (đơn ≤ 3 ngày duyệt thẳng, đơn > 3 ngày chuyển lên `pending_bgh`); thêm/sửa/xóa thời khóa biểu & môn học thuộc đơn vị; xem bảng lương & báo cáo đơn vị. Riêng `truong_khoa` có thêm quyền điều chỉnh công trong đơn vị.
- **Không được làm:**
  - **Cấm tự duyệt đơn của chính mình** (đơn của Trưởng khoa/BM tự động đi lên `pending_bgh` để BGH duyệt).
  - **Cấm tự sửa/xóa lịch dạy của chính mình** trên thời khóa biểu (chống xung đột lợi ích).
  - Không xem/can thiệp dữ liệu của Khoa khác; không thêm/xóa tài khoản nhân sự toàn trường; không tính/khóa bảng lương.

### 3.7. `pho_khoa`, `pho_bo_mon` — Phó Trưởng Khoa / Phó Bộ Môn
- **Được làm:**
  - Giống `truong_khoa` / `truong_bo_mon` ở chế độ làm việc **Hybrid**, xem Dashboard đơn vị, xem chấm công/nhân sự/bảng lương/báo cáo đơn vị, và đăng ký Face ID cho nhân sự đơn vị.
  - **Cơ chế ủy quyền động (`duoc_uy_quyen === true`):** Chỉ khi được Trưởng đơn vị/TCCB bật cờ ủy quyền còn hiệu lực thì mới được cấp thêm quyền **Duyệt đơn Cấp 1**, **Xếp thời khóa biểu** và **Quản lý môn học** trong đơn vị.
- **Không được làm:**
  - Khi không có cờ `duoc_uy_quyen`: chỉ có quyền xem & giám sát đơn vị, không được duyệt đơn và không được thêm/sửa/xóa lịch giảng dạy.

### 3.8. `truong_phong`, `pho_phong` — Lãnh Đạo Phòng Ban Hành Chính
- **Được làm:**
  - **Nghiệp vụ cá nhân:** Chấm công Ca Hành chính (T2–T6), tạo đơn nghỉ phép hành chính, xem phiếu lương cá nhân.
  - **Quản lý phòng ban:** Chuyển đổi Dashboard `[Quản lý | Cá nhân]` trong phạm vi phòng mình; xem nhân sự, chấm công, bảng lương, báo cáo của phòng; đăng ký Face ID cho nhân viên phòng; `truong_phong` (và `pho_phong` khi có `duoc_uy_quyen`) được **duyệt đơn Cấp 1** cho nhân viên trong phòng.
- **Không được làm:**
  - Không xếp thời khóa biểu, không quản lý môn học, không tính/khóa lương toàn trường, không duyệt đơn cấp 2.

### 3.9. `giang_vien` — Giảng Viên Thuần
- **Được làm:**
  - Chấm công theo **Thời khóa biểu giảng dạy** (Face ID + Liveness + GPS đúng phòng học hoặc QR cửa phòng); xem Dashboard cá nhân, lịch sử chấm công cá nhân, thời khóa biểu của mình, phiếu lương cá nhân.
  - Gửi đầy đủ các loại đơn: nghỉ phép, nghỉ ốm, việc riêng, **đăng ký dạy bù (`day_bu`)**, **xin đổi ca (`doi_ca`)**, giải trình công / thiếu check-out, và hủy đơn khi còn chờ duyệt.
- **Không được làm:**
  - **Không bị ép chấm công Ca Hành chính** vào ngày trống lịch dạy.
  - **Bị chặn tạo đơn xin nghỉ (`nghi_phep`, `nghi_om`, `viec_rieng`) vào khoảng ngày không có bất kỳ tiết dạy nào** (`NO_TEACHING_SCHEDULE_IN_RANGE`) để tránh bị trừ oan ngày phép năm.
  - Không tự đăng ký/xóa Face ID của bản thân; không xem dữ liệu chấm công, đơn từ hay bảng lương của người khác.

### 3.10. `nhan_vien` — Chuyên Viên / Nhân Viên Hành Chính
- **Được làm:**
  - Chấm công theo **Ca Hành chính tự động (Thứ 2 – Thứ 6, 08:00 – 17:00)**; xem Dashboard cá nhân (hiển thị thẻ Ca Hành chính tự động), lịch sử chấm công cá nhân, phiếu lương cá nhân.
  - Gửi đơn nghỉ phép, nghỉ ốm, việc riêng, giải trình công / thiếu check-out (giao diện tự động ẩn các trường dạy bù/đổi ca/số tiết nghỉ không liên quan).
- **Không được làm:**
  - Không tạo đơn dạy bù/đổi ca giảng dạy; không tự đăng ký/xóa Face ID; không truy cập các màn hình quản lý nhân sự, chấm công toàn trường, báo cáo hay cấu hình hệ thống.

---

## 4. Nguyên Tắc Kiểm Soát Chống Xung Đột Lợi Ích (Built-in Safeguards)

1. **Cấm tự đăng ký / tự xóa Face ID:** Mọi tài khoản (kể cả quản lý) đều không được tự ghi đè dữ liệu sinh trắc học của chính mình — phải do Admin / TCCB / Lãnh đạo cấp trên thực hiện.
2. **Cấm tự duyệt đơn:** Người nộp đơn không bao giờ xuất hiện nút duyệt trên đơn của chính mình ở cả Frontend lẫn Backend.
3. **Cấm tự sửa lịch dạy của mình:** Trưởng/Phó khoa, Trưởng/Phó BM và Đào tạo không thể tự chỉnh sửa lịch giảng dạy của bản thân (chỉ `admin` / `bgh` có quyền can thiệp cấp cao).
4. **Tách biệt Kiosk QR và Người chấm công:** Chỉ `admin` (tài khoản không tự chấm công) mới được phát mã QR động 20s, ngăn tình huống vừa tự phát mã vừa tự quét cho bản thân.
