// Chuẩn hóa dữ liệu đầu vào HTTP, kiểm tra vai trò và phạm vi đối tượng chấm công (tách khỏi controller để giữ controller mỏng).
const { ServiceError } = require('../../utils/thoiGianChamCong.utils');
const {
  assertValidGpsCoordinates,
  assertReliableGpsAccuracy,
  normalizeAttendanceAction,
} = require('../../utils/chamCongDauVao.utils');
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { hasAnyActiveRole, UNIT_LEADER_ROLES } = require('../../utils/vaiTro.utils');

const NON_ATTENDANCE_ROLES = ['admin', 'bgh'];
const KIOSK_QR_ROLES = ['admin'];

// Chặn tài khoản thuộc vai trò không chấm công cá nhân (VD: Quản trị viên IT / Kiểm toán)
const assertPersonalAttendanceAllowed = (
  user,
  message = 'Tài khoản Quản trị viên IT / Ban Giám Hiệu không thực hiện chấm công cá nhân.',
  errorCode = 'ATTENDANCE_ROLE_FORBIDDEN'
) => {
  if (hasAnyActiveRole(user, NON_ATTENDANCE_ROLES)) {
    throw new ServiceError(message, 403, errorCode);
  }
};

// Kiểm tra quyền phát mã QR điểm danh động
const assertDynamicQrGenerationAllowed = (user) => {
  if (user && !hasAnyActiveRole(user, KIOSK_QR_ROLES)) {
    throw new ServiceError('Bạn không có quyền phát mã QR điểm danh động.', 403, 'QR_GENERATE_FORBIDDEN');
  }
};

// Xác định người dùng mục tiêu và kiểm tra phạm vi lãnh đạo đơn vị khi xem/chấm công hộ
const resolveAttendanceTarget = async (user, requestedUserId, scopeChecker = isUserInDeanScope) => {
  const isTopAdmin = hasAnyActiveRole(user, ['admin', 'bgh']);
  const isAdminOrLeader = isTopAdmin || hasAnyActiveRole(user, UNIT_LEADER_ROLES);
  const selfUserId = user.id;
  const targetUserId = isAdminOrLeader && requestedUserId ? requestedUserId : selfUserId;

  if (requestedUserId && isAdminOrLeader && String(targetUserId) !== String(selfUserId) && !isTopAdmin) {
    const inScope = await scopeChecker(user, targetUserId);
    if (!inScope) {
      throw new ServiceError('Bạn chỉ có quyền chấm công hộ cho nhân sự trong phạm vi đơn vị quản lý.', 403);
    }
  }

  return { targetUserId, isAdminOrLeader };
};

// Chuẩn hóa tọa độ GPS từ body (hỗ trợ vi_do/kinh_do rời hoặc toa_do dạng object / chuỗi JSON)
const parseCoordinatesFromBody = (body = {}) => {
  let toaDoObj = body?.toa_do ?? null;
  if (typeof toaDoObj === 'string') {
    const trimmed = toaDoObj.trim();
    if (trimmed) {
      try {
        toaDoObj = JSON.parse(trimmed);
      } catch {
        toaDoObj = null;
      }
    } else {
      toaDoObj = null;
    }
  }
  const hasToaDoObj = toaDoObj && typeof toaDoObj === 'object' && !Array.isArray(toaDoObj);
  const rawLat = body?.vi_do !== undefined && body?.vi_do !== '' ? body.vi_do : (hasToaDoObj ? toaDoObj.vi_do : undefined);
  const rawLng = body?.kinh_do !== undefined && body?.kinh_do !== '' ? body.kinh_do : (hasToaDoObj ? toaDoObj.kinh_do : undefined);
  const rawAcc = body?.do_chinh_xac !== undefined && body?.do_chinh_xac !== ''
    ? body.do_chinh_xac
    : (hasToaDoObj ? toaDoObj.do_chinh_xac : undefined);

  const lat = rawLat !== undefined && rawLat !== null ? Number(rawLat) : undefined;
  const lng = rawLng !== undefined && rawLng !== null ? Number(rawLng) : undefined;
  const accuracy = rawAcc !== undefined && rawAcc !== null ? Number(rawAcc) : undefined;
  const hasCoordinateInput =
    (rawLat !== undefined && rawLat !== null && rawLat !== '') ||
    (rawLng !== undefined && rawLng !== null && rawLng !== '');
  if (hasCoordinateInput) {
    assertValidGpsCoordinates(lat, lng);
  }
  const hasAccuracyInput = rawAcc !== undefined && rawAcc !== null && rawAcc !== '';
  if (hasAccuracyInput && (!Number.isFinite(accuracy) || accuracy < 0)) {
    assertReliableGpsAccuracy(accuracy, { required: true });
  }

  return {
    vi_do: Number.isFinite(lat) ? lat : null,
    kinh_do: Number.isFinite(lng) ? lng : null,
    do_chinh_xac: Number.isFinite(accuracy) ? accuracy : null,
    location: Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng, ...(Number.isFinite(accuracy) ? { accuracy } : {}) }
      : null,
  };
};

// Trích xuất buffer ảnh từ multipart file hoặc base64 trong body
const extractImageBuffer = (req) => {
  if (req?.file && req.file.buffer) return req.file.buffer;
  if (req?.body?.image) {
    const base64Data = String(req.body.image).replace(/^data:image\/\w+;base64,/, '');
    return Buffer.from(base64Data, 'base64');
  }
  return null;
};

// Xác định loại thao tác điểm danh khuôn mặt (check_in / check_out / null khi chỉ xác thực)
const resolveFaceAttendanceAction = ({ originalUrl = '', path = '', requestedAction, verifyOnly = false }) => {
  if (verifyOnly) return null;
  const actionFromPath =
    originalUrl?.includes('tan-ca') || path?.includes('tan-ca')
      ? 'check_out'
      : originalUrl?.includes('vao-ca') || path?.includes('vao-ca')
      ? 'check_in'
      : null;
  const hasRequestedAction =
    requestedAction !== undefined &&
    requestedAction !== null &&
    (typeof requestedAction !== 'string' || requestedAction.trim() !== '');
  return normalizeAttendanceAction(hasRequestedAction ? requestedAction : actionFromPath);
};

module.exports = {
  NON_ATTENDANCE_ROLES,
  KIOSK_QR_ROLES,
  assertPersonalAttendanceAllowed,
  assertDynamicQrGenerationAllowed,
  resolveAttendanceTarget,
  parseCoordinatesFromBody,
  extractImageBuffer,
  resolveFaceAttendanceAction,
};
