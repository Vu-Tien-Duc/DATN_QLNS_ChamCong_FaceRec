// Tính lương, phụ cấp, khấu trừ vắng ca, bảo hiểm, thuế TNCN 5 bậc và định dạng phiếu lương
const { Op } = require('sequelize');
const {
  PhuCapLuong,
  GiamTruLuong,
  NguoiDung,
  HoSoCanBo,
  PhongBan,
  NhatKyChamCong,
  DonNghiPhep,
  NgayNghiLe,
  CauHinhHeThong,
} = require('../../models');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { normalizeRole, isSystemAdminUser, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  DEFAULT_TAX_BRACKETS,
  normalizePositionCode,
  calculatePersonalIncomeTax5Brackets,
  countWeekdaysInMonth,
  countPaidWeekdayHolidaysInMonth,
  aggregateAttendanceMetricsForPayroll,
  computePayrollFinancials,
} = require('./mayTinhLuongThue.utils');

// Kiểm tra hợp lệ tham số kỳ lương (tháng, năm) và mã đơn vị tùy chọn
const validatePayrollScopeParams = ({ thang, nam, don_vi_id } = {}) => {
  const m = Number(thang);
  const y = Number(nam);
  if (!Number.isInteger(m) || m < 1 || m > 12) {
    throw new ServiceError('Tháng tính lương (thang) phải là số nguyên từ 1 đến 12.', 400, 'INVALID_MONTH');
  }
  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    throw new ServiceError('Năm tính lương (nam) phải là số nguyên từ 2000 đến 2100.', 400, 'INVALID_YEAR');
  }
  if (don_vi_id !== undefined && don_vi_id !== null && String(don_vi_id).trim() !== '') {
    if (!isValidUuid(String(don_vi_id).trim())) {
      throw new ServiceError('Mã đơn vị (don_vi_id) không đúng định dạng UUID.', 400, 'INVALID_DEPARTMENT_ID');
    }
  }
  return {
    thang: m,
    nam: y,
    don_vi_id: don_vi_id && String(don_vi_id).trim() ? String(don_vi_id).trim() : null,
  };
};

// Lấy danh sách ID nhân sự thuộc đơn vị và toàn bộ đơn vị con nhiều cấp
const resolveDepartmentUserIdsFilter = async (departmentId) => {
  if (!departmentId) return null;
  if (!isValidUuid(String(departmentId))) {
    throw new ServiceError('Mã đơn vị (don_vi_id) không đúng định dạng UUID.', 400, 'INVALID_DEPARTMENT_ID');
  }
  const allDeptIds = [String(departmentId)];
  let parentIds = [String(departmentId)];
  while (parentIds.length > 0) {
    const childDepts = await PhongBan.findAll({
      where: { don_vi_cha_id: { [Op.in]: parentIds } },
      attributes: ['id'],
      raw: true,
    });
    const newChildren = childDepts.map((d) => String(d.id)).filter((id) => !allDeptIds.includes(id));
    if (newChildren.length === 0) break;
    allDeptIds.push(...newChildren);
    parentIds = newChildren;
  }

  const users = await NguoiDung.findAll({
    where: { don_vi_chinh_id: { [Op.in]: allDeptIds } },
    attributes: ['id'],
    raw: true,
  });
  return users.map((u) => u.id);
};

// Đọc các tham số cấu hình lương, bảo hiểm, giảm trừ và biểu thuế từ DB
const getPayrollConfigParams = async () => {
  const configs = await CauHinhHeThong.findAll({
    where: {
      khoa_cau_hinh: {
        [Op.in]: [
          'LUONG_CO_SO',
          'GIAM_TRU',
          'TY_LE_BAO_HIEM',
          'BIEU_THUE_5_BAC',
          'DON_GIA_GIO',
          'DON_GIA_GIO_VUOT',
          'DINH_MUC_GIO_CHUAN',
          'CHUC_VU',
          'TY_LE_UU_DAI',
          'PHU_CAP_CHUC_VU',
          'HE_SO_LUONG_CO_BAN',
          'LUONG_TOI_THIEU_VUNG',
          'THUE_THINH_GIANG',
          'SO_THANG_HOC_KY',
        ],
      },
    },
  });

  const paramMap = {};
  for (const c of configs) {
    paramMap[c.khoa_cau_hinh] = c.gia_tri;
  }

  const tyLeBhxh = paramMap.TY_LE_BAO_HIEM?.bhxh !== undefined ? Number(paramMap.TY_LE_BAO_HIEM.bhxh) : 0.08;
  const tyLeBhyt = paramMap.TY_LE_BAO_HIEM?.bhyt !== undefined ? Number(paramMap.TY_LE_BAO_HIEM.bhyt) : 0.015;
  const tyLeBhtn = paramMap.TY_LE_BAO_HIEM?.bhtn !== undefined ? Number(paramMap.TY_LE_BAO_HIEM.bhtn) : 0.01;
  const tongTyLeBaoHiem = Number((tyLeBhxh + tyLeBhyt + tyLeBhtn).toFixed(4)) || 0.105;

  return {
    luong_co_so: Number(paramMap.LUONG_CO_SO) || 2530000,
    luong_toi_thieu_vung: Number(paramMap.LUONG_TOI_THIEU_VUNG) || 4960000,
    giam_tru_ban_than: Number(paramMap.GIAM_TRU?.ban_than) || 15500000,
    giam_tru_phu_thuoc: Number(paramMap.GIAM_TRU?.phu_thuoc) || 6200000,
    ty_le_bhxh: tyLeBhxh,
    ty_le_bhyt: tyLeBhyt,
    ty_le_bhtn: tyLeBhtn,
    tong_ty_le_bao_hiem: tongTyLeBaoHiem,
    bieu_thue_5_bac: Array.isArray(paramMap.BIEU_THUE_5_BAC) ? paramMap.BIEU_THUE_5_BAC : DEFAULT_TAX_BRACKETS,
    don_gia_gio_chuan: Number(paramMap.DON_GIA_GIO ?? paramMap.DON_GIA_GIO_VUOT) || 120000,
    dinh_muc_thang: Math.round((Number(paramMap.DINH_MUC_GIO_CHUAN) || 135) / Math.max(1, Number(paramMap.SO_THANG_HOC_KY) || 5)),
    thue_thinh_giang: {
      nguong_khau_tru:
        paramMap.THUE_THINH_GIANG?.nguong_khau_tru !== undefined
          ? Number(paramMap.THUE_THINH_GIANG.nguong_khau_tru)
          : 2000000,
      ty_le:
        paramMap.THUE_THINH_GIANG?.ty_le !== undefined
          ? Number(paramMap.THUE_THINH_GIANG.ty_le)
          : 0.1,
    },
    ty_le_uu_dai_map: paramMap.TY_LE_UU_DAI || { giang_vien: 0.3, hanh_chinh: 0.0 },
    chuc_vu_list: Array.isArray(paramMap.CHUC_VU)
      ? paramMap.CHUC_VU
      : [
          { ma_chuc_vu: 'hieu_truong', he_so_phu_cap: 1.0, ty_le_giam_dinh_muc: 0.8 },
          { ma_chuc_vu: 'hieu_pho', he_so_phu_cap: 0.9, ty_le_giam_dinh_muc: 0.6 },
          { ma_chuc_vu: 'truong_khoa', he_so_phu_cap: 0.7, ty_le_giam_dinh_muc: 0.3 },
          { ma_chuc_vu: 'truong_bo_mon', he_so_phu_cap: 0.5, ty_le_giam_dinh_muc: 0.2 },
          { ma_chuc_vu: 'truong_phong', he_so_phu_cap: 0.6, ty_le_giam_dinh_muc: 0.0 },
          { ma_chuc_vu: 'pho_khoa', he_so_phu_cap: 0.5, ty_le_giam_dinh_muc: 0.2 },
          { ma_chuc_vu: 'pho_bo_mon', he_so_phu_cap: 0.4, ty_le_giam_dinh_muc: 0.1 },
          { ma_chuc_vu: 'pho_phong', he_so_phu_cap: 0.4, ty_le_giam_dinh_muc: 0.0 },
        ],
    so_ngay_cong_chuan: 22,
    phu_cap_chuc_vu_map: paramMap.PHU_CAP_CHUC_VU || {
      hieu_truong: 1.0,
      hieu_pho: 0.9,
      truong_khoa: 0.7,
      pho_khoa: 0.5,
      truong_bo_mon: 0.5,
      pho_bo_mon: 0.4,
      truong_phong: 0.6,
      pho_phong: 0.4,
    },
  };
};

// Tính toán chi tiết lương, phụ cấp, khấu trừ, bảo hiểm và thuế cho một nhân sự trong tháng
const calculateUserPayroll = async ({ user, thang, nam, configParams, nguoi_lap_id }) => {
  const userId = user.id;
  const userRole = normalizeRole(user.vai_tro_chinh);
  const profile = user.ho_so || {};

  const contractType = (profile.loai_hop_dong || '').toLowerCase();
  const isVisitingLecturer =
    (profile.loai_nhan_su || '').toLowerCase() === 'thinh_giang' || contractType === 'thinh_giang';
  const isCasualContract = contractType === 'hop_dong_vu_viec';
  const isExemptFromInsurance = isVisitingLecturer || isCasualContract;

  const heSoLuong = isVisitingLecturer ? 0 : Number(profile.he_so_luong || 2.34);
  const luongCoSo = configParams.luong_co_so;

  const positionCode = normalizePositionCode(profile.chuc_vu || userRole);
  const positionConfig = (configParams.chuc_vu_list || []).find(
    (item) =>
      normalizePositionCode(item.ma_chuc_vu) === positionCode || normalizePositionCode(item.ma_chuc_vu) === userRole
  );
  const heSoChucVu = isVisitingLecturer
    ? 0
    : positionConfig?.he_so_phu_cap !== undefined
      ? Number(positionConfig.he_so_phu_cap)
      : configParams.phu_cap_chuc_vu_map[positionCode] || configParams.phu_cap_chuc_vu_map[userRole] || 0;

  let seniorityYears = Number(profile.tham_nien_nam || 0);
  if (profile.ngay_bat_dau_giang_day) {
    const startDate = new Date(profile.ngay_bat_dau_giang_day);
    const targetDate = new Date(Number(nam), Number(thang) - 1, 1);
    if (!Number.isNaN(startDate.getTime())) {
      seniorityYears = targetDate > startDate
        ? Math.max(0, Math.floor((targetDate - startDate) / (365.25 * 24 * 3600 * 1000)))
        : 0;
    }
  }

  const isFaculty =
    isVisitingLecturer ||
    (profile.loai_nhan_su || '').toLowerCase() === 'giang_vien' ||
    hasAnyActiveRole(user, ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
  const uuDaiRate = isVisitingLecturer
    ? 0
    : isFaculty
      ? Number(configParams.ty_le_uu_dai_map?.giang_vien ?? 0.3)
      : Number(configParams.ty_le_uu_dai_map?.hanh_chinh ?? 0);

  const monthStr = String(thang).padStart(2, '0');
  const startDateStr = `${nam}-${monthStr}-01`;
  const lastDay = new Date(Number(nam), Number(thang), 0).getDate();
  const endDateStr = `${nam}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

  const attendanceLogs = await NhatKyChamCong.findAll({
    where: {
      nguoi_dung_id: userId,
      ngay_cong: { [Op.between]: [startDateStr, endDateStr] },
    },
  });

  const leaveIds = Array.from(
    new Set(attendanceLogs.map((l) => l.don_tu_id).filter(Boolean).map(String))
  );
  const leaveTypeMap = new Map();
  if (leaveIds.length > 0) {
    const leaveDocs = await DonNghiPhep.findAll({
      where: { id: { [Op.in]: leaveIds } },
      attributes: ['id', 'loai_don'],
      raw: true,
    });
    for (const l of leaveDocs) {
      leaveTypeMap.set(String(l.id), String(l.loai_don || '').toLowerCase());
    }
  }

  const {
    logsByDate,
    totalActualTeachingHours,
    fraudShiftCount,
    unexcusedAbsenceDays,
    workedDaysOnly,
  } = aggregateAttendanceMetricsForPayroll(attendanceLogs, leaveTypeMap, { isFaculty });

  let holidayWorkDays = 0;
  if (!isFaculty && !isVisitingLecturer && workedDaysOnly > 0 && NgayNghiLe && typeof NgayNghiLe.findAll === 'function') {
    const holidays = await NgayNghiLe.findAll({
      where: {
        ngay_bat_dau: { [Op.lte]: endDateStr },
        ngay_ket_thuc: { [Op.gte]: startDateStr },
      },
      attributes: ['ngay_bat_dau', 'ngay_ket_thuc'],
      raw: true,
    });
    holidayWorkDays = countPaidWeekdayHolidaysInMonth(holidays, startDateStr, endDateStr, logsByDate);
  }

  const standardWorkingDaysForMonth = countWeekdaysInMonth(nam, thang);
  const financials = computePayrollFinancials({
    luongCoSo,
    heSoLuong,
    heSoChucVu,
    uuDaiRate,
    seniorityYears,
    dependentsCount: Number(profile.so_nguoi_phu_thuoc || 0),
    quotaReductionRate: Number(positionConfig?.ty_le_giam_dinh_muc || 0),
    isFaculty,
    isVisitingLecturer,
    isExemptFromInsurance,
    attendanceCount: attendanceLogs.length,
    workedDaysOnly,
    unexcusedAbsenceDays,
    holidayWorkDays,
    totalActualTeachingHours,
    fraudShiftCount,
    configParams: { ...configParams, so_ngay_cong_chuan: standardWorkingDaysForMonth },
  });

  return {
    payrollFields: {
      nguoi_dung_id: userId,
      thang: Number(thang),
      nam: Number(nam),
      nguoi_lap_id,
      luong_co_ban: luongCoSo,
      he_so_luong: heSoLuong,
      so_cong_chuan: financials.standardWorkingDays,
      so_cong_thuc_te: financials.actualWorkDays,
      so_tiet_nghia_vu: financials.dinhMucGoc,
      so_tiet_thuc_day: Math.round(totalActualTeachingHours),
      so_tiet_vuot_gio: financials.gioVuot,
      don_gia_tiet_vuot: configParams.don_gia_gio_chuan,
      tien_vuot_gio: financials.thuLaoVuotGio,
      tong_phu_cap: financials.tongPhuCap,
      tong_giam_tru: financials.absenceDeduction,
      dong_bao_hiem: financials.tongBaoHiem,
      thue_thu_nhap_ca_nhan: financials.tienThue,
      thuc_linh: financials.netSalary,
      trang_thai: 'nhap',
    },
    allowances: financials.allowances,
    deductions: financials.deductions,
    fraudShiftCount,
  };
};

const payrollInclude = [
  {
    model: NguoiDung,
    as: 'nguoi_dung',
    attributes: ['id', 'ho_ten', 'email', 'vai_tro_chinh', 'don_vi_chinh_id', 'anh_dai_dien', 'ma_can_bo'],
    include: [
      { model: PhongBan, as: 'don_vi_chinh', attributes: ['id', 'ten_phong_ban', 'loai_don_vi'] },
      {
        model: HoSoCanBo,
        as: 'ho_so',
        attributes: [
          'hoc_ham',
          'hoc_vi',
          'chuc_vu',
          'he_so_luong',
          'so_nguoi_phu_thuoc',
          'loai_nhan_su',
          'loai_hop_dong',
        ],
      },
    ],
  },
  { model: NguoiDung, as: 'nguoi_lap', attributes: ['id', 'ho_ten', 'email'] },
  { model: NguoiDung, as: 'nguoi_duyet', attributes: ['id', 'ho_ten', 'email'] },
  { model: PhuCapLuong, as: 'danh_sach_phu_cap' },
  { model: GiamTruLuong, as: 'cac_khoan_giam_tru' },
];

// Định dạng bản ghi phiếu lương kèm các khoản phụ cấp, bảo hiểm và thông tin người lập/duyệt
const formatPayrollDoc = (doc, configParams = null) => {
  if (!doc) return null;
  const raw = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const allowances = raw.danh_sach_phu_cap || [];
  const chucVu = Number(allowances.find((a) => a.loai_phu_cap === 'CHUC_VU')?.so_tien || 0);
  const thamNien = Number(allowances.find((a) => a.loai_phu_cap === 'THAM_NIEN')?.so_tien || 0);
  const uuDaiNghe = Number(allowances.find((a) => a.loai_phu_cap === 'UU_DAI_NGHE')?.so_tien || 0);

  const luongCoSo = Number(raw.luong_co_ban || 0);
  const heSoLuong = raw.he_so_luong != null ? Number(raw.he_so_luong) : 1;
  const luongChinh = Math.max(0, Math.round(luongCoSo * heSoLuong) - Number(raw.tong_giam_tru || 0));
  const tongBaoHiem = Number(raw.dong_bao_hiem || 0);
  const tienThue = Number(raw.thue_thu_nhap_ca_nhan || 0);
  const thucLinh = Number(raw.thuc_linh || 0);
  const gross = luongChinh + Number(raw.tong_phu_cap || 0) + Number(raw.tien_vuot_gio || 0);

  const bhxhRate = Number(configParams?.ty_le_bhxh ?? 0.08);
  const bhytRate = Number(configParams?.ty_le_bhyt ?? 0.015);
  const bhtnRate = Number(configParams?.ty_le_bhtn ?? 0.01);
  const totalInsuranceRate = Number(configParams?.tong_ty_le_bao_hiem ?? (bhxhRate + bhytRate + bhtnRate)) || 0.105;

  // Tách BHXH/BHYT và BHTN theo đúng 2 trần lương đóng bảo hiểm khác nhau (20 × lương cơ sở vs 20 × lương tối thiểu vùng)
  const maxInsuranceBase = 20 * (luongCoSo || Number(configParams?.luong_co_so ?? 2530000));
  const maxBhtnBase = 20 * Number(configParams?.luong_toi_thieu_vung ?? 4960000);
  const rawInsuranceBase = Math.round(luongCoSo * heSoLuong) + chucVu + thamNien;
  let bhxh = 0;
  let bhyt = 0;
  let bhtn = 0;
  if (tongBaoHiem > 0) {
    const capBhxhBase = Math.min(rawInsuranceBase, maxInsuranceBase);
    const capBhtnBase = Math.min(rawInsuranceBase, maxBhtnBase);
    const wBhxh = rawInsuranceBase > 0 ? capBhxhBase * bhxhRate : bhxhRate;
    const wBhyt = rawInsuranceBase > 0 ? capBhxhBase * bhytRate : bhytRate;
    const wBhtn = rawInsuranceBase > 0 ? capBhtnBase * bhtnRate : bhtnRate;
    const wTotal = wBhxh + wBhyt + wBhtn || totalInsuranceRate;

    bhxh = rawInsuranceBase > 0 && Math.round(capBhxhBase * bhxhRate) + Math.round(capBhxhBase * bhytRate) + Math.round(capBhtnBase * bhtnRate) === tongBaoHiem ? Math.round(capBhxhBase * bhxhRate) : Math.round(tongBaoHiem * (wBhxh / wTotal));
    bhyt = rawInsuranceBase > 0 && Math.round(capBhxhBase * bhxhRate) + Math.round(capBhxhBase * bhytRate) + Math.round(capBhtnBase * bhtnRate) === tongBaoHiem ? Math.round(capBhxhBase * bhytRate) : Math.round(tongBaoHiem * (wBhyt / wTotal));
    bhtn = Math.max(0, tongBaoHiem - bhxh - bhyt);
  }

  const profile = raw.nguoi_dung?.ho_so || {};
  const isVisitingLecturer =
    String(profile.loai_nhan_su || '').toLowerCase() === 'thinh_giang' ||
    String(profile.loai_hop_dong || '').toLowerCase() === 'thinh_giang';
  const dependentsCount = Number(profile.so_nguoi_phu_thuoc || 0);
  const giamTruBanThan = isVisitingLecturer ? 0 : Number(configParams?.giam_tru_ban_than ?? 15500000);
  const giamTruPhuThuoc = isVisitingLecturer ? 0 : dependentsCount * Number(configParams?.giam_tru_phu_thuoc ?? 6200000);
  const thuNhapTinhThue = isVisitingLecturer
    ? gross
    : Math.max(0, gross - uuDaiNghe - tongBaoHiem - giamTruBanThan - giamTruPhuThuoc);

  return {
    ...raw,
    luong_co_so: luongCoSo,
    luong_chinh: luongChinh,
    phu_cap_chuc_vu: chucVu,
    phu_cap_tham_nien: thamNien,
    phu_cap_uu_dai_nghe: uuDaiNghe,
    tong_thu_nhap_gross: gross,
    thuc_linh_net: thucLinh,
    da_khoa: ['da_duyet', 'da_chi_tra'].includes(raw.trang_thai),
    gio_giang: {
      dinh_muc_goc: raw.so_tiet_nghia_vu || 0,
      gio_quy_doi_tich_luy: raw.so_tiet_thuc_day || 0,
      gio_vuot_dinh_muc: raw.so_tiet_vuot_gio || 0,
      don_gia_gio_chuan: Number(raw.don_gia_tiet_vuot || 0),
      thu_lao_vuot_gio: Number(raw.tien_vuot_gio || 0),
    },
    bao_hiem: {
      bhxh,
      bhyt,
      bhtn,
      tong_bao_hiem: tongBaoHiem,
    },
    thue_tncn: {
      giam_tru_ban_than: giamTruBanThan,
      giam_tru_phu_thuoc: giamTruPhuThuoc,
      thu_nhap_tinh_thue: thuNhapTinhThue,
      tien_thue: tienThue,
    },
  };
};

module.exports = {
  ServiceError,
  isSystemAdminUser,
  validatePayrollScopeParams,
  resolveDepartmentUserIdsFilter,
  calculatePersonalIncomeTax5Brackets,
  getPayrollConfigParams,
  calculateUserPayroll,
  payrollInclude,
  formatPayrollDoc,
};
