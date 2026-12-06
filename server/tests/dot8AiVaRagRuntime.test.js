// Kiểm thử tích hợp HTTP + SQL Server thật cho Đợt 8 — Trợ lý AI (chat đồng bộ, SSE streaming, RBAC và Kho tài liệu RAG)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const { TaiLieuRag, PhanDoanTaiLieu } = require('../models');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  if (ctx) {
    await ctx.teardown();
  }
});

describe('Đợt 8 — Runtime Trợ lý AI & Kho tri thức RAG (HTTP + SQL Server)', () => {
  it('1. Xác thực 401, danh sách chế độ/nhà cung cấp, validation 400 và chat offline_mock ẩn/hiện fallbackErrors theo vai trò', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa AI ${tag}` });
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });

    // Chưa đăng nhập -> 401
    const unauthRes = await ctx.requestJson('GET', '/api/tro-ly-ai/che-do');
    assert.equal(unauthRes.status, 401);

    // Chế độ và nhà cung cấp
    const modesRes = await ctx.requestJson('GET', '/api/tro-ly-ai/che-do', { token: gvToken });
    assert.equal(modesRes.status, 200);
    assert.equal(modesRes.body.success, true);
    assert.ok(Array.isArray(modesRes.body.data.modes));
    assert.ok(modesRes.body.data.modes.length >= 4);

    const providersRes = await ctx.requestJson('GET', '/api/tro-ly-ai/nha-cung-cap', { token: gvToken });
    assert.equal(providersRes.status, 200);
    assert.equal(providersRes.body.success, true);
    const providerIds = providersRes.body.data.providers.map((p) => p.id);
    assert.ok(providerIds.includes('gemini'));
    assert.ok(providerIds.includes('groq'));
    assert.ok(providerIds.includes('deepseek'));
    assert.ok(providerIds.includes('offline_mock'));

    // Validation 400: tin nhắn rỗng và nha_cung_cap không hợp lệ
    const emptyMsgRes = await ctx.requestJson('POST', '/api/tro-ly-ai/tro-chuyen', {
      token: gvToken,
      body: { tin_nhan: '   ' },
    });
    assert.equal(emptyMsgRes.status, 400);

    const badProviderRes = await ctx.requestJson('POST', '/api/tro-ly-ai/tro-chuyen', {
      token: gvToken,
      body: { tin_nhan: 'Xin chào', nha_cung_cap: 'khong_ton_tai' },
    });
    assert.equal(badProviderRes.status, 400);

    // Giảng viên chat với offline_mock -> 200 và KHÔNG lộ fallbackErrors
    const gvChatRes = await ctx.requestJson('POST', '/api/tro-ly-ai/tro-chuyen', {
      token: gvToken,
      body: {
        tin_nhan: 'Hôm nay tôi có lịch dạy những ca nào?',
        nha_cung_cap: 'offline_mock',
      },
    });
    assert.equal(gvChatRes.status, 200);
    assert.equal(gvChatRes.body.success, true);
    assert.equal(gvChatRes.body.data.provider, 'offline_mock');
    assert.equal(gvChatRes.body.data.response_mode, 'offline_mock');
    assert.equal('fallbackErrors' in gvChatRes.body.data, false);

    // Admin chat với offline_mock -> 200 và có trường fallbackErrors
    const adminChatRes = await ctx.requestJson('POST', '/api/tro-ly-ai/tro-chuyen', {
      token: adminToken,
      body: {
        tin_nhan: 'Quy định mới về phụ cấp công tác nước ngoài tại Nam Cực của trường là gì?',
        nha_cung_cap: 'offline_mock',
      },
    });
    assert.equal(adminChatRes.status, 200);
    assert.equal(adminChatRes.body.data.provider, 'offline_mock');
    assert.deepEqual(adminChatRes.body.data.fallbackErrors, []);
    assert.deepEqual(adminChatRes.body.data.sources, []);
  });

  it('2. SSE streaming (/api/tro-ly-ai/tro-chuyen-stream), RBAC kho tài liệu RAG và trích dẫn từ SQL thật', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa RAG ${tag}` });
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: admin, token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });

    // RBAC danh sách tài liệu RAG
    const gvDocsRes = await ctx.requestJson('GET', '/api/tro-ly-ai/tai-lieu', { token: gvToken });
    assert.equal(gvDocsRes.status, 200);
    assert.equal(gvDocsRes.body.data.canUploadSchoolWide, false);

    const adminDocsRes = await ctx.requestJson('GET', '/api/tro-ly-ai/tai-lieu', { token: adminToken });
    assert.equal(adminDocsRes.status, 200);
    assert.equal(adminDocsRes.body.data.canUploadSchoolWide, true);

    // Giảng viên bị chặn 403 khi gọi POST/DELETE /api/tro-ly-ai/tai-lieu
    const gvUploadForbidden = await ctx.requestJson('POST', '/api/tro-ly-ai/tai-lieu', { token: gvToken, body: {} });
    assert.equal(gvUploadForbidden.status, 403);

    const gvDeleteForbidden = await ctx.requestJson(
      'DELETE',
      '/api/tro-ly-ai/tai-lieu/00000000-0000-4000-8000-000000000001',
      { token: gvToken }
    );
    assert.equal(gvDeleteForbidden.status, 403);

    // Admin upload thiếu file -> 400
    const adminUploadEmpty = await ctx.requestJson('POST', '/api/tro-ly-ai/tai-lieu', { token: adminToken, body: {} });
    assert.equal(adminUploadEmpty.status, 400);

    // Seed trực tiếp 1 tài liệu RAG toàn trường + 1 đoạn văn bản vào SQL test DB để kiểm chứng trích dẫn thật
    const uniqueKeyword = `quydinh${tag.replace(/[^a-z0-9]/gi, '').toLowerCase()}`;
    const doc = await TaiLieuRag.create({
      tieu_de: `Quy chế thử nghiệm ${tag}`,
      ten_tep_goc: `quy_che_${tag}.txt`,
      loai_tep: 'txt',
      mime_type: 'text/plain',
      kich_thuoc_byte: 256,
      ma_bam_sha256: `sha256-${tag}`.padEnd(64, '0').slice(0, 64),
      nguoi_tai_id: admin.id,
      pham_vi: 'toan_truong',
      tom_tat: `Tóm tắt quy chế ${uniqueKeyword}`,
      duong_dan: `tai_lieu_rag/test/${tag}.txt`,
      trang_thai: 'san_sang',
    });

    try {
      await PhanDoanTaiLieu.create({
        tai_lieu_id: doc.id,
        thu_tu: 0,
        noi_dung_chunk: `Điều 99 (${uniqueKeyword}): Giảng viên hoàn thành định mức nghiên cứu khoa học được thưởng 5 triệu đồng.`,
        vector_embedding: null,
        so_tu: 18,
      });

      // Chi tiết tài liệu RAG
      const detailRes = await ctx.requestJson('GET', `/api/tro-ly-ai/tai-lieu/${doc.id}`, { token: gvToken });
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.body.data.id, doc.id);

      // Chat SSE streaming trích xuất đúng nguồn từ tài liệu RAG đã seed
      const sseResponse = await fetch(`${ctx.baseUrl}/api/tro-ly-ai/tro-chuyen-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gvToken}`,
        },
        body: JSON.stringify({
          tin_nhan: `Quy định ${uniqueKeyword} thưởng định mức nghiên cứu khoa học thế nào?`,
          nha_cung_cap: 'offline_mock',
          che_do_rag: 'manual',
          danh_sach_tai_lieu_id: [doc.id],
        }),
      });
      assert.equal(sseResponse.status, 200);
      assert.match(String(sseResponse.headers.get('content-type') || ''), /text\/event-stream/i);
      const sseText = await sseResponse.text();
      assert.match(sseText, /event: status/);
      assert.match(sseText, /event: chunk/);
      assert.match(sseText, /event: done/);
      assert.match(sseText, new RegExp(doc.id));
    } finally {
      await PhanDoanTaiLieu.destroy({ where: { tai_lieu_id: doc.id } });
      await TaiLieuRag.destroy({ where: { id: doc.id } });
    }
  });
});
