// Tính toán và tạo bảng lương tháng idempotent (retry không nhân đôi phiếu/phụ cấp/giảm trừ) và facade cho phân hệ phiếu lương.
const { Op } = require('sequelize');
const {
  PhieuLuong,
  PhuCapLuong,
  GiamTruLuong,
  NguoiDung,
  HoSoCanBo,
  VaiTroNguoiDung,
  NhatKyKiemToan,
} = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const tinhThueVaLuongHelper = require('./tinhThueVaLuong.helper');
const xuatPhieuLuongService = require('./xuatPhieuLuong.service');
const trangThaiKyLuongService = require('./trangThaiKyLuong.service');

const {
  ServiceError,
  isSystemAdminUser,
  validatePayrollScopeParams,
  resolveDepartmentUserIdsFilter,
  getPayrollConfigParams,
  calculateUserPayroll,
  payrollInclude,
  formatPayrollDoc,
} = tinhThueVaLuongHelper;
const { runWithPayrollPeriodLock } = trangThaiKyLuongService;

// Tính và tạo bảng lương tháng hàng loạt hoặc riêng cho 1 nhân sự (chạy trong khóa kỳ lương + transaction nguyên tử)
const generateMonthlyPayroll = async ({ thang, nam, don_vi_id, nguoi_dung_id, currentUser }) => {
  const currentUserId = currentUser.id;
  if (!hasAnyActiveRole(currentUser, ['admin', 'ke_toan'])) {
    throw new ServiceError('Chỉ Quản trị viên hoặc Phòng Kế toán mới có quyền khởi tạo bảng lương.', 403);
  }

  const targetUserId =
    nguoi_dung_id !== undefined && nguoi_dung_id !== null && String(nguoi_dung_id).trim() !== ''
      ? String(nguoi_dung_id).trim()
      : null;
  if (targetUserId && !isValidUuid(targetUserId)) {
    throw new ServiceError('Mã nhân sự (nguoi_dung_id) không đúng định dạng UUID.', 400, 'INVALID_USER_ID');
  }

  const { thang: m, nam: y, don_vi_id: scopedDeptId } = validatePayrollScopeParams({ thang, nam, don_vi_id });

  return runWithPayrollPeriodLock(
    y,
    m,
    'Hệ thống đang khởi tạo hoặc khóa/mở khóa bảng lương cho kỳ này, vui lòng thử lại sau ít giây.',
    'PAYROLL_GENERATION_IN_PROGRESS',
    async () => {
      const userWhere = {
        kich_hoat: true,
        trang_thai_lam_viec: { [Op.ne]: 'da_nghi_viec' },
        vai_tro_chinh: { [Op.notIn]: ['admin', 'bgh'] },
      };
      if (targetUserId) {
        userWhere.id = targetUserId;
      } else if (scopedDeptId) {
        const deptUserIds = await resolveDepartmentUserIdsFilter(scopedDeptId);
        userWhere.id = { [Op.in]: deptUserIds.length ? deptUserIds : ['00000000-0000-0000-0000-000000000000'] };
      }

      const lockedCount = await PhieuLuong.count({
        where: {
          thang: m,
          nam: y,
          trang_thai: { [Op.in]: ['da_duyet', 'da_chi_tra'] },
        },
        include: [{ model: NguoiDung, as: 'nguoi_dung', where: userWhere, required: true }],
      });

      if (lockedCount > 0) {
        throw new ServiceError(
          `Bảng lương tháng ${m}/${y} trong phạm vi được chọn đã được khóa sổ, không thể tính toán lại. Vui lòng mở khóa nếu cần điều chỉnh.`,
          403,
          'PAYROLL_LOCKED'
        );
      }

      const rawUsers = await NguoiDung.findAll({
        where: userWhere,
        include: [
          { model: HoSoCanBo, as: 'ho_so' },
          { model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'] },
        ],
      });
      const users = rawUsers.filter((u) => !isSystemAdminUser(u));
      if (users.length === 0) {
        throw new ServiceError('Không tìm thấy cán bộ, giảng viên nào đang công tác trong phạm vi được chọn.', 404);
      }

      const configParams = await getPayrollConfigParams();
      const createdIds = [];

      await runInTransaction(async (transaction) => {
        for (const user of users) {
          const { payrollFields, allowances, deductions } = await calculateUserPayroll({
            user,
            thang: m,
            nam: y,
            configParams,
            nguoi_lap_id: currentUserId,
          });

          let payroll = await PhieuLuong.findOne({
            where: { nguoi_dung_id: user.id, thang: m, nam: y },
            transaction,
          });

          // Idempotent Upsert: nếu phiếu lương nháp đã tồn tại thì cập nhật và thay mới phụ cấp/giảm trừ để tránh nhân đôi
          if (payroll) {
            await payroll.update(payrollFields, { transaction });
            await PhuCapLuong.destroy({ where: { phieu_luong_id: payroll.id }, transaction });
            await GiamTruLuong.destroy({ where: { phieu_luong_id: payroll.id }, transaction });
          } else {
            payroll = await PhieuLuong.create(payrollFields, { transaction });
          }

          if (allowances.length > 0) {
            await PhuCapLuong.bulkCreate(
              allowances.map((a) => ({ ...a, phieu_luong_id: payroll.id })),
              { transaction }
            );
          }
          if (deductions.length > 0) {
            await GiamTruLuong.bulkCreate(
              deductions.map((d) => ({ ...d, phieu_luong_id: payroll.id })),
              { transaction }
            );
          }

          createdIds.push(payroll.id);
        }
      });

      const createdPayrolls = await PhieuLuong.findAll({
        where: { id: { [Op.in]: createdIds } },
        include: payrollInclude,
      });

      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: currentUserId,
        loai_chu_the: 'user',
        hanh_dong: 'GENERATE_PAYROLL',
        doi_tuong_id: `${y}-${m}`,
        loai_doi_tuong: 'phieu_luong',
        chi_tiet: {
          don_vi_id: scopedDeptId,
          nguoi_dung_id: targetUserId,
          tong_so_phieu: createdPayrolls.length,
          thong_bao: `Tạo bảng lương tháng ${m}/${y} cho ${createdPayrolls.length} nhân sự.`,
        },
      });

      return {
        thang: m,
        nam: y,
        tong_da_tinh: createdPayrolls.length,
        phieu_luong: createdPayrolls.map((doc) => formatPayrollDoc(doc, configParams)),
      };
    }
  );
};

module.exports = {
  ...tinhThueVaLuongHelper,
  ...xuatPhieuLuongService,
  ...trangThaiKyLuongService,
  generateMonthlyPayroll,
};
