// Quy tắc phân quyền duyệt đơn 2 cấp (RBAC), khóa lạc quan (Optimistic Locking), kiểm tra quỹ phép năm và phát Socket.IO.
const {
  NguoiDung,
  HoSoCanBo,
  VaiTroNguoiDung,
} = require('../../models');
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { hasAnyActiveRole, UNIT_LEADER_ROLES } = require('../../utils/vaiTro.utils');
const { getEffectivePermissions, PERMISSIONS } = require('../../config/permissions');
const {
  ServiceError,
  getVietnamDateKey,
  calculateLeaveDays,
  getHolidayDateSet,
  getLeaveStatsByYear,
  formatLeaveRequestDoc,
} = require('./tinhPhepNam.helper');

// Kiểm tra thẩm quyền duyệt đơn 2 cấp (RBAC): chặn tự duyệt, kiểm tra ủy quyền phó đơn vị và phạm vi đơn vị
const validateLeaveApprovalPermission = async (currentUser, leaveRequest, deps = {}) => {
  const applicantId = String(leaveRequest.nguoi_dung_id);
  const currentUserId = String(currentUser.id);
  const findApplicant =
    deps.findApplicant ||
    ((id, attributes) =>
      NguoiDung.findByPk(id, {
        attributes,
        include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'] }],
      }));
  const checkDeanScope = deps.isUserInDeanScope || isUserInDeanScope;

  // Nguyên tắc tách bạch trách nhiệm (Separation of Duties): cấm người nộp tự duyệt đơn của chính mình
  if (applicantId === currentUserId) {
    return {
      allowed: false,
      message: 'Bạn không thể tự xử lý đơn xin nghỉ của chính mình. Đơn của bạn phải do cấp trên phê duyệt.',
      status: 403,
      errorCode: 'CANNOT_APPROVE_OWN_REQUEST',
    };
  }

  const status = leaveRequest.trang_thai;
  const currentLevel = status === 'pending_bgh' ? 2 : 1;

  if (hasAnyActiveRole(currentUser, ['admin', 'bgh', 'tccb'])) {
    const isAdminOrBgh = hasAnyActiveRole(currentUser, ['admin', 'bgh']);
    if (!isAdminOrBgh && hasAnyActiveRole(currentUser, ['tccb'])) {
      const applicant = await findApplicant(applicantId, ['id', 'vai_tro_chinh']);
      if (hasAnyActiveRole(applicant, ['admin', 'bgh'])) {
        return {
          allowed: false,
          message: 'Chỉ Ban Giám Hiệu hoặc Quản trị viên mới có quyền duyệt đơn của Ban Giám Hiệu / Quản trị viên.',
          status: 403,
          errorCode: 'BGH_APPROVAL_REQUIRED',
        };
      }
    }
    return { allowed: true, approverLevel: currentLevel };
  }

  if (status === 'pending_bgh') {
    return {
      allowed: false,
      message: 'Đơn này đang ở Cấp 2, chỉ Ban Giám Hiệu hoặc Quản trị viên mới có quyền phê duyệt.',
      status: 403,
      errorCode: 'BGH_APPROVAL_REQUIRED',
    };
  }

  if (hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES)) {
    const applicant = await findApplicant(applicantId, ['id', 'vai_tro_chinh', 'don_vi_chinh_id']);
    if (!applicant) {
      return { allowed: false, message: 'Người nộp đơn không tồn tại trên hệ thống.', status: 404 };
    }

    if (hasAnyActiveRole(applicant, ['truong_khoa', 'admin', 'bgh'])) {
      return {
        allowed: false,
        message: 'Chỉ Ban Giám Hiệu mới có quyền phê duyệt đơn của Trưởng khoa.',
        status: 403,
        errorCode: 'DEAN_LEAVE_REQUIRES_BGH',
      };
    }

    // Kiểm tra quyền ủy quyền tạm thời (Delegation) nếu người duyệt chỉ giữ chức Phó đơn vị
    const effectivePerms = getEffectivePermissions(currentUser);
    const hasDelegation = effectivePerms.has(PERMISSIONS.DON_TU_DUYET_CAP_1);
    const isViceLeaderOnly =
      hasAnyActiveRole(currentUser, ['pho_khoa', 'pho_bo_mon', 'pho_phong']) &&
      !hasAnyActiveRole(currentUser, ['truong_khoa', 'truong_bo_mon', 'truong_phong']);
    if (isViceLeaderOnly && !hasDelegation) {
      return {
        allowed: false,
        message: 'Phó đơn vị chưa được ủy quyền không có quyền phê duyệt đơn cấp đơn vị.',
        status: 403,
        errorCode: 'UNAUTHORIZED_VICE_DEAN',
      };
    }

    const inScope = await checkDeanScope(currentUser, applicant.id);
    if (!inScope) {
      return {
        allowed: false,
        message: 'Bạn chỉ có quyền phê duyệt đơn của nhân sự thuộc đơn vị của mình.',
        status: 403,
        errorCode: 'OUT_OF_DEPARTMENT_SCOPE',
      };
    }

    return { allowed: true, approverLevel: 1 };
  }

  return { allowed: false, message: 'Bạn không có quyền thực hiện hành động này.', status: 403 };
};

// Khóa lạc quan (Optimistic Locking): đối chiếu mốc cap_nhat_luc để chặn xung đột ghi đè đồng thời (HTTP 409)
const assertExpectedVersion = (request, expectedVersion) => {
  if (expectedVersion === undefined || !request?.cap_nhat_luc) {
    return;
  }

  let expectedMs = NaN;
  if (typeof expectedVersion === 'number') {
    expectedMs = expectedVersion;
  } else if (typeof expectedVersion === 'string') {
    const trimmed = expectedVersion.trim();
    if (trimmed !== '') {
      expectedMs = /^\d+$/.test(trimmed) ? Number(trimmed) : new Date(trimmed).getTime();
    }
  }

  const actualMs = new Date(request.cap_nhat_luc).getTime();
  if (!Number.isFinite(expectedMs) || expectedMs !== actualMs) {
    throw new ServiceError(
      'Xung đột phiên bản (Optimistic Locking): Đơn từ đã được cập nhật bởi phiên khác hoặc phiên bản không hợp lệ. Vui lòng tải lại trang.',
      409,
      'OPTIMISTIC_LOCK_CONFLICT'
    );
  }
};

// Chuẩn hóa dữ liệu đơn và đẩy thông báo thời gian thực (Realtime) qua Socket.IO khi trạng thái thay đổi
const formatAndEmitLeaveUpdate = (updatedRequest, applicantId) => {
  const formatted = formatLeaveRequestDoc(updatedRequest);
  try {
    const { emitLeaveRequestUpdate } = require('../../config/socket');
    emitLeaveRequestUpdate({
      ...formatted,
      nguoi_dung_id: applicantId,
      don_vi_chinh_id: updatedRequest?.nguoi_dung?.don_vi_chinh_id,
      ho_ten_nguoi_tao: updatedRequest?.nguoi_dung?.ho_ten,
    });
  } catch {}
  return formatted;
};

// Kiểm tra quỹ phép năm khả dụng (hỗ trợ cả đơn vắt ngang 2 năm dương lịch) bên trong Transaction trước khi chốt duyệt
const assertSufficientAnnualLeaveQuota = async (request, transaction) => {
  if (request.loai_don !== 'nghi_phep') return;
  const startDate = new Date(request.ngay_bat_dau);
  const endDate = new Date(request.ngay_ket_thuc);
  const startYear = Number(getVietnamDateKey(startDate).slice(0, 4));
  const endYear = Number(getVietnamDateKey(endDate).slice(0, 4));
  const isHalfDay = Number(request.so_ngay) === 0.5;
  const holidaySet = await getHolidayDateSet(startDate, endDate, { transaction });

  const applicantUser = await NguoiDung.findByPk(request.nguoi_dung_id, {
    include: [{ model: HoSoCanBo, as: 'ho_so', attributes: ['han_muc_phep_nam'] }],
    transaction,
  });
  const quota = applicantUser?.ho_so?.han_muc_phep_nam !== undefined ? Number(applicantUser.ho_so.han_muc_phep_nam) : 12;

  for (let targetYear = startYear; targetYear <= endYear; targetYear += 1) {
    const yearStart = new Date(`${targetYear}-01-01T00:00:00+07:00`);
    const yearEnd = new Date(`${targetYear}-12-31T23:59:59.999+07:00`);
    const targetYearLeavesStart = new Date(Math.max(startDate.getTime(), yearStart.getTime()));
    const targetYearLeavesEnd = new Date(Math.min(endDate.getTime(), yearEnd.getTime()));
    const requestedDays = isHalfDay
      ? 0.5
      : calculateLeaveDays(targetYearLeavesStart, targetYearLeavesEnd, false, holidaySet);
    if (requestedDays <= 0) continue;

    const { daysUsed } = await getLeaveStatsByYear(request.nguoi_dung_id, targetYear, { transaction });
    const remainingDays = Math.max(0, quota - daysUsed);
    if (requestedDays > remainingDays) {
      throw new ServiceError(
        `Không thể phê duyệt đơn: Cán bộ/giảng viên chỉ còn ${remainingDays} ngày phép khả dụng, đơn này xin nghỉ ${requestedDays} ngày trong năm ${targetYear}.`,
        400,
        'INSUFFICIENT_LEAVE_DAYS'
      );
    }
  }
};

module.exports = {
  validateLeaveApprovalPermission,
  assertExpectedVersion,
  formatAndEmitLeaveUpdate,
  assertSufficientAnnualLeaveQuota,
};
