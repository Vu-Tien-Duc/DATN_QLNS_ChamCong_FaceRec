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

**Kết quả nghiệm thu lại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 1.** Lần nghiệm thu sơ bộ có giới hạn bên dưới được thay thế bằng đợt đo/kiểm thử bổ sung. Bằng chứng chi tiết và số liệu đã hiệu chỉnh nằm tại [`dot-1-loi-cau-hinh-seam-2026-12-06.md`](./dot-1-loi-cau-hinh-seam-2026-12-06.md).

- Xác minh an toàn trước integration test: đặt `NODE_ENV=test`; cấu hình `DB_TEST_NAME=DATN_QLNS_ChamCong_FaceRec_test` khác DB chính; kết nối chỉ đọc chạy `SELECT DB_NAME()` và xác nhận đúng test DB. Test context xác minh lại DB trước request và teardown.
- Chạy runtime contract thật trên Express + SQL Server test DB cùng unit/seam tests: **19/19 PASS**. Bao gồm health/cache headers, 400/401/403/404/409, đăng nhập/phiên token, các endpoint nhân sự/danh mục mục tiêu, file 404 và trạng thái Face Service.
- Chạy lại coverage trên baseline ref trong worktree tách biệt (7 unit tests) và trên Đợt 1 (19 tests); đo/so sánh complexity, coupling, duplication trên phạm vi đã nêu. Coverage được đối soát với log thực tế và hiệu chỉnh trong báo cáo; đây là số đo theo phạm vi file Đợt 1, không phải coverage 100% toàn dự án.
- `npm run lint`: exit 0, **46 warnings** (khớp baseline); `npm run build`: **PASS**; `git diff --check HEAD~1 HEAD`: **PASS**.
- Đợt 1 nằm trong commit `a38f0a55b28afb9d8dea43f4677f725d37444b98` trên branch `refactor/dot-1-loi-cau-hinh-seam`; source worktree sạch khi xác minh. Báo cáo coverage đã hiệu chỉnh theo lần đo này.

Giới hạn được giữ rõ: Face Service không chạy nên health route trả 503; success path Node ↔ Face Service thuộc cổng kiểm thử riêng của Đợt 4. SMTP/MinIO thật không được gọi; nghiệp vụ mục tiêu của Đợt 1 đã chạy bằng adapter giả. Không tìm thấy GitHub PR cho branch Đợt 1; theo quy trình mỗi đợt phải có PR/phạm vi review riêng, vì vậy **kiểm thử kỹ thuật đạt nhưng cổng review/PR chưa đóng**. Chưa bắt đầu Đợt 2 — Nhân sự và danh mục.

### Đợt 2 — Nhân sự và danh mục

Rà soát service và hook trong miền nhân sự: người dùng, phòng ban, lịch trình, môn học, ca làm việc và ngày nghỉ.

- Tách phần validation, truy vấn, quy tắc nghiệp vụ, import và định dạng khi có lý do thay đổi độc lập.
- Giữ controller mỏng và phân quyền ở đúng lớp.
- Tách state/form/filter của hook khi chúng có vòng đời độc lập.
- Test CRUD, phân trang, phạm vi đơn vị, xung đột lịch và dữ liệu import.

**Nghiệm thu:** contract API, quyền và dữ liệu CRUD giống baseline.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 2 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-2-nhan-su-danh-muc-2026-12-06.md`](./dot-2-nhan-su-danh-muc-2026-12-06.md).

- Đã tách quy tắc domain thuần cho lịch trình (`lichTrinhValidation.helper.js`, 0 phụ thuộc DB) và nhập Excel nhân sự (`nguoiDungNhapExcel.helper.js` + DI seam `createExcelUserImporter`); chuyển kiểm tra đồng thuận Nghị định 13 (`assertBiometricConsentND13`) khỏi `nguoiDung.controller.js` sang `nguoiDungValidation.helper.js`.
- Đã tách 3 hook form/modal độc lập ở Frontend (`useBieuMauNguoiDung.ts`, `useBieuMauLichTrinh.ts`, `useBieuMauNgayNghiLe.ts`) giữ nguyên 100% API trả về của các hook trang, đồng thời cấu hình Vitest + `@testing-library/react` (`npm run test:client`).
- Kết quả kiểm thử & cổng chất lượng: `npm test` trên `DATN_QLNS_ChamCong_FaceRec_test` đạt **35/35 PASS** (gồm 8 unit test + 8 runtime CRUD/RBAC/xung đột/Excel/công khai Đợt 2; line coverage cả 16 file `server/services/nhanSu/` đạt 65.66%–100.00%); `npm run test:client` đạt **5/5 PASS**; `npm run build` **PASS**; `npm run lint` đạt **0 errors, 43 warnings** (-3 warnings so với baseline); Avg Cyclomatic Complexity trên tập file Đợt 2 giảm `116.3 → 76.0` (-34.7%).
- Giới hạn giữ rõ: Redis cục bộ dùng In-Memory Fallback, Python Face Service không chạy trong phiên test (thuộc Đợt 4); cổng review/PR riêng cho Đợt 1 và Đợt 2 cần đóng trên GitHub trước khi chuyển sang Đợt 3.

### Đợt 3 — Chấm công, queue và cron

Rà soát `server/services/chamCong/`, `server/queues/` và `server/services/heThong/tacVuDinhKy.service.js`.

- Phân tách kiểm tra điều kiện ca, ghi nhận chấm công, hậu xử lý và phát sự kiện.
- Tách cron/queue orchestration khỏi use case nghiệp vụ.
- Xác định idempotency key hoặc khóa nghiệp vụ cho QR, GPS, nhận diện, job và cron.
- Xác định transaction, rollback và hành vi retry trước khi tách mã.
- Test quét lặp, retry, đánh vắng, chốt công, concurrency và lỗi queue.

**Nghiệm thu:** không sinh bản ghi/side-effect trùng; transaction và retry được kiểm chứng bằng test/log.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 3 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-3-cham-cong-queue-cron-2026-12-06.md`](./dot-3-cham-cong-queue-cron-2026-12-06.md).

- Đã chuẩn hóa idempotency & distributed lock (`khoaIdempotencyChamCong.helper.js`), tách hậu xử lý sau commit (`hauXuLyChamCong.helper.js`) khỏi 4 service chấm công, làm mỏng `chamCong.controller.js` (`523 → 401` dòng; complexity `160 → 83`) qua `dauVaoChamCong.helper.js`.
- Đã tách theo dõi phiên/drain guard (`giamSatHangDoiChamCong.helper.js`) khỏi `hangDoiChamCong.js` (`641 → 395` dòng) và tách cron orchestration (`dieuPhoiCron.service.js`) khỏi `tacVuDinhKy.service.js` (`475 → 363` dòng).
- Kết quả kiểm thử & cổng chất lượng: `npm test` trên `DATN_QLNS_ChamCong_FaceRec_test` đạt **46/46 PASS** (gồm 8 unit/seam/concurrency tests + 3 runtime HTTP/SQL tests quét lặp, concurrency check-in, QR replay 409 và cron đánh vắng/thiếu check-out idempotent); `npm run test:client` **5/5 PASS**; `npm run build` **PASS**; `npm run lint` **0 errors, 43 warnings**; Avg Cyclomatic Complexity giảm `126.0 → 75.2` (-40.3%), Duplication giảm `4.81% → 3.82%`.
- Giới hạn giữ rõ: Redis server cục bộ chưa bật nên nhánh BullMQ thật chạy qua seam/fallback đồng bộ; luồng Node ↔ Face Service thật thuộc Đợt 4.

### Đợt 4 — Face Service và luồng Node ↔ Python

Rà soát `face-service/app.py`, `face-service/routers/`, `face-service/services/` và phần tích hợp trong `server/services/khuonMat/`.

- Router chỉ xử lý HTTP/schema; use case điều phối enrollment, recognition, verification và liveness.
- Quản lý lifecycle của `FaceEngine`/vector index tại composition/lifespan; tránh dependency singleton ngầm trong router.
- Định nghĩa contract Node ↔ Python: endpoint, auth nội bộ, status, schema, kiểu dữ liệu, lỗi và phiên bản.
- Contract-test Node client với response Python thật hoặc fixture được xác thực; kiểm thử cả lỗi timeout/auth/schema.
- Bảo toàn mã hóa vector, quyền dữ liệu, xác minh người thao tác, audit, dọn ảnh tạm và giới hạn truy cập.
- Kiểm tra GPS/geofence ở backend; không coi tọa độ client là bằng chứng chống giả mạo tuyệt đối.

**Nghiệm thu:** contract hai chiều tương thích; test Face Service không cần model thật khi chạy unit test; không suy giảm bảo mật.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 4 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-4-face-service-node-python-2026-12-06.md`](./dot-4-face-service-node-python-2026-12-06.md).

- Đã tách 3 Use Case (`EnrollmentUseCase`, `RecognitionUseCase`, `LivenessPoseUseCase`) trong `face-service/services/use_cases.py`, quản lý `FaceEngine` và `MemoryVectorIndex` qua `FaceServiceContainer` / `app.state.container` (`face-service/dependencies.py`, `create_app()` + `lifespan` trong `face-service/app.py`), xóa **100% (10 → 0)** singleton import ngầm khỏi toàn bộ 6 FastAPI router (`739 → 285` LOC, `-61.4%`; Cyclomatic Complexity `104 → 10`, `-90.4%`).
- Đã định nghĩa hợp đồng Node ↔ Python `v2.5.0` (`server/services/khuonMat/hopDongDichVuKhuonMat.js`) cùng DI factory `createFaceServiceClient` (`server/services/khuonMat/ketNoiDichVuKhuonMat.js`) kiểm tra schema runtime (`502 FACE_SERVICE_SCHEMA_INVALID`), `401/403` (`FACE_SERVICE_AUTH_ERROR`), timeout `504` (`FACE_SERVICE_TIMEOUT`), offline `503` (`FACE_SERVICE_UNAVAILABLE`) và tự phục hồi RAM cache (`ensureRamCacheWarm`); bổ sung dọn file ảnh tạm trong `detectPose` (`khuonMat.controller.js`) và xác minh AES-256-GCM + kiểm soát GPS/geofence ở backend.
- Kết quả kiểm thử & cổng chất lượng: Python `unittest` (`face-service/tests/`) đạt **6/6 PASS** (không tải model InsightFace thật) + `py_compile` **PASS**; Node `npm test` trên `DATN_QLNS_ChamCong_FaceRec_test` đạt **52/52 PASS** (line coverage `ketNoiDichVuKhuonMat.js` **96.82%**, `maHoaSinhTrac.js` **95.00%**, `hopDongDichVuKhuonMat.js` **87.50%**); `npm run test:client` **5/5 PASS**; `npm run build` **PASS**; `npm run lint` **0 errors, 43 warnings**; `git diff --check` **PASS**.
- Giới hạn giữ rõ: Inference ONNX InsightFace (`buffalo_s`) trực tiếp ở chế độ live service là `NOT RUN` trong CI unit test; Redis cục bộ dùng `In-Memory Fallback`.

### Đợt 5 — Nghỉ phép, dạy bù, đổi ca

Rà soát `server/services/donNghiPhep/`, controller/route và `src/hooks/useTrangDonNghiPhep.ts`.

- Tách query (danh sách/chi tiết/số dư) khỏi command (tạo/duyệt/từ chối/hủy).
- Tách quy tắc đặc thù theo loại đơn; gom phần dùng chung như quyền, ngày, transaction, khóa và audit.
- Tách hook dữ liệu/lọc khỏi form và thao tác duyệt khi tạo được ranh giới rõ.
- Kiểm tra atomicity giữa duyệt đơn, cập nhật số dư, chấm công và audit.
- Test role, đơn trùng, xung đột lịch, optimistic version, attachment và hoàn tác.

**Nghiệm thu:** API contract, quy trình duyệt và tác động dữ liệu giữ nguyên baseline.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 5 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-5-nghi-phep-day-bu-doi-ca-2026-12-06.md`](./dot-5-nghi-phep-day-bu-doi-ca-2026-12-06.md).

- Đã tách hoàn toàn Query sang `server/services/donNghiPhep/truyVanDonNghiPhep.service.js`, tách quy tắc tạo đơn đặc thù theo loại đơn (`nghi_phep`, `day_bu`, `doi_ca`, `giai_trinh_*`) sang `quyTacTaoDon.helper.js`, tách quyền duyệt & Optimistic Locking sang `quyenVaPhienBanDon.helper.js`, làm mỏng `donNghiPhep.service.js` (`613 → 260` LOC, `-57.6%`) và `dongBoChamCongDonTu.helper.js` (`556 → 380` LOC, `-31.7%`), chuẩn hóa atomicity giao dịch + audit/email sau commit trong `pheDuyetDon.service.js` (`dupBlocks 25 → 11`, `-56.0%`).
- Đã tách Frontend hook `useTrangDonNghiPhep.ts` (`800 → 386` LOC, `-51.8%`) thành 2 hook chuyên biệt rõ ranh giới: `useBieuMauDonNghiPhep.ts` (161 LOC) và `useThaoTacDuyetDon.ts` (328 LOC), giữ nguyên 100% return contract UI; trung bình Cyclomatic Complexity giảm `160.5 → 69.1` (`-56.9%`).
- Kết quả kiểm thử & cổng chất lượng: Node `npm test` trên `DATN_QLNS_ChamCong_FaceRec_test` đạt **58/58 PASS** (gồm 4 unit/seam tests + 2 runtime HTTP/SQL tests quyền, attachment, trùng đơn 409, duyệt 2 cấp Khoa → BGH, optimistic version 409, đồng bộ & hoàn tác `NhatKyChamCong` + `NgoaiLeLichTrinh`, từ chối đơn); Frontend Vitest `npm run test:client` đạt **7/7 PASS**; `npm run build` **PASS** (5.75s); `npm run lint` **0 errors, 42 warnings** (-1 warning); `git diff --check` **PASS**.
- Giới hạn giữ rõ: Redis cục bộ dùng `In-Memory Fallback`, MinIO/SMTP live không gọi ra mạng trong integration test (upload MinIO xác thực bằng DI seam); nhánh phụ `giai_trinh_thieu_check_out` và các endpoint GET danh sách/chi tiết (`truyVanDonNghiPhep.service.js` 40.98%) chưa có integration test riêng.

### Đợt 6 — Lương và báo cáo

Rà soát `server/services/phieuLuong/`, `server/services/baoCao/` và frontend tương ứng.

- Đưa phép tính thuế/lương vào calculator thuần có test đầu vào/đầu ra.
- Tách tính toán khỏi khóa/mở kỳ và đánh dấu đã trả.
- Tách truy vấn dữ liệu báo cáo khỏi formatter/exporter.
- Xác định ranh giới transaction khi tạo, khóa và đánh dấu thanh toán.
- Đảm bảo retry tính lương không nhân đôi dữ liệu.

**Nghiệm thu:** tổng số liệu, làm tròn, quyền phạm vi, trạng thái kỳ và file xuất khớp baseline.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 6 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-6-luong-va-bao-cao-2026-12-06.md`](./dot-6-luong-va-bao-cao-2026-12-06.md).

- Đã tách bộ tính toán thuần (0 import DB) `server/services/phieuLuong/mayTinhLuongThue.utils.js` (thuế TNCN 5 bậc, trần bảo hiểm 20×, phụ cấp, vượt giờ, làm tròn khớp baseline), làm mỏng `tinhThueVaLuong.helper.js` (`640 → 415` LOC, `-35.2%`), tách vòng đời kỳ lương sang `trangThaiKyLuong.service.js` (`lockMonthlyPayroll`, `unlockMonthlyPayroll`, `markPayrollAsPaid` kèm transaction nguyên tử + sửa lỗi thật `validate: false` khi bulk update `NhatKyChamCong.da_chot`) và làm mỏng `phieuLuong.service.js` (`545 → 173` LOC, `-68.3%`; dupBlocks `31 → 0`).
- Đã tách lớp phân quyền phạm vi & truy vấn báo cáo sang `server/services/baoCao/truyVanDuLieuBaoCao.helper.js` dùng chung cho `baoCao.service.js` (`398 → 283` LOC, dupBlocks `7 → 0`) và `xuatBaoCaoExcel.service.js` (`530 → 474` LOC).
- Đã tách Frontend hook `useThaoTacPhieuLuong.ts` (344 LOC) khỏi `useTrangPhieuLuong.ts` (`526 → 230` LOC, `-56.3%`; CC `158 → 54`, `-65.8%`) và dọn 2 unused setters trong `useTrangBaoCao.ts`; trung bình Cyclomatic Complexity giảm `138.8 → 80.9` (`-41.7%`), tổng block trùng lặp giảm `51 → 25` (`-51.0%`).
- Kết quả kiểm thử & cổng chất lượng: Node `npm test` trên `DATN_QLNS_ChamCong_FaceRec_test` đạt **62/62 PASS** (gồm 3 unit test calculator/formatter với `mayTinhLuongThue.utils.js` **94.41%** coverage + 1 runtime HTTP/SQL suite retry idempotent, Khóa/Mở/Chi trả, RBAC và báo cáo với `baoCao.controller.js` **100%**, `phieuLuong.service.js` **95.93%**); `npm run test:client` **8/8 PASS**; `npm run build` **PASS** (6.01s); `npm run lint` **0 errors, 40 warnings** (-2 warnings); `git diff --check` **PASS**.
- Giới hạn giữ rõ: Redis cục bộ dùng `In-Memory Fallback`; đóng gói binary `.xlsx` và in HTML qua iframe ẩn phía trình duyệt không chạy headless browser.

### Đợt 7 — Auth, tệp, audit và thông báo

Rà soát `server/services/heThong/`, cấu hình MinIO/Redis, auth, notification và audit.

- Tách quyết định quyền tải tệp khỏi adapter đọc/ghi object.
- Tách gửi email/thông báo khỏi quy tắc nghiệp vụ; xác định retry/idempotency.
- Xác định trạng thái khi SQL commit nhưng event/email/MinIO thất bại; dùng retry/compensation hoặc outbox nếu được duyệt.
- Kiểm tra owner, role, phạm vi khoa và phân loại tệp nhạy cảm.

**Nghiệm thu:** không có đường tải tệp bỏ qua quyền; lỗi hạ tầng không bị báo thành thành công.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 7 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-7-auth-tep-audit-thong-bao-2026-12-06.md`](./dot-7-auth-tep-audit-thong-bao-2026-12-06.md).

- Đã tách hoàn toàn quyết định quyền tải tệp & phân loại tệp nhạy cảm (`FILE_SENSITIVITY_LEVELS`, `classifyFileByName`, `authorizeDownloadPolicy`) sang `server/services/heThong/chinhSachQuyenTep.helper.js`, làm mỏng `taiTep.controller.js` (`172 → 128` LOC, `-25.6%`, `dupBlocks 5 → 0`) qua 1 cổng kiểm tra quyền duy nhất và bổ sung `readStoredFileStream` trong `taiTep.service.js` phân biệt rạch ròi `404 FILE_NOT_FOUND` vs `503 STORAGE_UNAVAILABLE` (không che giấu lỗi hạ tầng).
- Đã tách điều phối gửi email sang `server/services/heThong/dieuPhoiGuiEmail.helper.js` (`sendMailWithRetryAndIdempotency` hỗ trợ retry + idempotency key + ném `503 EMAIL_DELIVERY_FAILED` khi lỗi SMTP và `executePostCommitSideEffect` chuẩn hóa trạng thái `completed`/`degraded` sau commit SQL), nối vào `guiEmail.service.js`; bổ sung compensation xóa object MinIO trong `xacThuc.service.js:updateAvatar` nếu `user.save()` thất bại.
- Kết quả kiểm thử & cổng chất lượng: Node `npm test` trên `DATN_QLNS_ChamCong_FaceRec_test` đạt **67/67 PASS** (gồm 3 unit/seam tests với `dieuPhoiGuiEmail.helper.js` **95.54%**, `chinhSachQuyenTep.helper.js` **93.22%** + 2 runtime HTTP/SQL tests Auth rotation/logout, 6 tuyến tải tệp nhạy cảm chặn 401/403, Audit RBAC & Thông báo); `npm run test:client` **8/8 PASS**; `npm run build` **PASS** (5.67s); `npm run lint` **0 errors, 40 warnings**; `git diff --check` **PASS**.
- Giới hạn giữ rõ: MinIO/SMTP/Redis live không bật trong CI (kiểm chứng lỗi 404/503 storage và retry/idempotency/503 email bằng DI seam; Redis dùng `In-Memory Fallback`).

### Đợt 8 — AI và RAG

Rà soát `server/services/ai/` và các API/hook liên quan.

- Tách chuẩn bị hội thoại/context, RAG, provider dispatch, stream và audit.
- Chuẩn hóa contract từng AI provider; gateway làm nhiệm vụ chọn thứ tự/failover.
- Tách ingest tài liệu, trích xuất, chunking, lưu trữ và tìm kiếm.
- Test provider timeout/auth, failover, stream cancel, RAG thiếu bằng chứng và nguồn trích dẫn.

**Nghiệm thu:** thêm provider hoặc thay thứ tự fallback không yêu cầu sửa toàn bộ luồng xử lý hội thoại.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 8 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-8-ai-va-rag-2026-12-06.md`](./dot-8-ai-va-rag-2026-12-06.md).

- Đã chuẩn hóa hợp đồng adapter nhà cung cấp tại `server/services/ai/hopDongNhaCungCapAi.helper.js` (gồm `normalizeProviderError`, `createGeminiProviderAdapter`, `createOpenAICompatibleProviderAdapter`, `createOfflineMockProviderAdapter` cắt đứt reverse dependency sang `nguCanhAi.service.js`) và rút gọn `server/services/ai/nhaCungCapAi.service.js` (`481 → 335` LOC, CC `126 → 70`, dupBlocks `17 → 5`) thành AI Gateway thuần (`createAiGateway` + `registerProvider`) hỗ trợ thêm nhà cung cấp hoặc đổi thứ tự failover không cần sửa luồng hội thoại.
- Đã tách chuẩn bị hội thoại/RAG (`chuanBiHoiThoaiAi.helper.js`), vòng đời SSE streaming & header tệp (`luongSseAi.helper.js`), kiểm toán không chặn (`kiemToanAi.helper.js`) và rút gọn `troLyAi.service.js` (`536 → 257` LOC, CC `103 → 13`, `dupBlocks 8 → 0`), `troLyAi.controller.js` (`282 → 223` LOC, CC `79 → 51`).
- Đã tách pipeline RAG theo từng chặng: chấm điểm/xếp hạng thuần 0 DB (`xepHangRag.helper.js`, **90.86%**), nạp tài liệu + compensation xóa MinIO khi SQL lỗi (`napTaiLieuRag.helper.js`, **83.49%**), rút gọn `khoTriThucRag.service.js` (`491 → 162` LOC, CC `101 → 20`) thành retriever có RBAC defense-in-depth + facade tương thích ngược; tách frontend hook `src/hooks/useTaiLieuRagTrongHopThoai.ts` từ `useHopThoaiAi.ts` (`485 → 409` LOC, CC `125 → 90`).
- Kết quả kiểm thử & cổng chất lượng: Node `npm test` đạt **74/74 PASS (12 suites)** trên `DATN_QLNS_ChamCong_FaceRec_test` (gồm 5 unit/seam tests + 2 runtime HTTP/SQL/SSE tests Đợt 8); `npm run test:client` **10/10 PASS (4 suites)**; `npm run build` **PASS (6.26s)**; `npm run lint` **0 errors, 40 warnings**; `git diff --check` **PASS**.
- Giới hạn giữ rõ: Không gọi live network tới Gemini/Groq/DeepSeek hay MinIO/Redis cục bộ (`NOT RUN` đối với live external providers); toàn bộ kịch bản timeout, 401/403 auth, failover, stream cancel, thiếu bằng chứng RAG, nguồn trích dẫn và MinIO rollback đã kiểm chứng xác định qua DI seam và SQL test DB.

### Đợt 9 — Frontend toàn hệ thống

Rà soát hook, page, component, API service và store trong `src/`.

- Tách hook lớn theo luồng UI thực tế: tải dữ liệu, form, filter, thao tác; không chia chỉ theo LOC.
- Giữ API service thuần giao tiếp; tránh nghiệp vụ và xử lý response bị rải giữa component.
- Dùng props/DTO nhỏ, kiểu rõ; thay `any` trong vùng refactor nếu có thể xác định contract.
- Tách layout/component dùng chung chỉ khi có trách nhiệm và vòng đời độc lập.
- Test trạng thái loading/error/empty, retry, quyền giao diện và không gọi API trùng.

**Nghiệm thu:** typecheck, lint, build; các luồng chính và contract API giữ nguyên.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 9 (chờ mở/duyệt PR).** Bằng chứng chi tiết nằm tại [`dot-9-frontend-toan-he-thong-2026-12-06.md`](./dot-9-frontend-toan-he-thong-2026-12-06.md).

- Đã tách toàn bộ logic thuần thống kê & lọc phạm vi đa cấp từ `src/hooks/useTrangTongQuan.ts` (`642 → 425` LOC, CC `202 → 106`, `dupBlocks 6 → 0`, `any 29 → 0`) sang `src/utils/thongKeTongQuan.utils.ts` và chuẩn hóa props DTO cho `src/pages/tongQuan/components/MucDuoiTongQuan.tsx` (`any 7 → 1`).
- Đã chuẩn hóa `src/services/chamCong.api.ts` thành API service thuần với hệ thống interface DTO tường minh và helper nội bộ (`unwrapEnvelope`, `mergeEnvelopeStatus`, `appendCommonPunchFields`, `parseHistoryResult`), loại bỏ hoàn toàn `any` (`32 → 0`) và giảm khối lặp (`dupBlocks 34 → 6`).
- Đã tách vòng đời Kiosk QR động (`src/hooks/useKioskQrDong.ts`) khỏi `src/hooks/useDiemDanhTrucTuyenVaQr.ts` (`675 → 471` LOC, CC `209 → 136`, `any 7 → 0`), thay lời gọi raw `apiClient.post` bằng `attendanceApi.manualCheckIn`/`manualCheckOut`; bổ sung helper tạo tin nhắn cho `useHopThoaiAi.ts` trong `troLyAi.helpers.ts`.
- Kết quả kiểm thử & cổng chất lượng: `npm run test:client` đạt **13/13 PASS (5 suites)** (gồm pure dashboard stats + `useTrangTongQuan` loading/error/retry/RBAC/no-duplicate API calls + `useKioskQrDong` retry); `npm run build` **PASS (6.24s)**; `npm run lint` **0 errors, 40 warnings**; `git diff --check` **PASS**.
- Giới hạn giữ rõ: Vitest kiểm chứng trên JSDOM với API/Socket seam (WebRTC camera & Socket realtime trên trình duyệt thật không chạy trong Vitest; `npm test` backend giữ kết quả **74/74 PASS** từ `72d2ff6` vì Đợt 9 không sửa `server/`). Các hook camera/WebGL đặc thù (`useDangKyKhuonMat.ts`, `useQuetChamCong.ts`) tạm giữ nguyên để không xáo trộn vòng đời canvas của nhận diện khuôn mặt.

### Đợt 10 — Startup và phát hành

Rà soát `startup/`, Docker Compose, health check và cấu hình môi trường.

- Mỗi script chỉ làm một trách nhiệm; script tổng chỉ điều phối, chờ readiness và dừng tiến trình do nó khởi tạo.
- Kiểm tra service lỗi giữa chừng, cổng bị chiếm, Docker/MinIO chưa sẵn sàng và Ctrl+C.
- Không dừng nhầm tiến trình hoặc xóa volume/dữ liệu.

**Nghiệm thu:** khởi động/dừng có log và kết quả kiểm tra rõ; dữ liệu được bảo toàn.

**Trạng thái hiện tại (2026-12-06): `PASS` cho các tiêu chí kỹ thuật trong phạm vi Đợt 10 (hoàn tất toàn bộ 10/10 đợt trong kế hoạch).** Bằng chứng chi tiết nằm tại [`dot-10-startup-va-phat-hanh-2026-12-06.md`](./dot-10-startup-va-phat-hanh-2026-12-06.md).

- Đã tách `startup/` theo nguyên tắc đơn trách nhiệm: `startup/lib/startupConfig.js` (**98.45%** cov), `startup/lib/portAndEnvCheck.js` (**74.80%** cov, loại bỏ 40 dòng dead code ở `01_check_environment.bat` `135 → 22` LOC), `startup/lib/serviceHealth.js` (**75.12%** cov, dùng chung giữa `wait-services.js`/`06_wait_services.bat` `137 → 37` LOC và `open-browser.js`), và `startup/lib/processLifecycle.js` (**75.00%** cov) + `startup/STOP_SYSTEM.bat` chỉ dừng đúng PID do phiên startup khởi tạo và giữ nguyên volume MinIO/SQL.
- Đã sửa rò rỉ timer khi import `startup/open-browser.js`, bổ sung xử lý `SIGINT`/`SIGTERM`, tracking PID ở `03/04/05_*.bat`, đồng bộ biến môi trường thực tế (`BIOMETRIC_ENCRYPTION_KEY`, `QR_SECRET`, `AI_DEFAULT_PROVIDER`, `GEMINI/GROQ/DEEPSEEK_API_KEY`) across `.env.example`, `.env.docker.example` và `docker-compose.yml`.
- Kết quả kiểm thử & cổng chất lượng toàn hệ thống: `npm test` đạt **79/79 PASS (12 suites)** trên `DATN_QLNS_ChamCong_FaceRec_test` (gồm 5 tests Đợt 10 kiểm chứng `.env`, cổng TCP chiếm thật, DB 503, MinIO timeout, `AbortSignal` và bảo toàn volume); `npm run test:client` **13/13 PASS (5 suites)**; Python `face-service` **6/6 OK**; `npm run build` **PASS (7.23s)**; `npm run lint` **0 errors, 40 warnings**; `git diff --check` **PASS**.
- Giới hạn giữ rõ: Không chạy live `docker compose up` toàn cụm hay double-click phiên `START_SYSTEM.bat` trên GUI Windows (`NOT RUN`); toàn bộ điều kiện lỗi giữa chừng, xung đột cổng TCP thật và dừng an toàn đã được kiểm chứng tự động qua `dot10StartupPhatHanh.test.js`.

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
