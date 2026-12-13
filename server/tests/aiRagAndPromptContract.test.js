import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  cosineSimilarity,
  scoreAndRankChunks,
  isSummaryIntent,
} = require('../services/ai/xepHangRag.helper');

describe('Xếp hạng ngữ cảnh RAG Trợ lý AI (xepHangRag.helper.js)', () => {
  it('tính độ tương đồng cosine chính xác cho vector cùng chiều và trực giao', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
  });

  it('nhận diện đúng ý định tóm tắt tài liệu tiếng Việt', () => {
    expect(isSummaryIntent('Hãy tóm tắt nội dung chính của quy chế này')).toBe(true);
    expect(isSummaryIntent('Mức phụ cấp thâm niên là bao nhiêu?')).toBe(false);
  });

  it('xếp hạng ưu tiên đoạn tài liệu khớp chính xác chủ đề truy vấn và loại bỏ false positive', () => {
    const chunks = [
      {
        id: 'c1',
        tai_lieu_id: 'd1',
        thu_tu: 1,
        noi_dung_chunk: 'Quy định về thời gian nghỉ phép năm và chế độ nghỉ ốm hưởng bảo hiểm xã hội.',
        vector_embedding: [0.95, 0.05, 0.0],
      },
      {
        id: 'c2',
        tai_lieu_id: 'd1',
        thu_tu: 2,
        noi_dung_chunk: 'Hướng dẫn bảo trì thiết bị phòng máy tính và mạng LAN nội bộ.',
        vector_embedding: [0.05, 0.95, 0.0],
      },
    ];

    const ranked = scoreAndRankChunks({
      query: 'thời gian nghỉ phép năm',
      chunks,
      queryVector: [0.98, 0.02, 0.0],
      topK: 2,
    });

    expect(ranked.length).toBeGreaterThanOrEqual(1);
    expect(ranked[0].chunk.id).toBe('c1');
    expect(ranked.some((item) => item.chunk.id === 'c2')).toBe(false);
  });
});
