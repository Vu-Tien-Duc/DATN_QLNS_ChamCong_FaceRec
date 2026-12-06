// Tách lớp phân quyền phạm vi & truy vấn nhân sự cho báo cáo (dùng chung cho báo cáo tổng quan, hàng tháng và xuất Excel).
const { Op } = require('sequelize');
const { NguoiDung, VaiTroNguoiDung } = require('../../models');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { getDeanDepartmentIds, getDeanScopedUserIds } = require('../../utils/phamViTruongKhoa');
const { PERMISSIONS, hasPermission } = require('../../config/permissions');
const { UNIT_LEADER_ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');
const { isSystemAdminUser, resolveDepartmentIdsTree } = require('./dinhDangBaoCao.helper');

const EMPTY_UUID_SENTINEL = '00000000-0000-0000-0000-000000000000';

// Xác định quyền xem toàn trường / xem đơn vị cho người dùng báo cáo
const resolveReportPermissions = (currentUser) => ({
  canViewAll:
    hasPermission(currentUser, PERMISSIONS.CONG_XEM_TOAN_TRUONG) || hasAnyActiveRole(currentUser, ['admin', 'bgh']),
  canViewDept:
    hasPermission(currentUser, PERMISSIONS.CONG_XEM_DON_VI) || hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES),
});

// Kiểm tra tham số bộ lọc chung của báo cáo (UUID, tháng/năm, khoảng ngày)
const validateReportFilterParams = ({ userId, departmentId, from, to, rawMonth, rawYear } = {}) => {
  if (userId && !isValidUuid(String(userId))) {
    throw new ServiceError('Mã người dùng (nguoi_dung_id) không đúng định dạng UUID.', 400, 'INVALID_USER_ID');
  }
  if (departmentId && !isValidUuid(String(departmentId))) {
    throw new ServiceError('Mã đơn vị (don_vi_id) không đúng định dạng UUID.', 400, 'INVALID_DEPARTMENT_ID');
  }
  if (from && Number.isNaN(new Date(from).getTime())) {
    throw new ServiceError('Ngày bắt đầu (tu_ngay) không đúng định dạng ngày hợp lệ.', 400);
  }
  if (to && Number.isNaN(new Date(to).getTime())) {
    throw new ServiceError('Ngày kết thúc (den_ngay) không đúng định dạng ngày hợp lệ.', 400);
  }

  let month;
  if (rawMonth !== undefined && rawMonth !== '') {
    const parsedM = parseInt(rawMonth, 10);
    if (Number.isNaN(parsedM) || parsedM < 1 || parsedM > 12) {
      throw new ServiceError('Tháng (thang) không hợp lệ (1-12).', 400);
    }
    month = parsedM;
  }

  let year;
  if (rawYear !== undefined && rawYear !== '') {
    const parsedY = parseInt(rawYear, 10);
    if (Number.isNaN(parsedY) || parsedY < 2000 || parsedY > 2100) {
      throw new ServiceError('Năm (nam) không hợp lệ (2000-2100).', 400);
    }
    year = parsedY;
  }

  return { month, year };
};

// Truy vấn danh sách ID nhân sự đang công tác (loại bỏ Admin/BGH) theo điều kiện where
const fetchActiveNonAdminUserIds = async (whereOverride = {}) => {
  const users = await NguoiDung.findAll({
    where: {
      kich_hoat: true,
      trang_thai_lam_viec: { [Op.ne]: 'da_nghi_viec' },
      vai_tro_chinh: { [Op.notIn]: ['admin', 'bgh'] },
      ...whereOverride,
    },
    attributes: ['id', 'vai_tro_chinh'],
    include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro'] }],
  });
  return users.filter((u) => !isSystemAdminUser(u)).map((u) => u.id);
};

// Phân giải danh sách targetUserIds cho báo cáo chấm công tổng quan theo quyền phạm vi
const resolveAttendanceReportTargetUserIds = async ({ userId, departmentId, currentUser }) => {
  const { canViewAll, canViewDept } = resolveReportPermissions(currentUser);

  if (canViewAll) {
    if (userId) {
      const targetUser = await NguoiDung.findByPk(userId, {
        attributes: ['id', 'vai_tro_chinh', 'kich_hoat', 'trang_thai_lam_viec'],
        include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro'] }],
      });
      return targetUser && !isSystemAdminUser(targetUser) ? [targetUser.id] : [];
    }
    if (departmentId) {
      const departmentIds = await resolveDepartmentIdsTree(departmentId);
      return fetchActiveNonAdminUserIds({
        don_vi_chinh_id: { [Op.in]: departmentIds.length ? departmentIds : [EMPTY_UUID_SENTINEL] },
      });
    }
    return fetchActiveNonAdminUserIds();
  }

  if (canViewDept) {
    const [scopedDepartmentIds, scopedUserIds] = await Promise.all([
      getDeanDepartmentIds(currentUser),
      getDeanScopedUserIds(currentUser),
    ]);
    if (userId) {
      if (!scopedUserIds.map(String).includes(String(userId))) {
        throw new ServiceError('Bạn không có quyền xem thống kê của nhân sự ngoài khoa / đơn vị.', 403);
      }
      const targetUser = await NguoiDung.findByPk(userId, {
        attributes: ['id', 'vai_tro_chinh'],
        include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro'] }],
      });
      return targetUser && !isSystemAdminUser(targetUser) ? [targetUser.id] : [];
    }
    if (departmentId) {
      if (!scopedDepartmentIds.some((id) => String(id) === String(departmentId))) {
        throw new ServiceError('Bạn không có quyền xem thống kê của đơn vị ngoài khoa.', 403);
      }
      const subDeptIds = await resolveDepartmentIdsTree(departmentId);
      const allowedDeptSet = new Set(scopedDepartmentIds.map(String));
      const filteredDeptIds = subDeptIds.filter((id) => allowedDeptSet.has(String(id)));
      return fetchActiveNonAdminUserIds({
        don_vi_chinh_id: { [Op.in]: filteredDeptIds.length ? filteredDeptIds : [EMPTY_UUID_SENTINEL] },
      });
    }
    if (scopedUserIds.length > 0) {
      return fetchActiveNonAdminUserIds({ id: { [Op.in]: scopedUserIds } });
    }
    return [];
  }

  return [currentUser.id];
};

// Phân giải bộ lọc phòng ban / danh sách user cho báo cáo tháng và xuất Excel theo quyền phạm vi
const resolveDepartmentAndUserScope = async ({
  userId,
  departmentId,
  currentUser,
  outOfScopeUserMsg = 'Bạn không có quyền xuất dữ liệu của nhân sự ngoài khoa.',
  outOfScopeDeptMsg = 'Bạn không có quyền xem báo cáo của đơn vị ngoài khoa.',
  enforceSelfDeptCheck = false,
}) => {
  const { canViewAll, canViewDept } = resolveReportPermissions(currentUser);
  let targetUserIds = [];
  let departmentFilter = departmentId || null;

  if (canViewAll) {
    if (userId) targetUserIds = [userId];
    return { departmentFilter, targetUserIds };
  }

  if (canViewDept) {
    const [scopedUserIds, scopedDepartmentIds] = await Promise.all([
      userId ? getDeanScopedUserIds(currentUser) : Promise.resolve([]),
      getDeanDepartmentIds(currentUser),
    ]);
    if (userId) {
      if (!scopedUserIds.map(String).includes(String(userId))) {
        throw new ServiceError(outOfScopeUserMsg, 403);
      }
      targetUserIds = [userId];
    }
    if (departmentId) {
      if (!scopedDepartmentIds.some((id) => String(id) === String(departmentId))) {
        throw new ServiceError(outOfScopeDeptMsg, 403);
      }
      const subDeptIds = await resolveDepartmentIdsTree(departmentId);
      const allowedSet = new Set(scopedDepartmentIds.map(String));
      departmentFilter = subDeptIds.filter((id) => allowedSet.has(String(id)));
    } else {
      departmentFilter = scopedDepartmentIds;
    }
    return { departmentFilter, targetUserIds };
  }

  if (enforceSelfDeptCheck && departmentFilter) {
    const myDeptId = currentUser.don_vi_chinh_id || (await NguoiDung.findByPk(currentUser.id))?.don_vi_chinh_id;
    if (String(departmentFilter) !== String(myDeptId)) {
      throw new ServiceError('Bạn chỉ có thể xem báo cáo chấm công của bản thân.', 403);
    }
  }
  return { departmentFilter: null, targetUserIds: [currentUser.id] };
};

module.exports = {
  resolveReportPermissions,
  validateReportFilterParams,
  fetchActiveNonAdminUserIds,
  resolveAttendanceReportTargetUserIds,
  resolveDepartmentAndUserScope,
};
