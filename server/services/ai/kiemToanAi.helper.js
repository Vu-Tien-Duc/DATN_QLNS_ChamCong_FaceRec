// Ghi nhật ký kiểm toán không chặn (non-blocking) cho các thao tác quản trị AI và Kho tài liệu RAG
const { NhatKyKiemToan } = require('../../models');

const createAiAuditLogger = ({ AuditModel = NhatKyKiemToan, logger = console } = {}) => {
  const logRagDocumentUpload = ({ document, currentUser, ip }) =>
    Promise.resolve(
      AuditModel.create({
        nguoi_thuc_hien_id: currentUser?.id || null,
        loai_chu_the: 'user',
        hanh_dong: 'UPLOAD_RAG_DOCUMENT',
        doi_tuong_id: String(document.id),
        loai_doi_tuong: 'tai_lieu_rag',
        dia_chi_ip: ip || '127.0.0.1',
        chi_tiet: {
          tieu_de: document.tieu_de,
          pham_vi: document.pham_vi,
          tong_so_doan: document.tong_so_doan,
          mo_hinh_embedding: document.mo_hinh_embedding,
        },
      })
    ).catch((err) => logger.error('[AI Service] Lỗi ghi audit upload RAG:', err.message));

  const logRagDocumentDelete = ({ deleted, currentUser, ip }) =>
    Promise.resolve(
      AuditModel.create({
        nguoi_thuc_hien_id: currentUser?.id || null,
        loai_chu_the: 'user',
        hanh_dong: 'DELETE_RAG_DOCUMENT',
        doi_tuong_id: String(deleted.deletedId),
        loai_doi_tuong: 'tai_lieu_rag',
        dia_chi_ip: ip || '127.0.0.1',
        chi_tiet: { tieu_de: deleted.tieu_de },
      })
    ).catch((err) => logger.error('[AI Service] Lỗi ghi audit delete RAG:', err.message));

  return {
    logRagDocumentUpload,
    logRagDocumentDelete,
  };
};

const defaultAiAuditLogger = createAiAuditLogger();

module.exports = {
  createAiAuditLogger,
  defaultAiAuditLogger,
};
