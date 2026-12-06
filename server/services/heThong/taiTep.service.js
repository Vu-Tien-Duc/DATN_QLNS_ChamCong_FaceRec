// Adapter lưu trữ tệp lên Object Storage, tra cứu chủ sở hữu từ DB và đọc stream có phân biệt lỗi 404 vs 503.
const crypto = require('crypto');
const path = require('path');
const { Op } = require('sequelize');
const { EXTENSIONS_BY_MIME_TYPE } = require('../../middlewares/taiTep.middleware');
const { createStorageAdapter } = require('../../seams/storage.seam');
const { createCacheAdapter } = require('../../seams/cache.seam');
const defaultModels = require('../../models');
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  FILE_SENSITIVITY_LEVELS,
  AVATAR_MIME_TYPES,
  normalizeSafeAvatarUrl,
  classifyFileByName,
  canAccessScopedFile,
  authorizeDownloadPolicy,
} = require('./chinhSachQuyenTep.helper');

const PENDING_UPLOAD_OWNER_PREFIX = 'UPLOAD_OWNER:';

// Phân biệt lỗi không tìm thấy tệp (404) với lỗi hạ tầng lưu trữ không khả dụng (503)
const isStorageNotFoundError = (err) => {
  const code = String(err?.code || err?.Code || err?.errorCode || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  const status = Number(err?.statusCode || err?.status || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 404 ||
    code === 'nosuchkey' ||
    code === 'notfound' ||
    code === 'enoent' ||
    name === 'nosuchkey' ||
    msg.includes('not found') ||
    msg.includes('specified key does not exist')
  );
};

const createFileStorageService = ({
  storage = createStorageAdapter(),
  cache = createCacheAdapter(),
  models = defaultModels,
  checkDeanScope = isUserInDeanScope,
} = {}) => {
  const { MauKhuonMat, DonNghiPhep, LuotQuetChamCong } = models;

  // Lưu tệp đính kèm tải lên lên Storage và ghi nhận chủ sở hữu tạm thời để người tải xem trước an toàn
  const saveUploadedAttachment = async (file, userId = 'anonymous') => {
    const buffer = file.buffer;
    const mime = String(file.mimetype || '').toLowerCase();
    const allowedExtensions = EXTENSIONS_BY_MIME_TYPE[file.mimetype];
    const originalExt = path.extname(file.originalname).toLowerCase();
    const extension = allowedExtensions?.includes(originalExt)
      ? originalExt
      : allowedExtensions
        ? allowedExtensions[0]
        : originalExt || '.bin';
    const isAvatarUpload = file.fieldname === 'avatar' && AVATAR_MIME_TYPES.has(mime);
    const filename = `${isAvatarUpload ? 'avatar' : 'attachment'}-${crypto.randomUUID()}${extension}`;

    const objectKey = isAvatarUpload ? `avatars/${filename}` : `tep_dinh_kem/${filename}`;
    const uploadResult = await storage.putObject(objectKey, buffer, file.mimetype, {
      originalName: encodeURIComponent(file.originalname),
      uploadedBy: userId,
      ...(isAvatarUpload ? { category: 'avatar' } : {}),
    });

    if (!isAvatarUpload && userId && userId !== 'anonymous') {
      await cache.set(`${PENDING_UPLOAD_OWNER_PREFIX}${filename}`, String(userId), 86400).catch(() => {});
    }

    return {
      filename,
      fileUrl: `/api/tai-tep/tep/${filename}`,
      storage: uploadResult.storage,
      size: buffer.length,
    };
  };

  // Xác định bucket prefix, độ nhạy cảm và chủ sở hữu tệp để làm đầu vào cho lớp quyết định quyền
  const resolveDownloadPolicy = async (safeFilename) => {
    const { category, objectKey, sensitivity } = classifyFileByName(safeFilename);

    if (category === 'avatar') {
      return { objectKey, access: 'public', sensitivity };
    }

    const likePattern = `%${safeFilename}%`;
    if (category === 'attendance_evidence') {
      const punchLog = await LuotQuetChamCong.findOne({
        where: { anh_minh_chung: { [Op.like]: likePattern } },
        attributes: ['id', 'nguoi_dung_id'],
      });
      return {
        objectKey,
        access: 'attendance_evidence',
        sensitivity,
        ownerId: punchLog?.nguoi_dung_id ? String(punchLog.nguoi_dung_id) : null,
      };
    }

    if (category === 'face') {
      const faceTemplate = await MauKhuonMat.findOne({
        where: { anh_dai_dien: { [Op.like]: likePattern } },
        attributes: ['id', 'nguoi_dung_id'],
      });
      return {
        objectKey,
        access: 'face',
        sensitivity,
        ownerId: faceTemplate ? String(faceTemplate.nguoi_dung_id) : null,
      };
    }

    const leaveRequest = await DonNghiPhep.findOne({
      where: { tep_dinh_kem: { [Op.like]: likePattern } },
      attributes: ['id', 'nguoi_dung_id'],
    });
    if (!leaveRequest) {
      if (safeFilename.startsWith('attachment-')) {
        const pendingOwnerId = await cache.get(`${PENDING_UPLOAD_OWNER_PREFIX}${safeFilename}`).catch(() => null);
        if (pendingOwnerId) {
          return {
            objectKey,
            access: 'pending_attachment',
            sensitivity: FILE_SENSITIVITY_LEVELS.PRIVATE_PENDING,
            ownerId: String(pendingOwnerId),
          };
        }
      }
      return {
        objectKey,
        access: 'restricted_admin',
        sensitivity: FILE_SENSITIVITY_LEVELS.RESTRICTED_INTERNAL,
      };
    }

    return {
      objectKey,
      access: 'leave_attachment',
      sensitivity,
      ownerId: String(leaveRequest.nguoi_dung_id),
    };
  };

  // Đọc stream object từ Storage và phân biệt rạch ròi 404 (không tồn tại) vs 503 (hạ tầng lỗi)
  const readStoredFileStream = async (objectKey) => {
    try {
      return await storage.getObjectStream(objectKey);
    } catch (err) {
      if (isStorageNotFoundError(err)) {
        throw new ServiceError(
          'Không tìm thấy tệp trên hệ thống lưu trữ Object Storage.',
          404,
          'FILE_NOT_FOUND'
        );
      }
      throw new ServiceError(
        'Hệ thống lưu trữ Object Storage tạm thời không khả dụng.',
        503,
        'STORAGE_UNAVAILABLE'
      );
    }
  };

  const canAccessLeaveAttachment = (currentUser, ownerId) =>
    canAccessScopedFile(currentUser, ownerId, {
      allowTccb: false,
      requireLeaveApprovalAuthority: true,
      checkDeanScope,
    });

  const canAccessAttendanceEvidence = (currentUser, ownerId) =>
    canAccessScopedFile(currentUser, ownerId, { allowTccb: true, checkDeanScope });

  const canAccessFaceImage = (currentUser, ownerId) =>
    canAccessScopedFile(currentUser, ownerId, { allowTccb: true, checkDeanScope });

  const authorizePolicy = (currentUser, policy) =>
    authorizeDownloadPolicy(currentUser, policy, { checkDeanScope });

  return {
    FILE_SENSITIVITY_LEVELS,
    normalizeSafeAvatarUrl,
    classifyFileByName,
    saveUploadedAttachment,
    resolveDownloadPolicy,
    readStoredFileStream,
    authorizeDownloadPolicy: authorizePolicy,
    canAccessLeaveAttachment,
    canAccessAttendanceEvidence,
    canAccessFaceImage,
  };
};

const defaultService = createFileStorageService();

module.exports = {
  ...defaultService,
  createFileStorageService,
  isStorageNotFoundError,
};
