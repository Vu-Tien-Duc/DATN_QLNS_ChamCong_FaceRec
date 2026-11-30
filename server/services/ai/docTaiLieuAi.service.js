// Trích xuất văn bản thuần (PDF, DOCX, DOC, TXT, MD), kiểm tra Magic Bytes / chống ZIP bomb và chia đoạn phục vụ RAG

const path = require('path');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');
const WordExtractor = require('word-extractor');
const ServiceError = require('../../utils/loiNghiepVu');
const { validateFileMagicBytes } = require('../../middlewares/taiTep.middleware');

const MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50MB tổng dung lượng giải nén tối đa
const MAX_DOCX_ZIP_ENTRIES = 2000;
const MAX_IMAGE_DIMENSION_PX = 8192;
const MAX_IMAGE_PIXELS = 36_000_000;
const MAX_EXTRACTED_TEXT_CHARS = 1_500_000;

const DOCUMENT_MIME_BY_TYPE = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const VIETNAMESE_STOPWORDS = new Set([
  'va', 'cua', 'la', 'co', 'cho', 'trong', 'voi', 'cac', 'nhung', 'duoc', 'nay',
  'khi', 'tai', 'theo', 've', 'tu', 'den', 'khong', 'mot', 'nhu', 'de', 'da',
  'se', 'dang', 'bi', 'boi', 'hoac', 'hay', 'neu', 'thi', 'ma', 'vi',
  'do', 'tren', 'duoi', 'sau', 'truoc', 'giua', 'ngoai', 'qua', 'ra', 'vao',
  'toi', 'minh', 'ban', 'em', 'anh', 'chi', 'gi', 'nao', 'sao', 'bao', 'nhieu', 'lau',
  'the', 'giup', 'tao', 'cau', 'hoi', 'tra', 'loi', 'giai', 'thich', 'muon', 'can',
  'nhe', 'nha', 'xin', 'chao', 'noi', 'dung', 'duoc', 'phai', 'chi', 'tiet', 'hon',
  'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
]);

// Chuẩn hóa chuỗi tiếng Việt về không dấu, chữ thường để đối chiếu từ khóa
const normalizeVietnameseText = (str = '') =>
  String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

// Làm sạch ký tự thừa, khoảng trắng và xuống dòng sau khi trích xuất văn bản
const cleanExtractedText = (rawText = '') => {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/\0/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t\u00A0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

// Nhận diện định dạng tài liệu (pdf, docx, doc, md, txt) từ tên tệp hoặc MIME type
const detectDocumentType = (originalname = '', mimetype = '') => {
  const ext = path.extname(String(originalname)).toLowerCase();
  const mime = String(mimetype).toLowerCase();

  if (ext === '.pdf' || mime === 'application/pdf') return 'pdf';
  if (
    ext === '.docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (ext === '.doc' || mime === 'application/msword') return 'doc';
  if (ext === '.md' || mime === 'text/markdown') return 'md';
  if (ext === '.txt' || mime === 'text/plain') return 'txt';

  return null;
};

// Trích xuất danh sách từ khóa nổi bật (loại bỏ từ dừng) từ đoạn văn bản
const extractKeywords = (text = '', maxKeywords = 30) => {
  const normalized = normalizeVietnameseText(text);
  const tokens = normalized.match(/[a-z0-9]{2,}/g) || [];
  const freq = new Map();

  for (const token of tokens) {
    if (VIETNAMESE_STOPWORDS.has(token)) continue;
    freq.set(token, (freq.get(token) || 0) + 1);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords)
    .map(([word]) => word);
};

// Kiểm tra Central Directory của tệp DOCX (ZIP) để ngăn ZIP bomb trước khi giải nén
const inspectDocxZipSafety = (buffer) => {
  const minEocdOffset = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minEocdOffset; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new ServiceError('Tệp Word (.docx) không đúng cấu trúc ZIP hoặc đã bị hỏng.', 400, 'INVALID_DOCX_ARCHIVE');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > MAX_DOCX_ZIP_ENTRIES) {
    throw new ServiceError('Tệp Word (.docx) chứa quá nhiều thành phần bên trong (vượt giới hạn an toàn).', 400, 'DOCX_ZIP_BOMB');
  }

  if (centralDirOffset !== 0xffffffff && centralDirOffset + centralDirSize <= buffer.length) {
    let cursor = centralDirOffset;
    let totalUncompressed = 0;
    let parsedEntries = 0;

    while (cursor + 46 <= centralDirOffset + centralDirSize && parsedEntries < MAX_DOCX_ZIP_ENTRIES) {
      if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;
      const uncompressedSize = buffer.readUInt32LE(cursor + 24);
      const fileNameLen = buffer.readUInt16LE(cursor + 28);
      const extraLen = buffer.readUInt16LE(cursor + 30);
      const commentLen = buffer.readUInt16LE(cursor + 32);

      if (uncompressedSize === 0xffffffff) {
        throw new ServiceError('Tệp Word (.docx) vượt quá kích thước giải nén cho phép.', 400, 'DOCX_ZIP_BOMB');
      }
      totalUncompressed += uncompressedSize;
      if (
        totalUncompressed > MAX_DOCX_UNCOMPRESSED_BYTES ||
        (totalUncompressed > 10 * 1024 * 1024 && buffer.length > 0 && totalUncompressed / buffer.length > 100)
      ) {
        throw new ServiceError(
          'Tệp Word (.docx) có dung lượng giải nén vượt quá ngưỡng an toàn (nghi vấn ZIP bomb).',
          400,
          'DOCX_ZIP_BOMB'
        );
      }

      parsedEntries += 1;
      cursor += 46 + fileNameLen + extraLen + commentLen;
    }
  }
};

// Kiểm tra tệp văn bản thuần (.txt/.md) không phải tệp nhị phân giả mạo
const assertPlainTextBufferSafe = (buffer) => {
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (sample.includes(0x00)) {
    throw new ServiceError('Nội dung tệp văn bản chứa dữ liệu nhị phân không hợp lệ.', 400, 'INVALID_TEXT_FILE');
  }
  const headAscii = sample.subarray(0, 16).toString('ascii');
  if (
    headAscii.startsWith('MZ') ||
    headAscii.startsWith('%PDF-') ||
    headAscii.startsWith('PK\x03\x04') ||
    sample.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))
  ) {
    throw new ServiceError('Tệp không phải định dạng văn bản thuần (nghi vấn đổi đuôi tệp).', 400, 'INVALID_FILE_MAGIC_BYTES');
  }
};

// Kiểm tra chữ ký nhị phân (Magic Bytes) và độ an toàn của tài liệu trước khi giải nén/trích xuất
const validateDocumentBinarySafety = (buffer, fileType) => {
  if (fileType === 'txt' || fileType === 'md') {
    assertPlainTextBufferSafe(buffer);
    return;
  }
  const canonicalMime = DOCUMENT_MIME_BY_TYPE[fileType];
  if (!canonicalMime || !validateFileMagicBytes(buffer, canonicalMime)) {
    throw new ServiceError(
      'Nội dung nhị phân của tệp không khớp với định dạng tài liệu được khai báo (Magic Bytes không hợp lệ).',
      400,
      'INVALID_FILE_MAGIC_BYTES'
    );
  }
  if (fileType === 'docx') {
    inspectDocxZipSafety(buffer);
  }
};

const extractImageDimensions = (buffer, mime) => {
  if (mime === 'image/png' && buffer.length >= 24) {
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }
  if (mime === 'image/webp' && buffer.length >= 30) {
    const chunkTag = buffer.subarray(12, 16).toString('ascii');
    if (chunkTag === 'VP8X') {
      const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      return { width, height };
    }
    if (chunkTag === 'VP8 ' && buffer.length >= 30) {
      return {
        width: buffer.readUInt16LE(26) & 0x3fff,
        height: buffer.readUInt16LE(28) & 0x3fff,
      };
    }
    if (chunkTag === 'VP8L' && buffer.length >= 25) {
      const b0 = buffer[21];
      const b1 = buffer[22];
      const b2 = buffer[23];
      const b3 = buffer[24];
      return {
        width: 1 + (((b1 & 0x3f) << 8) | b0),
        height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
      };
    }
  }
  if ((mime === 'image/jpeg' || mime === 'image/jpg') && buffer.length >= 4) {
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const segLen = buffer.readUInt16BE(offset + 2);
      if (segLen < 2 || offset + 2 + segLen > buffer.length) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 9 <= buffer.length) {
        return {
          height: buffer.readUInt16BE(offset + 5),
          width: buffer.readUInt16BE(offset + 7),
        };
      }
      offset += 2 + segLen;
    }
  }
  return null;
};

// Kiểm tra chữ ký nhị phân và kích thước pixel của ảnh gửi tới AI Vision
const inspectImageBufferSafety = (buffer, mimetype = '') => {
  const mime = String(mimetype || '').toLowerCase();
  if (!Buffer.isBuffer(buffer) || buffer.length < 12 || !validateFileMagicBytes(buffer, mime)) {
    throw new ServiceError(
      'Nội dung nhị phân của hình ảnh không khớp định dạng PNG/JPG/WEBP (Magic Bytes không hợp lệ).',
      400,
      'INVALID_FILE_MAGIC_BYTES'
    );
  }
  const dims = extractImageDimensions(buffer, mime);
  if (!dims || dims.width <= 0 || dims.height <= 0) {
    throw new ServiceError('Không đọc được kích thước hợp lệ từ tệp ảnh đính kèm.', 400, 'INVALID_IMAGE_HEADER');
  }
  if (
    dims.width > MAX_IMAGE_DIMENSION_PX ||
    dims.height > MAX_IMAGE_DIMENSION_PX ||
    dims.width * dims.height > MAX_IMAGE_PIXELS
  ) {
    throw new ServiceError(
      `Kích thước ảnh vượt quá giới hạn an toàn (tối đa ${MAX_IMAGE_DIMENSION_PX}px mỗi chiều).`,
      400,
      'IMAGE_DIMENSIONS_EXCEEDED'
    );
  }
  return dims;
};

// Trích xuất văn bản từ Buffer tài liệu (PDF, DOCX, DOC, TXT, MD)
const extractTextFromBuffer = async (buffer, { originalname = '', mimetype = '' } = {}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ServiceError('Nội dung tệp rỗng hoặc không hợp lệ.', 400, 'EMPTY_FILE');
  }

  const fileType = detectDocumentType(originalname, mimetype);
  if (!fileType) {
    throw new ServiceError('Định dạng tài liệu không được hỗ trợ. Chỉ chấp nhận PDF, DOCX, DOC, TXT, MD.', 400, 'UNSUPPORTED_FILE_TYPE');
  }

  validateDocumentBinarySafety(buffer, fileType);

  if (fileType === 'pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const parsed = await parser.getText();
      const pages = Array.isArray(parsed?.pages)
        ? parsed.pages
            .map((p, idx) => ({
              pageNum: p.num || idx + 1,
              text: cleanExtractedText(p.text || ''),
            }))
            .filter((p) => p.text.length > 0)
        : [];

      const text = (
        pages.length > 0
          ? pages.map((p) => p.text).join('\n\n')
          : cleanExtractedText(parsed?.text || '')
      ).slice(0, MAX_EXTRACTED_TEXT_CHARS);

      const pageCount = parsed?.total || pages.length || 1;
      const isLikelyScanned = text.length < 60 && buffer.length > 4096;

      return {
        fileType,
        text,
        pageCount,
        pages,
        isLikelyScanned,
      };
    } catch (pdfErr) {
      const msg = String(pdfErr?.message || pdfErr?.name || '').toLowerCase();
      if (msg.includes('password') || msg.includes('encrypt')) {
        throw new ServiceError('Tệp PDF đang được đặt mật khẩu hoặc bị mã hóa, không thể trích xuất nội dung.', 400, 'PDF_ENCRYPTED');
      }
      throw new ServiceError('Cấu trúc tệp PDF bị lỗi hoặc không đọc được.', 400, 'PDF_PARSE_ERROR');
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  if (fileType === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    const text = cleanExtractedText(result?.value || '').slice(0, MAX_EXTRACTED_TEXT_CHARS);
    return {
      fileType,
      text,
      pageCount: null,
      pages: [],
      isLikelyScanned: false,
    };
  }

  if (fileType === 'doc') {
    const extractor = new WordExtractor();
    const extracted = await extractor.extract(buffer);
    const bodyText = extracted?.getBody ? extracted.getBody() : '';
    const text = cleanExtractedText(bodyText).slice(0, MAX_EXTRACTED_TEXT_CHARS);
    return {
      fileType,
      text,
      pageCount: null,
      pages: [],
      isLikelyScanned: false,
    };
  }

  // txt hoặc md
  const text = cleanExtractedText(buffer.toString('utf8')).slice(0, MAX_EXTRACTED_TEXT_CHARS);
  return {
    fileType,
    text,
    pageCount: null,
    pages: [],
    isLikelyScanned: false,
  };
};

// Tìm điểm cắt tự nhiên gần cuối đoạn (ưu tiên hết đoạn, hết câu, khoảng trắng)
const findNaturalSplitIndex = (text, startIdx, maxEndIdx) => {
  if (maxEndIdx >= text.length) return text.length;

  const minSplit = startIdx + Math.floor((maxEndIdx - startIdx) * 0.55);
  const windowText = text.slice(minSplit, maxEndIdx);

  const doubleNewline = windowText.lastIndexOf('\n\n');
  if (doubleNewline !== -1) return minSplit + doubleNewline + 2;

  const singleNewline = windowText.lastIndexOf('\n');
  if (singleNewline !== -1) return minSplit + singleNewline + 1;

  const sentenceEndMatch = [...windowText.matchAll(/[.!?]\s+/g)];
  if (sentenceEndMatch.length > 0) {
    const lastMatch = sentenceEndMatch[sentenceEndMatch.length - 1];
    return minSplit + lastMatch.index + lastMatch[0].length;
  }

  const lastSpace = windowText.lastIndexOf(' ');
  if (lastSpace !== -1) return minSplit + lastSpace + 1;

  return maxEndIdx;
};

// Chia văn bản thành các đoạn (chunks) có phần chồng lấn để giữ ngữ cảnh khi truy xuất RAG
const chunkDocumentText = ({ text = '', pages = [], chunkSize = 900, overlap = 150 } = {}) => {
  const cleanText = cleanExtractedText(text);
  if (!cleanText) return [];

  const safeChunkSize = Math.max(200, chunkSize);
  const safeOverlap = Math.min(Math.max(0, overlap), Math.floor(safeChunkSize / 3));

  // Nếu có danh sách trang từ PDF, lập bản đồ vị trí ký tự -> số trang
  const pageRanges = [];
  if (Array.isArray(pages) && pages.length > 0) {
    let cursor = 0;
    for (const page of pages) {
      const len = (page.text || '').length;
      if (len > 0) {
        pageRanges.push({
          pageNum: page.pageNum,
          start: cursor,
          end: cursor + len,
        });
        cursor += len + 2; // +2 cho '\n\n' khi ghép trang
      }
    }
  }

  const resolvePageNumber = (offset) => {
    if (pageRanges.length === 0) return null;
    const found = pageRanges.find((r) => offset >= r.start && offset <= r.end);
    return found ? found.pageNum : pageRanges[pageRanges.length - 1].pageNum;
  };

  const chunks = [];
  let start = 0;
  let index = 0;

  while (start < cleanText.length) {
    const rawEnd = Math.min(start + safeChunkSize, cleanText.length);
    const splitAt = findNaturalSplitIndex(cleanText, start, rawEnd);
    const segment = cleanText.slice(start, splitAt).trim();

    if (segment.length > 0) {
      chunks.push({
        thu_tu: index,
        noi_dung: segment,
        do_dai: segment.length,
        so_trang_uoc_luong: resolvePageNumber(start),
        tu_khoa: extractKeywords(segment, 25),
      });
      index += 1;
    }

    if (splitAt >= cleanText.length) break;

    const nextStart = Math.max(start + 1, splitAt - safeOverlap);
    // Dịch tới đầu từ kế tiếp để tránh cắt giữa chữ khi lùi overlap
    const spaceAfterOverlap = cleanText.indexOf(' ', nextStart);
    start =
      nextStart > start && spaceAfterOverlap !== -1 && spaceAfterOverlap < splitAt
        ? spaceAfterOverlap + 1
        : nextStart;
  }

  return chunks;
};

module.exports = {
  cleanExtractedText,
  detectDocumentType,
  normalizeVietnameseText,
  extractKeywords,
  validateDocumentBinarySafety,
  inspectImageBufferSafety,
  inspectDocxZipSafety,
  extractTextFromBuffer,
  chunkDocumentText,
};
