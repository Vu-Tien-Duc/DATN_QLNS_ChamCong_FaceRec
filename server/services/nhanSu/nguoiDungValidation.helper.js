// Các hàm kiểm tra hợp lệ, chuẩn hóa hồ sơ cán bộ, vai trò đa nhiệm và định dạng dữ liệu nhân sự.
const { Op } = require('sequelize');
const {  PhongBan,
} = require('../../models');
const { ALL_ROLES, normalizeRole } = require('../../utils/vaiTro.utils');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const hoTroChamCong = require('../../utils/hoTroChamCong');
const ketNoiDichVuKhuonMat = require('../khuonMat/ketNoiDichVuKhuonMat');
const ServiceError = require('../../utils/loiNghiepVu');

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^(0|\+84)\d{9,10}$/;
const CCCD_REGEX = /^\d{9}$|^\d{12}$/;
const TAX_CODE_REGEX = /^\d{10}(\d{3})?$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VISITING_CONTRACT_TYPES = ['thinh_giang', 'hop_dong_vu_viec'];
const VALID_GENDERS = ['nam', 'nu', 'khac'];
const VALID_ACADEMIC_RANKS = ['khong', 'pho_giao_su', 'giao_su'];
const VALID_DEGREES = ['cu_nhan', 'ky_su', 'thac_si', 'tien_si', 'khac'];
const VALID_STAFF_TYPES = ['giang_vien', 'can_bo_quan_ly', 'chuyen_vien', 'nhan_vien'];
const VALID_CONTRACT_TYPES = ['toan_thoi_gian', 'ban_thoi_gian', 'thinh_giang', 'hop_dong_vu_viec'];
const VALID_EMPLOYMENT_STATUSES = ['dang_lam_viec', 'tam_nghi', 'da_nghi_viec'];
const VALID_ROLE_SCOPES = ['toan_truong', 'khoa', 'bo_mon', 'phong_ban'];
const GLOBAL_SCOPE_ROLES = new Set(['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan']);
const UNIT_SCOPED_ROLES = new Set([
  'truong_khoa',
  'pho_khoa',
  'truong_bo_mon',
  'pho_bo_mon',
  'truong_phong',
  'pho_phong',
  'giang_vien',
]);
const DEPUTY_DELEGATION_ROLES = new Set(['pho_khoa', 'pho_bo_mon', 'pho_phong']);
const UNIT_HEAD_ROLES = new Set(['truong_khoa', 'truong_bo_mon', 'truong_phong']);

// Chuẩn hóa giá trị DATEONLY / Date sang chuỗi YYYY-MM-DD an toàn cho client & <input type="date">
const formatDateOnlyOutput = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Kiểm tra định dạng và tính hợp lệ logic của các trường liên hệ, ngày tháng, thuế & ngân hàng
const validateProfileDatesAndContacts = ({
  so_dien_thoai,
  so_cccd,
  ma_so_thue,
  so_tai_khoan_ngan_hang,
  ten_ngan_hang,
  ngay_sinh,
  ngay_vao_lam,
  ngay_bat_dau_giang_day,
  ngay_het_han_hop_dong,
  todayVn,
}) => {
  if (so_dien_thoai !== undefined && so_dien_thoai !== null && String(so_dien_thoai).trim() !== '') {
    const cleanPhone = String(so_dien_thoai).replace(/[\s.-]/g, '').trim();
    if (!PHONE_REGEX.test(cleanPhone)) {
      throw new ServiceError('Số điện thoại không hợp lệ (cần 10–11 số bắt đầu bằng 0 hoặc +84).', 400);
    }
  }
  if (so_cccd !== undefined && so_cccd !== null && String(so_cccd).trim() !== '') {
    const cleanCccd = String(so_cccd).trim();
    if (!CCCD_REGEX.test(cleanCccd)) {
      throw new ServiceError('Số CCCD / CMND phải gồm đúng 9 hoặc 12 chữ số.', 400);
    }
  }
  if (ma_so_thue !== undefined && ma_so_thue !== null && String(ma_so_thue).trim() !== '') {
    const cleanTax = String(ma_so_thue).trim();
    if (!TAX_CODE_REGEX.test(cleanTax)) {
      throw new ServiceError('Mã số thuế cá nhân phải gồm đúng 10 hoặc 13 chữ số.', 400);
    }
  }

  const hasBankAccount = Boolean(so_tai_khoan_ngan_hang && String(so_tai_khoan_ngan_hang).trim() !== '');
  const hasBankName = Boolean(ten_ngan_hang && String(ten_ngan_hang).trim() !== '');
  if (hasBankAccount && !hasBankName) {
    throw new ServiceError('Vui lòng nhập tên ngân hàng tương ứng với số tài khoản.', 400);
  }
  if (hasBankName && !hasBankAccount) {
    throw new ServiceError('Vui lòng nhập số tài khoản ngân hàng khi đã điền tên ngân hàng.', 400);
  }

  const checkIso = (raw, label) => {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const str = String(raw).trim().slice(0, 10);
    if (!ISO_DATE_REGEX.test(str)) {
      throw new ServiceError(`${label} phải đúng định dạng YYYY-MM-DD.`, 400);
    }
    return str;
  };

  const normDob = checkIso(ngay_sinh, 'Ngày sinh');
  const normJoin = checkIso(ngay_vao_lam, 'Ngày vào làm');
  const normTeach = checkIso(ngay_bat_dau_giang_day, 'Ngày bắt đầu giảng dạy');
  const normExpiry = checkIso(ngay_het_han_hop_dong, 'Ngày hết hạn hợp đồng');

  if (normDob && normDob > todayVn) {
    throw new ServiceError('Ngày sinh không được lớn hơn ngày hiện tại.', 400);
  }
  if (normTeach && normTeach > todayVn) {
    throw new ServiceError('Ngày bắt đầu giảng dạy không được lớn hơn ngày hiện tại.', 400);
  }
  if (normTeach && normDob && normTeach <= normDob) {
    throw new ServiceError('Ngày bắt đầu giảng dạy phải sau ngày sinh.', 400);
  }
  if (normExpiry && normJoin && normExpiry < normJoin) {
    throw new ServiceError('Ngày hết hạn hợp đồng phải sau hoặc bằng ngày vào làm.', 400);
  }

  return { normDob, normJoin, normTeach, normExpiry };
};

// Lấy ngày hiện tại theo múi giờ Việt Nam (YYYY-MM-DD)
const getTodayVietnamDate = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

// Mở rộng danh sách đơn vị gồm đơn vị gốc và các bộ môn con trực thuộc
const expandDepartmentIds = async (rootDeptId) => {
  const allIds = [String(rootDeptId)];
  let currentParents = [String(rootDeptId)];
  while (currentParents.length > 0) {
    const children = await PhongBan.findAll({
      where: { don_vi_cha_id: { [Op.in]: currentParents } },
      attributes: ['id'],
      raw: true,
    });
    const nextIds = children.map((c) => String(c.id)).filter((id) => !allIds.includes(id));
    if (nextIds.length === 0) break;
    allIds.push(...nextIds);
    currentParents = nextIds;
  }
  return allIds;
};

// Thu hồi grace tokens trên Redis sau khi vô hiệu hóa tài khoản / đổi mật khẩu
const revokeGraceTokensSafe = async (userId) => {
  const { revokeUserGraceTokens } = require('../heThong/xacThuc.service');
  await revokeUserGraceTokens(userId).catch(() => {});
};

// Gỡ vector sinh trắc học khỏi RAM AI Service và xóa cache bộ nhớ đệm
const purgeUserBiometricsCache = async (userId) => {
  await ketNoiDichVuKhuonMat.removeFaissTemplate(String(userId)).catch(() => {});
  await Promise.resolve(hoTroChamCong.invalidateFaceCache()).catch(() => {});
};

// Tạo mảng vai trò mặc định tương ứng với vai trò chính và đơn vị
const buildDefaultRolesArray = (roleStr, don_vi_id = null, deptType = null) => {
  const norm = normalizeRole(roleStr);
  if (GLOBAL_SCOPE_ROLES.has(norm)) {
    return [{ ma_vai_tro: norm, pham_vi: 'toan_truong', don_vi_id: null }];
  }

  let pham_vi;
  if (['truong_khoa', 'pho_khoa'].includes(norm)) {
    pham_vi = 'khoa';
  } else if (['truong_bo_mon', 'pho_bo_mon'].includes(norm)) {
    pham_vi = 'bo_mon';
  } else if (['truong_phong', 'pho_phong'].includes(norm)) {
    pham_vi = 'phong_ban';
  } else if (deptType && VALID_ROLE_SCOPES.includes(deptType) && deptType !== 'toan_truong') {
    pham_vi = deptType;
  } else if (norm === 'nhan_vien') {
    pham_vi = don_vi_id ? 'phong_ban' : 'toan_truong';
  } else {
    pham_vi = don_vi_id ? 'khoa' : 'toan_truong';
  }

  return [{ ma_vai_tro: norm, pham_vi, don_vi_id: pham_vi === 'toan_truong' ? null : (don_vi_id || null) }];
};

// Kiểm tra ràng buộc loại đơn vị (Khoa/Bộ môn/Phòng ban/Ban Giám Hiệu) phù hợp với vai trò
const validateDepartmentRoleRule = async (roleVal, deptId) => {
  if (!deptId) return null;
  if (!isValidUuid(deptId)) {
    throw new ServiceError('Mã đơn vị không đúng định dạng UUID.', 400);
  }
  const dept = await PhongBan.findByPk(deptId);
  if (!dept) throw new ServiceError('Khoa/Phòng ban không tồn tại trên hệ thống.', 400);

  const isBghDept = (dept.ten_phong_ban || '').toLowerCase().includes('giám hiệu');
  const deptType = dept.loai_don_vi;

  if (roleVal === 'bgh' && !isBghDept) {
    throw new ServiceError('Cán bộ có vai trò Ban Giám Hiệu (BGH) bắt buộc phải thuộc đơn vị Ban Giám Hiệu.', 400);
  }
  if (['truong_khoa', 'pho_khoa'].includes(roleVal) && deptType !== 'khoa') {
    throw new ServiceError('Trưởng Khoa / Phó Trưởng Khoa bắt buộc phải thuộc đơn vị cấp Khoa.', 400);
  }
  if (['truong_bo_mon', 'pho_bo_mon'].includes(roleVal) && deptType !== 'bo_mon') {
    throw new ServiceError('Trưởng Bộ Môn / Phó Trưởng Bộ Môn bắt buộc phải thuộc đơn vị cấp Bộ Môn.', 400);
  }
  if (['truong_phong', 'pho_phong', 'tccb', 'dao_tao', 'ke_toan'].includes(roleVal) && deptType !== 'phong_ban') {
    throw new ServiceError('Vai trò khối phòng ban / chức năng bắt buộc phải thuộc đơn vị cấp Phòng ban.', 400);
  }
  if (roleVal === 'giang_vien' && !['bo_mon', 'khoa'].includes(deptType)) {
    throw new ServiceError('Giảng viên bắt buộc phải trực thuộc một Khoa hoặc Bộ Môn đào tạo.', 400);
  }
  if (roleVal === 'admin' && (deptType === 'khoa' || deptType === 'bo_mon')) {
    throw new ServiceError('Quản trị viên hệ thống (Admin) phải thuộc Hội đồng quản trị hoặc đơn vị chức năng, không thuộc Khoa/Bộ môn đào tạo.', 400);
  }
  if (isBghDept && !['bgh', 'admin'].includes(roleVal)) {
    throw new ServiceError('Đơn vị Ban Giám Hiệu chỉ dành cho nhân sự thuộc Ban Giám Hiệu hoặc Quản trị viên.', 400);
  }
  return dept;
};

// Kiểm tra chuỗi ngày YYYY-MM-DD có tồn tại thực tế trên lịch dương hay không
const isValidIsoCalendarDate = (isoStr) => {
  if (!ISO_DATE_REGEX.test(isoStr)) return false;
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

// Kiểm tra và chuẩn hóa danh sách vai trò kiêm nhiệm (khử trùng lặp, khớp loại đơn vị, khóa ủy quyền & ngày hiệu lực)
const normalizeAndValidateRoleRows = async (roleList, fallbackRole, fallbackDeptId) => {
  const normPrimaryRole = normalizeRole(fallbackRole);
  const normalizedPrimaryDeptId = GLOBAL_SCOPE_ROLES.has(normPrimaryRole)
    ? null
    : (fallbackDeptId ? String(fallbackDeptId) : null);

  const seen = new Set();
  const normalizedRows = [];
  const deptById = new Map();

  for (const r of roleList) {
    if (!r || typeof r !== 'object') {
      throw new ServiceError('Dữ liệu vai trò không hợp lệ.', 400);
    }
    const maVaiTro = normalizeRole(r.ma_vai_tro || fallbackRole);
    if (!maVaiTro || !ALL_ROLES.includes(maVaiTro)) {
      throw new ServiceError(`Mã vai trò "${r.ma_vai_tro || ''}" không hợp lệ.`, 400);
    }

    const rawScope = r.pham_vi !== undefined && r.pham_vi !== null && String(r.pham_vi).trim() !== ''
      ? String(r.pham_vi).trim().toLowerCase()
      : '';
    if (rawScope && !VALID_ROLE_SCOPES.includes(rawScope)) {
      throw new ServiceError(`Phạm vi vai trò "${r.pham_vi}" không hợp lệ.`, 400);
    }

    const isGlobalRole = GLOBAL_SCOPE_ROLES.has(maVaiTro);
    const isUnitScopedRole = UNIT_SCOPED_ROLES.has(maVaiTro);

    if (isUnitScopedRole && rawScope === 'toan_truong') {
      throw new ServiceError(
        `Vai trò "${maVaiTro}" thuộc cấp đơn vị, không được gán phạm vi toàn trường.`,
        400
      );
    }

    let phamVi;
    let donViId;

    if (isGlobalRole) {
      phamVi = 'toan_truong';
      donViId = null;
    } else {
      const rawDeptId = r.don_vi_id !== undefined ? r.don_vi_id : fallbackDeptId;
      const candidateDeptId = rawScope === 'toan_truong' ? null : (rawDeptId ? String(rawDeptId).trim() : null);

      if (isUnitScopedRole && !candidateDeptId) {
        throw new ServiceError(`Vai trò "${maVaiTro}" bắt buộc phải chọn đơn vị áp dụng.`, 400);
      }
      if (rawScope && rawScope !== 'toan_truong' && !candidateDeptId) {
        throw new ServiceError(`Vai trò có phạm vi "${rawScope}" bắt buộc phải chọn đơn vị áp dụng.`, 400);
      }

      if (candidateDeptId) {
        const dept = await validateDepartmentRoleRule(maVaiTro, candidateDeptId);
        if (dept) {
          deptById.set(String(candidateDeptId), dept);
        }
        const actualDeptScope = dept?.loai_don_vi || null;
        if (rawScope && actualDeptScope && rawScope !== actualDeptScope) {
          throw new ServiceError(
            `Phạm vi vai trò "${rawScope}" không khớp với loại đơn vị "${actualDeptScope}" của đơn vị đã chọn.`,
            400
          );
        }
        phamVi = actualDeptScope || rawScope || 'khoa';
        donViId = candidateDeptId;
      } else {
        phamVi = 'toan_truong';
        donViId = null;
      }
    }

    // Chặn gán admin và các chức danh Trưởng đơn vị dưới dạng vai trò kiêm nhiệm
    const isPrimaryRow =
      maVaiTro === normPrimaryRole &&
      String(donViId || '') === String(normalizedPrimaryDeptId || '');
    if (!isPrimaryRow) {
      if (maVaiTro === 'admin') {
        throw new ServiceError(
          'Không được phép gán vai trò Quản trị Hệ thống (admin) dưới dạng vai trò kiêm nhiệm.',
          400
        );
      }
      if (UNIT_HEAD_ROLES.has(maVaiTro)) {
        throw new ServiceError(
          'Không được gán vai trò Trưởng đơn vị tại mục kiêm nhiệm. Vui lòng bổ nhiệm tại trang Cơ cấu tổ chức / Phòng ban.',
          400
        );
      }
    }

    // Kiểm tra ngày hiệu lực (định dạng YYYY-MM-DD & den_ngay >= tu_ngay)
    let tuNgay = getTodayVietnamDate();
    if (r.tu_ngay !== undefined && r.tu_ngay !== null && String(r.tu_ngay).trim() !== '') {
      const rawTu = r.tu_ngay instanceof Date ? formatDateOnlyOutput(r.tu_ngay) : String(r.tu_ngay).trim();
      if (!rawTu || !isValidIsoCalendarDate(rawTu)) {
        throw new ServiceError('Ngày bắt đầu hiệu lực vai trò (tu_ngay) không đúng định dạng YYYY-MM-DD.', 400);
      }
      tuNgay = rawTu;
    }

    let denNgay = null;
    if (r.den_ngay !== undefined && r.den_ngay !== null && String(r.den_ngay).trim() !== '') {
      const rawDen = r.den_ngay instanceof Date ? formatDateOnlyOutput(r.den_ngay) : String(r.den_ngay).trim();
      if (!rawDen || !isValidIsoCalendarDate(rawDen)) {
        throw new ServiceError('Ngày kết thúc hiệu lực vai trò (den_ngay) không đúng định dạng YYYY-MM-DD.', 400);
      }
      if (rawDen < tuNgay) {
        throw new ServiceError('Ngày kết thúc hiệu lực vai trò phải lớn hơn hoặc bằng ngày bắt đầu.', 400);
      }
      denNgay = rawDen;
    }

    const dedupKey = `${maVaiTro}::${donViId || 'ALL'}`;
    if (seen.has(dedupKey)) {
      throw new ServiceError(`Danh sách vai trò bị trùng lặp vai trò "${maVaiTro}" trong cùng đơn vị.`, 400);
    }
    seen.add(dedupKey);

    normalizedRows.push({
      ma_vai_tro: maVaiTro,
      pham_vi: phamVi,
      don_vi_id: donViId,
      duoc_uy_quyen: DEPUTY_DELEGATION_ROLES.has(maVaiTro) ? Boolean(r.duoc_uy_quyen) : false,
      tu_ngay: tuNgay,
      den_ngay: denNgay,
    });
  }

  // Chặn gán trùng vai trò Giảng viên ở cả Khoa cha và Bộ môn con trực thuộc cùng một Khoa
  const lecturerDeptIds = normalizedRows
    .filter((row) => row.ma_vai_tro === 'giang_vien' && row.don_vi_id)
    .map((row) => String(row.don_vi_id));
  if (
    normPrimaryRole === 'giang_vien' &&
    normalizedPrimaryDeptId &&
    !lecturerDeptIds.includes(normalizedPrimaryDeptId)
  ) {
    lecturerDeptIds.push(normalizedPrimaryDeptId);
    if (!deptById.has(normalizedPrimaryDeptId)) {
      const primaryDept = await PhongBan.findByPk(normalizedPrimaryDeptId);
      if (primaryDept) {
        deptById.set(normalizedPrimaryDeptId, primaryDept);
      }
    }
  }
  for (let i = 0; i < lecturerDeptIds.length; i += 1) {
    const idA = lecturerDeptIds[i];
    const parentA = deptById.get(idA)?.don_vi_cha_id ? String(deptById.get(idA).don_vi_cha_id) : null;
    for (let j = i + 1; j < lecturerDeptIds.length; j += 1) {
      const idB = lecturerDeptIds[j];
      const parentB = deptById.get(idB)?.don_vi_cha_id ? String(deptById.get(idB).don_vi_cha_id) : null;
      if (parentA === idB || parentB === idA) {
        throw new ServiceError(
          'Không thể gán trùng vai trò Giảng viên ở cả Khoa và Bộ môn trực thuộc cùng một Khoa.',
          400
        );
      }
    }
  }

  return normalizedRows;
};

// Kiểm tra tính hợp lệ của các trường số trong hồ sơ cán bộ
const validateProfileNumericFields = ({ he_so_luong, so_nguoi_phu_thuoc, han_muc_phep_nam }, contractType) => {
  if (he_so_luong !== undefined) {
    const val = Number(he_so_luong);
    const isVisiting = VISITING_CONTRACT_TYPES.includes(contractType);
    if (!Number.isFinite(val) || val > 30 || (isVisiting ? val < 0 : val <= 0)) {
      throw new ServiceError(
        isVisiting
          ? 'Hệ số lương hợp đồng thỉnh giảng/vụ việc phải là số hợp lệ (>= 0 và <= 30).'
          : 'Hệ số lương phải là số dương hợp lệ (> 0 và <= 30).',
        400
      );
    }
  }
  if (so_nguoi_phu_thuoc !== undefined) {
    const val = Number(so_nguoi_phu_thuoc);
    if (!Number.isInteger(val) || val < 0 || val > 50) {
      throw new ServiceError('Số người phụ thuộc phải là số nguyên không âm (0 - 50).', 400);
    }
  }
  if (han_muc_phep_nam !== undefined) {
    const val = Number(han_muc_phep_nam);
    if (!Number.isInteger(val) || val < 0 || val > 365) {
      throw new ServiceError('Hạn mức phép năm phải là số nguyên hợp lệ (0 - 365).', 400);
    }
  }
};


// Kiểm tra xác nhận đồng thuận thu thập dữ liệu sinh trắc học theo Nghị định 13/2023/NĐ-CP
const assertBiometricConsentND13 = (dongYThuThap) => {
  const consentAgreed = dongYThuThap === true || dongYThuThap === 'true';
  if (!consentAgreed) {
    throw new ServiceError(
      'Yêu cầu xác nhận đồng thuận: Phải xác nhận đồng ý thu thập và mã hóa dữ liệu sinh trắc học theo Nghị định 13/2023/NĐ-CP trước khi đăng ký.',
      400,
      'BIOMETRIC_CONSENT_REQUIRED_ND13'
    );
  }
};

module.exports = {
  EMAIL_REGEX,
  PHONE_REGEX,
  CCCD_REGEX,
  VISITING_CONTRACT_TYPES,
  VALID_GENDERS,
  VALID_ACADEMIC_RANKS,
  VALID_DEGREES,
  VALID_STAFF_TYPES,
  VALID_CONTRACT_TYPES,
  VALID_EMPLOYMENT_STATUSES,
  GLOBAL_SCOPE_ROLES,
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
  assertBiometricConsentND13,
};
