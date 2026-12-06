// Các quy tắc thuần (không phụ thuộc CSDL) cho nhập hàng loạt nhân sự từ Excel: chuẩn hóa, sinh mã cán bộ và kiểm tra trùng.
const { normalizeRole } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');

const MAX_EXCEL_IMPORT_ROWS = 200;

const ROLE_STAFF_CODE_PREFIX = {
  bgh: 'BGH',
  admin: 'ADMIN',
  tccb: 'TCCB',
  dao_tao: 'DAOTAO',
  ke_toan: 'KT',
  truong_khoa: 'TK',
  pho_khoa: 'PK',
  truong_bo_mon: 'TBM',
  pho_bo_mon: 'PBM',
  truong_phong: 'TP',
  pho_phong: 'PP',
  giang_vien: 'GV',
  nhan_vien: 'NV',
};

const POSITION_STAFF_CODE_RULES = [
  ['hieu truong', 'BGH'],
  ['ban giam hieu', 'BGH'],
  ['quan tri', 'ADMIN'],
  ['to chuc can bo', 'TCCB'],
  ['tccb', 'TCCB'],
  ['dao tao', 'DAOTAO'],
  ['ke toan', 'KT'],
  ['pho truong khoa', 'PK'],
  ['pho khoa', 'PK'],
  ['truong khoa', 'TK'],
  ['pho truong bo mon', 'PBM'],
  ['pho bo mon', 'PBM'],
  ['truong bo mon', 'TBM'],
  ['pho truong phong', 'PP'],
  ['pho phong', 'PP'],
  ['truong phong', 'TP'],
  ['chuyen vien', 'CV'],
  ['giang vien', 'GV'],
  ['nhan vien', 'NV'],
];

const stripVietnameseAccents = (val = '') =>
  String(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const resolveStaffCodePrefix = (role, position) => {
  const normPos = stripVietnameseAccents(position);
  if (normPos) {
    for (const [keyword, prefix] of POSITION_STAFF_CODE_RULES) {
      if (normPos.includes(keyword)) return prefix;
    }
  }
  const normRole = normalizeRole(role || 'giang_vien');
  return ROLE_STAFF_CODE_PREFIX[normRole] || 'CB';
};

const generateUniqueStaffCode = (role, position, usedCodesSet) => {
  const prefix = resolveStaffCodePrefix(role, position);
  let seq = 1;
  while (true) {
    const candidate = `${prefix}${String(seq).padStart(3, '0')}`;
    if (!usedCodesSet.has(candidate)) {
      usedCodesSet.add(candidate);
      return candidate;
    }
    seq += 1;
  }
};

// Kiểm tra giới hạn số lượng dòng cho một đợt nhập Excel
const validateExcelImportBatchBounds = (rows) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new ServiceError('Danh sách nhân sự nhập từ Excel không được để trống.', 400);
  }
  if (rows.length > MAX_EXCEL_IMPORT_ROWS) {
    throw new ServiceError(`Mỗi lần nhập Excel chỉ hỗ trợ tối đa ${MAX_EXCEL_IMPORT_ROWS} nhân sự.`, 400);
  }
};

// Tập hợp toàn bộ mã cán bộ đã dùng trong CSDL và mã nhập thủ công trong file để tránh sinh trùng
const buildInitialUsedCodesSet = (existingCodeRows = [], rows = []) => {
  const usedCodesSet = new Set(
    existingCodeRows
      .map((u) => String(u?.ma_can_bo || '').trim().toUpperCase())
      .filter(Boolean)
  );
  for (const r of rows) {
    const explicitCode = String(r?.ma_can_bo || '').trim().toUpperCase();
    if (explicitCode) usedCodesSet.add(explicitCode);
  }
  return usedCodesSet;
};

// Chuẩn hóa một dòng dữ liệu nhập Excel (tự sinh mã cán bộ nếu bỏ trống và gán mật khẩu mặc định)
const normalizeImportRow = (rawRow = {}, usedCodesSet) => {
  const explicitCode = String(rawRow.ma_can_bo || '').trim().toUpperCase();
  const effectiveRole = normalizeRole(rawRow.vai_tro_chinh || 'giang_vien');
  return {
    ...rawRow,
    ma_can_bo:
      explicitCode ||
      generateUniqueStaffCode(effectiveRole, rawRow.chuc_vu, usedCodesSet),
    mat_khau:
      rawRow.mat_khau && String(rawRow.mat_khau).trim() !== ''
        ? String(rawRow.mat_khau).trim()
        : '123456',
  };
};

// Đối chiếu các bản ghi đã chuẩn bị với danh sách email/mã cán bộ đã tồn tại trong CSDL
const collectExistingUserConflicts = (preparedItems = [], existingUsers = []) => {
  const existingEmailSet = new Set(existingUsers.map((u) => String(u.email || '').toLowerCase()));
  const existingCodeSet = new Set(existingUsers.map((u) => String(u.ma_can_bo || '').toUpperCase()));
  const conflicts = [];

  for (const item of preparedItems) {
    const { email, ma_can_bo } = item.prepared.userRecord;
    if (existingEmailSet.has(email)) {
      conflicts.push({
        rowNumber: item.rowNumber,
        ma_can_bo,
        email,
        message: `Email "${email}" đã tồn tại trên hệ thống.`,
      });
    } else if (existingCodeSet.has(ma_can_bo)) {
      conflicts.push({
        rowNumber: item.rowNumber,
        ma_can_bo,
        email,
        message: `Mã cán bộ "${ma_can_bo}" đã tồn tại trên hệ thống.`,
      });
    }
  }

  return conflicts;
};

module.exports = {
  MAX_EXCEL_IMPORT_ROWS,
  ROLE_STAFF_CODE_PREFIX,
  POSITION_STAFF_CODE_RULES,
  stripVietnameseAccents,
  resolveStaffCodePrefix,
  generateUniqueStaffCode,
  validateExcelImportBatchBounds,
  buildInitialUsedCodesSet,
  normalizeImportRow,
  collectExistingUserConflicts,
};
