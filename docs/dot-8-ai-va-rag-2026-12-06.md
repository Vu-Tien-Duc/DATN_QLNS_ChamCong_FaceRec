# Báo Cáo Nghiệm Thu Đợt 8 — AI và RAG

- **Ngày thực hiện:** 2026-12-06
- **Baseline dự án:** Tag `baseline/solid-2026-12-05` (`b654e0a`), tiền đề trực tiếp: Đợt 7 `refactor/dot-7-auth-tep-audit-thong-bao` (`3c92e2b`)
- **Nhánh làm việc:** `refactor/dot-8-ai-va-rag`
- **Phạm vi:** `server/controllers/troLyAi.controller.js`, `server/services/ai/troLyAi.service.js`, `server/services/ai/nhaCungCapAi.service.js`, `server/services/ai/hopDongNhaCungCapAi.helper.js`, `server/services/ai/chuanBiHoiThoaiAi.helper.js`, `server/services/ai/luongSseAi.helper.js`, `server/services/ai/kiemToanAi.helper.js`, `server/services/ai/khoTriThucRag.service.js`, `server/services/ai/xepHangRag.helper.js`, `server/services/ai/napTaiLieuRag.helper.js`, `src/hooks/useHopThoaiAi.ts`, `src/hooks/useTaiLieuRagTrongHopThoai.ts`

---

## 1. Tóm Tắt Kiến Trúc & Thay Đổi Thực Hiện

### 1.1 Chuẩn Hóa Hợp Đồng AI Provider & Rút Gọn AI Gateway Thuần (OCP + DIP)
1. **Tạo `server/services/ai/hopDongNhaCungCapAi.helper.js`:**
   - Chuẩn hóa hợp đồng adapter thống nhất cho mọi nhà cung cấp (`id`, `name`, `description`, `supportsMultimodal`, `isOfflineFallback`, `isConfigured(env)`, `getDefaultModel(env)`, `invoke(request, ctx)`).
   - Đóng gói riêng chi tiết từng nhà cung cấp: `createGeminiProviderAdapter` (quản lý model-chain fallback & cache model khả dụng/ngưng hỗ trợ), `createOpenAICompatibleProviderAdapter` (dùng chung cho Groq, DeepSeek và mọi nhà cung cấp tương thích OpenAI mở rộng về sau), `createOfflineMockProviderAdapter` (gọi trực tiếp `getSmartMockReply` từ `cheDoVaPhanHoiAi.helper.js`, **cắt đứt hoàn toàn reverse dependency** cũ sang `nguCanhAi.service.js`).
   - Bổ sung `normalizeProviderError(err, providerId)` chuẩn hóa `status`, `providerErrorCode` (`ABORTED`, `TIMEOUT`, `AUTH_ERROR`, `RATE_LIMIT`, `UPSTREAM_ERROR`, `PROVIDER_ERROR`) giúp Gateway ra quyết định failover nhất quán.
2. **Rút gọn `server/services/ai/nhaCungCapAi.service.js` (`481 → 335` LOC, CC `126 → 70`, dupBlocks `17 → 5`):**
   - Chuyển thành AI Gateway thuần (`createAiGateway({ adapters, env, logger })`) chỉ làm nhiệm vụ xếp thứ tự ưu tiên (`resolveAutoProviderOrder`, `resolveExecutionOrder`) và failover tuần tự trên registry adapter chuẩn.
   - Bổ sung `registerProvider`, `getRegisteredProviderDescriptors`, `getSupportedProviderIds`: **thêm nhà cung cấp mới hoặc thay đổi thứ tự fallback hoàn toàn không cần sửa luồng xử lý hội thoại** (`troLyAi.service.js`).
   - Giữ nguyên 100% các export cũ (`generateAIResponse`, `generateAIResponseStream`, `callGemini`, `callGroq`, `callDeepSeek`, `callOfflineMock`, v.v.).

### 1.2 Tách Chuẩn Bị Hội Thoại/RAG, Vòng Đời SSE Streaming & Kiểm Toán
1. **Tạo `server/services/ai/chuanBiHoiThoaiAi.helper.js`:** tách riêng đồng bộ cấu hình runtime (`syncAiRuntimeConfig`), chuẩn hóa/validate yêu cầu (`validateChatRequestInput`, `sanitizeChatHistory`, `prepareChatAttachment`), quyết định và truy xuất RAG kèm cờ thiếu bằng chứng (`resolveRagMode`, `retrieveRagEvidence`), gộp trùng nguồn trích dẫn và định dạng phản hồi (`deduplicateRagSources`, `formatAiChatResponse`).
2. **Tạo `server/services/ai/luongSseAi.helper.js`:** đóng gói vòng đời SSE streaming (`createSseStreamSession`: headers, keepalive interval, `AbortController`, ngắt kết nối client trên `res.on('close')`, dọn dẹp timer) và xây dựng header xem/tải tệp RAG an toàn (`buildRagFileResponseHeaders`).
3. **Tạo `server/services/ai/kiemToanAi.helper.js`:** tách riêng ghi nhật ký kiểm toán không chặn (`UPLOAD_RAG_DOCUMENT`, `DELETE_RAG_DOCUMENT`) qua factory `createAiAuditLogger`.
4. **Làm mỏng `server/services/ai/troLyAi.service.js` (`536 → 257` LOC, `-52.1%`, CC `103 → 13`, `-87.4%`, `dupBlocks 8 → 0`) & `server/controllers/troLyAi.controller.js` (`282 → 223` LOC, `-20.9%`, CC `79 → 51`, `-35.4%`):**
   - Cung cấp DI seam `createTroLyAiService(deps)` đọc danh sách nhà cung cấp trực tiếp từ Gateway (`gateway.getRegisteredProviderDescriptors` / `gateway.getSupportedProviderIds`).

### 1.3 Tách Pipeline RAG: Trích Xuất → Phân Đoạn → Lưu Trữ → Xếp Hạng & Truy Xuất
1. **Tạo `server/services/ai/xepHangRag.helper.js` (100% pure, 0 phụ thuộc CSDL/IO):** tách riêng `cosineSimilarity`, `computeKeywordScore`, `isReliableRagMatch`, `scoreAndRankChunks`, `isSummaryIntent`, `formatRagChunkHit`.
2. **Tạo `server/services/ai/napTaiLieuRag.helper.js`:** tách pipeline nạp tài liệu theo chặng độc lập (`assertCanIngestDocument` → SHA-256 dedup → `extractTextFromBuffer` + OCR fallback → `chunkDocumentText` → `embedBatch` → lưu MinIO + SQL transaction kèm **compensation xóa object MinIO** khi SQL thất bại) qua factory `createDocumentIngestor(deps)`.
3. **Làm mỏng `server/services/ai/khoTriThucRag.service.js` (`491 → 162` LOC, `-67.0%`, CC `101 → 20`, `-80.2%`, imports `11 → 7`):** chỉ giữ `createRagRetriever(deps)` với RBAC defense-in-depth và facade tương thích ngược cho `dieuPhoiCron.service.js` và `troLyAi.service.js`.

### 1.4 Tách Frontend Hook Kho Tài Liệu RAG
- Tạo `src/hooks/useTaiLieuRagTrongHopThoai.ts` chuyên trách tải danh sách, nạp tài liệu có kiểm tra quyền/giới hạn 10MB, xóa và xem/tải tệp gốc RAG.
- Rút gọn `src/hooks/useHopThoaiAi.ts` (`485 → 409` LOC, CC `125 → 90`, `-28.0%`) giữ nguyên 100% return contract.

---

## 2. So Sánh Chỉ Số Trước / Sau (HEAD `3c92e2b` vs Đợt 8)

### 2.1 Kích Thước, Độ Phức Tạp, Coupling & Trùng Lặp

| File | LOC (Trước → Sau) | Cyclomatic Complexity | Imports | Duplicate 5-line Blocks |
|---|---:|---:|---:|---:|
| `server/controllers/troLyAi.controller.js` | 282 → 223 (-20.9%) | 79 → 51 (-35.4%) | 1 → 2 | 0 → 0 |
| `server/services/ai/troLyAi.service.js` | 536 → 257 (-52.1%) | 103 → 13 (-87.4%) | 8 → 6 | 8 → 0 (-100%) |
| `server/services/ai/nhaCungCapAi.service.js` | 481 → 335 (-30.4%) | 126 → 70 (-44.4%) | 3 → 3 | 17 → 5 (-70.6%) |
| `server/services/ai/hopDongNhaCungCapAi.helper.js` *(mới)* | 0 → 448 | 0 → 112 | 2 | 5 |
| `server/services/ai/chuanBiHoiThoaiAi.helper.js` *(mới)* | 0 → 334 | 0 → 84 | 5 | 0 |
| `server/services/ai/luongSseAi.helper.js` *(mới)* | 0 → 110 | 0 → 27 | 0 | 0 |
| `server/services/ai/kiemToanAi.helper.js` *(mới)* | 0 → 48 | 0 → 9 | 1 | 0 |
| `server/services/ai/khoTriThucRag.service.js` | 491 → 162 (-67.0%) | 101 → 20 (-80.2%) | 11 → 7 | 5 → 2 |
| `server/services/ai/xepHangRag.helper.js` *(mới)* | 0 → 176 | 0 → 45 | 1 | 0 |
| `server/services/ai/napTaiLieuRag.helper.js` *(mới)* | 0 → 213 | 0 → 34 | 9 | 0 |
| `src/hooks/useHopThoaiAi.ts` | 485 → 409 (-15.7%) | 125 → 90 (-28.0%) | 4 → 5 | 2 → 6 |
| `src/hooks/useTaiLieuRagTrongHopThoai.ts` *(mới)* | 0 → 132 | 0 → 56 | 3 | 0 |
| **Trung bình Complexity / module (5 file gốc → 12 file sau tách)** | — | **106.8 → 50.9 (-52.3%)** | — | **32 → 18 (-43.8%)** |

> [!NOTE]
> Tổng Cyclomatic Complexity cộng dồn tăng nhẹ `534 → 611` do bổ sung chuẩn hóa lỗi provider, DI seam và tham số mặc định cho từng factory; lợi ích chính là độ phức tạp **trên mỗi module** giảm mạnh và mỗi module chỉ còn một trách nhiệm. `useHopThoaiAi.ts` tăng dupBlocks `2 → 6` do các khối khởi tạo tin nhắn/timestamp lặp lại; để dành cho Đợt 9 (Frontend toàn hệ thống).

### 2.2 Độ Phủ Kiểm Thử (`dot8AiVaRagUnit.test.js`)

| Module | Line % | Branch % | Funcs % |
|---|---:|---:|---:|
| `server/services/ai/kiemToanAi.helper.js` | **100.00%** | 50.00% | 60.00% |
| `server/services/ai/luongSseAi.helper.js` | **91.74%** | 68.00% | 81.82% |
| `server/services/ai/xepHangRag.helper.js` | **90.86%** | 64.71% | 90.91% |
| `server/services/ai/troLyAi.service.js` | **89.06%** | 64.29% | 72.73% |
| `server/services/ai/khoTriThucRag.service.js` | **87.58%** | 50.00% | 77.78% |
| `server/services/ai/nhaCungCapAi.service.js` | **85.33%** | 68.83% | 76.92% |
| `server/services/ai/napTaiLieuRag.helper.js` | **83.49%** | 63.83% | 77.78% |
| `server/services/ai/chuanBiHoiThoaiAi.helper.js` | **73.27%** | 43.08% | 84.62% |

---

## 3. Bằng Chứng Kiểm Thử & Cổng Chất Lượng

| Cổng kiểm soát | Lệnh thực thi | Kết quả | Ghi chú |
|---|---|---|---|
| **Unit & Seam Đợt 8 (AI Gateway, OCP, Abort, RAG, Audit)** | `node --test --experimental-test-coverage server/tests/dot8AiVaRagUnit.test.js` | **PASS (5/5)** | Kiểm chứng 401/Timeout failover, thêm provider mới không sửa hội thoại, stream abort/SSE disconnect, missing evidence, citation dedup, RBAC retriever, MinIO rollback |
| **Runtime HTTP + SQL Server Đợt 8** | `node --test server/tests/dot8AiVaRagRuntime.test.js` | **PASS (2/2)** | Kiểm chứng trên `DATN_QLNS_ChamCong_FaceRec_test`: 401/400/403, `offline_mock`, ẩn/hiện `fallbackErrors`, SSE streaming + trích dẫn thật từ SQL |
| **Toàn bộ Backend Test Suite** | `npm test` | **PASS (74/74, 12 suites)** | Chạy tuần tự (`--test-concurrency=1`) trên `DATN_QLNS_ChamCong_FaceRec_test` |
| **Frontend Vitest Hooks** | `npm run test:client` | **PASS (10/10, 4 suites)** | Bao gồm 2 test mới cho `useTaiLieuRagTrongHopThoai.ts` |
| **Typecheck & Vite Build** | `npm run build` | **PASS (6.26s)** | `tsc --noEmit` (client + node) & `vite build` 0 lỗi |
| **Static Lint** | `npm run lint` | **PASS (0 errors, 40 warnings)** | Không phát sinh thêm warning nào so với baseline |
| **Diff Hygiene** | `git diff --check` | **PASS (exit 0)** | Không có lỗi whitespace/conflict |

---

## 4. Giới Hạn & Hạng Mục Không Chạy Trực Tiếp (`NOT RUN`)

- **Live External LLM APIs (Gemini / Groq / DeepSeek) & Live MinIO / Redis:** Không gọi API mạng thật tới nhà cung cấp LLM bên ngoài và không bật dịch vụ MinIO/Redis cục bộ trong phiên kiểm thử này (**`NOT RUN`** đối với live network calls). Các kịch bản lỗi timeout, 401/403 auth error, 429 rate limit, failover đa nhà cung cấp, hủy luồng stream (`AbortSignal`), và bồi hoàn xóa object MinIO khi SQL rollback đã được kiểm chứng xác định qua DI seam và fake transport trong `dot8AiVaRagUnit.test.js`; toàn bộ tuyến HTTP + SSE + truy xuất bảng `tai_lieu_rag`/`phan_doan_tai_lieu` chạy thật trên SQL Server test DB trong `dot8AiVaRagRuntime.test.js`.
- **An toàn hợp đồng & dữ liệu:** Không thay đổi schema CSDL, không thay đổi đường dẫn/contract API hay phân quyền hiện có.

---

## 5. Hướng Dẫn Rollback Độc Lập

```bash
# Quay lại trạng thái ngay trước Đợt 8 (cuối Đợt 7)
git revert <commit-sha-dot-8>
# Hoặc kiểm tra lại trên nhánh trước đó
git checkout refactor/dot-7-auth-tep-audit-thong-bao
```
