# Kế hoạch refactor SOLID toàn dự án

## 1. Mục đích và trạng thái

Tài liệu này là roadmap refactor theo từng phân hệ cho hệ thống gồm frontend React/TypeScript, Node.js/Express backend, Face Service FastAPI/Python, SQL Server, MinIO, Redis, queue/cron và startup/Docker.

**Trạng thái:** kế hoạch, chưa triển khai refactor. Mọi thay đổi cần đi qua từng đợt, có bằng chứng kiểm thử và được nghiệm thu trước khi chuyển tiếp.

**Mục tiêu:**

- Làm rõ trách nhiệm giữa giao diện, API, nghiệp vụ và hạ tầng.
- Giảm phụ thuộc trực tiếp tại những ranh giới cần kiểm thử hoặc thay thế.
- Giữ nguyên nghiệp vụ, hợp đồng API, quyền truy cập, dữ liệu và side-effect hiện có.
- Không đại tu đồng loạt, không thay đổi database hoặc API chỉ để làm refactor thuận tiện.

Các khu vực mã nguồn chính: `src/`, `server/`, `face-service/`, `startup/`, `docker-compose.yml` và `docker-compose.minio.yml`.

## 2. Nguyên tắc thiết kế đích

### Frontend

`page` phối hợp màn hình; `component` hiển thị và nhận props cần thiết; `hook` quản lý một luồng UI; `services` giao tiếp API; `stores` chỉ giữ trạng thái dùng chung. Không truyền nguyên đối tượng hook qua nhiều tầng nếu component chỉ cần một phần dữ liệu.

### Node backend

`routes → controllers → application services/use cases → domain logic → adapters/models`.

- Route khai báo endpoint và middleware.
- Controller chuyển HTTP request thành input nghiệp vụ và định dạng HTTP response.
- Nghiệp vụ không phụ thuộc trực tiếp vào HTTP.
- Chỉ đưa phụ thuộc qua adapter/contract khi có ích cho kiểm thử, thay thế hoặc tách ranh giới.

### Face Service

`routers → use cases → contracts/ports → implementations`.

Khởi tạo model và vector index tại lifespan/composition root; bảo toàn ranh giới xác thực nội bộ và dữ liệu sinh trắc.

### Áp dụng SOLID

- **SRP:** tách theo lý do thay đổi và luồng nghiệp vụ, không chỉ theo số dòng.
- **OCP:** dùng handler/strategy/registry khi cần bổ sung biến thể thường xuyên; không tạo registry cho logic ổn định, đơn giản.
- **LSP:** kiểm tra implementation thay thế qua contract tests; không tạo kế thừa giả để “đủ SOLID”.
- **ISP:** contract và props nhỏ theo nhu cầu consumer; tránh interface tổng hợp chứa nhiều chức năng không liên quan.
- **DIP:** ưu tiên các dependency seam thực sự cần giả lập/thay thế; không tạo interface cho mọi service hoặc repository cho mọi model.

## 3. Phạm vi phân hệ

| Phân hệ | Khu vực chính | Trọng tâm refactor |
|---|---|---|
| Nhân sự và danh mục | `server/services/nhanSu/`, hook và trang người dùng/phòng ban/lịch trình/môn học/ca/ngày nghỉ | Tách validation, truy vấn, nghiệp vụ, định dạng; giữ CRUD và phân quyền nhất quán |
| Chấm công và tác vụ nền | `server/services/chamCong/`, `server/services/heThong/tacVuDinhKy.service.js`, `server/queues/` | Điều kiện ca, thực thi điểm danh, ghi nhận, queue/cron, sự kiện và idempotency |
| Khuôn mặt/sinh trắc | `server/services/khuonMat/`, `face-service/routers/`, `face-service/services/` | Enrollment, nhận diện, engine, liveness, vector index, bảo mật dữ liệu |
| Nghỉ phép/đổi ca/dạy bù | `server/services/donNghiPhep/`, `src/hooks/useTrangDonNghiPhep.ts` | Query/command, handler theo loại đơn, transaction, duyệt và hoàn tác chấm công |
| Lương và báo cáo | `server/services/phieuLuong/`, `server/services/baoCao/` và hook tương ứng | Tính toán, khóa kỳ, truy vấn báo cáo, xuất file |
| Hệ thống dùng chung | `server/services/heThong/`, `server/config/`, middleware, API auth/file/notification | Auth, audit, cấu hình, quyền tệp, storage, email và thông báo |
| AI và RAG | `server/services/ai/`, API và hook trợ lý AI | Gateway/provider, stream/failover, context, ingest và truy hồi RAG |
| Frontend | `src/hooks/`, `src/pages/`, `src/components/`, `src/services/`, `src/stores/` | Tách hook/component theo trách nhiệm, thu hẹp props, rõ kiểu dữ liệu |
| Vận hành | `startup/`, Docker Compose và cấu hình môi trường | Mỗi script một trách nhiệm; startup chỉ điều phối tiến trình và health check |

Các file lớn hoặc nhiều nhánh chỉ là **điểm cần xem xét**, không tự động bị chia tách chỉ vì số dòng.

## 4. Các đợt triển khai

### Đợt 0 — Baseline và kiểm kê hành vi

1. Lập danh sách luồng/API và phụ thuộc chéo của từng phân hệ.
2. Ghi lại status code, response JSON, tên/kiểu trường, role, lỗi, dữ liệu thay đổi và side-effect.
3. Ghi nhận kết quả build/lint/typecheck/test, coverage liên quan, complexity và coupling trước refactor.
4. Tạo ref Git bất biến cho baseline trước mỗi đợt; kiểm tra worktree và loại trừ thay đổi không thuộc phạm vi.
5. Ghi lỗi có sẵn vào danh sách riêng. Không sửa lẫn lỗi baseline trong commit refactor.

**Đầu ra:** baseline có SHA/ref, lệnh chạy, log/kết quả, API contract và danh sách lỗi đã biết.

**Trạng thái hiện tại (2026-12-05): `COMPLETED WITH DOCUMENTED LIMITATIONS`.** Đã ghi inventory OpenAPI/route, ma trận 109 operation, frontend call-site crosswalk, transaction/idempotency observations và kết quả kiểm thử vào [`solid-baseline-2026-12-05.md`](./solid-baseline-2026-12-05.md) cùng [`api-contract-baseline-2026-12-05.md`](./api-contract-baseline-2026-12-05.md). Baseline ref là tag annotated `baseline/solid-2026-12-05` trỏ tới commit `b654e0a5b26a2986a88a0cf08eeca00ad71e3f1a`; toàn bộ 29 mục worktree đã được review và commit.

Build, lint, Node/Python tests, schema/database test safety và hai HTTP smoke probe có kết quả được ghi tại báo cáo baseline. Full contract/authorization/side-effect integration, Face Service success path, coverage/complexity/coupling/duplication metrics và startup trên Docker Engine vẫn `NOT RUN`/`NOT MEASURED`; không xem là PASS và phải giữ làm cổng kiểm tra cho các phạm vi liên quan. **Đợt 1 chưa bắt đầu.**

### Đợt 1 — Lỗi, cấu hình và dependency seam dùng chung

Rà soát `server/app.js`, `server/config/`, middleware, lỗi nghiệp vụ, transaction helper và khởi tạo adapter.

- Chuẩn hóa luồng error nhưng không đổi nội dung/status ngoài phạm vi đã duyệt.
- Tạo adapter/contract nhỏ cho các phụ thuộc hạ tầng được chọn, ví dụ storage, cache hoặc event publisher.
- Tách điểm khởi tạo dependency khỏi nghiệp vụ cần kiểm thử.
- Không bọc mọi Sequelize model theo một mẫu chung.

**Nghiệm thu:** kiểm thử lỗi/status; nghiệp vụ mục tiêu chạy với adapter giả; cấu hình production không suy giảm.

**Kết quả kiểm thử và nghiệm thu có giới hạn (2026-12-06): `ACCEPTED WITH DOCUMENTED LIMITATIONS`.**

- `node --test --test-concurrency=1 server/tests/errorAndAppFoundation.test.js server/tests/envConfig.test.js server/tests/dependencySeams.test.js` với `NODE_ENV=test`, `DISABLE_REDIS=true`, `NODE_OPTIONS=--require dotenv/config`: **PASS 9/9**. Bao phủ chuẩn hóa lỗi, status/response trên Express loopback với router giả, cấu hình production thuần, transaction runner giả và các luồng liveness/tệp/email dùng adapter giả.
- `npm test` với `DISABLE_REDIS=true`: **PASS 16/16**. Guard `DB_TEST_NAME` thành công; đây là unit tests, không gọi `connectDB()` và không phải bằng chứng integration/database.
- `npm run build`: **PASS**, gồm hai TypeScript checks và Vite production build.
- `npm run lint`: exit 0, **46 warnings**; cùng số lượng với lint baseline đã ghi nhận, không có warning mới trong các tệp backend thuộc thay đổi này.
- `git diff --check`: **PASS**; chỉ có cảnh báo chuẩn hóa LF/CRLF của Git trên Windows.
- Không chạy SQL, Redis, MinIO, SMTP hay Face Service thật. Các test dùng adapter giả; bài test Express chỉ chạy trên loopback với router/handlers tiêm vào, không xác minh toàn bộ route, phân quyền và contract runtime của API thật.

**Quyết định nghiệm thu (2026-12-06): `ACCEPTED WITH DOCUMENTED LIMITATIONS` — người dùng chấp thuận nghiệm thu có giới hạn.** Các test/build/lint nêu trên được công nhận theo đúng bằng chứng; coverage/complexity/coupling/duplication vẫn `NOT MEASURED`, API contract/error response của endpoint thật chưa được kiểm thử runtime, và candidate chưa có commit/PR riêng. Không coi các mục này là `PASS`. **Chưa chuyển sang Đợt 2 — Nhân sự và danh mục**; cần xử lý các cổng còn lại và có phê duyệt riêng trước khi bắt đầu đợt tiếp theo.

**Bổ sung hoàn tất các cổng còn thiếu của Đợt 1 (2026-12-06) — chi tiết tại [`dot-1-loi-cau-hinh-seam-2026-12-06.md`](./dot-1-loi-cau-hinh-seam-2026-12-06.md):**

- **Đo và so sánh coverage / complexity / coupling / duplication (`baseline/solid-2026-12-05` → Đợt 1):** Đã đo và ghi nhận đầy đủ; duplication trên phạm vi Đợt 1 giảm từ `2.95%` xuống `1.19%`; direct infra `require` ở `guiEmail.service.js` và `thuThachLiveness.service.js` giảm về `0`, ở `taiTep.service.js` giảm từ `3` xuống `1`; line coverage tăng đạt `100.00%` (`loiNghiepVu.js`), `95.19%` (`xuLyLoi.middleware.js`), `91.67%` (`giaoDichDb.js`), `88.30%` (`env.js`), `84.13%` (`app.js`).
- **Kiểm thử contract runtime trên API thật:** `server/tests/dot1RuntimeContract.test.js` chạy HTTP thật qua Express app (`server/app.js`) và SQL Server test DB (`DATN_QLNS_ChamCong_FaceRec_test`), toàn bộ **19/19 tests PASS** khi chạy cùng bộ unit/seam tests (`node --test --experimental-test-coverage ...`).
- **Lint / Build / Diff:** `npm run lint` (`0` errors, `46` baseline warnings), `npm run build` (**PASS**), `git diff --check` (**PASS**).
- **Cổng còn lại:** Tạo commit/PR riêng cho Đợt 1 và xác nhận phê duyệt trước khi mở Đợt 2.

### Đợt 2 — Nhân sự và danh mục

Rà soát service và hook trong miền nhân sự: người dùng, phòng ban, lịch trình, môn học, ca làm việc và ngày nghỉ.

- Tách phần validation, truy vấn, quy tắc nghiệp vụ, import và định dạng khi có lý do thay đổi độc lập.
- Giữ controller mỏng và phân quyền ở đúng lớp.
- Tách state/form/filter của hook khi chúng có vòng đời độc lập.
- Test CRUD, phân trang, phạm vi đơn vị, xung đột lịch và dữ liệu import.

**Nghiệm thu:** contract API, quyền và dữ liệu CRUD giống baseline.

### Đợt 3 — Chấm công, queue và cron

Rà soát `server/services/chamCong/`, `server/queues/` và `server/services/heThong/tacVuDinhKy.service.js`.

- Phân tách kiểm tra điều kiện ca, ghi nhận chấm công, hậu xử lý và phát sự kiện.
- Tách cron/queue orchestration khỏi use case nghiệp vụ.
- Xác định idempotency key hoặc khóa nghiệp vụ cho QR, GPS, nhận diện, job và cron.
- Xác định transaction, rollback và hành vi retry trước khi tách mã.
- Test quét lặp, retry, đánh vắng, chốt công, concurrency và lỗi queue.

**Nghiệm thu:** không sinh bản ghi/side-effect trùng; transaction và retry được kiểm chứng bằng test/log.

### Đợt 4 — Face Service và luồng Node ↔ Python

Rà soát `face-service/app.py`, `face-service/routers/`, `face-service/services/` và phần tích hợp trong `server/services/khuonMat/`.

- Router chỉ xử lý HTTP/schema; use case điều phối enrollment, recognition, verification và liveness.
- Quản lý lifecycle của `FaceEngine`/vector index tại composition/lifespan; tránh dependency singleton ngầm trong router.
- Định nghĩa contract Node ↔ Python: endpoint, auth nội bộ, status, schema, kiểu dữ liệu, lỗi và phiên bản.
- Contract-test Node client với response Python thật hoặc fixture được xác thực; kiểm thử cả lỗi timeout/auth/schema.
- Bảo toàn mã hóa vector, quyền dữ liệu, xác minh người thao tác, audit, dọn ảnh tạm và giới hạn truy cập.
- Kiểm tra GPS/geofence ở backend; không coi tọa độ client là bằng chứng chống giả mạo tuyệt đối.

**Nghiệm thu:** contract hai chiều tương thích; test Face Service không cần model thật khi chạy unit test; không suy giảm bảo mật.

### Đợt 5 — Nghỉ phép, dạy bù, đổi ca

Rà soát `server/services/donNghiPhep/`, controller/route và `src/hooks/useTrangDonNghiPhep.ts`.

- Tách query (danh sách/chi tiết/số dư) khỏi command (tạo/duyệt/từ chối/hủy).
- Tách quy tắc đặc thù theo loại đơn; gom phần dùng chung như quyền, ngày, transaction, khóa và audit.
- Tách hook dữ liệu/lọc khỏi form và thao tác duyệt khi tạo được ranh giới rõ.
- Kiểm tra atomicity giữa duyệt đơn, cập nhật số dư, chấm công và audit.
- Test role, đơn trùng, xung đột lịch, optimistic version, attachment và hoàn tác.

**Nghiệm thu:** API contract, quy trình duyệt và tác động dữ liệu giữ nguyên baseline.

### Đợt 6 — Lương và báo cáo

Rà soát `server/services/phieuLuong/`, `server/services/baoCao/` và frontend tương ứng.

- Đưa phép tính thuế/lương vào calculator thuần có test đầu vào/đầu ra.
- Tách tính toán khỏi khóa/mở kỳ và đánh dấu đã trả.
- Tách truy vấn dữ liệu báo cáo khỏi formatter/exporter.
- Xác định ranh giới transaction khi tạo, khóa và đánh dấu thanh toán.
- Đảm bảo retry tính lương không nhân đôi dữ liệu.

**Nghiệm thu:** tổng số liệu, làm tròn, quyền phạm vi, trạng thái kỳ và file xuất khớp baseline.

### Đợt 7 — Auth, tệp, audit và thông báo

Rà soát `server/services/heThong/`, cấu hình MinIO/Redis, auth, notification và audit.

- Tách quyết định quyền tải tệp khỏi adapter đọc/ghi object.
- Tách gửi email/thông báo khỏi quy tắc nghiệp vụ; xác định retry/idempotency.
- Xác định trạng thái khi SQL commit nhưng event/email/MinIO thất bại; dùng retry/compensation hoặc outbox nếu được duyệt.
- Kiểm tra owner, role, phạm vi khoa và phân loại tệp nhạy cảm.

**Nghiệm thu:** không có đường tải tệp bỏ qua quyền; lỗi hạ tầng không bị báo thành thành công.

### Đợt 8 — AI và RAG

Rà soát `server/services/ai/` và các API/hook liên quan.

- Tách chuẩn bị hội thoại/context, RAG, provider dispatch, stream và audit.
- Chuẩn hóa contract từng AI provider; gateway làm nhiệm vụ chọn thứ tự/failover.
- Tách ingest tài liệu, trích xuất, chunking, lưu trữ và tìm kiếm.
- Test provider timeout/auth, failover, stream cancel, RAG thiếu bằng chứng và nguồn trích dẫn.

**Nghiệm thu:** thêm provider hoặc thay thứ tự fallback không yêu cầu sửa toàn bộ luồng xử lý hội thoại.

### Đợt 9 — Frontend toàn hệ thống

Rà soát hook, page, component, API service và store trong `src/`.

- Tách hook lớn theo luồng UI thực tế: tải dữ liệu, form, filter, thao tác; không chia chỉ theo LOC.
- Giữ API service thuần giao tiếp; tránh nghiệp vụ và xử lý response bị rải giữa component.
- Dùng props/DTO nhỏ, kiểu rõ; thay `any` trong vùng refactor nếu có thể xác định contract.
- Tách layout/component dùng chung chỉ khi có trách nhiệm và vòng đời độc lập.
- Test trạng thái loading/error/empty, retry, quyền giao diện và không gọi API trùng.

**Nghiệm thu:** typecheck, lint, build; các luồng chính và contract API giữ nguyên.

### Đợt 10 — Startup và phát hành

Rà soát `startup/`, Docker Compose, health check và cấu hình môi trường.

- Mỗi script chỉ làm một trách nhiệm; script tổng chỉ điều phối, chờ readiness và dừng tiến trình do nó khởi tạo.
- Kiểm tra service lỗi giữa chừng, cổng bị chiếm, Docker/MinIO chưa sẵn sàng và Ctrl+C.
- Không dừng nhầm tiến trình hoặc xóa volume/dữ liệu.

**Nghiệm thu:** khởi động/dừng có log và kết quả kiểm tra rõ; dữ liệu được bảo toàn.

## 5. Cổng kiểm soát bắt buộc cho mọi đợt

| Cổng | Điều kiện và bằng chứng cần lưu |
|---|---|
| **Baseline bất biến** | Ghi SHA/ref và kết quả baseline. Không sửa baseline; lỗi cũ ghi ở danh sách riêng, không âm thầm trộn vào refactor. |
| **API contract** | Test status, JSON shape, tên/kiểu trường, role, lỗi và side-effect; gồm cả Node ↔ Face Service. |
| **Transaction** | Có tài liệu/test về commit, rollback, thứ tự sau commit và lỗi khi gọi dịch vụ ngoài SQL. Không phát event trước commit. |
| **Idempotency** | Gửi lặp/retry cho request, queue, cron và notification không tạo nghiệp vụ trùng. |
| **Bảo mật** | Quyền, xác minh người thao tác, dữ liệu khuôn mặt, ảnh tạm, GPS/geofence và audit được kiểm tra lại. |
| **Chỉ số trước/sau** | So sánh coverage liên quan, complexity, coupling, duplication, type safety, lint/build; không dùng LOC đơn độc. |
| **Bằng chứng nghiệm thu** | Lưu lệnh đã chạy, exit code, log/test report hoặc kết quả kiểm tra mã nguồn. Nếu chưa chạy/bị chặn, ghi `NOT RUN`/`BLOCKED`, tuyệt đối không ghi `PASS`. |
| **An toàn database** | Trước integration test: xác minh `NODE_ENV=test`, `DB_TEST_NAME`, host/cấu hình kết nối và database đích; tên DB test phải khác DB dev/production. Không chạy test trên DB thật. |
| **Kiểm thử liên phân hệ** | Kiểm tra Frontend ↔ Node ↔ Face Service, bao gồm payload, auth, lỗi, timeout và tác động dữ liệu. Kiểm tra thêm các phụ thuộc queue/Redis/MinIO khi liên quan. |
| **Rollback** | Mỗi đợt có baseline ref, refactor commit/PR, so sánh hành vi và cách rollback độc lập. Không gộp nhiều miền trước khi nghiệm thu. |
| **Phê duyệt** | Chỉ bắt đầu đợt kế tiếp khi Definition of Done hiện tại đạt và được người phụ trách/người dùng chỉ định nghiệm thu. |

## 6. Definition of Done cho từng đợt

- Phạm vi, file/module và hành vi được thay đổi đã được ghi rõ.
- Lỗi có sẵn được tách khỏi lỗi do refactor; không có sửa ngoài phạm vi không được duyệt.
- Test nghiệp vụ, contract và side-effect liên quan đã chạy; có bằng chứng thật.
- Đã kiểm tra phân quyền, transaction/rollback, idempotency và bảo mật phù hợp với miền đó.
- `npm run typecheck`, `npm run lint`, `npm run build` đạt cho thay đổi frontend/backend liên quan.
- Python tests/type checks tương ứng đạt khi sửa Face Service.
- Integration test chỉ chạy sau khi xác minh database test an toàn.
- API/schema/database không đổi; nếu cần thay đổi thì tách thành đề xuất/migration riêng để duyệt.
- Có so sánh chỉ số trước/sau, hướng rollback và xác nhận nghiệm thu.

## 7. Điều không làm

- Không tạo interface cho mọi service hoặc `BaseRepository` cho mọi model.
- Không chia file theo một ngưỡng dòng cứng; không biến mọi hàm thành class.
- Không đưa nghiệp vụ vào controller hoặc để service nghiệp vụ phụ thuộc trực tiếp quá nhiều hạ tầng.
- Không refactor đồng loạt nhiều phân hệ rồi mới kiểm thử.
- Không đổi API hoặc database chỉ để thuận tiện refactor.
- Không giả lập kết quả PASS; không chạy integration test trên database thật.
- Không xóa/sửa baseline hoặc sửa lỗi tồn tại từ trước trong cùng đợt nếu chưa được duyệt.

## 8. Thứ tự và quy trình phê duyệt

Thứ tự đề xuất:

1. Baseline.
2. Nền tảng lỗi/cấu hình/dependency seam.
3. Nhân sự và danh mục.
4. Chấm công, queue/cron và Face Service.
5. Nghỉ phép.
6. Lương và báo cáo.
7. Auth, tệp, audit và thông báo.
8. AI/RAG.
9. Frontend toàn hệ thống.
10. Startup, kiểm thử liên phân hệ và phát hành.

Mỗi đợt là một PR/phạm vi review độc lập. Quy trình: **chốt phạm vi → xác nhận baseline → refactor → chạy test và thu bằng chứng → so sánh → nghiệm thu → mới chuyển đợt tiếp theo**. Nếu thiếu môi trường hoặc bằng chứng, trạng thái là `BLOCKED`/`NOT RUN`, không được xem là đã hoàn tất.
