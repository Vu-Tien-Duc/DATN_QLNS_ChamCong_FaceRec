# Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự

Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự. Hệ thống gồm frontend React, REST API Node.js và dịch vụ nhận diện khuôn mặt Python.

## Kiến trúc và công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend API | Node.js, Express |
| Database | Microsoft SQL Server, Sequelize, Tedious |
| Nhận diện khuôn mặt | Python, FastAPI, InsightFace, ONNX Runtime |
| Hàng đợi và lưu trữ | Redis/BullMQ; MinIO/S3 tùy cấu hình |

Backend hiện kết nối **SQL Server qua Sequelize** (`server/config/db.js`). Đây là nguồn thông tin chính xác về database; tài liệu cũ mô tả MongoDB/Mongoose đã được thay thế.

## Cấu trúc mã nguồn

```text
src/
  components/       Thành phần giao diện dùng chung và theo phân hệ
  hooks/            State và luồng dữ liệu cho trang
  layouts/          Bố cục ứng dụng và trang công khai
  pages/            Trang theo nghiệp vụ (nhân sự, chấm công, báo cáo...)
  routes/           Định tuyến và bảo vệ trang
  services/         Client API và kết nối realtime
  stores/           Trạng thái dùng chung
  utils/            Hàm tiện ích
server/
  config/           Database, cấu hình môi trường và dịch vụ
  controllers/      Xử lý HTTP
  middlewares/      Xác thực, phân quyền và xử lý lỗi
  models/           Sequelize models
  routes/           Định tuyến API
  services/         Nghiệp vụ, nhóm theo miền
  utils/            Tiện ích dùng chung (cache danh mục Redis, phân phạm vi đơn vị, giao dịch DB...)
  tests/            Kiểm thử tích hợp backend
face-service/       FastAPI service cho nhận diện khuôn mặt
docs/               Tài liệu kỹ thuật và nghiệp vụ
```

## Yêu cầu

- Node.js tương thích với Vite 8 (khuyến nghị Node.js 24 LTS).
- Microsoft SQL Server có thể truy cập từ backend.
- Python 3.12 nếu chạy Face Service.
- Docker Desktop để startup khởi chạy MinIO local; Redis chỉ cần khi bật các tính năng dùng Redis.

## Cài đặt và chạy local

1. Cài dependencies Node.js và tạo cấu hình môi trường:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

2. Cập nhật `.env` với thông tin SQL Server và các secret riêng. Không dùng secret mẫu cho môi trường production.

3. Cài dependencies Python cho Face Service:

   ```powershell
   py -3.12 -m venv face-service\.venv
   .\face-service\.venv\Scripts\Activate.ps1
   pip install -r face-service\requirements.txt
   ```

4. Chạy toàn bộ hệ thống bằng một lần:

   ```powershell
   .\startup\START_SYSTEM.bat
   ```

   Startup kiểm tra cấu hình, tự mở Docker Desktop và chờ Docker Engine nếu cần, khởi chạy MinIO qua Docker Compose, kiểm tra SQL Server, rồi chạy API, Face Service, giao diện và log MinIO trực tiếp trong cùng cửa sổ. Trình duyệt tự mở khi frontend, backend và database đã sẵn sàng. Nhấn `Ctrl+C` hoặc đóng cửa sổ startup để dừng các tiến trình phát triển và MinIO; dữ liệu MinIO được giữ nguyên trong Docker volume. SQL Server và Docker Desktop không bị tắt. Hãy để cửa sổ startup mở trong lúc sử dụng. Nếu một trong các cổng dịch vụ đã được tiến trình khác sử dụng, startup sẽ báo lỗi để tránh chiếm dụng hoặc dừng nhầm tiến trình. Cần cài Docker Desktop; MinIO API local mặc định ở `localhost:9002`. Nếu Docker hoặc MinIO không khởi động được, startup dừng và ghi chi tiết vào `startup\logs` thay vì để ảnh/tệp lưu xuống ổ đĩa cục bộ. Có thể chạy riêng từng dịch vụ bằng `npm run dev:server`, `npm run dev:client` hoặc `npm run dev:face`.

## Chạy bằng Docker Compose

1. Tạo file cấu hình riêng và thay tất cả giá trị `replace_with_*` bằng secrets ngẫu nhiên:

   ```powershell
   Copy-Item .env.docker.example .env
   ```

2. Tạo database SQL Server, áp dụng schema `docs/schema_3nf_sqlserver.sql` và tạo SQL login riêng cho ứng dụng. Cấp cho login đúng quyền cần thiết trên database; không dùng tài khoản `sa` cho backend.
3. Trong MinIO, tạo bucket theo `MINIO_BUCKET_NAME` và tạo user ứng dụng riêng với policy chỉ cho phép liệt kê bucket cùng đọc/ghi/xóa object trong bucket đó. Không cấu hình `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` làm credentials của web app.
4. Chọn `MSSQL_PID` theo giấy phép SQL Server. Không dùng Developer Edition trong production. Giữ `BIOMETRIC_ENCRYPTION_KEY` ổn định và sao lưu an toàn; thay khóa sẽ khiến dữ liệu sinh trắc đã mã hóa không thể giải mã.
5. Kiểm tra cấu hình và khởi động:

   ```powershell
   docker compose config --quiet
   docker compose up -d --build
   docker compose ps
   ```

   Web mặc định chỉ bind `127.0.0.1:5000`, phù hợp đặt sau reverse proxy có HTTPS. MinIO API/console chỉ bind loopback (`127.0.0.1:9002`/`9003`) để quản trị trên host hoặc qua SSH tunnel; SQL Server, Redis và Face Service không publish cổng host. Nếu không dùng reverse proxy, đặt `WEB_BIND_ADDRESS=0.0.0.0` và cấu hình firewall/TLS ở hạ tầng triển khai.

Compose không tự tạo database/schema hay login ứng dụng. Các volume Docker hiện có cho database, Redis, MinIO và model Face Service được giữ nguyên tên để tiếp tục dùng dữ liệu hiện tại. Thư mục `./uploads` được gắn chỉ đọc để tương thích khi đọc tệp cũ; ảnh minh chứng, ảnh khuôn mặt, avatar và tệp tải lên mới chỉ được ghi lên MinIO. Sao lưu các volume này định kỳ.

## Kiểm tra chất lượng

```powershell
npm run lint
npm run typecheck
npm run build
```

`npm run build` chạy type-check frontend và cấu hình Vite trước khi đóng gói.

## Quy chuẩn ngôn ngữ

Giao diện và báo cáo dành cho người dùng hiện dùng tiếng Việt; dự án chưa có bộ chuyển ngôn ngữ/i18n. Tiếng Anh được giữ cho tên mã nguồn, API và thuật ngữ kỹ thuật cần thiết, không hiển thị bản dịch song song một cách rải rác.

Kiểm thử backend:

```powershell
npm test
```

Test tích hợp yêu cầu SQL Server test database riêng được cấu hình bằng `DB_TEST_NAME`. Safety guard từ chối chạy nếu tên này trùng database phát triển hoặc production; không cấu hình test database bằng `DB_NAME`.

## Cấu hình và dữ liệu nhạy cảm

- Mẫu biến môi trường nằm trong `.env.example` (bao gồm các biến tùy chọn `DB_POOL_MIN/MAX/IDLE/EVICT` cho Remote SQL Server); cấu hình thực tế lưu trong `.env` và không đưa lên Git.
- Redis (kèm In-Memory Fallback) phục vụ hàng đợi BullMQ, token blacklist và bộ đệm danh mục ít biến động (`ca_lam_viec`, `ngay_nghi_le`, `phong_ban`) với cơ chế tự động xóa cache khi ghi dữ liệu.
- File tải lên và dữ liệu minh chứng được lưu trong vùng storage được cấu hình, không phải mã nguồn.
- Trước khi triển khai, cần thiết lập secret riêng, giới hạn CORS và cấu hình storage/database theo môi trường.
