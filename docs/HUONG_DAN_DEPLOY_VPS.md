# Hướng Dẫn Triển Khai Hệ Thống Lên VPS Linux (AlmaLinux 8+ / Ubuntu) — 1 Lệnh Ăn Luôn

Tài liệu này hướng dẫn triển khai trọn bộ **Hệ Thống Chấm Công Nhân Sự Nhận Diện Khuôn Mặt** theo **kiến trúc Hybrid** tối ưu cho gói **VPS Việt Nam 2 (2 vCPU / 2 GB RAM / 30 GB SSD)** chạy **AlmaLinux 8.4+** hoặc **Ubuntu 22.04/24.04**:
- **Trên VPS (5 container nhẹ ~900 MB – 1.15 GB RAM):** `caddy` (Auto HTTPS SSL), `web` (Node.js Express + React SPA + Socket.IO), `face-service` (FastAPI + InsightFace `buffalo_s`), `minio` (lưu ảnh khuôn mặt), `redis` (hàng đợi BullMQ).
- **SQL Server tách ra Cloud miễn phí:** **Azure SQL Database Free** (khuyến nghị) hoặc **Somee MSSQL** — giúp VPS 2 GB RAM chạy cực thoáng, không bao giờ gặp lỗi thiếu RAM 2 GB của SQL Server Linux.

---

## Bước 1: Tạo Cloud SQL Server Miễn Phí (5 phút)

### Cách A (Khuyến nghị): Azure SQL Database Free Offer
1. Đăng nhập [Azure Portal](https://portal.azure.com) (tài khoản sinh viên GitHub Student Pack / Azure for Students hoặc tài khoản cá nhân).
2. Tìm **SQL databases** → bấm **Create**.
3. Ở mục **Want to try Azure SQL Database for free?**, chọn **Apply offer** (miễn phí 100.000 vCore giây/tháng + 32 GB lưu trữ).
4. Tạo **SQL Server** mới (chọn Region gần Việt Nam như **Southeast Asia (Singapore)**):
   - Đặt tên Server (ví dụ: `datn-chamcong-sql` → host sẽ là `datn-chamcong-sql.database.windows.net`).
   - Authentication method: chọn **Use SQL authentication** → đặt `Server admin login` (ví dụ: `sqladmin`) và mật khẩu mạnh.
5. Đặt **Database name**: `DATN_QLNS_ChamCong_FaceRec`.
6. Ở tab **Networking**:
   - Connectivity method: **Public endpoint**.
   - **Quan trọng:** Sau khi tạo xong, vào tài nguyên SQL Server → **Security → Networking** → thêm **Firewall rule** cho phép **IP công khai của VPS** (Start IP = End IP = IP VPS của bạn).
7. Ghi lại 4 thông số: `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (với Azure SQL luôn đặt `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false`).

### Cách B (Không cần thẻ thanh toán): Somee.com Free MSSQL
1. Đăng ký tài khoản miễn phí tại [somee.com](https://somee.com) → tạo 1 MS SQL Database miễn phí.
2. Lấy thông tin `Server/Host`, `Database Name`, `Login`, `Password` từ mục Connection String của Somee.
3. Khi nhập vào `deploy.sh`, nếu gặp lỗi chứng chỉ SSL với Somee thì chọn `DB_ENCRYPT=true` và `DB_TRUST_SERVER_CERTIFICATE=true` (hoặc `DB_ENCRYPT=false`).

---

## Bước 2: Trỏ Tên Miền (DNS) Về IP VPS

Vào trang quản lý DNS của nhà cung cấp tên miền (Cloudflare, Mắt Bão, Tenten, Namecheap...):
1. Tạo bản ghi **A**:
   - **Name/Host:** `@` (cho domain gốc `tenmien.com`) hoặc subdomain (ví dụ `chamcong` cho `chamcong.tenmien.com`).
   - **Value/IPv4:** IP công khai của VPS.
2. **Nếu dùng Cloudflare:** Bấm tắt biểu tượng **đám mây cam** (chuyển sang **DNS only / mây xám**) ít nhất ở lần chạy đầu để **Caddy** tự xin chứng chỉ SSL Let's Encrypt thành công.

---

## Bước 3: Chạy 1 Lệnh Deploy Trên VPS

Kết nối SSH vào VPS (AlmaLinux 8.4+ hoặc Ubuntu) của bạn và chạy:

```bash
# Nếu dùng AlmaLinux 8.4 chưa cài sẵn git:
sudo dnf install -y git

git clone https://github.com/Vu-Tien-Duc/DATN_QLNS_ChamCong_FaceRec.git
cd DATN_QLNS_ChamCong_FaceRec
sudo bash deploy.sh ten-mien-cua-ban.com
```

Script `deploy.sh` sẽ tự động nhận diện hệ điều hành (**AlmaLinux/RHEL** hay **Ubuntu/Debian**) và thực hiện toàn bộ:
1. Kiểm tra cổng `80/443` và xác minh DNS domain đã trỏ đúng IP VPS chưa.
2. Tự động tạo **Swap 3 GB** (dùng `dd`, tương thích cả XFS trên AlmaLinux 8 lẫn ext4 trên Ubuntu).
3. Tự động cài **Docker CE + Compose v2** (`dnf` trên AlmaLinux / `apt` trên Ubuntu), mở cổng `80/443` trên `firewalld` hoặc `ufw`, và tự gắn nhãn **SELinux** (`container_file_t`) cho các thư mục mount Docker.
4. Tự động sinh các khóa bảo mật (`JWT_SECRET`, `BIOMETRIC_ENCRYPTION_KEY`, `FACE_SERVICE_API_KEY`...) chuẩn production và hỏi bạn nhập 4 thông số Cloud SQL Server (cùng tùy chọn `GEMINI_API_KEY`).
5. Build và khởi chạy 5 container (`face-service`, `redis`, `minio`, `web`, `caddy`). *(Lần đầu mất khoảng 3–6 phút để tải model nhận diện `buffalo_s` ~159 MB về volume; từ lần sau khởi động chỉ mất vài giây).*
6. Tự động nạp toàn bộ bảng 3NF từ `docs/schema_3nf_sqlserver.sql` lên Cloud SQL Server và **seed dữ liệu mẫu demo**.

Sau khi hoàn tất, truy cập trình duyệt:
- **Ứng dụng (HTTPS có khóa SSL để mở Camera):** `https://ten-mien-cua-ban.com`
- **Kiểm tra trạng thái hệ thống:** `https://ten-mien-cua-ban.com/suc-khoe`

---

## Các Lệnh Quản Trị Thường Dùng

```bash
# 1. Cập nhật code mới từ GitHub (KHÔNG mất dữ liệu DB, KHÔNG hỏi lại .env)
git pull && sudo bash deploy.sh

# 2. Xem log realtime của backend và dịch vụ nhận diện khuôn mặt
docker compose -f docker-compose.vps.yml logs -f web face-service

# 3. Xem mức sử dụng RAM/CPU thực tế của 5 container
docker stats --no-stream

# 4. Reset sạch CSDL và nạp lại dữ liệu mẫu demo (dùng trước buổi bảo vệ đồ án)
sudo bash deploy.sh --reset-db

# 5. Bật Swagger UI (/tai-lieu-api) trên bản demo khi giảng viên muốn xem API
sed -i 's/^ENABLE_SWAGGER_PROD=.*/ENABLE_SWAGGER_PROD=true/' .env
docker compose -f docker-compose.vps.yml up -d web
```

---

## Xử Lý Nhanh Các Lỗi Thường Gặp

- **Lỗi kết nối SQL Server (`ETIMEOUT` / `ELOGIN`):** Kiểm tra lại Firewall trên Azure SQL đã thêm đúng IP công khai của VPS chưa (`curl -4 ifconfig.me`).
- **Trình duyệt báo chưa có HTTPS hoặc không mở được Camera:** Kiểm tra lại bản ghi DNS `A` đã trỏ đúng IP VPS và tắt mây cam Cloudflare chưa, sau đó xem log Caddy:
  ```bash
  docker compose -f docker-compose.vps.yml logs --tail=50 caddy
  ```
- **Cổng 80/443 bị chiếm bởi Nginx/Apache có sẵn trên VPS:** Tắt dịch vụ cũ trước khi chạy lại `deploy.sh`:
  ```bash
  sudo systemctl stop nginx apache2 && sudo systemctl disable nginx apache2
  ```
