// Quản lý kho tri thức RAG: điều phối truy xuất tài liệu có RBAC và xuất facade tương thích ngược cho nạp/quản trị/xếp hạng
const { Op } = require('sequelize');
const { TaiLieuRag, PhanDoanTaiLieu } = require('../../models');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { embedTextWithGemini } = require('./nhaCungCapAi.service');
const {
  MIN_RAG_RELEVANCE_SCORE,
  RAG_RELATIVE_THRESHOLD,
  cosineSimilarity,
  computeKeywordScore,
  isReliableRagMatch,
  scoreAndRankChunks,
  isSummaryIntent,
  formatRagChunkHit,
} = require('./xepHangRag.helper');
const {
  buildRagObjectKey,
  createDocumentIngestor,
  ingestDocument,
} = require('./napTaiLieuRag.helper');
const {
  RAG_PENDING_DELETE_STATUSES,
  canManageSchoolDocuments,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  retryPendingRagDeletions,
} = require('./quanTriTaiLieuRag.helper');

const createRagRetriever = ({
  TaiLieuRagModel = TaiLieuRag,
  PhanDoanTaiLieuModel = PhanDoanTaiLieu,
  embedQuery = embedTextWithGemini,
  rankChunks = scoreAndRankChunks,
  batchSize = 2000,
  maxTotalChunks = 10000,
} = {}) => {
  // Tìm kiếm các đoạn văn bản liên quan nhất theo câu hỏi và quyền truy cập tài liệu của người dùng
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

    const rawAccessibleDocs = await TaiLieuRagModel.findAll({
      where,
      attributes: ['id', 'tieu_de', 'ten_tep_goc', 'pham_vi', 'nguoi_tai_id'],
    });
    // Lớp bảo vệ quyền truy cập thứ 2 (RBAC defense-in-depth): không bao giờ trả tài liệu cá nhân của người khác
    const accessibleDocs = rawAccessibleDocs.filter(
      (doc) =>
        !doc.pham_vi ||
        doc.pham_vi === 'toan_truong' ||
        (nguoi_dung_id && String(doc.nguoi_tai_id) === String(nguoi_dung_id))
    );

    if (!accessibleDocs.length) return [];

    const docMap = new Map(accessibleDocs.map((d) => [String(d.id), d]));
    const docIdsToQuery = accessibleDocs.map((d) => d.id);

    if (validDocIds.length > 0 && (isSummaryIntent(query) || allowUnmatchedSummary)) {
      const perDocCap = Math.max(2, Math.ceil(topK / docIdsToQuery.length));
      const summaryChunks = await PhanDoanTaiLieuModel.findAll({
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

      return summaryChunks
        .slice(0, Math.max(topK, docIdsToQuery.length))
        .map((chunk) => formatRagChunkHit(chunk, docMap.get(String(chunk.tai_lieu_id)), 1));
    }

    // Nạp theo lô để không bỏ sót tài liệu khi kho lớn
    const chunks = [];
    for (let offset = 0; offset < maxTotalChunks; offset += batchSize) {
      const batch = await PhanDoanTaiLieuModel.findAll({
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
    const queryVector = needsVector ? await embedQuery({ text: query }) : null;

    const ranked = rankChunks({
      query,
      chunks,
      queryVector,
      topK,
      includeZeroFallback: Boolean(allowUnmatchedSummary && validDocIds.length > 0),
    });

    return ranked.map(({ chunk, score }) => formatRagChunkHit(chunk, docMap.get(String(chunk.tai_lieu_id)), score));
  };

  return { searchRelevantChunks };
};

const defaultRagRetriever = createRagRetriever();

module.exports = {
  MIN_RAG_RELEVANCE_SCORE,
  RAG_RELATIVE_THRESHOLD,
  RAG_PENDING_DELETE_STATUSES,
  buildRagObjectKey,
  canManageSchoolDocuments,
  cosineSimilarity,
  computeKeywordScore,
  isReliableRagMatch,
  scoreAndRankChunks,
  isSummaryIntent,
  createDocumentIngestor,
  createRagRetriever,
  ingestDocument,
  searchRelevantChunks: defaultRagRetriever.searchRelevantChunks,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  retryPendingRagDeletions,
};
