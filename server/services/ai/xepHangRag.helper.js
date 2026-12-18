// Bộ chấm điểm và xếp hạng truy xuất RAG theo mô hình Hybrid Search (Cosine Similarity + khớp từ khóa).
const { extractKeywords, normalizeVietnameseText } = require('./docTaiLieuAi.service');

const MIN_RAG_RELEVANCE_SCORE = 0.35;
const RAG_RELATIVE_THRESHOLD = 0.65;

const GENERIC_POLICY_WRAPPER_WORDS = new Set([
  'quy', 'che', 'dinh', 'noi', 'truong', 'nha', 'dai', 'hoc', 'ntu', 'nguyen', 'trai',
  'van', 'ban', 'thong', 'tu', 'dieu', 'khoan', 'muc', 'giang', 'vien', 'can', 'bo',
  'nhan', 'su', 'cong', 'tac', 'tai', 'lieu', 'file', 'chu', 'trinh',
]);

// Tính độ tương đồng góc Cosine Similarity (0..1) giữa 2 vector nhúng Embedding để đo mức độ gần nghĩa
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

// Tính điểm khớp từ khóa nguyên từ (whole-word): ưu tiên 75% từ khóa đặc thù và cộng 0.3 khi khớp nguyên cụm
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

// Lọc ngưỡng tin cậy để loại bỏ đoạn văn nhiễu (False Positive), tránh AI trích dẫn nhầm nguồn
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

// Hybrid Search: kết hợp 65% điểm vector Cosine Similarity + 35% điểm từ khóa rồi lọc Top-K theo ngưỡng tương đối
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

// Nhận diện ý định người dùng yêu cầu tóm tắt hoặc phân tích tổng quan toàn bộ tài liệu
const isSummaryIntent = (query = '') => {
  const norm = normalizeVietnameseText(query);
  return /(tom tat|noi dung chinh|tong quan|tong hop|phan tich tai lieu|phan tich file|tai lieu nay noi gi|file nay noi gi|doc tai lieu|gioi thieu tai lieu|co gi)/.test(
    norm
  );
};

const formatRagChunkHit = (chunk, parentDoc, score) => ({
  chunkId: String(chunk.id),
  documentId: String(chunk.tai_lieu_id),
  title: parentDoc?.tieu_de || 'Tài liệu tham khảo',
  fileName: parentDoc?.ten_tep_goc || '',
  thu_tu: chunk.thu_tu,
  noi_dung: chunk.noi_dung_chunk,
  score,
});

module.exports = {
  MIN_RAG_RELEVANCE_SCORE,
  RAG_RELATIVE_THRESHOLD,
  cosineSimilarity,
  computeKeywordScore,
  isReliableRagMatch,
  scoreAndRankChunks,
  isSummaryIntent,
  formatRagChunkHit,
};
