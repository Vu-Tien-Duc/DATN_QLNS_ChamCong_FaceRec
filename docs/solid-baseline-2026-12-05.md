# Baseline SOLID — 2026-12-05

## Trạng thái

**COMPLETED WITH DOCUMENTED LIMITATIONS — chưa bắt đầu refactor code.**

Baseline đã được chụp thành Git ref; các phần chưa chạy được ghi `NOT RUN`/`BLOCKED`, không xem là `PASS`. Không xem các cảnh báo/lỗi bên dưới là lỗi do refactor.

## Mã nguồn và worktree — ảnh chụp ban đầu trước khi chốt baseline ref

- Branch: `main`
- HEAD tại thời điểm ghi nhận: `4097fe1cc9dac027be255057b6d491bde83c1dc4`
- Worktree đã có 27 mục thay đổi trước khi tạo tài liệu baseline này. Không có commit mới được tạo vì một commit baseline sẽ phải gom các thay đổi tồn tại từ trước; cần review/phê duyệt riêng trước khi commit.
- Các thay đổi hiện có được bảo toàn, không chỉnh sửa trong bước này:

```text
M  .env.example
M  README.md
M  docker-compose.yml
M  index.html
M  package.json
D  public/logo.svg
M  server/config/env.js
M  server/config/minio.js
M  src/hooks/useTrangDonNghiPhep.ts
M  src/layouts/ThanhBen.tsx
M  src/layouts/congKhai/ChanTrangCongKhai.tsx
M  src/layouts/congKhai/TieuDeCongKhai.tsx
M  src/main.tsx
M  src/pages/donNghiPhep/TrangDonNghiPhep.tsx
M  src/pages/donNghiPhep/components/BangDanhSachDonNghiPhep.tsx
M  src/pages/xacThuc/TrangDangNhap.tsx
M  src/services/donNghiPhep.api.ts
M  startup/01_check_environment.bat
M  startup/06_wait_services.bat
M  startup/START_SYSTEM.bat
M  startup/config.bat
?? docker-compose.minio.yml
?? docs/ke-hoach-refactor-solid-toan-du-an.md
?? public/logo.png
?? server/tests/minio.test.js
?? startup/02_start_minio.bat
?? startup/open-browser.js
```

Tài liệu baseline này được tạo sau snapshot trên và là một mục mới trong worktree.

## Kiểm tra đã chạy

| Lệnh/kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| `npm run build` | PASS | TypeScript checks và Vite production build hoàn tất; Vite báo build thành công. |
| `npm run lint` | PASS có cảnh báo | Exit code 0; ghi nhận 46 warnings hiện có. Không sửa warnings trong bước baseline. |
| `npm test` | PASS: 7 tests | Chạy với `NODE_ENV=test`, `DISABLE_REDIS=true`, `NODE_OPTIONS=--require dotenv/config`; các test hiện có chạy qua, không gọi `connectDB`. |
| `py -3.12 -m unittest discover -s tests -v` trong `face-service/` | PASS: 1 test | Unit test metadata liveness thành công. |
| Xác minh kết nối SQL test bằng `connectDB()` | BLOCKED | `DB_TEST_NAME` có cấu hình và khác tên DB chính/production; host và port cũng được cấu hình. Kết nối thực tế bị từ chối xác thực, vì vậy không thể xác nhận database đang chạy. Không chạy integration test. |
| OpenAPI inventory | RECORDED, chưa đối chiếu đầy đủ | Swagger hiện mô tả 85 path và 109 HTTP operations. Chưa lập ma trận đầy đủ status/schema/role/error/side-effect cho từng operation và Face Service. |

### Cảnh báo lint baseline

Các cảnh báo được giữ nguyên và phải phân biệt với lỗi do refactor:

- Unused catch parameters tại `src/utils/quanLyCamera.ts`, `src/utils/amThanh.ts`, các hook chấm công/khuôn mặt/nghỉ phép, `src/layouts/KhungChinh.tsx` và `src/pages/khuonMat/TrangDangKyKhuonMat.tsx`.
- Unused setters tại `src/hooks/useTrangBaoCao.ts`.
- Unused declarations/imports tại `server/services/nhanSu/lichTrinh.service.js`, `server/services/nhanSu/lichTrinhNgoaiLe.helper.js`, `server/utils/hoTroChamCong.js` và một số file giao diện.
- `no-this-alias` tại `src/utils/quanLyCamera.ts`.
- Hai cảnh báo biểu thức logic trùng hai vế tại `src/pages/nhanSu/components/lichTrinh/lichTrinh.helpers.ts`.

Không sửa các mục này trong đợt baseline. Nếu một mục nằm trực tiếp trong scope của đợt sau, phải ghi nhận riêng và xin duyệt trước khi sửa.

## Điều kiện còn thiếu để hoàn tất baseline

1. Người quản lý dự án review danh sách thay đổi worktree và quyết định cách tạo baseline Git an toàn. Không tự commit toàn bộ các thay đổi đang có.
2. Sửa cấu hình xác thực database test trong môi trường local; không gửi secret qua chat. Sau đó xác minh kết nối thực tế trả đúng `DB_TEST_NAME` và khác database chính/production.
3. Chạy integration tests chỉ sau khi hoàn tất bước 2; hiện tại trạng thái integration test là `NOT RUN/BLOCKED`, không phải PASS.
4. Hoàn tất ma trận hợp đồng API cho Node Backend ↔ Frontend và Node Backend ↔ Face Service: status, schema, field/type, role, lỗi, side-effect.
5. Được nghiệm thu baseline trước khi bắt đầu đợt refactor tiếp theo.

## Quy tắc bảo vệ baseline

- Không sửa hoặc xóa trạng thái đã ghi nhận ở trên.
- Không gộp lỗi/cảnh báo tồn tại trước với lỗi do refactor.
- Mọi nghiệm thu phải trỏ tới lệnh, log, test report hoặc kiểm tra mã nguồn có thể xác minh.
- Nếu môi trường không cho phép chạy một kiểm tra, ghi `BLOCKED` hoặc `NOT RUN`; không giả lập PASS.

## Bổ sung bằng chứng sau khi cấu hình database test — 2026-12-05

Phần baseline phía trên được giữ nguyên như ảnh chụp trạng thái tại thời điểm ghi nhận. Các kết quả mới sau đây chỉ bổ sung bằng chứng, không thay thế hoặc viết lại kết quả ban đầu:

| Lệnh/kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| Xác minh kết nối test bằng `connectDB()` | PASS | Đặt `NODE_ENV=test` sau khi nạp `.env`; kết quả `SELECT DB_NAME()` xác nhận đúng `DATN_QLNS_ChamCong_FaceRec_test`, khác database chính. |
| `npm run schema:test` | PASS | Khởi tạo schema trên database test rỗng; hoàn tất 28 batches. Script xác minh database đích, từ chối schema đã có bảng và chạy DDL trong transaction. |
| `npm test` | PASS: 7 tests | Chạy với `NODE_ENV=test`, `DISABLE_REDIS=true`, `NODE_OPTIONS=--require dotenv/config`; đây là các test hiện có, không gọi `connectDB`, nên không được tính là DB integration tests. |

Một lần xác minh thủ công trước đó đã nạp `.env` theo cách ghi đè `NODE_ENV=test`, nên chỉ xác thực kết nối tới `DB_NAME`; lệnh đó không ghi dữ liệu và không được tính là xác minh database test. Lần xác minh chính thức sau đó đặt `NODE_ENV=test` sau khi nạp cấu hình và kiểm tra rõ `DB_TEST_NAME`.

Baseline toàn dự án vẫn **IN PROGRESS / BLOCKED**: cần review/phê duyệt worktree và hoàn tất ma trận hợp đồng API trước khi nghiệm thu baseline hoặc bắt đầu refactor. Không có DB integration test nào được báo PASS.

## Bổ sung: inventory hợp đồng API tĩnh trước khi chốt Git ref — 2026-12-05

Ma trận kiểm kê API đã được ghi tại [`api-contract-baseline-2026-12-05.md`](./api-contract-baseline-2026-12-05.md). Đây là đối chiếu tĩnh từ OpenAPI, Express routes, middleware và Node ↔ Face Service client; không phải kết quả chạy contract test.

| Hạng mục | Kết quả | Giới hạn |
|---|---|---|
| Node OpenAPI ↔ Express routes | RECORDED: 85 paths / 109 operations trong OpenAPI; 118 route declarations thực tế; phát hiện 9 route chưa có trong OpenAPI. | Chưa gọi toàn bộ endpoint để xác minh status/JSON/runtime authorization. |
| Frontend ↔ Node API | PARTIAL: đã rà soát client service và kiểu dữ liệu ở mức inventory. | Chưa đối chiếu tuần tự toàn bộ lời gọi frontend với status/field/error thực tế; chưa có runtime contract test. |
| Node ↔ Face Service | RECORDED: 18 method/path declarations FastAPI, request fields, response mappings và một số sai khác được ghi nhận. | Chưa có contract test HTTP end-to-end; không có Face Service TestClient contract suite được xác nhận. |
| Transaction/idempotency | INVENTORIED: helper transaction, một số distributed lock và điều kiện idempotency của queue được ghi nhận. | Rollback/atomicity giữa SQL, event, queue, email và Face Service vẫn `NOT RUN`. |
| Kết nối và schema database test | PASS theo bằng chứng bổ sung ở trên. | `npm test` hiện có không kết nối database; không tính là integration test. |

Sai khác cần lưu ý trước khi nghiệm thu contract: hai health route công khai nhưng OpenAPI kế thừa BearerAuth; chính sách download file thực tế phân quyền động dù OpenAPI đánh dấu public; QR/khuôn viên chấp nhận Bearer hoặc terminal key nhưng khai báo bảo mật OpenAPI có thể bị hiểu là cần đồng thời; response pose khai báo ApiResponse nhưng controller trả object trực tiếp và chuyển lỗi Face Service thành HTTP 200 `offline`. Chi tiết và nguồn nằm trong tài liệu API matrix.

Tại lần kiểm tra này, `git status --short` có 29 mục thay đổi; worktree vẫn chứa các chỉnh sửa có trước baseline. Không stage, commit, revert hoặc thay đổi code/API/schema trong bước inventory. Vì vậy chưa tạo baseline commit và chưa chuyển trạng thái toàn baseline sang APPROVED. Cần người quản lý review/phê duyệt worktree và quyết định cách chụp baseline Git trước khi mở phase refactor.

## Bổ sung: kiểm tra frontend và test suite trước khi chốt Git ref — 2026-12-05 16:26–16:27

- Đối chiếu TypeScript AST trên 17 file `src/services/*.api.ts`: 106 call site `apiClient`, 99 cặp method/path duy nhất. Năm cặp không có trong OpenAPI đều là route thực tế đã có ở Express; thêm một lời gọi SSE dùng `fetch` trực tiếp cũng trỏ tới route thực tế chưa có OpenAPI. Chi tiết sáu operation nằm trong [`api-contract-baseline-2026-12-05.md`](./api-contract-baseline-2026-12-05.md).
- Chạy lại `npm test`: **PASS 7/7**, exit code 0; script guard database test chấp nhận `DB_TEST_NAME` riêng biệt. Log có `ECONNREFUSED` cho Redis và thông báo fallback in-memory; vì vậy đây không phải bằng chứng Redis integration hoạt động. Các test này không gọi `connectDB`.
- Chạy lại `py -3.12 -m unittest discover -s tests -v` trong `face-service/`: **PASS 1/1**.
- Coverage dự án, cyclomatic complexity, coupling và duplication: **NOT MEASURED**; repository không có script baseline tương ứng. Không suy diễn tỷ lệ hoặc chỉ số từ test suite nhỏ.
- Smoke test HTTP read-only qua Express app trên cổng loopback ngẫu nhiên: `GET /api/suc-khoe` trả HTTP 200 và đúng shape khi kết nối xác nhận là test DB; `GET /api/khuon-mat/suc-khoe` trả HTTP 503 / `FACE_SERVICE_UNAVAILABLE` khi Face Service không chạy. Express test server và DB connection đã đóng.
- Frontend ↔ Node full contract, API authorization matrix, Face Service success path và nghiệp vụ/transaction/side-effect integration: vẫn **NOT RUN**. Không khởi động full server/background worker hoặc chạy request nghiệp vụ trên database.

Trạng thái hiện tại: **static inventory đã ghi nhận; baseline runtime/metrics và nghiệm thu Git vẫn chưa hoàn tất**. Theo lựa chọn của người dùng, giữ nguyên 29 mục worktree, không commit. Không bắt đầu refactor.

## Kiểm tra cuối trước khi chốt ref baseline — 2026-12-05 16:33

| Lệnh/kiểm tra | Kết quả | Giới hạn |
|---|---|---|
| `npm run build` | PASS | TypeScript project checks và Vite production build thành công. |
| `npm run lint` | PASS, 46 warnings | Exit code 0; các warning được giữ nguyên và không được xem là lỗi mới do refactor. |
| `npm test` | PASS: 7/7 | Redis không khả dụng, suite ghi nhận In-Memory Fallback; không có Redis integration test. |
| `py -3.12 -m unittest discover -s tests -v` trong `face-service/` | PASS: 1/1 | Unit test metadata liveness. |
| `docker compose -f docker-compose.minio.yml config -q` | PASS | Chỉ xác minh cấu hình Compose; không khởi động Docker Engine/MinIO. |
| `git diff --check` | PASS | Chỉ có cảnh báo chuyển LF/CRLF của Git trên Windows. |

Rà soát cuối phát hiện startup trước đó có thể dừng MinIO đã chạy sẵn dù startup không khởi tạo nó. `startup/START_SYSTEM.bat` được chỉnh để dùng `dev:managed` và chỉ dừng MinIO khi `MINIO_STARTED_HERE=1`. Logic này đã được rà soát tĩnh; chưa chạy startup end-to-end vì không xác minh/khởi động Docker Engine trong lần baseline này.

## Kết quả chốt Đợt 0 — 2026-12-05

- Baseline ref: tag annotated `baseline/solid-2026-12-05` trỏ tới commit `b654e0a5b26a2986a88a0cf08eeca00ad71e3f1a` trên branch `main`.
- Commit baseline chứa toàn bộ 29 mục đã review và xác minh, gồm source state, startup/MinIO/logo cùng tài liệu baseline. Commit documentation follow-up chỉ cập nhật trạng thái và ghi bằng chứng; không sửa source sau baseline ref.
- Người dùng đã yêu cầu commit và hoàn tất Đợt 0. Worktree đã được commit sạch; không bắt đầu Đợt 1 trong task này.
- Baseline được chốt với các giới hạn đã công khai: Face Service success path, full endpoint/authorization/side-effect integration, coverage/complexity/coupling/duplication metrics và kiểm tra startup trên Docker Engine vẫn `NOT RUN`/`NOT MEASURED`. Các giới hạn này không được diễn giải thành PASS và phải được kiểm tra trong phạm vi phù hợp trước khi refactor các luồng liên quan.
