# Hướng Dẫn Triển Khai Hệ Thống Lên VPS Ubuntu 22.04 LTS

Tài liệu này tổng hợp đầy đủ quy trình thực tế triển khai **Hệ Thống Chấm Công Nhân Sự Nhận Diện Khuôn Mặt** theo **kiến trúc Hybrid** tối ưu cho gói **VPS Việt Nam 2 (2 vCPU / 2 GB RAM / 30 GB SSD / Ubuntu 22.04 LTS)**:
- **Trên VPS (5 container nhẹ ~900 MB – 1.15 GB RAM):**
  - `caddy` (`caddy:2-alpine`): Reverse Proxy + tự động cấp & gia hạn SSL HTTPS (Let's Encrypt) để trình duyệt cho phép mở **Camera**.
  - `web` (`node:22-alpine`): Backend Express + Frontend React (`dist`) + WebSocket Socket.IO.
  - `face-service` (`python:3.12-slim`): FastAPI + InsightFace (`buffalo_s` CPU, không cần GPU).
  - `minio` (`pgsty/minio:latest`): Lưu trữ ảnh khuôn mặt & tài liệu.
  - `redis` (`redis:7-alpine`): Hàng đợi chấm công BullMQ, token blacklist và bộ đệm danh mục (`noeviction`, 64 MB).
- **SQL Server tách ra Cloud miễn phí:** **Somee.com Free MS SQL 2022 Express** (khuyến nghị cho đồ án — không cần thẻ Visa) hoặc **Azure SQL Database Free**.

---

## Bước 1: Tạo Cloud SQL Server Miễn Phí Trên Somee.com (2 phút)

1. Truy cập [somee.com](https://somee.com) → bấm **Start shopping** → chọn gói **Free hosting package (`$0.00/mo`)** → **Checkout (`$0.00`)** và tạo tài khoản (không cần thẻ ngân hàng).
2. Đăng nhập **Control Panel** → menu bên trái chọn **MS SQL → Databases → `+ Create database`**:
   - **MS SQL plan:** `Free hosting package`
   - **Database name:** `DATN_QLNS_ChamCong`
   - **MS SQL Login:** `- Generate new login -`
   - **MS SQL Server version:** `MS SQL 2022 Express`
   - Bấm **`CREATE DATABASE`** và chờ 1–2 phút.
3. Lưu lại 4 thông số hiển thị sau khi tạo:
   - `DB_HOST`: `DATN_QLNS_ChamCong.mssql.somee.com`
   - `DB_NAME`: `DATN_QLNS_ChamCong`
   - `DB_USER`: Login vừa tự sinh (VD: `vuduc_SQLLogin_1`)
   - `DB_PASSWORD`: Mật khẩu vừa tự sinh

*(Tùy chọn: nếu dùng **Azure SQL Database Free**, cần mở Firewall cho IP công khai của VPS và đặt `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false`).*

---

## Bước 2: Trỏ Tên Miền (DNS) Về IP VPS

Vào trang quản lý DNS của nhà cung cấp tên miền (Nhân Hòa / P.A Việt Nam / Cloudflare...):
1. Thêm bản ghi **`A`**:
   - **Host / Name:** `@` (cho tên miền chính, VD: `qlsngoldeye.io.vn`)
   - **Loại (Type):** `A`
   - **Giá trị (Value):** IPv4 công khai của VPS
   - **TTL:** `300` (hoặc mặc định)
2. Bấm **Lưu cấu hình**. *(Nếu dùng Cloudflare, tạm tắt mây cam sang **DNS only** để Caddy cấp SSL Let's Encrypt).*

---

## Bước 3: Chạy 1 Lệnh Deploy Trên VPS Ubuntu 22.04

SSH vào VPS từ PowerShell trên Windows (`ssh root@<IP_VPS>`) và chạy:

```bash
git clone https://github.com/Vu-Tien-Duc/DATN_QLNS_ChamCong_FaceRec.git
cd DATN_QLNS_ChamCong_FaceRec
sudo bash deploy.sh qlsngoldeye.io.vn
```

Khi script hỏi thông tin kết nối **Somee.com**, nhập đúng như sau:
- `DB_HOST`: `DATN_QLNS_ChamCong.mssql.somee.com`
- `DB_PORT`: bấm **Enter** (`1433`)
- `DB_NAME`: `DATN_QLNS_ChamCong`
- `DB_USER`: Login Somee của bạn
- `DB_PASSWORD`: Mật khẩu Somee của bạn *(ẩn khi gõ)*
- `DB_ENCRYPT`: **`false`**
- `DB_TRUST_SERVER_CERTIFICATE`: **`true`**
- `GEMINI_API_KEY`: dán API key nếu dùng Trợ lý AI, hoặc bấm **Enter** bỏ qua

Script [`deploy.sh`](../deploy.sh) sẽ tự động:
1. Kiểm tra cổng `80/443` và xác minh DNS bản ghi `A` đã trỏ đúng IP VPS chưa.
2. Tạo **Swap 3 GB** (chống tràn RAM khi build Docker trên VPS 2 GB RAM).
3. Cài **Docker Engine + Compose v2** và mở cổng `80/443` trên tường lửa **UFW**.
4. Tự động sinh file `.env` chuẩn production với đầy đủ khóa bảo mật >= 32 ký tự.
5. Build & khởi chạy 5 container (`face-service`, `redis`, `minio`, `web`, `caddy`). *(Lần đầu mất khoảng 3–6 phút để build và tải model `buffalo_s` ~159 MB về volume).*
6. Tự động nạp 26 khối lệnh SQL 3NF từ `docs/schema_3nf_sqlserver.sql` lên Somee và seed dữ liệu mẫu.

Kiểm tra sau khi hoàn tất:
- **Trang web HTTPS:** `https://qlsngoldeye.io.vn`
- **Kiểm tra sức khỏe hệ thống:** `https://qlsngoldeye.io.vn/suc-khoe`

---

## Bước 4 (Tùy Chọn): Chuyển Dữ Liệu Thật Từ Máy Windows Lên VPS & Dùng Chung 1 CSDL

Nếu bạn muốn web VPS chạy bằng **dữ liệu thật đang có trên máy Windows** (và khi sửa ở máy local hay VPS đều cập nhật tức thì trên cùng 1 CSDL Somee):

### 4.1. Chuyển toàn bộ 23 bảng SQL Server + xuất tệp ảnh MinIO (chạy trên máy Windows)
```bash
node server/utils/chuyenDuLieuLenCloud.js --export-minio
```
*(Bấm Enter dùng mặc định cho thông số Somee, chỉ cần dán `Cloud DB_PASSWORD`).*

### 4.2. Đẩy ảnh MinIO lên VPS và nạp vào bucket
Trên máy Windows:
```bash
scp -r minio-export root@<IP_VPS>:~/DATN_QLNS_ChamCong_FaceRec/
```
Trên VPS:
```bash
cd ~/DATN_QLNS_ChamCong_FaceRec
source .env
docker compose -f docker-compose.vps.yml cp minio-export/. minio:/tmp/minio-import/
docker compose -f docker-compose.vps.yml exec -T minio sh -c \
  "mc alias set local http://localhost:9000 \"\$MINIO_ROOT_USER\" \"\$MINIO_ROOT_PASSWORD\" && mc mb --ignore-existing local/${MINIO_BUCKET_NAME:-datn-qlns-storage} && mc mirror /tmp/minio-import local/${MINIO_BUCKET_NAME:-datn-qlns-storage} && rm -rf /tmp/minio-import"
rm -rf minio-export
```
*(Sau khi kiểm tra ảnh hiển thị tốt trên web, xóa thư mục tạm `minio-export/` trên máy Windows).*

### 4.3. Đồng bộ khóa mã hóa khuôn mặt (`BIOMETRIC_ENCRYPTION_KEY`) lên VPS
Copy trọn vẹn chuỗi 64 ký tự `BIOMETRIC_ENCRYPTION_KEY` trong `.env` máy Windows, rồi chạy trên VPS:
```bash
read -rp "Dan BIOMETRIC_ENCRYPTION_KEY (64 ky tu): " BIO_KEY
# (Dán 64 ký tự khóa rồi bấm Enter, sau đó chạy 2 dòng dưới)
sed -i "s|^BIOMETRIC_ENCRYPTION_KEY=.*|BIOMETRIC_ENCRYPTION_KEY=${BIO_KEY}|" .env
docker compose -f docker-compose.vps.yml up -d --force-recreate web
```

### 4.4. Trỏ máy Windows dùng chung CSDL Somee với VPS
Trong file `.env` trên máy Windows, cập nhật phần `DB_*`:
```env
DB_HOST=DATN_QLNS_ChamCong.mssql.somee.com
DB_PORT=1433
DB_NAME=DATN_QLNS_ChamCong
DB_USER=vuduc_SQLLogin_1
DB_PASSWORD=<MAT_KHAU_SOMEE>
# DB_INSTANCE=VUDUC
DB_ENCRYPT=false
DB_TRUST_SERVER_CERTIFICATE=true
```

### 4.5. Kéo ngược dữ liệu gốc từ Cloud Somee về SQL Server local
Khi bạn chỉnh sửa dữ liệu trên bản deploy (CSDL Somee) và muốn đồng bộ ngược toàn bộ bảng về SQL Server cài trên máy Windows làm bản dự phòng/local:
```bash
npm run db:pull-cloud
```
*(Tương đương `node server/utils/chuyenDuLieuLenCloud.js --pull`.)*
- Nếu `.env` trên máy đang trỏ sẵn vào Somee, script sẽ **tự động lấy `.env` làm nguồn chỉ đọc** và chỉ hỏi thông số SQL Server local làm đích (hỗ trợ dán thẳng cú pháp `TEN_MAY\INSTANCE` như `LAPTOP-9MACGRF6\VUDUC`).
- Có sẵn lớp bảo vệ `isLocalSqlHost` + bước xác nhận `YES`, chặn tuyệt đối việc ghi đè ngược lên Cloud.

---

## Tối Ưu Hiệu Năng Khi Tách SQL Server Ra Cloud

Hệ thống đã tích hợp sẵn các lớp tối ưu độ trễ cho mô hình Hybrid (VPS + Remote SQL Server):
- **Giữ ấm Connection Pool (`server/config/db.js`)**: Mặc định `DB_POOL_MIN=4`, `DB_POOL_MAX=20`, `DB_POOL_IDLE=120000` (2 phút), `DB_POOL_EVICT=30000` (30 giây) để tránh bắt tay lại TCP/TLS/TDS liên tục. Nếu gói Cloud SQL Free/Serverless giới hạn kết nối thấp, có thể đặt thêm `DB_POOL_MIN=1` (hoặc `0`) trong `.env`.
- **Auth In-Flight Deduplication (`server/middlewares/xacThuc.middleware.js`)**: Cache thông tin xác thực 60 giây kèm tự động xóa qua Sequelize hooks khi đổi quyền/khóa tài khoản; gộp các request đồng thời cùng `userId` thành 1 câu truy vấn DB duy nhất.
- **Redis Catalog Cache (`server/utils/boNhoDemDanhMuc.js`)**: Đệm đúng 5 khóa danh mục cố định (`ca_lam_viec`, `ngay_nghi_le`, cây/danh sách/cạnh `phong_ban`, tổng dung lượng < 500 KB, an toàn với `noeviction`), duyệt cây phòng ban bằng BFS trên RAM và tự động xóa cache tức thì (kể cả cross-service khi sửa nhân sự/môn học).
- **Rate Limit theo `userId` & Tách tải ảnh (`server/middlewares/gioiHanTruyCap.middleware.js`, `server/app.js`, `src/utils/boNhoDemAnh.ts`)**: `apiGeneralLimiter` định danh theo `userId` đã xác thực chữ ký JWT (`400 req / 15 phút / user`) để 100+ người dùng chung Wi-Fi NAT trường học không khóa nhầm nhau, giữ chặt `150 req / 15 phút / IP` cho khách chưa đăng nhập; tách riêng `mediaReadLimiter` cho đọc tệp/ảnh, kết hợp cache RAM `ObjectURL` trong `<AnhBaoMat>` (tự thu hồi khi đăng xuất, giữ nguyên `private, no-store` theo NĐ 13/2023) và debounce 350ms cho ô tìm kiếm API.
- **Frontend Catalog Cache & Gộp API (`src/utils/boNhoDemApi.ts`, `src/hooks/useTrangTongQuan.ts`)**: Cache ngắn 60 giây cho danh mục ít biến động trên RAM trình duyệt (tách biệt hoàn toàn luồng Refresh Token 401, tự xóa khi mutation/logout) và gộp truy vấn chấm công hôm nay từ truy vấn 7 ngày trên Trang Tổng quan.
- **Tối ưu Trang Báo cáo (`/bao-cao`)**: Thay `Recharts` bằng biểu đồ cột đứng + biểu đồ tròn Donut vẽ trực tiếp bằng HTML/SVG tĩnh (`src/pages/baoCao/components/BieuDoBaoCao.tsx`), hiển thị thẳng số liệu không cần tooltip hover và loại bỏ hoàn toàn gói `vendor-charts` (~407 kB JS); đồng thời xóa truy vấn N+1 (`separate: true` trên `LuotQuetChamCong`) và chạy song song `Promise.all` trong `server/services/baoCao/xuatBaoCaoExcel.service.js` để giảm mạnh thời gian tải báo cáo qua Cloud SQL.

---

## Quy Trình Cập Nhật Code & Quản Trị Hàng Ngày

### Cập nhật code mới từ GitHub lên VPS
Sau khi sửa code và `git push` từ máy Windows, SSH vào VPS và chạy:
```bash
# Cách chuẩn (an toàn nhất — tự giữ nguyên .env và CSDL thật, không seed đè):
cd ~/DATN_QLNS_ChamCong_FaceRec && git pull && sudo bash deploy.sh

# Cách siêu nhanh (~20-30s, khi chỉ sửa code React/Node.js):
cd ~/DATN_QLNS_ChamCong_FaceRec && git pull && docker compose -f docker-compose.vps.yml up -d --build web
```

### Các lệnh quản trị hữu ích trên VPS
```bash
# Xem trạng thái 5 container
docker compose -f docker-compose.vps.yml ps

# Xem log realtime của backend và dịch vụ nhận diện khuôn mặt
docker compose -f docker-compose.vps.yml logs -f web face-service

# Xem mức RAM/CPU thực tế
docker stats --no-stream

# Dọn các Docker image cũ giải phóng ổ đĩa 30 GB
docker image prune -f

# Bật Swagger UI (/tai-lieu-api) khi giảng viên muốn xem tài liệu API
sed -i 's/^ENABLE_SWAGGER_PROD=.*/ENABLE_SWAGGER_PROD=true/' .env
docker compose -f docker-compose.vps.yml up -d --force-recreate web

# Reset sạch CSDL và nạp lại dữ liệu mẫu demo (cẩn thận: xóa dữ liệu hiện tại)
sudo bash deploy.sh --reset-db
```

### Truy cập MinIO Console xem ảnh & tệp lưu trên VPS (`https://minio.<DOMAIN>`)  -- xem pass minio
1. **Cấu hình DNS:** Tạo thêm bản ghi **`A`** với tên `minio` trỏ về đúng **IP VPS** (ví dụ `minio.qlsngoldeye.io.vn`). Khi mới cập nhật `Caddyfile`, khởi tạo lại container `caddy` để nạp cấu hình mới và tự cấp HTTPS Let's Encrypt:
   ```bash
   cd ~/DATN_QLNS_ChamCong_FaceRec && docker compose -f docker-compose.vps.yml up -d --force-recreate minio caddy
   ```
2. **Xem Username & Password đăng nhập MinIO trên VPS:**
   ```bash
   grep -E '^MINIO_ROOT_' ~/DATN_QLNS_ChamCong_FaceRec/.env
   ```
   - **`MINIO_ROOT_USER`** = Username, **`MINIO_ROOT_PASSWORD`** = Password.
   - **Lưu ý bảo mật:** Mật khẩu này được `deploy.sh` tự sinh ngẫu nhiên trên VPS nên **khác hoàn toàn** với tài khoản mặc định `minioadmin / minioadmin` ở `.env` máy Windows local.
   - Mở trình duyệt truy cập **`https://minio.<DOMAIN>`** → đăng nhập → vào **Object Browser → `datn-qlns-storage`** để xem toàn bộ ảnh (`anh_dai_dien/`, `khuon_mat/`, `minh_chung/`, `tep_dinh_kem/`, `tai_lieu_rag/`).

---

## Xử Lý Nhanh Các Lỗi Thường Gặp

- **Lỗi `HTTP ERROR 502` sau khi sửa `.env`:** Container `web` đang bị dừng do lỗi cấu hình (thường là `BIOMETRIC_ENCRYPTION_KEY` thiếu ký tự < 32 ký tự). Kiểm tra ngay bằng:
  ```bash
  docker compose -f docker-compose.vps.yml logs --tail=30 web
  ```
- **Trình duyệt không mở được Camera / chưa có khóa HTTPS:** Kiểm tra bản ghi DNS `A` đã trỏ đúng IP VPS chưa và xem log Caddy:
  ```bash
  docker compose -f docker-compose.vps.yml logs --tail=50 caddy
  ```
- **Cổng 80/443 bị chiếm bởi Nginx/Apache:**
  ```bash
  sudo systemctl stop nginx apache2 && sudo systemctl disable nginx apache2
  ```
