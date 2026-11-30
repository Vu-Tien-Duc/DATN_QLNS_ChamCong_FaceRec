// Quản lý tài khoản nhân sự, hồ sơ cán bộ, vai trò theo khoa và khóa mềm tài khoản.
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  NguoiDung,
  HoSoCanBo,
  VaiTroNguoiDung,
  PhongBan,
  LichTrinh,
  NgoaiLeLichTrinh,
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
const { normalizeSafeAvatarUrl } = require('../heThong/taiTep.service');
const { disconnectUserSockets } = require('../../config/socket');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  EMAIL_REGEX,
  GLOBAL_SCOPE_ROLES,
  USER_INCLUDES,
  formatDateOnlyOutput,
  validateProfileDatesAndContacts,
  getTodayVietnamDate,
  expandDepartmentIds,
  revokeGraceTokensSafe,
  purgeUserBiometricsCache,
  buildDefaultRolesArray,
  validateDepartmentRoleRule,
  normalizeAndValidateRoleRows,
  validateProfileNumericFields,
  formatUserDetail,
  resolveUserIdsInDepartments,
  extractRequestedRoleCodes,
  assertRoleAssignmentAllowed,
  prepareNewUserRecords,
  persistPreparedUser,
} = require('./nguoiDungValidation.helper');
const { importUsersFromExcel } = require('./nguoiDungNhapExcel.service');

// Lấy danh sách người dùng có phân trang, tìm kiếm và lọc theo đơn vị (đệ quy), vai trò đa nhiệm
const fetchUsers = async ({ vai_tro, don_vi_id, kich_hoat, tim_kiem, page = 1, limit = 20, trang, gioi_han, currentUser }) => {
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

  const { page: pageNum, limit: limitNum, offset } = normalizePagination(trang ?? page, gioi_han ?? limit, 100);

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

  return fetchUserById(createdId, currentUser);
};

const SELF_EDIT_ALLOWED_FIELDS = new Set([
  'ho_ten', 'so_dien_thoai', 'anh_dai_dien', 'gioi_tinh', 'ngay_sinh',
  'dia_chi', 'so_tai_khoan_ngan_hang', 'ten_ngan_hang', 'chi_nhanh_ngan_hang',
]);

const UNIT_LEADER_EDIT_ALLOWED_FIELDS = new Set([
  'ho_ten', 'so_dien_thoai', 'gioi_tinh', 'ngay_sinh', 'dia_chi', 'chuc_vu',
]);

// Kiểm tra điều kiện trước khi khóa / vô hiệu hóa tài khoản nhân sự
const assertUserCanBeDeactivated = async (userId, transaction) => {
  const todayVn = getTodayVietnamDate();

  const [activeScheduleCount, activeSubstituteCount, managedDepartments] = await Promise.all([
    LichTrinh.count({
      where: {
        nguoi_dung_id: userId,
        ngay_ket_thuc: { [Op.gte]: todayVn },
      },
      transaction,
    }),
    NgoaiLeLichTrinh.count({
      where: {
        giang_vien_day_thay_id: userId,
        [Op.or]: [
          { ngay_day_bu: { [Op.gte]: todayVn } },
          { ngay: { [Op.gte]: todayVn } },
        ],
      },
      transaction,
    }),
    PhongBan.findAll({
      where: { truong_don_vi_id: userId },
      attributes: ['id', 'ten_phong_ban'],
      transaction,
    }),
  ]);

  const totalActiveSchedules = Number(activeScheduleCount || 0) + Number(activeSubstituteCount || 0);
  if (totalActiveSchedules > 0) {
    const detailParts = [];
    if (activeScheduleCount > 0) detailParts.push(`${activeScheduleCount} lịch giảng dạy`);
    if (activeSubstituteCount > 0) detailParts.push(`${activeSubstituteCount} lịch phân công dạy thay`);
    throw new ServiceError(
      `Không thể khóa tài khoản vì giảng viên đang có ${detailParts.join(' và ')} còn hiệu lực trên hệ thống. Vui lòng chuyển giao hoặc kết thúc lịch dạy trước khi khóa.`,
      409,
      'USER_HAS_ACTIVE_SCHEDULES',
      {
        so_lich_giang_day: Number(activeScheduleCount || 0),
        so_lich_day_thay: Number(activeSubstituteCount || 0),
        tong_lich_hieu_luc: totalActiveSchedules,
      }
    );
  }

  if (Array.isArray(managedDepartments) && managedDepartments.length > 0) {
    const deptNames = managedDepartments.map((d) => d.ten_phong_ban).filter(Boolean).join(', ');
    throw new ServiceError(
      `Không thể khóa tài khoản vì nhân sự đang giữ chức vụ Trưởng đơn vị (${deptNames}). Vui lòng bàn giao chức vụ trước khi khóa.`,
      409,
      'USER_IS_DEPARTMENT_MANAGER',
      {
        don_vi_dang_quan_ly: managedDepartments.map((d) => ({
          id: d.id,
          ten_phong_ban: d.ten_phong_ban,
        })),
      }
    );
  }
};

const pickAllowedFields = (source, allowedSet) => {
  const picked = {};
  for (const key of Object.keys(source)) {
    if (allowedSet.has(key)) picked[key] = source[key];
  }
  return picked;
};

// Lọc phạm vi trường được phép sửa theo vai trò (chính chủ / trưởng đơn vị / quản trị) và chặn sửa tài khoản cấp cao trái quyền
const resolveScopedUpdatePayload = async (id, data, currentUser, targetUser) => {
  const isSelf = String(currentUser.id) === String(id);
  const editorRoles = getActiveUserRoles(currentUser);
  const isTopAdmin = editorRoles.has('admin') || editorRoles.has('bgh');
  const isGlobalHrEditor = isTopAdmin || editorRoles.has('tccb');
  const isUnitLeaderOnly = hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES) && !isGlobalHrEditor;

  if (isSelf && (data.kich_hoat === false || data.trang_thai_lam_viec === 'da_nghi_viec')) {
    throw new ServiceError('Bạn không thể tự vô hiệu hóa tài khoản của chính mình.', 400);
  }

  let payload = { ...data };
  if (isSelf && !isTopAdmin) {
    payload = pickAllowedFields(payload, SELF_EDIT_ALLOWED_FIELDS);
  } else if (!isSelf && isUnitLeaderOnly) {
    const inScope = await isUserInDeanScope(currentUser, id);
    if (!inScope) {
      throw new ServiceError('Bạn không có quyền sửa thông tin nhân sự ngoài phạm vi quản lý của đơn vị.', 403);
    }
    payload = pickAllowedFields(payload, UNIT_LEADER_EDIT_ALLOWED_FIELDS);
  }

  const targetActiveRoles = getActiveUserRoles(targetUser);
  const requestedRoles = extractRequestedRoleCodes(payload.vai_tro_chinh, payload.danh_sach_vai_tro);
  assertRoleAssignmentAllowed(currentUser, requestedRoles);

  if (!isSelf) {
    const sensitiveKeys = [
      'kich_hoat', 'trang_thai_lam_viec', 'vai_tro_chinh', 'danh_sach_vai_tro',
      'don_vi_chinh_id', 'mat_khau', 'email', 'ma_can_bo', 'so_dien_thoai',
    ];
    const hasSensitiveMutation = sensitiveKeys.some((k) => payload[k] !== undefined);
    if (targetActiveRoles.has('bgh') && !editorRoles.has('bgh') && hasSensitiveMutation) {
      throw new ServiceError('Chỉ Ban Giám Hiệu mới có quyền thay đổi thông tin nhạy cảm, trạng thái hoặc vai trò của tài khoản Ban Giám Hiệu.', 403);
    }
    if (targetActiveRoles.has('admin') && !editorRoles.has('bgh') && hasSensitiveMutation) {
      throw new ServiceError('Chỉ Ban Giám Hiệu mới có quyền thay đổi thông tin nhạy cảm, trạng thái hoặc vai trò của tài khoản Quản trị viên.', 403);
    }
  }

  return { payload, isSelf, isGlobalHrEditor };
};

// Kiểm tra, chuẩn hóa và gán thay đổi lên bản ghi NguoiDung trước khi mở Transaction
const prepareUserUpdateMutations = async (user, payload, { isSelf, isGlobalHrEditor }) => {
  if (payload.ho_ten !== undefined) {
    const trimmedName = String(payload.ho_ten || '').trim();
    if (!trimmedName) throw new ServiceError('Họ tên không được để trống.', 400);
    user.ho_ten = trimmedName;
  }

  let pendingEmailCheck = null;
  if (payload.email !== undefined) {
    const normalizedEmail = String(payload.email || '').trim().toLowerCase();
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new ServiceError('Địa chỉ email không hợp lệ.', 400);
    }
    if (normalizedEmail !== user.email) pendingEmailCheck = normalizedEmail;
    user.email = normalizedEmail;
  }

  let pendingStaffCodeCheck = null;
  if (payload.ma_can_bo !== undefined) {
    const code = String(payload.ma_can_bo || '').trim().toUpperCase();
    if (!code) throw new ServiceError('Mã cán bộ / giảng viên không được để trống.', 400);
    if (code !== user.ma_can_bo) pendingStaffCodeCheck = code;
    user.ma_can_bo = code;
  }

  if (payload.don_vi_chinh_id !== undefined) {
    if (payload.don_vi_chinh_id && !isValidUuid(payload.don_vi_chinh_id)) {
      throw new ServiceError('Mã đơn vị (don_vi_chinh_id) không đúng định dạng UUID.', 400);
    }
    user.don_vi_chinh_id = payload.don_vi_chinh_id || null;
  }
  if (payload.vai_tro_chinh !== undefined) {
    const normPrimary = normalizeRole(payload.vai_tro_chinh);
    if (!normPrimary) throw new ServiceError('Vai trò chính không hợp lệ.', 400);
    user.vai_tro_chinh = normPrimary;
  }
  let updatedPrimaryDept = null;
  if (payload.don_vi_chinh_id !== undefined || payload.vai_tro_chinh !== undefined) {
    updatedPrimaryDept = await validateDepartmentRoleRule(normalizeRole(user.vai_tro_chinh), user.don_vi_chinh_id);
  }

  const effectiveContractType = payload.loai_hop_dong || user.ho_so?.loai_hop_dong || 'toan_thoi_gian';
  validateProfileNumericFields(
    {
      he_so_luong: payload.he_so_luong,
      so_nguoi_phu_thuoc: payload.so_nguoi_phu_thuoc,
      han_muc_phep_nam: payload.han_muc_phep_nam,
    },
    effectiveContractType
  );

  const contactDateKeys = [
    'so_dien_thoai', 'so_cccd', 'ma_so_thue', 'so_tai_khoan_ngan_hang', 'ten_ngan_hang',
    'ngay_sinh', 'ngay_vao_lam', 'ngay_bat_dau_giang_day', 'ngay_het_han_hop_dong',
  ];
  if (contactDateKeys.some((k) => payload[k] !== undefined)) {
    const mergeField = (k, fallback) => (payload[k] !== undefined ? payload[k] : fallback);
    const { normDob, normJoin, normTeach, normExpiry } = validateProfileDatesAndContacts({
      so_dien_thoai: payload.so_dien_thoai,
      so_cccd: payload.so_cccd,
      ma_so_thue: payload.ma_so_thue,
      so_tai_khoan_ngan_hang: mergeField('so_tai_khoan_ngan_hang', user.ho_so?.so_tai_khoan_ngan_hang),
      ten_ngan_hang: mergeField('ten_ngan_hang', user.ho_so?.ten_ngan_hang),
      ngay_sinh: mergeField('ngay_sinh', formatDateOnlyOutput(user.ho_so?.ngay_sinh)),
      ngay_vao_lam: mergeField('ngay_vao_lam', formatDateOnlyOutput(user.ho_so?.ngay_vao_lam)),
      ngay_bat_dau_giang_day: mergeField('ngay_bat_dau_giang_day', formatDateOnlyOutput(user.ho_so?.ngay_bat_dau_giang_day)),
      ngay_het_han_hop_dong: mergeField('ngay_het_han_hop_dong', formatDateOnlyOutput(user.ho_so?.ngay_het_han_hop_dong)),
      todayVn: getTodayVietnamDate(),
    });
    if (payload.ngay_sinh !== undefined) payload.ngay_sinh = normDob;
    if (payload.ngay_vao_lam !== undefined && normJoin) payload.ngay_vao_lam = normJoin;
    if (payload.ngay_bat_dau_giang_day !== undefined) payload.ngay_bat_dau_giang_day = normTeach;
    if (payload.ngay_het_han_hop_dong !== undefined) payload.ngay_het_han_hop_dong = normExpiry;
  }

  const validatedRoleRows = Array.isArray(payload.danh_sach_vai_tro)
    ? await normalizeAndValidateRoleRows(payload.danh_sach_vai_tro, user.vai_tro_chinh, user.don_vi_chinh_id)
    : null;

  const wasAlreadyDeactivated = user.kich_hoat === false || user.trang_thai_lam_viec === 'da_nghi_viec';
  if (payload.so_dien_thoai !== undefined) user.so_dien_thoai = payload.so_dien_thoai || null;
  if (payload.trang_thai_lam_viec !== undefined) user.trang_thai_lam_viec = payload.trang_thai_lam_viec;

  if (payload.anh_dai_dien !== undefined) {
    const nextAvatarUrl = normalizeSafeAvatarUrl(payload.anh_dai_dien);
    const currentAvatarUrl = user.anh_dai_dien || null;
    if (!isSelf && nextAvatarUrl !== null && nextAvatarUrl !== currentAvatarUrl) {
      throw new ServiceError(
        'Ảnh đại diện do từng cá nhân tự cập nhật tại Hồ sơ cá nhân. Quản trị viên chỉ có thể đặt lại về ảnh mặc định.',
        403,
        'AVATAR_SELF_MANAGE_ONLY'
      );
    }
    if (!isSelf && !isGlobalHrEditor && nextAvatarUrl !== currentAvatarUrl) {
      throw new ServiceError(
        'Chỉ Quản trị viên, Ban Giám Hiệu hoặc TCCB mới có quyền đặt lại ảnh đại diện mặc định cho nhân sự.',
        403,
        'AVATAR_RESET_FORBIDDEN'
      );
    }
    user.anh_dai_dien = nextAvatarUrl;
  }

  if (payload.kich_hoat !== undefined) user.kich_hoat = Boolean(payload.kich_hoat);
  if (user.trang_thai_lam_viec === 'da_nghi_viec') user.kich_hoat = false;

  let passwordChanged = false;
  if (payload.mat_khau) {
    if (String(payload.mat_khau).length < 6) throw new ServiceError('Mật khẩu phải có ít nhất 6 ký tự.', 400);
    const salt = await bcrypt.genSalt(10);
    user.mat_khau_ma_hoa = await bcrypt.hash(payload.mat_khau, salt);
    user.doi_mat_khau_luc = new Date();
    passwordChanged = true;
  }

  const isDeactivated = user.kich_hoat === false || user.trang_thai_lam_viec === 'da_nghi_viec';
  const isTransitioningToDeactivated = !wasAlreadyDeactivated && isDeactivated;
  const shouldRevokeSessions = isDeactivated || passwordChanged;
  if (shouldRevokeSessions) {
    user.phien_ban_token = (user.phien_ban_token || 1) + 1;
  }

  return {
    pendingEmailCheck,
    pendingStaffCodeCheck,
    validatedRoleRows,
    updatedPrimaryDeptType: updatedPrimaryDept?.loai_don_vi || null,
    isTransitioningToDeactivated,
    shouldRevokeSessions,
    isDeactivated,
  };
};

// Đồng bộ thay đổi vào HoSoCanBo và bảng phân vai VaiTroNguoiDung trong transaction
const syncProfileAndRolesInTx = async (
  user,
  payload,
  { id, previousPrimaryRole, previousPrimaryDeptId, updatedPrimaryDeptType, validatedRoleRows, transaction }
) => {
  const profileUpdates = {};
  const profileFields = [
    'gioi_tinh', 'ngay_sinh', 'dia_chi', 'chuc_vu', 'loai_nhan_su',
    'loai_hop_dong', 'ngay_vao_lam', 'ngay_het_han_hop_dong', 'hoc_ham',
    'hoc_vi', 'ngach_luong', 'ngay_bat_dau_giang_day', 'so_cccd',
    'ma_so_thue', 'so_tai_khoan_ngan_hang', 'ten_ngan_hang', 'chi_nhanh_ngan_hang',
  ];
  for (const f of profileFields) {
    if (payload[f] !== undefined) {
      profileUpdates[f] =
        f === 'dia_chi' || f === 'chuc_vu'
          ? String(payload[f] ?? '')
          : payload[f] === ''
            ? null
            : payload[f];
    }
  }
  if (payload.he_so_luong !== undefined) profileUpdates.he_so_luong = Number(payload.he_so_luong);
  if (payload.so_nguoi_phu_thuoc !== undefined) profileUpdates.so_nguoi_phu_thuoc = Number(payload.so_nguoi_phu_thuoc);
  if (payload.han_muc_phep_nam !== undefined) profileUpdates.han_muc_phep_nam = Number(payload.han_muc_phep_nam);

  if (Object.keys(profileUpdates).length > 0) {
    const existingProfile = await HoSoCanBo.findOne({ where: { nguoi_dung_id: id }, transaction });
    if (existingProfile) {
      await existingProfile.update(profileUpdates, { transaction });
    } else {
      await HoSoCanBo.create({ nguoi_dung_id: id, ...profileUpdates }, { transaction });
    }
  }

  // Đồng bộ 2 chiều với PhongBan.truong_don_vi_id:
  // Nếu cán bộ bị chuyển sang đơn vị khác hoặc đổi sang vai trò không còn là Trưởng đơn vị -> gỡ truong_don_vi_id cũ để tránh dữ liệu mồ côi
  if (payload.vai_tro_chinh !== undefined || payload.don_vi_chinh_id !== undefined) {
    const nextPrimaryRole = normalizeRole(user.vai_tro_chinh);
    const nextPrimaryDeptId = user.don_vi_chinh_id || null;
    const deptChanged = String(previousPrimaryDeptId || '') !== String(nextPrimaryDeptId || '');
    const roleChanged = previousPrimaryRole !== nextPrimaryRole;
    const LEADER_ROLES = new Set(['truong_khoa', 'truong_bo_mon', 'truong_phong', 'bgh']);

    if ((deptChanged || roleChanged) && (deptChanged || !LEADER_ROLES.has(nextPrimaryRole))) {
      await PhongBan.update(
        { truong_don_vi_id: null },
        { where: { truong_don_vi_id: id }, transaction }
      );
    }
  }

  if (validatedRoleRows !== null) {
    await VaiTroNguoiDung.destroy({ where: { nguoi_dung_id: id }, transaction });
    if (validatedRoleRows.length > 0) {
      await VaiTroNguoiDung.bulkCreate(
        validatedRoleRows.map((r) => ({ nguoi_dung_id: id, ...r })),
        { transaction }
      );
    }
    return;
  }

  if (payload.vai_tro_chinh !== undefined || payload.don_vi_chinh_id !== undefined) {
    const nextPrimaryRole = normalizeRole(user.vai_tro_chinh);
    const nextPrimaryDeptId = user.don_vi_chinh_id || null;
    if (
      previousPrimaryRole &&
      (previousPrimaryRole !== nextPrimaryRole ||
        String(previousPrimaryDeptId || '') !== String(nextPrimaryDeptId || ''))
    ) {
      const oldDefaultRow = buildDefaultRolesArray(previousPrimaryRole, previousPrimaryDeptId)[0];
      await VaiTroNguoiDung.destroy({
        where: {
          nguoi_dung_id: id,
          ma_vai_tro: oldDefaultRow.ma_vai_tro,
          don_vi_id: oldDefaultRow.don_vi_id,
        },
        transaction,
      });
    }

    if (payload.vai_tro_chinh !== undefined || payload.don_vi_chinh_id !== undefined) {
      const defaultRoleRow = buildDefaultRolesArray(
        user.vai_tro_chinh,
        user.don_vi_chinh_id,
        updatedPrimaryDeptType
      )[0];
      const existingRoleRow = await VaiTroNguoiDung.findOne({
        where: {
          nguoi_dung_id: id,
          ma_vai_tro: defaultRoleRow.ma_vai_tro,
          don_vi_id: defaultRoleRow.don_vi_id,
        },
        transaction,
      });
      if (!existingRoleRow) {
        await VaiTroNguoiDung.create(
          {
            nguoi_dung_id: id,
            ma_vai_tro: defaultRoleRow.ma_vai_tro,
            pham_vi: defaultRoleRow.pham_vi,
            don_vi_id: defaultRoleRow.don_vi_id,
            tu_ngay: getTodayVietnamDate(),
          },
          { transaction }
        );
      }
    }
  }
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
