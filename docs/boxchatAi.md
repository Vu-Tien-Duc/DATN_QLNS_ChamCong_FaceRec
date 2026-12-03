# Tài Liệu Thiết Kế & Hướng Dẫn: Trợ Lý AI Đa Năng (AI Chatbox Hub & RAG)
### Đề tài: Hệ Thống Quản Lý Nhân Sự & Chấm Công Khuôn Mặt — Đại Học Nguyễn Trãi
**Sinh viên thực hiện:** Vũ Tiến Đức — **MSV:** 2310900023

---

## 1. Mục Tiêu & Kiến Trúc Tổng Quan
Trợ lý AI được tích hợp vào hệ thống dưới dạng widget nổi, đi kèm nhân vật tương tác **Pug (`page-mascot`)**, hỗ trợ giảng viên và cán bộ nhà trường qua **5 chế độ chuyên biệt**:
1. **`hr_work` (Việc trường):** Đối soát dữ liệu nghiệp vụ từ SQL Server qua Sequelize theo thời gian Việt Nam (UTC+7), gồm lịch dạy, phép năm, chấm công và quy chế của trường.
2. **`research` (Học thuật):** Gợi ý ý tưởng NCKH, xây dựng tổng quan tài liệu, soạn đề cương chi tiết học phần và ngân hàng câu hỏi theo 6 bậc thang Bloom, trích dẫn APA 7th / IEEE.
3. **`survey` (Khảo sát):** Thiết kế bảng hỏi khảo sát ý kiến sinh viên, form đánh giá chất lượng đào tạo theo thang đo Likert 5 mức độ.
4. **`rag_doc` (Tài liệu RAG & Đa phương thức):**
   * **Kho tri thức RAG lâu dài:** Tải lên tài liệu `.pdf`, `.docx`, `.doc`, `.txt`, `.md` để AI đọc, chia đoạn, vector hóa và trả lời kèm trích dẫn nguồn (`Tên tài liệu`, `Trang`). Hỗ trợ 2 phạm vi thực tế: `ca_nhan` (riêng giảng viên) và `toan_truong` (Admin/BGH/TCCB/Đào tạo chia sẻ chung quy chế).
   * **Phân tích & rút gọn nhanh PDF/Word trong ô chat:** Kẹp ghim tệp trực tiếp để nhờ AI tóm tắt ý chính, lập dàn ý, lọc mốc thời gian.
   * **Đọc ảnh (Multimodal Vision OCR & Dịch Tiếng Việt):** Gửi file ảnh (`PNG`, `JPG`, `WEBP`) hoặc dán ảnh từ clipboard (`Ctrl+V`) để AI trích xuất chữ, bảng biểu và dịch sang Tiếng Việt; tự động phát hiện PDF scan dạng ảnh để gửi thẳng cho Gemini Vision đọc.
5. **`general` (Mở rộng):** Giải đáp mọi kiến thức công nghệ, lập trình, đời sống và kỹ năng mềm.

---

## 2. Kết Nối Đa Mô Hình AI (Multi-Model AI Gateway)
Hệ thống sử dụng bộ điều phối [`server/services/ai/aiProvider.service.js`](server/services/ai/aiProvider.service.js) với cơ chế tự động chuyển đổi dự phòng (**Automatic Failover**):

| Nhà cung cấp | Mô hình cấu hình mặc định | Biến `.env` tùy biến | Vai trò & Khả năng |
| :--- | :--- | :--- | :--- |
| **Google Gemini (Chat & Vision)** | Cấu hình qua `GEMINI_MODEL`; danh sách fallback được quản lý trong [`ketNoiGeminiAi.helper.js`](../server/services/ai/ketNoiGeminiAi.helper.js) | `GEMINI_MODEL`, `GEMINI_API_KEY` | Đa phương thức (text, ảnh `inline_data`, PDF scan OCR). |
| **Google Gemini (Embedding RAG)** | `gemini-embedding-001` | `GEMINI_EMBEDDING_MODEL` | Vector hóa các phân đoạn tài liệu phục vụ tìm kiếm ngữ nghĩa Cosine Similarity. |
| **Groq Cloud** | `llama-3.3-70b-versatile` | `GROQ_API_KEY` | Suy luận tốc độ cao cho tác vụ văn bản và tổng hợp tài liệu thuần text. |
| **DeepSeek** | `deepseek-chat` | `DEEPSEEK_API_KEY` | Tối ưu cho câu hỏi lập trình, kỹ thuật và suy luận chi phí thấp. |
| **Offline Mock Engine** | `offline_mock` | *(Tích hợp sẵn)* | Dự phòng khi ngoại tuyến/chưa cấu hình API key; hành vi cụ thể nằm trong mã nguồn hiện hành. |

---

## 3. Cấu Trúc Dữ Liệu SQL Server Cho RAG (Sequelize)
Metadata và nội dung phân đoạn được lưu ở hai bảng SQL Server riêng, liên kết bằng khóa ngoại và association Sequelize:

1. **Bảng `tai_lieu_rag` ([model Sequelize](../server/models/taiLieuRag.model.js)):** Lưu `tieu_de`, `ten_tep_goc`, `loai_tep`, `mime_type`, `kich_thuoc_byte`, `ma_bam_sha256`, `nguoi_tai_id`, `pham_vi`, `tom_tat`, `trang_thai`, `thong_bao_loi` và `duong_dan`. Thời gian tạo/cập nhật dùng `tao_luc` và `cap_nhat_luc`.
2. **Bảng `phan_doan_tai_lieu` ([model Sequelize](../server/models/phanDoanTaiLieu.model.js)):** Lưu `tai_lieu_id`, `thu_tu`, `noi_dung_chunk`, `vector_embedding` và `so_tu`. Chỉ mục duy nhất trên `tai_lieu_id` + `thu_tu` giúp tránh trùng thứ tự đoạn trong cùng tài liệu.

Các API tải tài liệu hiện giới hạn định dạng ở PDF, DOC/DOCX, TXT và Markdown; danh sách này được cấu hình tại [`troLyAi.routes.js`](../server/routes/troLyAi.routes.js).

---

## 4. Cấu Hình Biến Môi Trường (`.env`)
```env
# Nhà cung cấp mặc định: gemini | groq | deepseek
AI_DEFAULT_PROVIDER=gemini

# Khóa API & Model Google Gemini (https://aistudio.google.com/)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_EMBEDDING_MODEL=gemini-embedding-001

# Khóa API Groq Cloud & DeepSeek (Dự phòng văn bản)
GROQ_API_KEY=your_groq_api_key_here
DEEPSEEK_API_KEY=your_deepseek_api_key_here
```

---

## 5. Kiến Trúc Triển Khai & Tệp Mã Nguồn Thực Tế

### Backend (`server/`)
* **Models Sequelize:** [`TaiLieuRag`](../server/models/taiLieuRag.model.js), [`PhanDoanTaiLieu`](../server/models/phanDoanTaiLieu.model.js).
* **Services (`server/services/ai/`):**
  * [`docTaiLieuAi.service.js`](../server/services/ai/docTaiLieuAi.service.js): Trích xuất/làm sạch văn bản và chia đoạn tài liệu.
  * [`khoTriThucRag.service.js`](../server/services/ai/khoTriThucRag.service.js): Quản lý tài liệu RAG, lưu trữ file qua MinIO/S3 và truy xuất các đoạn.
  * [`nhaCungCapAi.service.js`](../server/services/ai/nhaCungCapAi.service.js): Gọi Gemini, Groq, DeepSeek và điều phối fallback.
  * [`nguCanhAi.service.js`](../server/services/ai/nguCanhAi.service.js): Tạo ngữ cảnh nghiệp vụ từ các Sequelize model.
* **Controller & Routes:**
  * [`troLyAi.controller.js`](../server/controllers/troLyAi.controller.js) và [`troLyAi.routes.js`](../server/routes/troLyAi.routes.js); router được mount tại `/api/tro-ly-ai`. Upload chat/RAG dùng bộ nhớ tạm, giới hạn 10 MB và xác thực token.
    * `GET /api/tro-ly-ai/che-do`, `GET /api/tro-ly-ai/nha-cung-cap`
    * `POST /api/tro-ly-ai/tro-chuyen`, `POST /api/tro-ly-ai/tro-chuyen-stream`
    * `GET|POST /api/tro-ly-ai/tai-lieu`, `GET /api/tro-ly-ai/tai-lieu/:id`, `GET /api/tro-ly-ai/tai-lieu/:id/tep`, `DELETE /api/tro-ly-ai/tai-lieu/:id`

### Frontend (`src/`)
* [`troLyAi.api.ts`](../src/services/troLyAi.api.ts): API client cho trò chuyện và tài liệu RAG.
* [`HopThoaiAi.tsx`](../src/components/troLyAi/HopThoaiAi.tsx), cùng các hook [`useHopThoaiAi.ts`](../src/hooks/useHopThoaiAi.ts) và [`useQuanLyAiVaTaiLieuRag.ts`](../src/hooks/useQuanLyAiVaTaiLieuRag.ts):
  * Tích hợp **Mascot Pug** (`page-mascot`: `pug-directions.webp`, `pug-reactions.webp`) dõi mắt theo con trỏ chuột khi đóng và ngồi trên đỉnh hộp thoại khi mở.
  * Giao diện phẳng chuẩn hệ thống: thanh 5 chế độ, khay **Kho Tài Liệu RAG** (tải lên, chọn tài liệu nguồn, xóa), nút kẹp ghim (`📎`) & dán ảnh (`Ctrl+V`), preview ảnh/file kèm nút gợi ý thao tác nhanh và nút `+ Lưu Kho RAG`, hiển thị thẻ nguồn trích dẫn dưới câu trả lời.

### Kiểm Thử Tự Động (`server/tests/`)
Các kiểm thử backend hiện được quản lý trong `server/tests/`. Chạy `npm test` với SQL Server test database riêng qua `DB_TEST_NAME`; xem hướng dẫn và safety guard trong [`README.md`](../README.md). Không dùng kết quả PASS cũ trong tài liệu này thay cho lần chạy test hiện tại.

---

## 6. Kịch Bản Trình Diễn Trước Hội Đồng (Demo Script)

1. **Tra cứu việc trường (`hr_work`):** Hỏi *"Hôm nay tôi có lịch dạy những ca nào?"* hoặc *"Tôi còn bao nhiêu ngày phép năm?"* $\rightarrow$ AI truy xuất ngữ cảnh từ các Sequelize model và dữ liệu SQL Server hiện hành.
2. **Đọc ảnh & Dịch sang Tiếng Việt:** Chụp ảnh một đoạn văn bản hoặc slide tiếng Anh, bấm `Ctrl+V` dán thẳng vào ô chat AI Box $\rightarrow$ bấm gợi ý *"Đọc chữ trong ảnh và dịch sang Tiếng Việt"* $\rightarrow$ Gemini Vision OCR và dịch chuẩn xác.
3. **Phân tích nhanh & Lưu Kho RAG:** Đính kèm file PDF/Word đề cương hoặc quy chế nhà trường $\rightarrow$ bấm *"Phân tích & rút gọn 5 ý chính"* hoặc bấm **`+ Lưu Kho RAG`** để hỏi đáp chi tiết có trích dẫn số trang.
4. **Chứng minh Tự phục hồi lỗi (Failover):** Khi ngắt API Key bên ngoài, hệ thống tự chuyển về `offline_mock` vẫn trích xuất được văn bản PDF/Word và tra cứu các đoạn RAG khớp từ khóa mà không bị lỗi 500.
