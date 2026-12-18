// Pipeline nạp tài liệu RAG theo từng chặng độc lập: phân quyền -> chống trùng -> trích xuất -> phân đoạn -> embedding -> lưu trữ
const crypto = require('crypto');
const path = require('path');
const minioStorage = require('../../config/minio');
const { TaiLieuRag, PhanDoanTaiLieu } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const ServiceError = require('../../utils/loiNghiepVu');
const { extractTextFromBuffer, chunkDocumentText, cleanExtractedText } = require('./docTaiLieuAi.service');
const { callGemini, embedBatchWithGemini } = require('./nhaCungCapAi.service');
const { canManageSchoolDocuments, enrichDocumentsWithStats } = require('./quanTriTaiLieuRag.helper');

const buildRagObjectKey = (userId, fileHash, originalname = 'tai_lieu') => {
  const parsedPath = path.parse(String(originalname || 'tai_lieu'));
  const ext = (parsedPath.ext || '').toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10) || '.bin';
  const safeBase =
    parsedPath.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 60) || 'tai_lieu';
  const uniquePart = crypto.randomBytes(6).toString('hex');
  return `tai_lieu_rag/${String(userId)}/${fileHash.slice(0, 12)}-${uniquePart}-${safeBase}${ext}`;
};

// Dùng Gemini Multimodal OCR trích xuất văn bản dự phòng khi phát hiện tệp PDF dạng ảnh scan
const extractTextFromScannedPdfWithGemini = async (buffer, { callGeminiFn = callGemini, env = process.env } = {}) => {
  if (!env?.GEMINI_API_KEY) return '';
  try {
    const base64Pdf = buffer.toString('base64');
    const result = await callGeminiFn({
      prompt:
        'Hãy OCR và trích xuất toàn bộ nội dung văn bản tiếng Việt/tiếng Anh trong tệp PDF này. Giữ nguyên tiêu đề, số điều, bảng biểu quan trọng. Chỉ trả về nội dung trích xuất, không bình luận thêm.',
      attachments: [{ mimeType: 'application/pdf', base64Data: base64Pdf }],
      temperature: 0.1,
      maxTokens: 8192,
    });
    return cleanExtractedText(result.text || '');
  } catch (err) {
    console.warn('[RAG] Không thể dùng Gemini OCR cho PDF scan:', err.message);
    return '';
  }
};

const assertCanIngestDocument = (currentUser, checkManagePermission = canManageSchoolDocuments) => {
  const userId = currentUser?.id;
  if (!userId) {
    throw new ServiceError('Vui lòng đăng nhập để tải tài liệu lên kho AI.', 401, 'UNAUTHORIZED');
  }
  if (!checkManagePermission(currentUser)) {
    throw new ServiceError(
      'Chỉ Admin, Ban Giám hiệu hoặc cán bộ TCCB/Đào tạo mới có quyền nạp tài liệu vào Kho tri thức RAG.',
      403,
      'FORBIDDEN'
    );
  }
  return userId;
};

const createDocumentIngestor = ({
  TaiLieuRagModel = TaiLieuRag,
  PhanDoanTaiLieuModel = PhanDoanTaiLieu,
  storage = minioStorage,
  runTransaction = runInTransaction,
  extractText = extractTextFromBuffer,
  ocrScannedPdf = extractTextFromScannedPdfWithGemini,
  chunkText = chunkDocumentText,
  embedBatch = embedBatchWithGemini,
  enrichDocs = enrichDocumentsWithStats,
  checkManagePermission = canManageSchoolDocuments,
} = {}) => {
  const ingestDocument = async ({ buffer, originalname, mimetype, tieu_de, pham_vi = 'toan_truong', currentUser }) => {
    const userId = assertCanIngestDocument(currentUser, checkManagePermission);
    const normalizedScope = pham_vi === 'ca_nhan' ? 'ca_nhan' : 'toan_truong';
    // Chống nạp trùng tài liệu bằng mã băm SHA-256 của nội dung tệp
    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

    const duplicateWhere =
      normalizedScope === 'toan_truong'
        ? { ma_bam_sha256: fileHash, pham_vi: 'toan_truong', trang_thai: 'san_sang' }
        : { ma_bam_sha256: fileHash, nguoi_tai_id: userId, pham_vi: 'ca_nhan', trang_thai: 'san_sang' };

    const existingDoc = await TaiLieuRagModel.findOne({ where: duplicateWhere });
    if (existingDoc) {
      const [enriched] = await enrichDocs([existingDoc]);
      return { document: enriched, isDuplicate: true };
    }

    let parsed;
    try {
      parsed = await extractText(buffer, { originalname, mimetype });
    } catch (parseErr) {
      throw new ServiceError(
        parseErr.message || 'Không thể đọc cấu trúc tệp tài liệu. Vui lòng kiểm tra lại tệp.',
        400,
        parseErr.errorCode || 'DOCUMENT_PARSE_ERROR'
      );
    }

    let extractedText = parsed.text;
    let usedGeminiOcr = false;
    if (parsed.isLikelyScanned) {
      const ocrText = await ocrScannedPdf(buffer);
      if (ocrText.length >= 30) {
        extractedText = ocrText;
        usedGeminiOcr = true;
      }
    }

    if (!extractedText || extractedText.length < 15) {
      throw new ServiceError(
        'Không trích xuất được nội dung văn bản từ tệp này (tệp có thể là ảnh scan mờ hoặc trống).',
        400,
        'EMPTY_DOCUMENT_TEXT'
      );
    }

    // Phân đoạn văn bản (Chunking: 900 ký tự, overlap 150 ký tự) rồi nhúng vector hàng loạt bằng Gemini Embedding
    const chunksData = chunkText({
      text: extractedText,
      pages: parsed.pages,
      chunkSize: 900,
      overlap: 150,
    });

    if (chunksData.length === 0) {
      throw new ServiceError('Không thể phân đoạn nội dung tài liệu.', 400, 'CHUNKING_FAILED');
    }

    const { embeddings, modelUsed } = await embedBatch(chunksData.map((c) => c.noi_dung));

    const summary =
      extractedText.length > 280
        ? `${extractedText.slice(0, 280).replace(/\s+\S*$/, '')}...`
        : extractedText;

    const docTitle = (tieu_de && String(tieu_de).trim()) || originalname.replace(/\.[^.]+$/, '');
    const objectKey = buildRagObjectKey(userId, fileHash, originalname);
    const uploadedObject = await storage.putObject(
      objectKey,
      buffer,
      mimetype || 'application/octet-stream',
      {
        originalName: originalname,
        uploaderId: String(userId),
        scope: normalizedScope,
      }
    );

    let document;
    try {
      document = await runTransaction(async (transaction) => {
        const doc = await TaiLieuRagModel.create(
          {
            tieu_de: docTitle.slice(0, 200),
            ten_tep_goc: originalname,
            loai_tep: parsed.fileType,
            mime_type: mimetype || 'application/octet-stream',
            kich_thuoc_byte: buffer.length,
            ma_bam_sha256: fileHash,
            nguoi_tai_id: userId,
            pham_vi: normalizedScope,
            tom_tat: summary,
            duong_dan: uploadedObject.objectKey,
            thong_bao_loi: null,
            trang_thai: 'dang_xu_ly',
          },
          { transaction }
        );

        const chunkDocs = chunksData.map((c, idx) => ({
          tai_lieu_id: doc.id,
          thu_tu: c.thu_tu,
          noi_dung_chunk: c.noi_dung,
          vector_embedding: Array.isArray(embeddings[idx]) ? embeddings[idx] : null,
          so_tu: String(c.noi_dung || '').trim().split(/\s+/).filter(Boolean).length,
        }));

        await PhanDoanTaiLieuModel.bulkCreate(chunkDocs, { transaction });
        doc.trang_thai = 'san_sang';
        await doc.save({ transaction });
        return doc;
      });
    } catch (dbErr) {
      // Compensation: xóa tệp vừa tải lên MinIO nếu giao dịch lưu SQL Server thất bại để tránh rác lưu trữ
      await storage.deleteObject(uploadedObject.objectKey).catch(() => {});
      throw dbErr;
    }

    const plainDoc = typeof document.toJSON === 'function' ? document.toJSON() : document;
    return {
      document: {
        ...plainDoc,
        tong_ky_tu: extractedText.length,
        tong_so_doan: chunksData.length,
        phuong_thuc_trich_xuat: usedGeminiOcr ? 'gemini_ocr' : 'text_parser',
        mo_hinh_embedding: modelUsed,
      },
      isDuplicate: false,
    };
  };

  return { ingestDocument };
};

const defaultDocumentIngestor = createDocumentIngestor();

module.exports = {
  buildRagObjectKey,
  extractTextFromScannedPdfWithGemini,
  assertCanIngestDocument,
  createDocumentIngestor,
  ingestDocument: defaultDocumentIngestor.ingestDocument,
};
