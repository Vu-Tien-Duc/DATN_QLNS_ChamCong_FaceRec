// Phân loại chế độ AI, phân tích ý định RAG và tạo phản hồi dự phòng ngoại tuyến.

const normalizeSearchText = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const SUPPORTED_MODES = {
  hr_work: {
    id: 'hr_work',
    name: 'Tra cứu việc trường',
    description: 'Tra cứu lịch dạy, số ngày phép, giờ chấm công và quy chế Đại học Nguyễn Trãi',
    icon: 'SchoolOutlined',
  },
  research: {
    id: 'research',
    name: 'Nghiên cứu & Học thuật',
    description: 'Gợi ý ý tưởng NCKH, soạn đề cương chi tiết học phần, ngân hàng câu hỏi Bloom',
    icon: 'BookOutlined',
  },
  survey: {
    id: 'survey',
    name: 'Soạn bảng hỏi & Khảo sát',
    description: 'Thiết kế phiếu khảo sát ý kiến sinh viên, form đánh giá chất lượng Likert 5 điểm',
    icon: 'FormOutlined',
  },
  rag_doc: {
    id: 'rag_doc',
    name: 'Tài liệu (RAG)',
    description: 'Hỏi đáp theo tài liệu PDF/Word đã lưu, trích xuất ảnh & tóm tắt văn bản',
    icon: 'FileTextOutlined',
  },
  general: {
    id: 'general',
    name: 'Hỏi đáp mở rộng',
    description: 'Trợ lý đa năng giải đáp kiến thức công nghệ, lập trình và đời sống ngoài nghề',
    icon: 'BulbOutlined',
  },
};

// Phân loại xem câu hỏi có cần tra cứu Kho tài liệu RAG nội bộ hay hỏi quy chế/chính sách trường không
const isCodingOrPureTechTask = (norm = '') => {
  const isAcademicSyllabusOrSurvey =
    /\b(nckh|nghien cuu khoa hoc|de cuong|bloom|apa|ieee|clo|plo|luan van|bai bao khoa hoc|hoc phan|khao sat|likert)\b/.test(
      norm
    );
  if (isAcademicSyllabusOrSurvey) return false;

  const hasCodingSignal =
    /\b(viet chuong trinh|lap trinh|code|ma nguon|ham |function |class |vong lap|con tro|pointer|thuat toan|debug|sua loi|typescript|javascript|python|java|c\+\+|ngon ngu c|sql|react|html|css|bai toan|chung minh)\b/.test(
      norm
    );
  const mentionsSchoolPolicy = /\b(theo quy che|theo quy dinh|quy che truong|noi quy|cua truong|dai hoc nguyen trai|trong tai lieu|kho rag)\b/.test(
    norm
  );
  return hasCodingSignal && !mentionsSchoolPolicy;
};

const classifyRagIntent = (prompt = '', history = []) => {
  const norm = normalizeSearchText(prompt);
  if (!norm) {
    return {
      shouldQueryRag: false,
      asksInternalRegulation: false,
      asksExplicitDocReference: false,
      effectiveRagQuery: '',
    };
  }

  // Phát hiện bài tập lập trình / toán thuần túy (kể cả chứa từ khóa như "tính số ngày nghỉ phép" trong đề bài C)
  if (isCodingOrPureTechTask(norm)) {
    return {
      shouldQueryRag: false,
      asksInternalRegulation: false,
      asksExplicitDocReference: false,
      effectiveRagQuery: prompt,
    };
  }

  // Hỗ trợ câu hỏi nối tiếp ngữ cảnh hội thoại (vd: "Quy định này nằm ở văn bản nào?")
  const isContextualFollowUp =
    /\b(nay|do|vua roi|van ban nao|tai lieu nao|nam o dau|nam o|o van ban)\b/.test(norm) &&
    norm.split(' ').length <= 12;

  let effectiveRagQuery = prompt;
  if (isContextualFollowUp && Array.isArray(history) && history.length > 0) {
    const prevUserTurns = history
      .filter((h) => h && h.role === 'user' && typeof h.content === 'string' && h.content.trim())
      .slice(-2)
      .map((h) => h.content.trim());
    if (prevUserTurns.length > 0) {
      effectiveRagQuery = prevUserTurns.join(' ');
    }
  }

  const combinedNorm = normalizeSearchText(`${prompt} ${effectiveRagQuery}`);

  const asksExplicitDocReference =
    /\b(trong tai lieu|tai lieu nay|file nay|van ban nay|van ban nao|tai lieu nao|tom tat tai lieu|tom tat file|rut gon tai lieu|theo tai lieu|trong kho rag|dinh kem)\b/.test(
      combinedNorm
    );
  const asksGeneralPolicyOrReg =
    /\b(quy che|quy dinh|noi quy|thong tu|nghi dinh|van ban|chinh sach|che do|thai san|nghi thai san|bao nhieu ngay|dieu khoan|giang vien duoc|can bo duoc|nghi phep nam|di muon|ve som|gio chuan|vuot gio|phu cap|nang bac|thinh giang|cua truong|nha truong|dai hoc nguyen trai|ntu)\b/.test(
      combinedNorm
    );
  const isPersonalLiveLookup =
    /\b(hom nay|tuan nay|lich day|thoi khoa bieu|toi con|cua toi|cham cong hom nay|gio vao|gio ra|phieu luong thang)\b/.test(
      norm
    );
  const hasExplicitRegWord = /\b(quy che|quy dinh|noi quy|thong tu|nghi dinh|van ban|chinh sach|che do|tai lieu)\b/.test(
    combinedNorm
  );

  const asksInternalRegulation = asksGeneralPolicyOrReg && (!isPersonalLiveLookup || hasExplicitRegWord);
  const shouldQueryRag =
    asksExplicitDocReference ||
    asksGeneralPolicyOrReg ||
    /\b(tai lieu|bieu mau|quy trinh|bo mon|giang day|huong dan|de cuong chi tiet)\b/.test(combinedNorm);

  return {
    shouldQueryRag,
    asksInternalRegulation,
    asksExplicitDocReference,
    effectiveRagQuery,
  };
};

// Tự động phân tích nội dung câu hỏi & tệp đính kèm để chọn chế độ AI phù hợp nhất
const isHrWorkPrompt = (norm = '') =>
  /\b(lich day|lich giang|thoi khoa bieu|ca day|phong hoc|ngay phep|nghi phep|so phep|han muc|cham cong|diem danh|di muon|ve som|tan ca|vao ca|bang luong|phieu luong|quy che|noi quy|nhan su|ho so|don nghi|day bu|doi ca|giai trinh|toi con|cua toi|cua thay|cua co)\b/.test(
    norm
  );

const detectAutoAiMode = ({
  prompt = '',
  history = [],
  hasImageAttachment = false,
  inlineDocument = null,
  hasSelectedDocs = false,
  hasRagChunks = false,
}) => {
  if (hasImageAttachment || Boolean(inlineDocument?.text) || Boolean(inlineDocument?.isScannedPdf)) {
    return 'rag_doc';
  }
  const norm = normalizeSearchText(prompt);
  if (isCodingOrPureTechTask(norm)) {
    return 'general';
  }
  const ragIntent = classifyRagIntent(prompt, history);
  if (hasRagChunks && (ragIntent.asksExplicitDocReference || ragIntent.asksInternalRegulation || hasSelectedDocs)) {
    return 'rag_doc';
  }
  if (/\b(khao sat|bang hoi|phieu lay y kien|likert|muc do hai long)\b/.test(norm)) {
    return 'survey';
  }
  if (/\b(nckh|nghien cuu khoa hoc|de cuong|bloom|apa|ieee|clo|plo|luan van|bai bao khoa hoc|tong quan nghien cuu)\b/.test(norm)) {
    return 'research';
  }
  if (isHrWorkPrompt(norm)) {
    return 'hr_work';
  }
  return 'general';
};

// Trả lời dự phòng nội bộ khi chưa kết nối được API AI ngoài (tuyệt đối không bịa quy chế hay số liệu)
const getSmartMockReply = ({
  prompt,
  mode,
  mockContext,
  ragChunks = [],
  inlineDocument = null,
  hasImageAttachment = false,
  ragMissingEvidence = false,
}) => {
  const lower = String(prompt || '').toLowerCase();

  // 1. Ưu tiên trả lời nếu có ảnh đính kèm nhưng chưa kết nối được Gemini Vision
  if (hasImageAttachment || inlineDocument?.isScannedPdf) {
    return `**[Chế độ dự phòng ngoại tuyến]** Tính năng **đọc chữ từ ảnh (OCR) & PDF scan** yêu cầu **Gemini Vision API** (\`GEMINI_API_KEY\` hợp lệ). Vui lòng kiểm tra kết nối API AI hoặc thử lại sau.`;
  }

  // 2. Nếu có tài liệu PDF/Word gửi trực tiếp trong ô chat -> Phân tích & rút gọn sơ bộ offline
  if (inlineDocument && inlineDocument.text) {
    const paragraphs = inlineDocument.text
      .split(/\n{2,}|\n/)
      .map((p) => p.trim())
      .filter((p) => p.length > 20)
      .slice(0, 5);

    const previewBullets =
      paragraphs.length > 0
        ? paragraphs.map((p, idx) => `${idx + 1}. ${p.slice(0, 260)}${p.length > 260 ? '...' : ''}`).join('\n')
        : inlineDocument.text.slice(0, 500);

    return `### Nội dung trích xuất từ **${inlineDocument.fileName}** (${inlineDocument.text.length.toLocaleString('vi-VN')} ký tự)\n\n${previewBullets}`;
  }

  // 3. Nếu truy xuất được đoạn RAG từ Kho tài liệu -> Hiển thị trích dẫn trực tiếp
  if (Array.isArray(ragChunks) && ragChunks.length > 0) {
    const excerpts = ragChunks
      .map((chunk, idx) => {
        const pageInfo = chunk.so_trang_uoc_luong ? `Trang ${chunk.so_trang_uoc_luong}` : `Đoạn #${(chunk.thu_tu ?? idx) + 1}`;
        return `**${idx + 1}. Nguồn: ${chunk.title} (${pageInfo})**\n> ${chunk.noi_dung.slice(0, 420)}${chunk.noi_dung.length > 420 ? '...' : ''}`;
      })
      .join('\n\n');

    return `### Trích đoạn từ Kho Tài Liệu RAG (${ragChunks.length} kết quả)\n\n${excerpts}`;
  }

  if (ragMissingEvidence) {
    return `**[Chế độ dự phòng ngoại tuyến]** Hiện chưa tìm thấy căn cứ trong Kho tài liệu nội bộ (RAG) của trường cho nội dung này, và API AI ngoài tạm thời không khả dụng. Vui lòng liên hệ Phòng Tổ chức - Hành chính hoặc Phòng Đào tạo để xác minh.`;
  }

  if (mode === 'rag_doc') {
    return `**[Chế độ dự phòng ngoại tuyến]** Chưa có nội dung tài liệu khớp với yêu cầu trong Kho tài liệu RAG.`;
  }

  if (mode === 'hr_work') {
    if (mockContext?.forbiddenTargetName) {
      return `Truy cập bị từ chối: Tài khoản hiện tại không có quyền xem dữ liệu cá nhân (lịch dạy, ngày phép, chấm công) của **${mockContext.forbiddenTargetName}**.`;
    }
    if (mockContext?.notFoundTargetQuery) {
      return `Không tìm thấy cán bộ khớp với tên hoặc mã **"${mockContext.notFoundTargetQuery}"** trên hệ thống.`;
    }

    const subjectCtx = mockContext?.targetStaff || mockContext;
    const isDelegatedLookup = Boolean(mockContext?.targetStaff);
    const subjectLabel = isDelegatedLookup
      ? `**${subjectCtx.user.ho_ten}** (${subjectCtx.user.ma_can_bo} • ${subjectCtx.user.don_vi})`
      : 'cá nhân';

    if (lower.includes('lịch') || lower.includes('dạy') || lower.includes('tiết') || lower.includes('phòng')) {
      if (subjectCtx?.todaySchedules && subjectCtx.todaySchedules.length > 0) {
        const details = subjectCtx.todaySchedules
          .map((s, idx) => `${idx + 1}. **${s.ten_mon}** (${s.ma_mon}) — Phòng **${s.phong}** [${s.gio}]`)
          .join('\n');
        return `Lịch giảng dạy hôm nay (${subjectCtx.todayDate}) của ${subjectLabel} (**${subjectCtx.todaySchedules.length} ca**):\n\n${details}`;
      }
      if (subjectCtx) {
        return `Hôm nay (${subjectCtx.todayDate || 'hiện tại'}), ${subjectLabel} **không có lịch dạy** trên hệ thống.`;
      }
    }

    if (lower.includes('phép') || lower.includes('nghỉ') || lower.includes('hạn mức')) {
      if (subjectCtx?.leaves) {
        return `Quỹ phép năm của ${subjectLabel}:\n- Hạn mức: **${subjectCtx.leaves.quota} ngày**\n- Đã dùng: **${subjectCtx.leaves.used} ngày**\n- Còn lại: **${subjectCtx.leaves.remaining} ngày**`;
      }
      return `**[Chế độ dự phòng ngoại tuyến]** Không trích xuất được số liệu quỹ phép năm từ CSDL cho tài khoản này và chưa có kết nối AI ngoài. Vui lòng thử lại sau hoặc kiểm tra tại mục **Đơn nghỉ phép**.`;
    }

    if (lower.includes('chấm công') || lower.includes('điểm danh') || lower.includes('giờ vào') || lower.includes('giờ ra')) {
      if (subjectCtx?.attendance) {
        return `Chấm công hôm nay (${subjectCtx.todayDate}) của ${subjectLabel}:\n- Giờ vào: **${subjectCtx.attendance.thoi_gian_vao}**\n- Giờ ra: **${subjectCtx.attendance.thoi_gian_ra}**\n- Đi muộn: **${subjectCtx.attendance.di_muon_phut} phút**`;
      }
      if (subjectCtx) {
        return `Hôm nay chưa có lượt chấm công của ${subjectLabel}.`;
      }
    }

    if (isDelegatedLookup && subjectCtx) {
      return `Tổng hợp hôm nay (${subjectCtx.todayDate}) — ${subjectLabel}:\n- Lịch dạy: **${subjectCtx.todaySchedules?.length || 0} ca**\n- Phép còn lại: **${subjectCtx.leaves?.remaining ?? 0}/${subjectCtx.leaves?.quota ?? 12} ngày**\n- Chấm công: ${subjectCtx.attendance ? `Vào ${subjectCtx.attendance.thoi_gian_vao} • Ra ${subjectCtx.attendance.thoi_gian_ra}` : 'Chưa ghi nhận'}`;
    }

    return `**[Chế độ dự phòng ngoại tuyến]** Toàn bộ API AI ngoài hiện không khả dụng và chưa có kết quả CSDL/RAG trực tiếp cho câu hỏi *"${prompt}"*. Vui lòng thử lại sau ít phút.`;
  }

  return `**[Chế độ dự phòng ngoại tuyến]** Các kết nối AI ngoài hiện tạm thời không khả dụng (lỗi mạng hoặc hết hạn mức) nên hệ thống chưa thể tạo câu trả lời cho *"${prompt}"*. Vui lòng thử lại sau ít phút hoặc kiểm tra API Key tại Cài đặt hệ thống.`;
};

module.exports = {
  normalizeSearchText,
  SUPPORTED_MODES,
  classifyRagIntent,
  detectAutoAiMode,
  isCodingOrPureTechTask,
  isHrWorkPrompt,
  getSmartMockReply,
};
