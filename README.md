# Quản lý nhân sự và chấm công nhận diện khuôn mặt

Ứng dụng quản lý nhân sự, lịch trình, nghỉ phép, tiền lương và chấm công cho Đại học Nguyễn Trãi. Hệ thống gồm frontend React, REST API Node.js và dịch vụ nhận diện khuôn mặt Python.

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
  tests/            Kiểm thử tích hợp backend
face-service/       FastAPI service cho nhận diện khuôn mặt
docs/               Tài liệu kỹ thuật và nghiệp vụ
```

## Yêu cầu

- Node.js tương thích với Vite 8 (khuyến nghị Node.js 24 LTS).
- Microsoft SQL Server có thể truy cập từ backend.
- Python 3.12 nếu chạy Face Service.
- Redis và MinIO nếu bật các tính năng tương ứng.

## Cài đặt và chạy local

1. Cài dependencies Node.js và tạo cấu hình môi trường:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

2. Cập nhật `.env` với thông tin SQL Server và các secret riêng. Không dùng secret mẫu cho môi trường production.

3. Cài dependencies Python nếu cần chạy nhận diện khuôn mặt:

   ```powershell
   py -3.12 -m venv face-service\.venv
   .\face-service\.venv\Scripts\Activate.ps1
   pip install -r face-service\requirements.txt
   ```

4. Chạy các dịch vụ:

   ```powershell
   npm run dev
   ```

   Lệnh này khởi chạy API, Vite và Face Service. Có thể chạy riêng bằng `npm run dev:server`, `npm run dev:client` hoặc `npm run dev:face`.

Docker Compose được cung cấp tại `docker-compose.yml`; cần cấu hình secrets và database trước khi dùng ngoài môi trường local.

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

- Mẫu biến môi trường nằm trong `.env.example`; cấu hình thực tế lưu trong `.env` và không đưa lên Git.
- File tải lên và dữ liệu minh chứng được lưu trong vùng storage được cấu hình, không phải mã nguồn.
- Trước khi triển khai, cần thiết lập secret riêng, giới hạn CORS và cấu hình storage/database theo môi trường.
