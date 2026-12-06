// Quản lý vòng đời kỳ lương: khóa sổ (nhap -> da_duyet + chốt công), mở khóa (da_duyet -> nhap + mở chốt công) và đánh dấu đã chi trả (da_duyet -> da_chi_tra).
const { Op } = require('sequelize');
const {
  PhieuLuong,
  NhatKyChamCong,
  NhatKyKiemToan,
} = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { withDistributedLock } = require('../../utils/khoaPhanTan');
const { hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const {
  ServiceError,
  validatePayrollScopeParams,
  resolveDepartmentUserIdsFilter,
} = require('./tinhThueVaLuong.helper');

const PAYROLL_STATE_ROLES = ['admin', 'bgh', 'ke_toan'];

// Khóa phân tán theo kỳ (năm, tháng) chống 2 tiến trình tính/khóa/mở/chi trả đồng thời
const runWithPayrollPeriodLock = async (year, month, busyMessage, busyCode, fn) => {
  const lockKey = `PAYROLL_PERIOD_${year}_${month}`;
  try {
    return await withDistributedLock(lockKey, 120, fn, { throwOnBusy: true, logPrefix: '[PayrollPeriodLock]' });
  } catch (err) {
    if (err?.code === 'DISTRIBUTED_LOCK_BUSY') {
      throw new ServiceError(busyMessage, 409, busyCode);
    }
    throw err;
  }
};

// Tính khoảng ngày đầu tháng -> cuối tháng (YYYY-MM-DD) của kỳ lương
const getPeriodDateRange = (year, month) => {
  const monthStr = String(month).padStart(2, '0');
  const startDateStr = `${year}-${monthStr}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDateStr = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
  return { startDateStr, endDateStr };
};

// Xác định phạm vi tác động (1 phiếu lương cụ thể hoặc toàn kỳ/đơn vị) dùng chung cho khóa / mở khóa / chi trả
const resolvePayrollTransitionScope = async ({ thang, nam, don_vi_id, phieu_luong_id, notFoundMessage }) => {
  let m;
  let y;
  let scopedDeptId = don_vi_id || null;
  let targetPayroll = null;

  if (phieu_luong_id) {
    if (!isValidUuid(String(phieu_luong_id))) {
      throw new ServiceError('Mã phiếu lương (id) không hợp lệ.', 400);
    }
    targetPayroll = await PhieuLuong.findByPk(String(phieu_luong_id));
    if (!targetPayroll) {
      throw new ServiceError(notFoundMessage, 404);
    }
    m = Number(targetPayroll.thang);
    y = Number(targetPayroll.nam);
    scopedDeptId = null;
  } else {
    const validated = validatePayrollScopeParams({ thang, nam, don_vi_id });
    m = validated.thang;
    y = validated.nam;
    scopedDeptId = validated.don_vi_id;
  }

  const scopedUserIds = targetPayroll
    ? [targetPayroll.nguoi_dung_id]
    : await resolveDepartmentUserIdsFilter(scopedDeptId);
  const userFilter = scopedUserIds
    ? { nguoi_dung_id: { [Op.in]: scopedUserIds.length ? scopedUserIds : ['00000000-0000-0000-0000-000000000000'] } }
    : {};

  return { m, y, scopedDeptId, targetPayroll, userFilter };
};

// Khóa sổ bảng lương tháng (hoặc một phiếu lương cụ thể) và chốt công liên quan trong cùng transaction
const lockMonthlyPayroll = async ({ thang, nam, don_vi_id = null, phieu_luong_id = null, currentUser, ip }) => {
  const currentUserId = currentUser.id;
  if (!hasAnyActiveRole(currentUser, PAYROLL_STATE_ROLES)) {
    throw new ServiceError('Chỉ Quản trị viên, Ban Giám Hiệu hoặc Kế toán mới có quyền khóa bảng lương.', 403);
  }

  const { m, y, scopedDeptId, targetPayroll, userFilter } = await resolvePayrollTransitionScope({
    thang,
    nam,
    don_vi_id,
    phieu_luong_id,
    notFoundMessage: 'Không tìm thấy phiếu lương để khóa.',
  });

  if (targetPayroll && targetPayroll.trang_thai === 'da_chi_tra') {
    throw new ServiceError(
      'Phiếu lương này đang ở trạng thái đã chi trả (da_chi_tra), không thể khóa lại.',
      403,
      'PAYROLL_ALREADY_PAID'
    );
  }

  const payrollWhere = targetPayroll
    ? { id: targetPayroll.id, trang_thai: { [Op.ne]: 'da_chi_tra' } }
    : { thang: m, nam: y, trang_thai: { [Op.ne]: 'da_chi_tra' }, ...userFilter };

  const existingCount = targetPayroll
    ? 1
    : await PhieuLuong.count({ where: { thang: m, nam: y, ...userFilter } });
  if (existingCount === 0) {
    throw new ServiceError(`Không tìm thấy bảng lương tháng ${m}/${y} để khóa.`, 404);
  }

  const lockableCount = await PhieuLuong.count({ where: payrollWhere });
  if (lockableCount === 0) {
    throw new ServiceError(
      `Toàn bộ phiếu lương tháng ${m}/${y} trong phạm vi đã ở trạng thái đã chi trả (da_chi_tra).`,
      403,
      'PAYROLL_ALREADY_PAID'
    );
  }

  const lockTime = new Date();
  const { startDateStr, endDateStr } = getPeriodDateRange(y, m);

  return runWithPayrollPeriodLock(
    y,
    m,
    'Hệ thống đang xử lý bảng lương cho kỳ này, vui lòng thử lại sau ít giây.',
    'PAYROLL_LOCK_IN_PROGRESS',
    async () => {
      const { lockedPayrollsCount, lockedAttendanceLogsCount } = await runInTransaction(async (transaction) => {
        const [pCount] = await PhieuLuong.update(
          {
            trang_thai: 'da_duyet',
            thoi_gian_duyet: lockTime,
            nguoi_duyet_id: currentUserId,
          },
          { where: payrollWhere, transaction }
        );

        const [aCount] = await NhatKyChamCong.update(
          { da_chot: true },
          { where: { ngay_cong: { [Op.between]: [startDateStr, endDateStr] }, ...userFilter }, validate: false, transaction }
        );

        return { lockedPayrollsCount: pCount, lockedAttendanceLogsCount: aCount };
      });

      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: currentUserId,
        loai_chu_the: 'user',
        hanh_dong: 'LOCK_PAYROLL',
        doi_tuong_id: targetPayroll ? String(targetPayroll.id) : `${y}-${m}`,
        loai_doi_tuong: 'phieu_luong',
        chi_tiet: {
          phieu_luong_id: targetPayroll ? targetPayroll.id : null,
          don_vi_id: scopedDeptId,
          thong_bao: `Khóa sổ bảng lương tháng ${m}/${y} (${lockedPayrollsCount} phiếu lương) và chốt công (${lockedAttendanceLogsCount} ngày công).`,
        },
        dia_chi_ip: ip || null,
      });

      return {
        thang: m,
        nam: y,
        da_khoa: true,
        thoi_gian_khoa: lockTime,
        so_phieu_da_khoa: lockedPayrollsCount,
        so_cong_da_chot: lockedAttendanceLogsCount,
        thong_bao: `Đã khóa sổ thành công bảng lương tháng ${m}/${y}.`,
      };
    }
  );
};

// Mở khóa bảng lương tháng (hoặc một phiếu lương cụ thể) và bỏ chốt công trong cùng transaction
const unlockMonthlyPayroll = async ({ thang, nam, don_vi_id = null, phieu_luong_id = null, ly_do, currentUser, ip }) => {
  const currentUserId = currentUser.id;
  if (!hasAnyActiveRole(currentUser, PAYROLL_STATE_ROLES)) {
    throw new ServiceError('Chỉ Quản trị viên, Ban Giám Hiệu hoặc Kế toán mới có quyền mở khóa bảng lương.', 403);
  }

  if (!ly_do || typeof ly_do !== 'string' || ly_do.trim().length < 5) {
    throw new ServiceError('Lý do mở khóa bảng lương là bắt buộc (tối thiểu 5 ký tự).', 400);
  }

  const { m, y, scopedDeptId, targetPayroll, userFilter } = await resolvePayrollTransitionScope({
    thang,
    nam,
    don_vi_id,
    phieu_luong_id,
    notFoundMessage: 'Không tìm thấy phiếu lương để mở khóa.',
  });

  if (targetPayroll && targetPayroll.trang_thai === 'da_chi_tra') {
    throw new ServiceError(
      `Không thể mở khóa phiếu lương tháng ${targetPayroll.thang}/${targetPayroll.nam} vì đã ở trạng thái đã chi trả (da_chi_tra).`,
      403,
      'PAYROLL_ALREADY_PAID'
    );
  }

  if (!targetPayroll) {
    const paidCount = await PhieuLuong.count({
      where: { thang: m, nam: y, trang_thai: 'da_chi_tra', ...userFilter },
    });
    if (paidCount > 0) {
      throw new ServiceError(
        `Không thể mở khóa bảng lương tháng ${m}/${y} vì đã có ${paidCount} phiếu lương ở trạng thái đã chi trả (da_chi_tra).`,
        403,
        'PAYROLL_ALREADY_PAID'
      );
    }
  }

  const unlockWhere = targetPayroll
    ? { id: targetPayroll.id, trang_thai: 'da_duyet' }
    : { thang: m, nam: y, trang_thai: 'da_duyet', ...userFilter };

  const lockedCount = await PhieuLuong.count({ where: unlockWhere });
  if (lockedCount === 0) {
    throw new ServiceError(
      `Không có phiếu lương nào ở trạng thái đã khóa (da_duyet) trong tháng ${m}/${y} để mở khóa.`,
      404,
      'PAYROLL_NOT_LOCKED'
    );
  }

  const { startDateStr, endDateStr } = getPeriodDateRange(y, m);

  return runWithPayrollPeriodLock(
    y,
    m,
    'Hệ thống đang xử lý bảng lương cho kỳ này, vui lòng thử lại sau ít giây.',
    'PAYROLL_UNLOCK_IN_PROGRESS',
    async () => {
      const unlockedPayrollsCount = await runInTransaction(async (transaction) => {
        const [pCount] = await PhieuLuong.update(
          { trang_thai: 'nhap', thoi_gian_duyet: null, ghi_chu: `Mở khóa: ${ly_do.trim()}` },
          { where: unlockWhere, transaction }
        );

        await NhatKyChamCong.update(
          { da_chot: false },
          { where: { ngay_cong: { [Op.between]: [startDateStr, endDateStr] }, ...userFilter }, validate: false, transaction }
        );

        return pCount;
      });

      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: currentUserId,
        loai_chu_the: 'user',
        hanh_dong: 'UNLOCK_PAYROLL',
        doi_tuong_id: targetPayroll ? String(targetPayroll.id) : `${y}-${m}`,
        loai_doi_tuong: 'phieu_luong',
        chi_tiet: {
          phieu_luong_id: targetPayroll ? targetPayroll.id : null,
          don_vi_id: scopedDeptId,
          thong_bao: `Mở khóa bảng lương tháng ${m}/${y}. Lý do: ${ly_do.trim()}`,
        },
        dia_chi_ip: ip || null,
      });

      return {
        thang: m,
        nam: y,
        da_khoa: false,
        so_phieu_da_mo_khoa: unlockedPayrollsCount,
        thong_bao: `Đã mở khóa thành công bảng lương tháng ${m}/${y}.`,
      };
    }
  );
};

// Đánh dấu đã chi trả (da_duyet -> da_chi_tra) trong transaction và ghi nhận kiểm toán sau commit
const markPayrollAsPaid = async ({ thang, nam, don_vi_id = null, phieu_luong_id = null, currentUser, ip }) => {
  const currentUserId = currentUser.id;
  if (!hasAnyActiveRole(currentUser, PAYROLL_STATE_ROLES)) {
    throw new ServiceError('Chỉ Quản trị viên, Ban Giám Hiệu hoặc Kế toán mới có quyền đánh dấu chi trả bảng lương.', 403);
  }

  const { m, y, scopedDeptId, targetPayroll, userFilter } = await resolvePayrollTransitionScope({
    thang,
    nam,
    don_vi_id,
    phieu_luong_id,
    notFoundMessage: 'Không tìm thấy phiếu lương để đánh dấu chi trả.',
  });

  if (targetPayroll) {
    if (targetPayroll.trang_thai === 'da_chi_tra') {
      throw new ServiceError(
        `Phiếu lương tháng ${targetPayroll.thang}/${targetPayroll.nam} đã ở trạng thái đã chi trả (da_chi_tra).`,
        409,
        'PAYROLL_ALREADY_PAID'
      );
    }
    if (targetPayroll.trang_thai !== 'da_duyet') {
      throw new ServiceError(
        'Chỉ được đánh dấu đã chi trả đối với phiếu lương đã khóa sổ / duyệt (da_duyet).',
        409,
        'PAYROLL_NOT_LOCKED'
      );
    }
  }

  const payWhere = targetPayroll
    ? { id: targetPayroll.id, trang_thai: 'da_duyet' }
    : { thang: m, nam: y, trang_thai: 'da_duyet', ...userFilter };

  if (!targetPayroll) {
    const approvedCount = await PhieuLuong.count({ where: payWhere });
    if (approvedCount === 0) {
      const anyCount = await PhieuLuong.count({ where: { thang: m, nam: y, ...userFilter } });
      if (anyCount === 0) {
        throw new ServiceError(`Không tìm thấy bảng lương tháng ${m}/${y} trong phạm vi đã chọn.`, 404);
      }
      const paidCount = await PhieuLuong.count({ where: { thang: m, nam: y, trang_thai: 'da_chi_tra', ...userFilter } });
      if (paidCount === anyCount) {
        throw new ServiceError(`Toàn bộ phiếu lương tháng ${m}/${y} trong phạm vi đã được chi trả.`, 409, 'PAYROLL_ALREADY_PAID');
      }
      throw new ServiceError(
        `Không có phiếu lương nào đang ở trạng thái đã khóa sổ / duyệt (da_duyet) trong tháng ${m}/${y}. Vui lòng khóa sổ trước khi chi trả.`,
        409,
        'PAYROLL_NOT_LOCKED'
      );
    }
  }

  return runWithPayrollPeriodLock(
    y,
    m,
    'Hệ thống đang xử lý bảng lương cho kỳ này, vui lòng thử lại sau ít giây.',
    'PAYROLL_PAYMENT_IN_PROGRESS',
    async () => {
      const paidPayrollsCount = await runInTransaction(async (transaction) => {
        const [pCount] = await PhieuLuong.update(
          { trang_thai: 'da_chi_tra' },
          { where: payWhere, transaction }
        );
        return pCount;
      });

      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: currentUserId,
        loai_chu_the: 'user',
        hanh_dong: 'MARK_PAYROLL_PAID',
        doi_tuong_id: targetPayroll ? String(targetPayroll.id) : `${y}-${m}`,
        loai_doi_tuong: 'phieu_luong',
        chi_tiet: {
          phieu_luong_id: targetPayroll ? targetPayroll.id : null,
          don_vi_id: scopedDeptId,
          so_phieu_da_chi_tra: paidPayrollsCount,
          thong_bao: `Đánh dấu đã chi trả ${paidPayrollsCount} phiếu lương tháng ${m}/${y}.`,
        },
        dia_chi_ip: ip || null,
      });

      return {
        thang: m,
        nam: y,
        so_phieu_da_chi_tra: paidPayrollsCount,
        trang_thai: 'da_chi_tra',
        thong_bao: `Đã đánh dấu chi trả thành công ${paidPayrollsCount} phiếu lương tháng ${m}/${y}.`,
      };
    }
  );
};

module.exports = {
  runWithPayrollPeriodLock,
  getPeriodDateRange,
  lockMonthlyPayroll,
  unlockMonthlyPayroll,
  markPayrollAsPaid,
};
