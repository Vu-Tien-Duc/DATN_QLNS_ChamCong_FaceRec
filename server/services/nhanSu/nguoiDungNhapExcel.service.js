// Xử lý nhập hàng loạt tài khoản nhân sự từ file Excel trong một giao dịch nguyên tử (Atomic Transaction).
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { NguoiDung, NhatKyKiemToan } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const ServiceError = require('../../utils/loiNghiepVu');
const { invalidateDepartmentCatalogCache } = require('../../utils/boNhoDemDanhMuc');
const {
  USER_INCLUDES,
  formatUserDetail,
  prepareNewUserRecords,
  persistPreparedUser,
} = require('./nguoiDungTaoVaDinhDang.helper');
const {
  MAX_EXCEL_IMPORT_ROWS,
  stripVietnameseAccents,
  resolveStaffCodePrefix,
  generateUniqueStaffCode,
  validateExcelImportBatchBounds,
  buildInitialUsedCodesSet,
  normalizeImportRow,
  collectExistingUserConflicts,
} = require('./nguoiDungNhapExcel.helper');

const createExcelUserImporter = (deps = {}) => {
  const userModel = deps.NguoiDung || NguoiDung;
  const auditModel = deps.NhatKyKiemToan || NhatKyKiemToan;
  const txRunner = deps.runInTransaction || runInTransaction;
  const passwordHasher = deps.bcrypt || bcrypt;
  const prepareUser = deps.prepareNewUserRecords || prepareNewUserRecords;
  const persistUser = deps.persistPreparedUser || persistPreparedUser;
  const formatUser = deps.formatUserDetail || formatUserDetail;

  // Nhập hàng loạt tài khoản nhân sự từ Excel trong 1 giao dịch nguyên tử (Atomic Transaction)
  const importUsersFromExcel = async (rows, currentUser, dia_chi_ip = null) => {
    validateExcelImportBatchBounds(rows);

    const existingCodeRows = await userModel.findAll({
      attributes: ['ma_can_bo'],
      raw: true,
    });
    const usedCodesSet = buildInitialUsedCodesSet(existingCodeRows, rows);

    const rowErrors = [];
    const preparedItems = [];
    const seenEmails = new Map();
    const seenStaffCodes = new Map();

    for (let i = 0; i < rows.length; i++) {
      const rowNumber = i + 1;
      const rawRow = rows[i] || {};
      try {
        const normalizedRow = normalizeImportRow(rawRow, usedCodesSet);
        const prepared = await prepareUser(normalizedRow, currentUser);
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
      const existingUsers = await userModel.findAll({
        where: {
          [Op.or]: [
            ...(candidateEmails.length > 0 ? [{ email: { [Op.in]: candidateEmails } }] : []),
            ...(candidateCodes.length > 0 ? [{ ma_can_bo: { [Op.in]: candidateCodes } }] : []),
          ],
        },
        attributes: ['email', 'ma_can_bo'],
        raw: true,
      });

      rowErrors.push(...collectExistingUserConflicts(preparedItems, existingUsers));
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
        const salt = await passwordHasher.genSalt(10);
        hashCache.set(pwd, await passwordHasher.hash(pwd, salt));
      }
    }

    const createdIds = [];
    await txRunner(async (transaction) => {
      for (const item of preparedItems) {
        const hashedPassword = hashCache.get(item.prepared.rawPassword);
        const created = await persistUser(item.prepared, hashedPassword, transaction);
        createdIds.push(String(created.id));
      }
    });

    const createdUsers = createdIds.length > 0
      ? await userModel.findAll({
          where: { id: { [Op.in]: createdIds } },
          include: USER_INCLUDES,
        })
      : [];

    auditModel
      .create({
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
      })
      .catch((err) => console.error('[AuditLog Error]:', err.message));

    await invalidateDepartmentCatalogCache({ includeEdges: false });

    return {
      totalCreated: createdIds.length,
      users: createdUsers.map((u) => formatUser(u, null)),
    };
  };

  return { importUsersFromExcel };
};

const defaultImporter = createExcelUserImporter();

module.exports = {
  MAX_EXCEL_IMPORT_ROWS,
  stripVietnameseAccents,
  resolveStaffCodePrefix,
  generateUniqueStaffCode,
  createExcelUserImporter,
  importUsersFromExcel: defaultImporter.importUsersFromExcel,
};
