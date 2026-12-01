// Định dạng hồ sơ người dùng, kiểm tra quyền gán vai trò và chuẩn bị bản ghi tạo mới nhân sự.
const { Op } = require('sequelize');
const { NguoiDung, HoSoCanBo, VaiTroNguoiDung, PhongBan } = require('../../models');
const { normalizeRole, getActiveUserRoles } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  EMAIL_REGEX,
  PHONE_REGEX,
  CCCD_REGEX,
  VISITING_CONTRACT_TYPES,
  VALID_GENDERS,
  VALID_ACADEMIC_RANKS,
  VALID_DEGREES,
  VALID_STAFF_TYPES,
  VALID_CONTRACT_TYPES,
  VALID_EMPLOYMENT_STATUSES,  formatDateOnlyOutput,
  validateProfileDatesAndContacts,
  getTodayVietnamDate,
  buildDefaultRolesArray,
  validateDepartmentRoleRule,
  normalizeAndValidateRoleRows,
  validateProfileNumericFields,
} = require('./nguoiDungValidation.helper');

const USER_INCLUDES = [
  { model: PhongBan, as: 'don_vi_chinh', attributes: ['id', 'ten_phong_ban', 'loai_don_vi', 'don_vi_cha_id'] },
  { model: HoSoCanBo, as: 'ho_so' },
  {
    model: VaiTroNguoiDung,
    as: 'danh_sach_vai_tro',
    include: [{ model: PhongBan, as: 'don_vi', attributes: ['id', 'ten_phong_ban', 'loai_don_vi'] }],
  },
];

// Gộp dữ liệu tài khoản, hồ sơ cán bộ và trạng thái Face ID để trả về client
const formatUserDetail = (userInstance, faceTemplate = null) => {
  const raw =
    typeof userInstance.get === 'function'
      ? userInstance.get({ plain: true })
      : userInstance.toJSON
        ? userInstance.toJSON()
        : { ...userInstance };
  delete raw.mat_khau_ma_hoa;
  const rawProfile =
    raw.ho_so && typeof raw.ho_so === 'object'
      ? typeof raw.ho_so.get === 'function'
        ? raw.ho_so.get({ plain: true })
        : typeof raw.ho_so.toJSON === 'function'
          ? raw.ho_so.toJSON()
          : { ...raw.ho_so }
      : {};
  const profile = { ...rawProfile };
  delete profile.id;
  delete profile.nguoi_dung_id;
  delete profile.tao_luc;
  delete profile.cap_nhat_luc;
  const deptObj = raw.don_vi_chinh || null;
  const isRegistered = Boolean(faceTemplate);

  return {
    ...profile,
    ...raw,
    id: raw.id,
    ho_ten: raw.ho_ten || '',
    ma_can_bo: raw.ma_can_bo || '',
    so_dien_thoai: raw.so_dien_thoai || '',
    vai_tro_chinh: normalizeRole(raw.vai_tro_chinh),
    don_vi_chinh_id: raw.don_vi_chinh_id || deptObj?.id || null,
    don_vi_chinh: deptObj,
    ten_phong_ban: deptObj?.ten_phong_ban || '',
    hoc_ham: profile.hoc_ham || 'khong',
    hoc_vi: profile.hoc_vi || 'cu_nhan',
    loai_nhan_su: profile.loai_nhan_su || 'giang_vien',
    loai_hop_dong: profile.loai_hop_dong || 'toan_thoi_gian',
    gioi_tinh: profile.gioi_tinh || 'nam',
    ngay_sinh: formatDateOnlyOutput(profile.ngay_sinh),
    ngay_vao_lam: formatDateOnlyOutput(profile.ngay_vao_lam),
    ngay_bat_dau_giang_day: formatDateOnlyOutput(profile.ngay_bat_dau_giang_day),
    ngay_het_han_hop_dong: formatDateOnlyOutput(profile.ngay_het_han_hop_dong),
    trang_thai_lam_viec: raw.trang_thai_lam_viec || 'dang_lam_viec',
    anh_dai_dien: raw.anh_dai_dien || null,
    tham_nien_nam: userInstance.ho_so?.tham_nien_nam ?? 0,
    da_dang_ky_face: isRegistered,
    ngay_dang_ky_face: faceTemplate?.ngay_dang_ky || null,
    so_luong_mau: faceTemplate?.so_luong_mau || 0,
    mo_hinh_ai: isRegistered ? (faceTemplate?.mo_hinh_ai || 'buffalo_s') : null,
    so_chieu_vector: isRegistered ? (faceTemplate?.so_chieu_vector || 512) : null,
    mac_dinh: isRegistered ? Boolean(faceTemplate?.mac_dinh ?? true) : false,
    trang_thai_khuon_mat: isRegistered ? (faceTemplate?.trang_thai || 'da_kich_hoat') : null,
    anh_khuon_mat: isRegistered ? (faceTemplate?.anh_dai_dien || null) : null,
  };
};

// Lấy danh sách ID người dùng thuộc tập đơn vị (bao gồm đơn vị chính và vai trò kiêm nhiệm còn hiệu lực)
const resolveUserIdsInDepartments = async (departmentIds) => {
  const todayKey = getTodayVietnamDate();
  const [directUsers, roleUsers] = await Promise.all([
    NguoiDung.findAll({
      where: { don_vi_chinh_id: { [Op.in]: departmentIds } },
      attributes: ['id'],
      raw: true,
    }),
    VaiTroNguoiDung.findAll({
      where: {
        don_vi_id: { [Op.in]: departmentIds },
        tu_ngay: { [Op.lte]: todayKey },
        [Op.or]: [{ den_ngay: null }, { den_ngay: { [Op.gte]: todayKey } }],
      },
      attributes: ['nguoi_dung_id'],
      raw: true,
    }),
  ]);
  return new Set([
    ...directUsers.map((u) => String(u.id)),
    ...roleUsers.map((r) => String(r.nguoi_dung_id)),
  ]);
};

// Trích xuất danh sách mã vai trò chuẩn hóa từ yêu cầu tạo/cập nhật tài khoản
const extractRequestedRoleCodes = (primaryRole, roleList) => {
  const roles = [];
  if (primaryRole !== undefined && primaryRole !== null) {
    const code = normalizeRole(primaryRole);
    if (code) roles.push(code);
  }
  if (Array.isArray(roleList)) {
    for (const item of roleList) {
      const rawCode = typeof item === 'object' && item !== null ? item.ma_vai_tro : item;
      const code = normalizeRole(rawCode);
      if (code) roles.push(code);
    }
  }
  return roles;
};

// Kiểm tra người thực hiện có đủ thẩm quyền gán các vai trò cấp cao (bgh, admin)
const assertRoleAssignmentAllowed = (currentUser, requestedRoles) => {
  const activeRoles = getActiveUserRoles(currentUser);
  const isTopAdmin = activeRoles.has('admin') || activeRoles.has('bgh');

  if (!activeRoles.has('bgh') && requestedRoles.includes('bgh')) {
    throw new ServiceError('Chỉ Ban Giám Hiệu mới có quyền gán vai trò Ban Giám Hiệu.', 403);
  }
  if (!isTopAdmin && requestedRoles.includes('admin')) {
    throw new ServiceError('Chỉ Quản trị viên hoặc Ban Giám Hiệu mới có quyền gán vai trò Quản trị viên.', 403);
  }
};

// Kiểm tra & chuẩn hóa dữ liệu tạo tài khoản nhân sự trước khi ghi DB
const prepareNewUserRecords = async (data, currentUser) => {
  const finalName = (data.ho_ten || '').trim();
  const finalEmail = (data.email || '').trim().toLowerCase();
  const finalStaffCode = (data.ma_can_bo || '').trim().toUpperCase();
  const finalRole = normalizeRole(data.vai_tro_chinh || 'giang_vien');
  const finalDeptId = data.don_vi_chinh_id || null;
  const password = data.mat_khau;
  const finalContractType = String(data.loai_hop_dong || 'toan_thoi_gian').toLowerCase().trim();
  const finalGender = String(data.gioi_tinh || 'nam').toLowerCase().trim();
  const finalAcademicRank = String(data.hoc_ham || 'khong').toLowerCase().trim();
  const finalDegree = String(data.hoc_vi || 'cu_nhan').toLowerCase().trim();
  const finalStaffType = String(
    data.loai_nhan_su || (finalRole === 'giang_vien' ? 'giang_vien' : 'nhan_vien')
  )
    .toLowerCase()
    .trim();
  const finalWorkStatus = String(data.trang_thai_lam_viec || 'dang_lam_viec').toLowerCase().trim();
  const cleanPhone = data.so_dien_thoai ? String(data.so_dien_thoai).replace(/[\s.-]/g, '').trim() : null;
  const cleanCccd = data.so_cccd ? String(data.so_cccd).trim() : null;

  const requestedRoles = extractRequestedRoleCodes(finalRole, data.danh_sach_vai_tro);
  assertRoleAssignmentAllowed(currentUser, requestedRoles);

  if (!finalName || finalName.length < 2) {
    throw new ServiceError('Họ tên phải có ít nhất 2 ký tự.', 400);
  }
  if (!finalEmail || !EMAIL_REGEX.test(finalEmail)) {
    throw new ServiceError('Địa chỉ email không hợp lệ.', 400);
  }
  if (!finalStaffCode) {
    throw new ServiceError('Mã cán bộ / giảng viên không được để trống.', 400);
  }
  if (!password || String(password).length < 6) {
    throw new ServiceError('Mật khẩu phải có ít nhất 6 ký tự.', 400);
  }
  if (cleanPhone && !PHONE_REGEX.test(cleanPhone)) {
    throw new ServiceError('Số điện thoại không hợp lệ (cần 10–11 số bắt đầu bằng 0 hoặc +84).', 400);
  }
  if (cleanCccd && !CCCD_REGEX.test(cleanCccd)) {
    throw new ServiceError('Số CCCD / CMND phải gồm đúng 9 hoặc 12 chữ số.', 400);
  }
  if (!VALID_GENDERS.includes(finalGender)) {
    throw new ServiceError('Giới tính phải là một trong: nam, nu, khac.', 400);
  }
  if (!VALID_ACADEMIC_RANKS.includes(finalAcademicRank)) {
    throw new ServiceError('Học hàm phải là một trong: khong, pho_giao_su, giao_su.', 400);
  }
  if (!VALID_DEGREES.includes(finalDegree)) {
    throw new ServiceError('Học vị phải là một trong: cu_nhan, ky_su, thac_si, tien_si, khac.', 400);
  }
  if (!VALID_STAFF_TYPES.includes(finalStaffType)) {
    throw new ServiceError('Loại nhân sự phải là một trong: giang_vien, can_bo_quan_ly, chuyen_vien, nhan_vien.', 400);
  }
  if (!VALID_CONTRACT_TYPES.includes(finalContractType)) {
    throw new ServiceError('Loại hợp đồng không hợp lệ.', 400);
  }
  if (!VALID_EMPLOYMENT_STATUSES.includes(finalWorkStatus)) {
    throw new ServiceError('Trạng thái làm việc không hợp lệ.', 400);
  }
  const todayVn = getTodayVietnamDate();
  const {
    normDob: finalNgaySinh,
    normJoin: parsedNgayVaoLam,
    normTeach: finalNgayGiangDay,
    normExpiry: finalNgayHetHan,
  } = validateProfileDatesAndContacts({
    so_dien_thoai: cleanPhone,
    so_cccd: cleanCccd,
    ma_so_thue: data.ma_so_thue,
    so_tai_khoan_ngan_hang: data.so_tai_khoan_ngan_hang,
    ten_ngan_hang: data.ten_ngan_hang,
    ngay_sinh: data.ngay_sinh,
    ngay_vao_lam: data.ngay_vao_lam || todayVn,
    ngay_bat_dau_giang_day: data.ngay_bat_dau_giang_day,
    ngay_het_han_hop_dong: data.ngay_het_han_hop_dong,
    todayVn,
  });
  const finalNgayVaoLam = parsedNgayVaoLam || todayVn;

  if (data.anh_dai_dien !== undefined && data.anh_dai_dien !== null && String(data.anh_dai_dien).trim() !== '') {
    throw new ServiceError(
      'Tài khoản tạo mới luôn sử dụng ảnh đại diện mặc định. Cán bộ sẽ tự cập nhật ảnh tại Hồ sơ cá nhân.',
      403,
      'AVATAR_SELF_MANAGE_ONLY'
    );
  }

  validateProfileNumericFields(
    {
      he_so_luong: data.he_so_luong,
      so_nguoi_phu_thuoc: data.so_nguoi_phu_thuoc,
      han_muc_phep_nam: data.han_muc_phep_nam,
    },
    finalContractType
  );

  const primaryDept = await validateDepartmentRoleRule(finalRole, finalDeptId);

  const rawRolesInput = Array.isArray(data.danh_sach_vai_tro) && data.danh_sach_vai_tro.length > 0
    ? data.danh_sach_vai_tro
    : buildDefaultRolesArray(finalRole, finalDeptId, primaryDept?.loai_don_vi || null);
  const validatedRoleRows = await normalizeAndValidateRoleRows(rawRolesInput, finalRole, finalDeptId);

  const defaultSalaryCoeff = VISITING_CONTRACT_TYPES.includes(finalContractType) ? 0 : 2.34;

  return {
    rawPassword: String(password),
    userRecord: {
      ho_ten: finalName,
      email: finalEmail,
      ma_can_bo: finalStaffCode,
      vai_tro_chinh: finalRole,
      don_vi_chinh_id: finalDeptId,
      so_dien_thoai: cleanPhone,
      trang_thai_lam_viec: finalWorkStatus,
      anh_dai_dien: null,
      kich_hoat: true,
      phien_ban_token: 1,
    },
    profileRecord: {
      gioi_tinh: finalGender,
      ngay_sinh: finalNgaySinh,
      dia_chi: data.dia_chi ? String(data.dia_chi).trim() : '',
      chuc_vu: data.chuc_vu ? String(data.chuc_vu).trim() : '',
      loai_nhan_su: finalStaffType,
      loai_hop_dong: finalContractType,
      ngay_vao_lam: finalNgayVaoLam,
      ngay_het_han_hop_dong: finalNgayHetHan,
      hoc_ham: finalAcademicRank,
      hoc_vi: finalDegree,
      ngach_luong: data.ngach_luong ? String(data.ngach_luong).trim() : 'V.07.01.03',
      he_so_luong: data.he_so_luong !== undefined ? Number(data.he_so_luong) : defaultSalaryCoeff,
      ngay_bat_dau_giang_day: finalNgayGiangDay,
      so_nguoi_phu_thuoc: data.so_nguoi_phu_thuoc !== undefined ? Number(data.so_nguoi_phu_thuoc) : 0,
      so_cccd: cleanCccd,
      ma_so_thue: data.ma_so_thue ? String(data.ma_so_thue).trim() : null,
      so_tai_khoan_ngan_hang: data.so_tai_khoan_ngan_hang ? String(data.so_tai_khoan_ngan_hang).trim() : null,
      ten_ngan_hang: data.ten_ngan_hang ? String(data.ten_ngan_hang).trim() : null,
      chi_nhanh_ngan_hang: data.chi_nhanh_ngan_hang ? String(data.chi_nhanh_ngan_hang).trim() : null,
      han_muc_phep_nam: data.han_muc_phep_nam !== undefined ? Number(data.han_muc_phep_nam) : 12,
    },
    validatedRoleRows,
  };
};

// Lưu 1 tài khoản nhân sự kèm hồ sơ & vai trò trong transaction
const persistPreparedUser = async (prepared, hashedPassword, transaction) => {
  const newUser = await NguoiDung.create(
    {
      ...prepared.userRecord,
      mat_khau_ma_hoa: hashedPassword,
    },
    { transaction }
  );

  await HoSoCanBo.create(
    {
      nguoi_dung_id: newUser.id,
      ...prepared.profileRecord,
    },
    { transaction }
  );

  const roleRows = prepared.validatedRoleRows.map((r) => ({
    nguoi_dung_id: newUser.id,
    ...r,
  }));
  await VaiTroNguoiDung.bulkCreate(roleRows, { transaction });

  return newUser;
};

module.exports = {
  USER_INCLUDES,
  formatUserDetail,
  resolveUserIdsInDepartments,
  extractRequestedRoleCodes,
  assertRoleAssignmentAllowed,
  prepareNewUserRecords,
  persistPreparedUser,
};
