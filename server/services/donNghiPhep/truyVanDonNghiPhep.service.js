// Các truy vấn chỉ đọc (Query) cho phân hệ đơn nghỉ phép, dạy bù, đổi ca: danh sách, chi tiết, số dư phép và giảng viên dạy thay.
const { Op } = require('sequelize');
const { DonNghiPhep, NguoiDung, HoSoCanBo, VaiTroNguoiDung } = require('../../models');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { getDeanScopedUserIds, isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { UNIT_LEADER_ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const {
  ServiceError,
  PENDING_LEAVE_STATUSES,
  getLeaveStatsByYear,
  formatLeaveRequestDoc,
  leaveInclude,
} = require('./tinhPhepNam.helper');

const SCHOOL_WIDE_ROLES = ['admin', 'bgh', 'tccb'];

// Kiểm tra quyền xem đơn hoặc số dư của một nhân sự đích theo vai trò & phạm vi đơn vị
const assertCanViewUserLeaveScope = async (currentUser, targetUserId, { outOfScopeMessage, selfOnlyMessage }) => {
  const currentUserId = String(currentUser.id);
  const normalizedTargetId = String(targetUserId);

  if (hasAnyActiveRole(currentUser, SCHOOL_WIDE_ROLES)) {
    return;
  }
  if (hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES)) {
    if (normalizedTargetId === currentUserId) return;
    const inScope = await isUserInDeanScope(currentUser, normalizedTargetId);
    if (!inScope) {
      throw new ServiceError(outOfScopeMessage, 403);
    }
    return;
  }
  if (normalizedTargetId !== currentUserId) {
    throw new ServiceError(selfOnlyMessage, 403);
  }
};

// Lấy danh sách đơn từ theo bộ lọc và phạm vi quyền hạn
const fetchLeaveRequests = async ({ trang_thai, loai_don, nguoi_dung_id, currentUser }) => {
  const where = {};

  if (trang_thai && typeof trang_thai === 'string') {
    where.trang_thai = trang_thai === 'pending' ? { [Op.in]: PENDING_LEAVE_STATUSES } : trang_thai;
  }
  if (loai_don && typeof loai_don === 'string' && loai_don.trim() && loai_don !== 'all') {
    where.loai_don = loai_don.trim().toLowerCase();
  }

  if (nguoi_dung_id) {
    if (typeof nguoi_dung_id !== 'string' || !isValidUuid(nguoi_dung_id)) {
      throw new ServiceError('Mã người dùng không hợp lệ.', 400);
    }
  }

  const currentUserId = String(currentUser.id);

  if (hasAnyActiveRole(currentUser, SCHOOL_WIDE_ROLES)) {
    if (nguoi_dung_id) where.nguoi_dung_id = nguoi_dung_id;
  } else if (hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES)) {
    const facultyUserIds = await getDeanScopedUserIds(currentUser);
    if (nguoi_dung_id) {
      if (!facultyUserIds.map(String).includes(String(nguoi_dung_id))) {
        throw new ServiceError('Bạn không có quyền xem đơn của nhân sự ngoài khoa.', 403);
      }
      where.nguoi_dung_id = nguoi_dung_id;
    } else {
      where.nguoi_dung_id = {
        [Op.in]: facultyUserIds.length ? facultyUserIds : ['00000000-0000-0000-0000-000000000000'],
      };
    }
  } else {
    where.nguoi_dung_id = currentUserId;
  }

  const requests = await DonNghiPhep.findAll({
    where,
    include: leaveInclude,
    order: [['tao_luc', 'DESC']],
  });

  return requests.map(formatLeaveRequestDoc);
};

// Xem chi tiết một đơn từ kèm kiểm tra quyền truy cập
const fetchLeaveRequestById = async (id, currentUser) => {
  if (!id || !isValidUuid(String(id))) {
    throw new ServiceError('Mã đơn (id) không hợp lệ.', 400);
  }

  const request = await DonNghiPhep.findByPk(String(id), { include: leaveInclude });
  if (!request) {
    throw new ServiceError('Không tìm thấy đơn xin.', 404);
  }

  await assertCanViewUserLeaveScope(currentUser, request.nguoi_dung_id, {
    outOfScopeMessage: 'Bạn không có quyền xem đơn của nhân sự ngoài đơn vị.',
    selfOnlyMessage: 'Bạn không có quyền xem đơn này.',
  });

  return formatLeaveRequestDoc(request);
};

// Tính số dư phép năm còn lại theo từng nhân sự
const fetchLeaveBalance = async (nguoi_dung_id, currentUser, nam) => {
  const currentYear = Number(nam) || new Date().getFullYear();
  const currentUserId = String(currentUser.id);
  let targetUserId = currentUserId;

  if (nguoi_dung_id && String(nguoi_dung_id) !== currentUserId) {
    if (typeof nguoi_dung_id !== 'string' || !isValidUuid(nguoi_dung_id)) {
      throw new ServiceError('Mã người dùng không hợp lệ.', 400);
    }
    await assertCanViewUserLeaveScope(currentUser, nguoi_dung_id, {
      outOfScopeMessage: 'Bạn không có quyền xem số dư ngày phép của nhân sự ngoài đơn vị.',
      selfOnlyMessage: 'Bạn chỉ có quyền tra cứu số dư ngày phép của chính mình.',
    });
    targetUserId = nguoi_dung_id;
  }

  const user = await NguoiDung.findByPk(targetUserId, {
    include: [
      { model: HoSoCanBo, as: 'ho_so', attributes: ['han_muc_phep_nam'] },
      { model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'] },
    ],
  });
  if (!user) {
    throw new ServiceError('Không tìm thấy người dùng.', 404);
  }

  if (hasAnyActiveRole(user, ['admin'])) {
    return {
      nguoi_dung_id: targetUserId,
      nam: currentYear,
      han_muc_phep_nam: 0,
      so_ngay_da_nghi: 0,
      so_ngay_cho_duyet: 0,
      so_ngay_con_lai: 0,
      so_ngay_kha_dung: 0,
      is_admin: true,
      message: 'Tài khoản Quản trị viên (Admin) không áp dụng quản lý hạn mức ngày phép.',
    };
  }

  const quota = user.ho_so?.han_muc_phep_nam !== undefined ? Number(user.ho_so.han_muc_phep_nam) : 12;
  const { daysUsed, pendingDays, pendingAnnualLeaveDays } = await getLeaveStatsByYear(targetUserId, currentYear);
  const remainingDays = Math.max(0, quota - daysUsed);
  const availableDays = Math.max(0, quota - daysUsed - pendingAnnualLeaveDays);

  return {
    nguoi_dung_id: targetUserId,
    nam: currentYear,
    han_muc_phep_nam: quota,
    so_ngay_da_nghi: daysUsed,
    so_ngay_cho_duyet: pendingDays,
    so_ngay_con_lai: remainingDays,
    so_ngay_kha_dung: availableDays,
    is_admin: false,
    message: 'Tính số dư ngày phép thành công.',
  };
};

// Lấy danh sách giảng viên đang công tác phục vụ chọn người dạy thay khi đổi ca
const fetchSubstituteLecturers = async (currentUser) => {
  const currentUserId = currentUser?.id;
  return NguoiDung.findAll({
    where: {
      kich_hoat: true,
      trang_thai_lam_viec: 'dang_lam_viec',
      vai_tro_chinh: { [Op.notIn]: ['admin', 'ke_toan'] },
      ...(currentUserId ? { id: { [Op.ne]: currentUserId } } : {}),
    },
    attributes: ['id', 'ho_ten', 'ma_can_bo', 'vai_tro_chinh', 'don_vi_chinh_id'],
    order: [['ho_ten', 'ASC']],
  });
};

module.exports = {
  assertCanViewUserLeaveScope,
  fetchLeaveRequests,
  fetchLeaveRequestById,
  fetchLeaveBalance,
  fetchSubstituteLecturers,
};
