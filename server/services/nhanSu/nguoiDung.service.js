// Quản lý tài khoản nhân sự, hồ sơ cán bộ, vai trò theo khoa và khóa mềm tài khoản.
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  NguoiDung,
  VaiTroNguoiDung,
  MauKhuonMat,
  MaLamMoi,
  NhatKyKiemToan,
} = require('../../models');
const {
  registerFaceDescriptorForUser,
  registerFaceImagesForUser,
  removeFaceDescriptorForUser,
} = require('../khuonMat/mauKhuonMat.service');
const { getDeanDepartmentIds, isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { UNIT_LEADER_ROLES, GLOBAL_ADMIN_ROLES, normalizeRole, hasAnyActiveRole, getActiveUserRoles } = require('../../utils/vaiTro.utils');
const { isValidUuid, normalizePagination } = require('../../utils/hoTroSequelize');
const { disconnectUserSockets } = require('../../config/socket');
const ServiceError = require('../../utils/loiNghiepVu');
const { invalidateDepartmentCatalogCache } = require('../../utils/boNhoDemDanhMuc');
const {
  getTodayVietnamDate,
  expandDepartmentIds,
  revokeGraceTokensSafe,
  purgeUserBiometricsCache,
} = require('./nguoiDungValidation.helper');
const {
  USER_INCLUDES,
  formatUserDetail,
  resolveUserIdsInDepartments,
  prepareNewUserRecords,
  persistPreparedUser,
} = require('./nguoiDungTaoVaDinhDang.helper');
const {
  assertUserCanBeDeactivated,
  resolveScopedUpdatePayload,
  prepareUserUpdateMutations,
  syncProfileAndRolesInTx,
} = require('./nguoiDungCapNhat.helper');
const { importUsersFromExcel } = require('./nguoiDungNhapExcel.service');

// Lấy danh sách người dùng có phân trang, tìm kiếm và lọc theo đơn vị (đệ quy), vai trò đa nhiệm
const fetchUsers = async ({ vai_tro, don_vi_id, kich_hoat, tim_kiem, page = 1, limit = 20, currentUser }) => {
  const where = {};
  const isUnitLeaderOnly = hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES) && !hasAnyActiveRole(currentUser, [...GLOBAL_ADMIN_ROLES, 'dao_tao']);

  let scopedIdSet = null;

  if (isUnitLeaderOnly) {
    const departmentIds = await getDeanDepartmentIds(currentUser);
    if (!departmentIds.length) {
      throw new ServiceError('Tài khoản Lãnh đạo đơn vị chưa được gán mã khoa / phòng ban trực thuộc.', 403);
    }
    if (don_vi_id) {
      if (!isValidUuid(don_vi_id)) {
        throw new ServiceError('Mã đơn vị không hợp lệ.', 400);
      }
      const allowedSet = new Set(departmentIds.map(String));
      if (!allowedSet.has(String(don_vi_id))) {
        throw new ServiceError('Bạn không có quyền xem nhân sự ngoài đơn vị quản lý.', 403);
      }
      const expandedDeptIds = await expandDepartmentIds(don_vi_id);
      const scopedChildIds = expandedDeptIds.filter((deptId) => allowedSet.has(String(deptId)));
      scopedIdSet = await resolveUserIdsInDepartments(scopedChildIds.length > 0 ? scopedChildIds : [String(don_vi_id)]);
    } else {
      scopedIdSet = await resolveUserIdsInDepartments(departmentIds);
    }
  } else if (don_vi_id) {
    if (!isValidUuid(don_vi_id)) {
      throw new ServiceError('Mã đơn vị không hợp lệ.', 400);
    }
    const expandedDeptIds = await expandDepartmentIds(don_vi_id);
    scopedIdSet = await resolveUserIdsInDepartments(expandedDeptIds);
  }

  if (vai_tro) {
    const normRole = normalizeRole(vai_tro);
    const todayKey = getTodayVietnamDate();
    const [primaryRoleUsers, multiRoleUsers] = await Promise.all([
      NguoiDung.findAll({ where: { vai_tro_chinh: normRole }, attributes: ['id'], raw: true }),
      VaiTroNguoiDung.findAll({
        where: {
          ma_vai_tro: normRole,
          tu_ngay: { [Op.lte]: todayKey },
          [Op.or]: [{ den_ngay: null }, { den_ngay: { [Op.gte]: todayKey } }],
        },
        attributes: ['nguoi_dung_id'],
        raw: true,
      }),
    ]);
    const roleMatchSet = new Set([
      ...primaryRoleUsers.map((u) => String(u.id)),
      ...multiRoleUsers.map((r) => String(r.nguoi_dung_id)),
    ]);
    scopedIdSet = scopedIdSet
      ? new Set([...scopedIdSet].filter((uid) => roleMatchSet.has(uid)))
      : roleMatchSet;
  }

  if (scopedIdSet !== null) {
    where.id = { [Op.in]: Array.from(scopedIdSet) };
  }

  if (kich_hoat !== undefined && kich_hoat !== '') {
    where.kich_hoat = kich_hoat === 'true' || kich_hoat === true;
  }

  if (tim_kiem && tim_kiem.trim()) {
    const likePattern = `%${tim_kiem.trim()}%`;
    where[Op.or] = [
      { ho_ten: { [Op.like]: likePattern } },
      { email: { [Op.like]: likePattern } },
      { ma_can_bo: { [Op.like]: likePattern } },
    ];
  }

  const { page: pageNum, limit: limitNum, offset } = normalizePagination(page, limit, 100);

  const { count: total, rows: users } = await NguoiDung.findAndCountAll({
    where,
    include: USER_INCLUDES,
    order: [['tao_luc', 'DESC']],
    offset,
    limit: limitNum,
    distinct: true,
  });

  const userIds = users.map((u) => u.id);
  const templates = userIds.length
    ? await MauKhuonMat.findAll({
        where: { nguoi_dung_id: { [Op.in]: userIds }, mac_dinh: true },
        attributes: ['nguoi_dung_id', 'ngay_dang_ky', 'so_luong_mau', 'anh_dai_dien', 'mo_hinh_ai', 'so_chieu_vector', 'mac_dinh', 'trang_thai'],
      })
    : [];

  const templateMap = new Map(templates.map((t) => [String(t.nguoi_dung_id), t]));
  const mappedUsers = users.map((u) => formatUserDetail(u, templateMap.get(String(u.id)) || null));

  return {
    users: mappedUsers,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  };
};

// Xem chi tiết một người dùng
const fetchUserById = async (id, currentUser) => {
  if (!isValidUuid(id)) {
    throw new ServiceError('Mã người dùng không hợp lệ.', 400);
  }

  const user = await NguoiDung.findByPk(id, { include: USER_INCLUDES });
  if (!user) {
    throw new ServiceError('Không tìm thấy thông tin người dùng.', 404);
  }

  const isSelf = String(currentUser.id) === String(id);
  const isUnitLeaderOnly = hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES) && !hasAnyActiveRole(currentUser, [...GLOBAL_ADMIN_ROLES, 'dao_tao']);
  if (!isSelf && isUnitLeaderOnly) {
    const inScope = await isUserInDeanScope(currentUser, id);
    if (!inScope) {
      throw new ServiceError('Bạn không có quyền xem thông tin nhân sự ngoài phạm vi quản lý của đơn vị.', 403);
    }
  }

  const template = await MauKhuonMat.findOne({
    where: { nguoi_dung_id: user.id, mac_dinh: true },
    attributes: ['ngay_dang_ky', 'so_luong_mau', 'anh_dai_dien', 'mo_hinh_ai', 'so_chieu_vector', 'mac_dinh', 'trang_thai'],
  });

  return formatUserDetail(user, template);
};

// Tạo tài khoản nhân sự mới và đồng bộ hồ sơ cán bộ, vai trò
const createNewUser = async (data, currentUser, dia_chi_ip = null) => {
  const prepared = await prepareNewUserRecords(data, currentUser);
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(prepared.rawPassword, salt);

  let createdId = null;
  await runInTransaction(async (transaction) => {
    if (await NguoiDung.findOne({ where: { email: prepared.userRecord.email }, transaction })) {
      throw new ServiceError('Email này đã được đăng ký trên hệ thống.', 409);
    }
    if (await NguoiDung.findOne({ where: { ma_can_bo: prepared.userRecord.ma_can_bo }, transaction })) {
      throw new ServiceError('Mã cán bộ này đã tồn tại trên hệ thống.', 409);
    }

    const newUser = await persistPreparedUser(prepared, hashedPassword, transaction);
    createdId = newUser.id;
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'CREATE_USER',
    doi_tuong_id: String(createdId),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip,
    chi_tiet: {
      ho_ten: prepared.userRecord.ho_ten,
      email: prepared.userRecord.email,
      vai_tro_chinh: prepared.userRecord.vai_tro_chinh,
      ma_can_bo: prepared.userRecord.ma_can_bo,
    },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  await invalidateDepartmentCatalogCache({ includeEdges: false });
  return fetchUserById(createdId, currentUser);
};


// Cập nhật tài khoản, hồ sơ cán bộ và đồng bộ vai trò
const updateExistingUser = async (id, data, currentUser, dia_chi_ip = null) => {
  if (!isValidUuid(id)) {
    throw new ServiceError('Mã người dùng không hợp lệ.', 400);
  }

  const user = await NguoiDung.scope('withPassword').findByPk(id, { include: USER_INCLUDES });
  if (!user) {
    throw new ServiceError('Không tìm thấy người dùng.', 404);
  }

  const previousPrimaryRole = normalizeRole(user.vai_tro_chinh);
  const previousPrimaryDeptId = user.don_vi_chinh_id || null;
  const { payload, isSelf, isGlobalHrEditor } = await resolveScopedUpdatePayload(id, data, currentUser, user);
  const meta = await prepareUserUpdateMutations(user, payload, { isSelf, isGlobalHrEditor });

  await runInTransaction(async (transaction) => {
    if (meta.isTransitioningToDeactivated) {
      await assertUserCanBeDeactivated(user.id, transaction);
    }
    if (meta.pendingEmailCheck) {
      const existing = await NguoiDung.findOne({ where: { email: meta.pendingEmailCheck, id: { [Op.ne]: id } }, transaction });
      if (existing) throw new ServiceError('Email này đã được tài khoản khác sử dụng.', 409);
    }
    if (meta.pendingStaffCodeCheck) {
      const existing = await NguoiDung.findOne({ where: { ma_can_bo: meta.pendingStaffCodeCheck, id: { [Op.ne]: id } }, transaction });
      if (existing) throw new ServiceError('Mã cán bộ này đã được tài khoản khác sử dụng.', 409);
    }

    await user.save({ transaction });
    if (meta.shouldRevokeSessions) {
      await MaLamMoi.destroy({ where: { nguoi_dung_id: user.id }, transaction });
    }

    await syncProfileAndRolesInTx(user, payload, {
      id,
      previousPrimaryRole,
      previousPrimaryDeptId,
      updatedPrimaryDeptType: meta.updatedPrimaryDeptType,
      validatedRoleRows: meta.validatedRoleRows,
      transaction,
    });
  });

  if (meta.shouldRevokeSessions) {
    await revokeGraceTokensSafe(user.id);
    disconnectUserSockets(
      user.id,
      meta.isDeactivated
        ? 'Tài khoản của bạn đã bị vô hiệu hóa hoặc đã nghỉ việc.'
        : 'Thông tin bảo mật tài khoản đã thay đổi. Vui lòng đăng nhập lại.'
    );
  }
  if (meta.isDeactivated) await purgeUserBiometricsCache(user.id);

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'UPDATE_USER',
    doi_tuong_id: String(user.id),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip,
    chi_tiet: { updatedFields: Object.keys(payload) },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  await invalidateDepartmentCatalogCache({ includeEdges: false });
  return fetchUserById(user.id, currentUser);
};

// Khóa mềm tài khoản người dùng, thu hồi phiên và gỡ sinh trắc học khỏi RAM/cache
const softDeleteUser = async (id, currentUser, dia_chi_ip = null) => {
  if (!isValidUuid(id)) {
    throw new ServiceError('Mã người dùng không hợp lệ.', 400);
  }
  if (String(id) === String(currentUser.id)) {
    throw new ServiceError('Bạn không thể tự vô hiệu hóa tài khoản của chính mình.', 400);
  }

  const user = await NguoiDung.findByPk(id, {
    include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro' }],
  });
  if (!user) throw new ServiceError('Không tìm thấy người dùng.', 404);

  const targetActiveRoles = getActiveUserRoles(user);
  const editorRoles = getActiveUserRoles(currentUser);

  if (targetActiveRoles.has('bgh') && !editorRoles.has('bgh')) {
    throw new ServiceError('Chỉ Lãnh đạo Ban Giám Hiệu mới có quyền vô hiệu hóa tài khoản Ban Giám Hiệu.', 403);
  }
  if (targetActiveRoles.has('admin') && !editorRoles.has('bgh')) {
    throw new ServiceError('Chỉ Lãnh đạo Ban Giám Hiệu mới có quyền vô hiệu hóa tài khoản Quản trị viên.', 403);
  }

  await runInTransaction(async (transaction) => {
    await assertUserCanBeDeactivated(user.id, transaction);
    user.kich_hoat = false;
    user.trang_thai_lam_viec = 'da_nghi_viec';
    user.phien_ban_token = (user.phien_ban_token || 1) + 1;
    await user.save({ transaction });
    await MaLamMoi.destroy({ where: { nguoi_dung_id: user.id }, transaction });
  });

  await revokeGraceTokensSafe(user.id);
  disconnectUserSockets(user.id, 'Tài khoản của bạn đã bị vô hiệu hóa hoặc đã nghỉ việc.');
  await purgeUserBiometricsCache(user.id);

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'SOFT_DELETE_USER',
    doi_tuong_id: String(user.id),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip,
    chi_tiet: { message: `Vô hiệu hóa tài khoản: ${user.email}` },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  await invalidateDepartmentCatalogCache({ includeEdges: false });
  return { message: 'Đã vô hiệu hóa tài khoản thành công.' };
};

module.exports = {
  ServiceError,
  fetchUsers,
  fetchUserById,
  createNewUser,
  importUsersFromExcel,
  updateExistingUser,
  softDeleteUser,
  registerFaceDescriptorForUser,
  registerFaceImagesForUser,
  removeFaceDescriptorForUser,
};
