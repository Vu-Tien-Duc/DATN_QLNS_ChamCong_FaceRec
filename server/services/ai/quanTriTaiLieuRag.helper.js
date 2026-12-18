// Liệt kê, thống kê phân đoạn, đọc tệp gốc từ MinIO và xóa an toàn tài liệu RAG (SQL Server <-> MinIO).
const { Op } = require('sequelize');
const { sequelize } = require('../../config/db');
const minioStorage = require('../../config/minio');
const { TaiLieuRag, PhanDoanTaiLieu, NguoiDung } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const ServiceError = require('../../utils/loiNghiepVu');
const { ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { getDefaultEmbeddingModel } = require('./nhaCungCapAi.service');

const INSTITUTIONAL_UPLOAD_ROLES = new Set([ROLES.ADMIN, ROLES.BGH, ROLES.TCCB, ROLES.DAO_TAO]);
const RAG_PENDING_DELETE_STATUSES = ['pending_delete', 'delete_failed'];

const canManageSchoolDocuments = (user) =>
  hasAnyActiveRole(user, Array.from(INSTITUTIONAL_UPLOAD_ROLES));

const canUserAccessDocument = (doc, user) => {
  if (!doc) return false;
  if (doc.pham_vi === 'toan_truong') return true;
  return Boolean(user?.id && String(doc.nguoi_tai_id) === String(user.id));
};

// Gộp thống kê tổng số đoạn, số đoạn có vector và tổng số từ bằng 1 câu GROUP BY SQL
const enrichDocumentsWithStats = async (docs = []) => {
  if (!Array.isArray(docs) || docs.length === 0) return [];
  const docIds = docs.map((d) => String(d.id));
  const statsRows = await PhanDoanTaiLieu.findAll({
    where: { tai_lieu_id: { [Op.in]: docIds } },
    attributes: [
      'tai_lieu_id',
      [sequelize.fn('COUNT', sequelize.col('id')), 'tong_so_doan'],
      [sequelize.fn('COUNT', sequelize.col('vector_embedding')), 'so_doan_vector'],
      [sequelize.fn('SUM', sequelize.col('so_tu')), 'tong_so_tu'],
    ],
    group: ['tai_lieu_id'],
    raw: true,
  });

  const statsMap = new Map(statsRows.map((row) => [String(row.tai_lieu_id), row]));
  const embeddingModel = getDefaultEmbeddingModel();

  return docs.map((doc) => {
    const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
    const stat = statsMap.get(String(plain.id));
    const chunkCount = Number(stat?.tong_so_doan || 0);
    const vectorCount = Number(stat?.so_doan_vector || 0);
    const totalWords = Number(stat?.tong_so_tu || 0);

    return {
      ...plain,
      tong_so_doan: plain.tong_so_doan ?? chunkCount,
      tong_ky_tu: plain.tong_ky_tu ?? totalWords * 5,
      phuong_thuc_trich_xuat: plain.phuong_thuc_trich_xuat || 'text_parser',
      mo_hinh_embedding: plain.mo_hinh_embedding || (vectorCount > 0 ? embeddingModel : 'keyword_only'),
    };
  });
};


const listDocuments = async (nguoi_dung_id) => {
  const orConditions = [{ pham_vi: 'toan_truong' }];
  if (nguoi_dung_id && isValidUuid(String(nguoi_dung_id))) {
    orConditions.push({ nguoi_tai_id: String(nguoi_dung_id) });
  }

  const docs = await TaiLieuRag.findAll({
    where: {
      trang_thai: { [Op.in]: ['san_sang', 'loi'] },
      [Op.or]: orConditions,
    },
    include: [{ model: NguoiDung, as: 'nguoi_tai', attributes: ['id', 'ho_ten', 'vai_tro_chinh'] }],
    order: [
      ['pham_vi', 'DESC'],
      ['tao_luc', 'DESC'],
    ],
  });

  return enrichDocumentsWithStats(docs);
};

// Lấy chi tiết 1 tài liệu RAG kèm danh sách phân đoạn nội dung
const getDocumentById = async (tai_lieu_id, currentUser, options = {}) => {
  if (!tai_lieu_id || !isValidUuid(String(tai_lieu_id))) {
    throw new ServiceError('ID tài liệu không hợp lệ.', 400, 'INVALID_ID');
  }

  const doc = await TaiLieuRag.findByPk(String(tai_lieu_id), {
    include: [{ model: NguoiDung, as: 'nguoi_tai', attributes: ['id', 'ho_ten', 'vai_tro_chinh'] }],
  });

  if (!doc || RAG_PENDING_DELETE_STATUSES.includes(doc.trang_thai)) {
    throw new ServiceError('Không tìm thấy tài liệu trong kho tri thức AI.', 404, 'DOCUMENT_NOT_FOUND');
  }

  if (!canUserAccessDocument(doc, currentUser)) {
    throw new ServiceError('Bạn không có quyền truy cập tài liệu cá nhân này.', 403, 'FORBIDDEN');
  }

  const requestedLimit = Number(options.limit);
  const chunkLimit = Number.isFinite(requestedLimit) && requestedLimit > 0
    ? Math.min(200, Math.floor(requestedLimit))
    : 50;

  const [previewChunks, [enrichedDoc]] = await Promise.all([
    PhanDoanTaiLieu.findAll({
      where: { tai_lieu_id: doc.id },
      attributes: ['id', 'thu_tu', 'noi_dung_chunk', 'so_tu'],
      order: [['thu_tu', 'ASC']],
      limit: chunkLimit,
    }),
    enrichDocumentsWithStats([doc]),
  ]);

  return {
    ...enrichedDoc,
    xem_truoc_phan_doan: previewChunks,
  };
};

// Đọc luồng tệp gốc tài liệu RAG từ MinIO/S3 (kèm fallback cục bộ) theo đúng quyền truy cập
const getDocumentFile = async (tai_lieu_id, currentUser) => {
  if (!tai_lieu_id || !isValidUuid(String(tai_lieu_id))) {
    throw new ServiceError('ID tài liệu không hợp lệ.', 400, 'INVALID_ID');
  }

  const doc = await TaiLieuRag.findByPk(String(tai_lieu_id));
  if (!doc || RAG_PENDING_DELETE_STATUSES.includes(doc.trang_thai)) {
    throw new ServiceError('Không tìm thấy tài liệu trong kho tri thức AI.', 404, 'DOCUMENT_NOT_FOUND');
  }

  if (!canUserAccessDocument(doc, currentUser)) {
    throw new ServiceError('Bạn không có quyền truy cập tài liệu cá nhân này.', 403, 'FORBIDDEN');
  }

  if (!doc.duong_dan || !String(doc.duong_dan).startsWith('tai_lieu_rag/')) {
    throw new ServiceError(
      'Tài liệu này được nạp trước khi bật lưu tệp gốc lên MinIO. Vui lòng tải lên lại tệp nếu cần xem/tải bản gốc.',
      404,
      'ORIGINAL_FILE_NOT_FOUND'
    );
  }

  try {
    const fileStream = await minioStorage.getObjectStream(doc.duong_dan);
    return { doc, fileStream };
  } catch {
    throw new ServiceError('Không tìm thấy tệp gốc trên hệ thống lưu trữ MinIO.', 404, 'ORIGINAL_FILE_NOT_FOUND');
  }
};

const updateDocDeleteState = async (doc, fields, options = {}) => {
  Object.assign(doc, fields);
  if (typeof doc.save === 'function') {
    await doc.save(options);
    return;
  }
  await TaiLieuRag.update(fields, { where: { id: doc.id }, ...options });
};

// Xóa tệp vật lý trên MinIO trước rồi mới xóa hẳn bản ghi DB; nếu lỗi MinIO thì gắn delete_failed để cron dọn lại
const finalizeSingleRagDeletion = async (doc) => {
  const storedPath = doc.duong_dan;
  if (storedPath && String(storedPath).startsWith('tai_lieu_rag/')) {
    try {
      await minioStorage.deleteObject(storedPath, { strict: true });
    } catch (storageErr) {
      await updateDocDeleteState(doc, {
        trang_thai: 'delete_failed',
        thong_bao_loi: String(storageErr?.message || storageErr).slice(0, 500),
      }).catch((err) => console.warn('[AI RAG] Không thể cập nhật trạng thái delete_failed:', err?.message || err));
      return { storageDeleted: false, status: 'delete_failed' };
    }
  }

  await PhanDoanTaiLieu.destroy({ where: { tai_lieu_id: doc.id } }).catch(() => {});
  if (typeof doc.destroy === 'function') {
    await doc.destroy();
  } else {
    await TaiLieuRag.destroy({ where: { id: doc.id } });
  }
  return { storageDeleted: true, status: 'deleted' };
};

// Xóa tài liệu nhất quán SQL Server <-> MinIO (pending_delete -> xóa MinIO -> hủy bản ghi DB; nếu lỗi giữ delete_failed để dọn lại)
const deleteDocument = async (tai_lieu_id, currentUser) => {
  if (!tai_lieu_id || !isValidUuid(String(tai_lieu_id))) {
    throw new ServiceError('ID tài liệu không hợp lệ.', 400, 'INVALID_ID');
  }

  const doc = await TaiLieuRag.findByPk(String(tai_lieu_id));
  if (!doc) {
    throw new ServiceError('Không tìm thấy tài liệu để xóa.', 404, 'DOCUMENT_NOT_FOUND');
  }

  if (!canManageSchoolDocuments(currentUser)) {
    throw new ServiceError(
      'Chỉ Admin, Ban Giám hiệu hoặc cán bộ TCCB/Đào tạo mới có quyền xóa tài liệu khỏi Kho tri thức RAG.',
      403,
      'FORBIDDEN'
    );
  }

  const isOwner = currentUser?.id && String(doc.nguoi_tai_id) === String(currentUser.id);
  const canDelete = doc.pham_vi === 'toan_truong' || isOwner;

  if (!canDelete) {
    throw new ServiceError('Bạn không có quyền xóa tài liệu cá nhân của người khác.', 403, 'FORBIDDEN');
  }

  await runInTransaction(async (transaction) => {
    await updateDocDeleteState(
      doc,
      { trang_thai: 'pending_delete', thong_bao_loi: null },
      { transaction }
    );
    await PhanDoanTaiLieu.destroy({ where: { tai_lieu_id: doc.id }, transaction });
  });

  const outcome = await finalizeSingleRagDeletion(doc);
  if (!outcome.storageDeleted) {
    console.warn(`[AI RAG] Xóa tệp MinIO cho tài liệu ${doc.id} tạm thất bại, đã chuyển trạng thái delete_failed để thử lại nền.`);
  }

  return {
    deletedId: String(doc.id),
    tieu_de: doc.tieu_de,
    storageDeleted: outcome.storageDeleted,
    status: outcome.status,
  };
};

// Tác vụ nền dọn lại các tài liệu kẹt ở pending_delete / delete_failed sau sự cố MinIO
const retryPendingRagDeletions = async ({ limit = 50 } = {}) => {
  const pendingDocs = await TaiLieuRag.findAll({
    where: { trang_thai: { [Op.in]: RAG_PENDING_DELETE_STATUSES } },
    order: [['cap_nhat_luc', 'ASC']],
    limit,
  });
  let deleted = 0;
  let failed = 0;
  for (const doc of pendingDocs) {
    const outcome = await finalizeSingleRagDeletion(doc);
    if (outcome.storageDeleted) deleted += 1;
    else failed += 1;
  }
  return { total: pendingDocs.length, deleted, failed };
};


module.exports = {
  RAG_PENDING_DELETE_STATUSES,
  canManageSchoolDocuments,
  canUserAccessDocument,
  enrichDocumentsWithStats,
  listDocuments,
  getDocumentById,
  getDocumentFile,
  deleteDocument,
  retryPendingRagDeletions,
};
