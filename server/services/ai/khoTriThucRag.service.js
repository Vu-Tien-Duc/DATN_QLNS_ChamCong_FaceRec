// Quản lý kho tri thức AI (TaiLieuRag, PhanDoanTaiLieu): nạp tài liệu, lưu file gốc MinIO/S3, tìm kiếm ngữ nghĩa + từ khóa và phân quyền truy cập
const crypto = require('crypto');
const path = require('path');
const { Op } = require('sequelize');
const minioStorage = require('../../config/minio');
const { TaiLieuRag, PhanDoanTaiLieu } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  extractTextFromBuffer,
  chunkDocumentText,
  extractKeywords,
  normalizeVietnameseText,
  cleanExtractedText,
} = require('./docTaiLieuAi.service');
const {
  callGemini,
  embedTextWithGemini,
  embedBatchWithGemini,
} = require('./nhaCungCapAi.service');
const {
  RAG_PENDING_DELETE_STATUSES,
  canManageSchoolDocuments,
  enrichDocumentsWithStats,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  retryPendingRagDeletions,
} = require('./quanTriTaiLieuRag.helper');

// Gắn thống kê phân đoạn thực tế từ bảng phan_doan_tai_lieu vào danh sách TaiLieuRag
const cosineSimilarity = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? Math.max(0, dot / denom) : 0;
};

const GENERIC_POLICY_WRAPPER_WORDS = new Set([
  'quy', 'che', 'dinh', 'noi', 'truong', 'nha', 'dai', 'hoc', 'ntu', 'nguyen', 'trai',
  'van', 'ban', 'thong', 'tu', 'dieu', 'khoan', 'muc', 'giang', 'vien', 'can', 'bo',
  'nhan', 'su', 'cong', 'tac', 'tai', 'lieu', 'file', 'chu', 'trinh',
]);

// Tính điểm khớp từ khóa theo nguyên từ (whole-word) giữa truy vấn và một đoạn tài liệu
const computeKeywordScore = (queryKeywords, normalizedQuery, chunkKeywords = [], chunkText = '') => {
  if (!queryKeywords.length) {
    return { score: 0, matchedCount: 0, specificMatched: 0, specificTotal: 0, phraseMatched: false };
  }

  const normalizedChunk = normalizeVietnameseText(chunkText);
  const chunkTokenSet = new Set(Array.isArray(chunkKeywords) ? chunkKeywords : []);
  const chunkWordSet = new Set(normalizedChunk.match(/[a-z0-9]{2,}/g) || []);
  const specificKeywords = queryKeywords.filter((kw) => !GENERIC_POLICY_WRAPPER_WORDS.has(kw));

  let matchedCount = 0;
  let specificMatched = 0;
  for (const kw of queryKeywords) {
    if (chunkTokenSet.has(kw) || chunkWordSet.has(kw)) {
      matchedCount += 1;
      if (!GENERIC_POLICY_WRAPPER_WORDS.has(kw)) {
        specificMatched += 1;
      }
    }
  }

  const effectiveScore =
    specificKeywords.length > 0
      ? 0.75 * (specificMatched / specificKeywords.length) + 0.25 * (matchedCount / queryKeywords.length)
      : matchedCount / queryKeywords.length;
  let score = effectiveScore;
  const trimmedQuery = normalizedQuery.trim();
  const phraseMatched = Boolean(trimmedQuery.length >= 6 && normalizedChunk.includes(trimmedQuery));
  if (phraseMatched) {
    score = Math.min(1, score + 0.3);
  }

  return {
    score,
    matchedCount,
    specificMatched,
    specificTotal: specificKeywords.length,
    phraseMatched,
  };
};

const MIN_RAG_RELEVANCE_SCORE = 0.35;
const RAG_RELATIVE_THRESHOLD = 0.65;

// Chấm điểm kết hợp ngữ nghĩa (vector) + từ khóa và kiểm tra ngưỡng liên quan thực sự
const isReliableRagMatch = ({
  vecScore = 0,
  kwScore = 0,
  matchedCount = 0,
  totalKeywords = 0,
  specificMatched = 0,
  specificTotal = 0,
  phraseMatched = false,
  score = 0,
}) => {
  if (phraseMatched) return true;
  if (score < MIN_RAG_RELEVANCE_SCORE) {
    return false;
  }
  if (specificTotal >= 2 && specificMatched < Math.min(2, specificTotal) && vecScore < 0.65) {
    return false;
  }
  if (specificTotal >= 3 && specificMatched / specificTotal < 0.4 && vecScore < 0.62) {
    return false;
  }
  if (vecScore > 0) {
    return vecScore >= 0.58 || (vecScore >= 0.44 && matchedCount >= Math.min(2, Math.max(1, totalKeywords)));
  }
  const minMatched = totalKeywords >= 2 ? 2 : 1;
  return matchedCount >= minMatched && kwScore >= MIN_RAG_RELEVANCE_SCORE;
};

const scoreAndRankChunks = ({ query, chunks = [], queryVector = null, topK = 4, includeZeroFallback = false }) => {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];

  const normalizedQuery = normalizeVietnameseText(query);
  const queryKeywords = extractKeywords(query, 20);

  const scored = chunks.map((chunk) => {
    const text = chunk.noi_dung_chunk || '';
    const vector = chunk.vector_embedding || null;
    const vecScore =
      queryVector && Array.isArray(vector) && vector.length > 0 ? cosineSimilarity(queryVector, vector) : 0;
    const chunkKeywords = extractKeywords(text, 15);
    const kwDetail = computeKeywordScore(queryKeywords, normalizedQuery, chunkKeywords, text);
    const finalScore = vecScore > 0 ? 0.65 * vecScore + 0.35 * kwDetail.score : kwDetail.score;

    return {
      chunk,
      vecScore,
      kwScore: kwDetail.score,
      matchedCount: kwDetail.matchedCount,
      totalKeywords: queryKeywords.length,
      specificMatched: kwDetail.specificMatched,
      specificTotal: kwDetail.specificTotal,
      phraseMatched: kwDetail.phraseMatched,
      score: Number(finalScore.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const matched = scored.filter((item) => isReliableRagMatch(item));
  if (matched.length > 0) {
    const topScore = matched[0].score;
    const focused = matched.filter(
      (item) => item.score >= MIN_RAG_RELEVANCE_SCORE && item.score >= topScore * RAG_RELATIVE_THRESHOLD
    );
    return focused.slice(0, topK);
  }

  if (includeZeroFallback) {
    return scored.slice(0, topK);
  }

  return [];
};

// Dùng Gemini OCR đọc văn bản từ tệp PDF dạng ảnh scan
const extractTextFromScannedPdfWithGemini = async (buffer) => {
  if (!process.env.GEMINI_API_KEY) return '';
  try {
    const base64Pdf = buffer.toString('base64');
    const result = await callGemini({
      prompt:
        'Hãy trích xuất toàn bộ nội dung văn bản tiếng Việt/tiếng Anh có trong tài liệu PDF scan này. Giữ nguyên cấu trúc đề mục, điều khoản và bảng biểu (định dạng Markdown). Chỉ trả về nội dung văn bản trích xuất, không thêm lời bình.',
      attachments: [{ mimeType: 'application/pdf', data: base64Pdf }],
      temperature: 0.1,
      maxTokens: 4096,
    });
    return cleanExtractedText(result?.text || '');
  } catch (err) {
    console.warn('[AI RAG] OCR PDF scan qua Gemini thất bại:', err.message);
    return '';
  }
};

// Nhận diện câu hỏi có ý định yêu cầu tóm tắt tổng quan tài liệu
const isSummaryIntent = (query = '') => {
  const norm = normalizeVietnameseText(query);
  return /(tom tat|rut gon|y chinh|tong quan|khai quat|noi dung chinh|muc luc)/.test(norm);
};

const buildRagObjectKey = (userId, fileHash, originalname = 'tai_lieu') => {
  const ext = path.extname(String(originalname || '')).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
  const safeBase = path
    .basename(String(originalname || 'tai_lieu'), path.extname(String(originalname || '')))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'tai_lieu';
  const uniquePart = crypto.randomUUID().slice(0, 8);
  return `tai_lieu_rag/${String(userId)}/${fileHash.slice(0, 12)}-${uniquePart}-${safeBase}${ext}`;
};

const ingestDocument = async ({ buffer, originalname, mimetype, tieu_de, pham_vi = 'toan_truong', currentUser }) => {
  const userId = currentUser?.id;
  if (!userId) {
    throw new ServiceError('Vui lòng đăng nhập để tải tài liệu lên kho AI.', 401, 'UNAUTHORIZED');
  }

  if (!canManageSchoolDocuments(currentUser)) {
    throw new ServiceError(
      'Chỉ Admin, Ban Giám hiệu hoặc Phòng TCCB/Đào tạo mới có quyền nạp tài liệu vào Kho tri thức RAG.',
      403,
      'FORBIDDEN'
    );
  }

  const normalizedScope = pham_vi === 'ca_nhan' ? 'ca_nhan' : 'toan_truong';

  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const duplicateWhere =
    normalizedScope === 'toan_truong'
      ? { ma_bam_sha256: fileHash, pham_vi: 'toan_truong', trang_thai: 'san_sang' }
      : { ma_bam_sha256: fileHash, nguoi_tai_id: userId, pham_vi: 'ca_nhan', trang_thai: 'san_sang' };

  const existingDoc = await TaiLieuRag.findOne({ where: duplicateWhere });
  if (existingDoc) {
    const [enriched] = await enrichDocumentsWithStats([existingDoc]);
    return { document: enriched, isDuplicate: true };
  }

  let parsed;
  try {
    parsed = await extractTextFromBuffer(buffer, { originalname, mimetype });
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
    const ocrText = await extractTextFromScannedPdfWithGemini(buffer);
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

  const chunksData = chunkDocumentText({
    text: extractedText,
    pages: parsed.pages,
    chunkSize: 900,
    overlap: 150,
  });

  if (chunksData.length === 0) {
    throw new ServiceError('Không thể phân đoạn nội dung tài liệu.', 400, 'CHUNKING_FAILED');
  }

  const { embeddings, modelUsed } = await embedBatchWithGemini(chunksData.map((c) => c.noi_dung));

  const summary =
    extractedText.length > 280
      ? `${extractedText.slice(0, 280).replace(/\s+\S*$/, '')}...`
      : extractedText;

  const docTitle = (tieu_de && String(tieu_de).trim()) || originalname.replace(/\.[^.]+$/, '');
  const objectKey = buildRagObjectKey(userId, fileHash, originalname);
  const uploadedObject = await minioStorage.putObject(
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
    document = await runInTransaction(async (transaction) => {
      const doc = await TaiLieuRag.create(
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

      await PhanDoanTaiLieu.bulkCreate(chunkDocs, { transaction });
      doc.trang_thai = 'san_sang';
      await doc.save({ transaction });
      return doc;
    });
  } catch (dbErr) {
    await minioStorage.deleteObject(uploadedObject.objectKey).catch(() => {});
    throw dbErr;
  }

  return {
    document: {
      ...document.toJSON(),
      tong_ky_tu: extractedText.length,
      tong_so_doan: chunksData.length,
      phuong_thuc_trich_xuat: usedGeminiOcr ? 'gemini_ocr' : 'text_parser',
      mo_hinh_embedding: modelUsed,
    },
    isDuplicate: false,
  };
};

// Tìm kiếm các đoạn văn bản liên quan nhất theo câu hỏi của người dùng
const searchRelevantChunks = async ({
  query,
  nguoi_dung_id,
  ds_tai_lieu_id = [],
  topK = 4,
  allowUnmatchedSummary = false,
}) => {
  if (!query || !String(query).trim()) return [];

  const orConditions = [{ pham_vi: 'toan_truong' }];
  if (nguoi_dung_id && isValidUuid(String(nguoi_dung_id))) {
    orConditions.push({ nguoi_tai_id: String(nguoi_dung_id) });
  }

  const where = {
    trang_thai: 'san_sang',
    [Op.or]: orConditions,
  };

  const validDocIds = Array.isArray(ds_tai_lieu_id)
    ? ds_tai_lieu_id.filter((id) => isValidUuid(String(id))).map(String)
    : [];

  if (validDocIds.length > 0) {
    where.id = { [Op.in]: validDocIds };
  }

  const rawAccessibleDocs = await TaiLieuRag.findAll({
    where,
    attributes: ['id', 'tieu_de', 'ten_tep_goc', 'pham_vi', 'nguoi_tai_id'],
  });
  // Lớp bảo vệ quyền truy cập thứ 2 (RBAC defense-in-depth): không bao giờ trả tài liệu cá nhân của người khác
  const accessibleDocs = rawAccessibleDocs.filter(
    (doc) => !doc.pham_vi || doc.pham_vi === 'toan_truong' || (nguoi_dung_id && String(doc.nguoi_tai_id) === String(nguoi_dung_id))
  );

  if (!accessibleDocs.length) return [];

  const docMap = new Map(accessibleDocs.map((d) => [String(d.id), d]));
  const docIdsToQuery = accessibleDocs.map((d) => d.id);

  if (validDocIds.length > 0 && (isSummaryIntent(query) || allowUnmatchedSummary)) {
    const perDocCap = Math.max(2, Math.ceil(topK / docIdsToQuery.length));
    const summaryChunks = await PhanDoanTaiLieu.findAll({
      where: {
        tai_lieu_id: { [Op.in]: docIdsToQuery },
        thu_tu: { [Op.lt]: perDocCap },
      },
      attributes: ['id', 'tai_lieu_id', 'thu_tu', 'noi_dung_chunk'],
      order: [
        ['thu_tu', 'ASC'],
        ['tai_lieu_id', 'ASC'],
      ],
      limit: Math.max(topK, docIdsToQuery.length * perDocCap),
    });

    return summaryChunks.slice(0, Math.max(topK, docIdsToQuery.length)).map((chunk) => {
      const parentDoc = docMap.get(String(chunk.tai_lieu_id));
      return {
        chunkId: String(chunk.id),
        documentId: String(chunk.tai_lieu_id),
        title: parentDoc?.tieu_de || 'Tài liệu tham khảo',
        fileName: parentDoc?.ten_tep_goc || '',
        thu_tu: chunk.thu_tu,
        noi_dung: chunk.noi_dung_chunk,
        score: 1,
      };
    });
  }

  // Nạp theo lô 2000 đoạn để không bỏ sót tài liệu khi kho vượt quá 2000 phân đoạn
  const chunks = [];
  const batchSize = 2000;
  const maxTotalChunks = 10000;
  for (let offset = 0; offset < maxTotalChunks; offset += batchSize) {
    const batch = await PhanDoanTaiLieu.findAll({
      where: { tai_lieu_id: { [Op.in]: docIdsToQuery } },
      order: [
        ['tai_lieu_id', 'ASC'],
        ['thu_tu', 'ASC'],
      ],
      limit: batchSize,
      offset,
    });
    chunks.push(...batch);
    if (batch.length < batchSize) break;
  }

  if (!chunks.length) return [];

  const needsVector = chunks.some((c) => Array.isArray(c.vector_embedding) && c.vector_embedding.length > 0);
  const queryVector = needsVector ? await embedTextWithGemini({ text: query }) : null;

  const ranked = scoreAndRankChunks({
    query,
    chunks,
    queryVector,
    topK,
    includeZeroFallback: Boolean(allowUnmatchedSummary && validDocIds.length > 0),
  });

  return ranked.map(({ chunk, score }) => {
    const parentDoc = docMap.get(String(chunk.tai_lieu_id));
    return {
      chunkId: String(chunk.id),
      documentId: String(chunk.tai_lieu_id),
      title: parentDoc?.tieu_de || 'Tài liệu tham khảo',
      fileName: parentDoc?.ten_tep_goc || '',
      thu_tu: chunk.thu_tu,
      noi_dung: chunk.noi_dung_chunk,
      score,
    };
  });
};

// Liệt kê danh sách tài liệu RAG mà người dùng được phép xem
module.exports = {
  MIN_RAG_RELEVANCE_SCORE,
  RAG_RELATIVE_THRESHOLD,
  RAG_PENDING_DELETE_STATUSES,
  canManageSchoolDocuments,
  cosineSimilarity,
  computeKeywordScore,
  scoreAndRankChunks,
  ingestDocument,
  searchRelevantChunks,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  retryPendingRagDeletions,
};
