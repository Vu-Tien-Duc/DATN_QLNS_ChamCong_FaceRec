// Chính sách phân loại tệp nhạy cảm và quyết định quyền truy cập tệp riêng tư (tách hoàn toàn khỏi adapter MinIO/Storage).
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { UNIT_LEADER_ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { PERMISSIONS, getEffectivePermissions } = require('../../config/permissions');
const ServiceError = require('../../utils/loiNghiepVu');

const FILE_SENSITIVITY_LEVELS = Object.freeze({
  PUBLIC: 'public',
  SENSITIVE_BIOMETRIC: 'sensitive_biometric',
  SENSITIVE_ATTENDANCE: 'sensitive_attendance',
  SENSITIVE_LEAVE: 'sensitive_leave',
  PRIVATE_PENDING: 'private_pending',
  RESTRICTED_INTERNAL: 'restricted_internal',
});

const AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const SAFE_INTERNAL_AVATAR_REGEX = /^\/api\/tai-tep\/tep\/avatar-[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)(?:\?v=\d+)?$/i;
const SAFE_HTTPS_URL_REGEX = /^https:\/\/[^\s<>"']+$/i;

// Kiểm tra và chuẩn hóa URL ảnh đại diện (chỉ chấp nhận tệp nội bộ prefix avatar- hoặc HTTPS hợp lệ)
const normalizeSafeAvatarUrl = (rawUrl) => {
  if (rawUrl === null || rawUrl === undefined) return null;
  if (typeof rawUrl !== 'string') {
    throw new ServiceError('Đường dẫn ảnh đại diện không hợp lệ.', 400);
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (
    trimmed.length > 500 ||
    (!SAFE_INTERNAL_AVATAR_REGEX.test(trimmed) && !SAFE_HTTPS_URL_REGEX.test(trimmed))
  ) {
    throw new ServiceError(
      'Đường dẫn ảnh đại diện không hợp lệ. Chỉ chấp nhận tệp ảnh đại diện (/api/tai-tep/tep/avatar-...) hoặc URL HTTPS.',
      400
    );
  }
  return trimmed;
};

// Phân loại tên tệp thành bucket prefix và mức độ nhạy cảm (chỉ avatar- được phép công khai)
const classifyFileByName = (safeFilename) => {
  const isFaceImage = safeFilename.startsWith('face-');
  const isAttendanceEvidence = safeFilename.startsWith('attendance-');
  const isAvatarImage = safeFilename.startsWith('avatar-');

  if (isAvatarImage) {
    return {
      category: 'avatar',
      objectKey: `avatars/${safeFilename}`,
      sensitivity: FILE_SENSITIVITY_LEVELS.PUBLIC,
    };
  }
  if (isFaceImage) {
    return {
      category: 'face',
      objectKey: `khuon_mat/${safeFilename}`,
      sensitivity: FILE_SENSITIVITY_LEVELS.SENSITIVE_BIOMETRIC,
    };
  }
  if (isAttendanceEvidence) {
    return {
      category: 'attendance_evidence',
      objectKey: `minh_chung/${safeFilename}`,
      sensitivity: FILE_SENSITIVITY_LEVELS.SENSITIVE_ATTENDANCE,
    };
  }
  return {
    category: 'attachment',
    objectKey: `tep_dinh_kem/${safeFilename}`,
    sensitivity: FILE_SENSITIVITY_LEVELS.SENSITIVE_LEAVE,
  };
};

// Kiểm tra người dùng hiện tại có quyền xem tệp riêng tư thuộc một chủ sở hữu (owner, role, phạm vi khoa, ủy quyền)
const canAccessScopedFile = async (
  currentUser,
  ownerId,
  { allowTccb = false, requireLeaveApprovalAuthority = false, checkDeanScope = isUserInDeanScope } = {}
) => {
  if (!currentUser || !currentUser.id) {
    return { allowed: false, message: 'Chưa xác thực người dùng.' };
  }
  const currentUserId = String(currentUser.id);

  if (hasAnyActiveRole(currentUser, ['admin', 'bgh'])) return { allowed: true };
  if (allowTccb && hasAnyActiveRole(currentUser, ['tccb'])) return { allowed: true };
  if (ownerId && String(ownerId) === currentUserId) return { allowed: true };

  if (hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES)) {
    if (requireLeaveApprovalAuthority) {
      const perms = getEffectivePermissions(currentUser);
      if (!perms.has(PERMISSIONS.DON_TU_DUYET_CAP_1)) {
        return {
          allowed: false,
          message: 'Phó đơn vị chưa được ủy quyền không có quyền xem tệp đính kèm đơn nghỉ phép của người khác.',
        };
      }
    }
    if (!ownerId) {
      return { allowed: false, message: 'Không xác định được chủ sở hữu tệp để kiểm tra phạm vi khoa.' };
    }
    const inScope = await checkDeanScope(currentUser, ownerId);
    return inScope
      ? { allowed: true }
      : { allowed: false, message: 'Bạn không có quyền xem tài liệu ngoài khoa.' };
  }

  return { allowed: false, message: 'Bạn không có quyền xem tài liệu của người khác.' };
};

// Điểm quyết định quyền duy nhất (Single Policy Enforcement Point) cho mọi loại tệp tải xuống
const authorizeDownloadPolicy = async (currentUser, policy, { checkDeanScope = isUserInDeanScope } = {}) => {
  if (!policy || !policy.access) {
    return { allowed: false, status: 403, message: 'Chính sách truy cập tệp không hợp lệ.' };
  }

  if (policy.access === 'public') {
    return { allowed: true };
  }

  if (!currentUser || !currentUser.id) {
    return { allowed: false, status: 401, message: 'Vui lòng đăng nhập để truy cập tệp này.' };
  }

  if (policy.access === 'face') {
    const decision = await canAccessScopedFile(currentUser, policy.ownerId, {
      allowTccb: true,
      checkDeanScope,
    });
    return decision.allowed
      ? { allowed: true }
      : { allowed: false, status: 403, message: 'Bạn không có quyền truy cập ảnh sinh trắc học này.' };
  }

  if (policy.access === 'restricted_admin') {
    if (hasAnyActiveRole(currentUser, ['admin', 'bgh'])) {
      return { allowed: true };
    }
    return { allowed: false, status: 403, message: 'Bạn không có quyền truy cập tệp nội bộ chưa liên kết này.' };
  }

  if (policy.access === 'pending_attachment') {
    const isUploader = policy.ownerId && String(currentUser.id) === String(policy.ownerId);
    if (isUploader || hasAnyActiveRole(currentUser, ['admin', 'bgh'])) {
      return { allowed: true };
    }
    return { allowed: false, status: 403, message: 'Bạn không có quyền xem trước tệp đính kèm tạm thời của người khác.' };
  }

  if (policy.access === 'attendance_evidence') {
    const decision = await canAccessScopedFile(currentUser, policy.ownerId, {
      allowTccb: true,
      checkDeanScope,
    });
    return decision.allowed ? { allowed: true } : { allowed: false, status: 403, message: decision.message };
  }

  if (policy.access === 'leave_attachment') {
    const decision = await canAccessScopedFile(currentUser, policy.ownerId, {
      allowTccb: false,
      requireLeaveApprovalAuthority: true,
      checkDeanScope,
    });
    return decision.allowed ? { allowed: true } : { allowed: false, status: 403, message: decision.message };
  }

  return { allowed: false, status: 403, message: 'Bạn không có quyền truy cập tệp này.' };
};

module.exports = {
  FILE_SENSITIVITY_LEVELS,
  AVATAR_MIME_TYPES,
  normalizeSafeAvatarUrl,
  classifyFileByName,
  canAccessScopedFile,
  authorizeDownloadPolicy,
};
