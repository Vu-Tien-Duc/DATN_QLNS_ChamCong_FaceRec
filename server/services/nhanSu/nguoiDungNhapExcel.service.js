// Xử lý nhập hàng loạt tài khoản nhân sự từ file Excel và tự động sinh mã cán bộ chuẩn NTU.
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { NguoiDung, NhatKyKiemToan } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { normalizeRole } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  USER_INCLUDES,
  formatUserDetail,
  prepareNewUserRecords,
  persistPreparedUser,
} = require('./nguoiDungTaoVaDinhDang.helper');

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

// Nhập hàng loạt tài khoản nhân sự từ Excel trong 1 giao dịch nguyên tử (Atomic Transaction)
const importUsersFromExcel = async (rows, currentUser, dia_chi_ip = null) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new ServiceError('Danh sách nhân sự nhập từ Excel không được để trống.', 400);
  }
  if (rows.length > MAX_EXCEL_IMPORT_ROWS) {
    throw new ServiceError(`Mỗi lần nhập Excel chỉ hỗ trợ tối đa ${MAX_EXCEL_IMPORT_ROWS} nhân sự.`, 400);
  }

  const existingCodeRows = await NguoiDung.findAll({
    attributes: ['ma_can_bo'],
    raw: true,
  });
  const usedCodesSet = new Set(
    existingCodeRows
      .map((u) => String(u.ma_can_bo || '').trim().toUpperCase())
      .filter(Boolean)
  );
  // Giữ trước các mã cán bộ người dùng đã nhập thủ công trong file để mã tự sinh không trùng
  for (const r of rows) {
    const explicitCode = String(r?.ma_can_bo || '').trim().toUpperCase();
    if (explicitCode) usedCodesSet.add(explicitCode);
  }

  const rowErrors = [];
  const preparedItems = [];
  const seenEmails = new Map();
  const seenStaffCodes = new Map();

  for (let i = 0; i < rows.length; i++) {
    const rowNumber = i + 1;
    const rawRow = rows[i] || {};
    try {
      const explicitCode = String(rawRow.ma_can_bo || '').trim().toUpperCase();
      const effectiveRole = normalizeRole(rawRow.vai_tro_chinh || 'giang_vien');
      const normalizedRow = {
        ...rawRow,
        ma_can_bo:
          explicitCode ||
          generateUniqueStaffCode(effectiveRole, rawRow.chuc_vu, usedCodesSet),
        mat_khau:
          rawRow.mat_khau && String(rawRow.mat_khau).trim() !== ''
            ? String(rawRow.mat_khau).trim()
            : '123456',
      };
      const prepared = await prepareNewUserRecords(normalizedRow, currentUser);
      const { email, ma_can_bo } = prepared.userRecord;

      if (seenEmails.has(email)) {
        rowErrors.push({
          rowNumber,
          ma_can_bo,
          email,
          message: `Trùng email "${email}" với dòng #${seenEmails.get(email)} trong file Excel.`,
        });
        continue;
      }
      if (seenStaffCodes.has(ma_can_bo)) {
        rowErrors.push({
          rowNumber,
          ma_can_bo,
          email,
          message: `Trùng mã cán bộ "${ma_can_bo}" với dòng #${seenStaffCodes.get(ma_can_bo)} trong file Excel.`,
        });
        continue;
      }

      seenEmails.set(email, rowNumber);
      seenStaffCodes.set(ma_can_bo, rowNumber);
      preparedItems.push({ rowNumber, prepared });
    } catch (err) {
      rowErrors.push({
        rowNumber,
        ma_can_bo: String(rawRow.ma_can_bo || '').trim().toUpperCase(),
        email: String(rawRow.email || '').trim().toLowerCase(),
        message: err.message || 'Dữ liệu dòng không hợp lệ.',
      });
    }
  }

  // Kiểm tra trùng email / mã cán bộ với CSDL hiện tại để gom đủ báo lỗi trước khi ghi
  const candidateEmails = Array.from(seenEmails.keys());
  const candidateCodes = Array.from(seenStaffCodes.keys());
  if (candidateEmails.length > 0 || candidateCodes.length > 0) {
    const existingUsers = await NguoiDung.findAll({
      where: {
        [Op.or]: [
          ...(candidateEmails.length > 0 ? [{ email: { [Op.in]: candidateEmails } }] : []),
          ...(candidateCodes.length > 0 ? [{ ma_can_bo: { [Op.in]: candidateCodes } }] : []),
        ],
      },
      attributes: ['email', 'ma_can_bo'],
      raw: true,
    });

    const existingEmailSet = new Set(existingUsers.map((u) => String(u.email || '').toLowerCase()));
    const existingCodeSet = new Set(existingUsers.map((u) => String(u.ma_can_bo || '').toUpperCase()));

    for (const item of preparedItems) {
      const { email, ma_can_bo } = item.prepared.userRecord;
      if (existingEmailSet.has(email)) {
        rowErrors.push({
          rowNumber: item.rowNumber,
          ma_can_bo,
          email,
          message: `Email "${email}" đã tồn tại trên hệ thống.`,
        });
      } else if (existingCodeSet.has(ma_can_bo)) {
        rowErrors.push({
          rowNumber: item.rowNumber,
          ma_can_bo,
          email,
          message: `Mã cán bộ "${ma_can_bo}" đã tồn tại trên hệ thống.`,
        });
      }
    }
  }

  if (rowErrors.length > 0) {
    const firstErr = rowErrors[0];
    throw new ServiceError(
      `Có ${rowErrors.length} dòng dữ liệu chưa hợp lệ (VD dòng #${firstErr.rowNumber}: ${firstErr.message}).`,
      400,
      'EXCEL_IMPORT_VALIDATION_FAILED',
      rowErrors
    );
  }

  // Băm mật khẩu theo từng giá trị duy nhất để tối ưu thời gian khi dùng mật khẩu mặc định
  const hashCache = new Map();
  for (const item of preparedItems) {
    const pwd = item.prepared.rawPassword;
    if (!hashCache.has(pwd)) {
      const salt = await bcrypt.genSalt(10);
      hashCache.set(pwd, await bcrypt.hash(pwd, salt));
    }
  }

  const createdIds = [];
  await runInTransaction(async (transaction) => {
    for (const item of preparedItems) {
      const hashedPassword = hashCache.get(item.prepared.rawPassword);
      const created = await persistPreparedUser(item.prepared, hashedPassword, transaction);
      createdIds.push(String(created.id));
    }
  });

  const createdUsers = createdIds.length > 0
    ? await NguoiDung.findAll({
        where: { id: { [Op.in]: createdIds } },
        include: USER_INCLUDES,
      })
    : [];

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: currentUser.id,
    loai_chu_the: 'user',
    hanh_dong: 'IMPORT_USERS_EXCEL',
    doi_tuong_id: createdIds[0] || null,
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip,
    chi_tiet: {
      totalCreated: createdIds.length,
      staffCodes: preparedItems.map((p) => p.prepared.userRecord.ma_can_bo),
    },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return {
    totalCreated: createdIds.length,
    users: createdUsers.map((u) => formatUserDetail(u, null)),
  };
};

module.exports = {
  importUsersFromExcel,
};
