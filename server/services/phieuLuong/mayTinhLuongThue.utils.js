// Bộ máy tính toán lương, phụ cấp, vượt giờ, bảo hiểm và thuế TNCN 5 bậc hoàn toàn thuần (Pure Calculator — không phụ thuộc DB/IO).

const DEFAULT_TAX_BRACKETS = Object.freeze([
  { bac: 1, tu: 0, den: 10000000, thue_suat: 0.05 },
  { bac: 2, tu: 10000000, den: 30000000, thue_suat: 0.1 },
  { bac: 3, tu: 30000000, den: 60000000, thue_suat: 0.2 },
  { bac: 4, tu: 60000000, den: 100000000, thue_suat: 0.3 },
  { bac: 5, tu: 100000000, den: Infinity, thue_suat: 0.35 },
]);

// Chuẩn hóa tên chức vụ về mã snake_case để tra cứu phụ cấp chức vụ
const normalizePositionCode = (value) =>
  String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

// Chuẩn hóa biểu thuế lũy tiến 5 bậc và tính sẵn giá trị trừ nhanh
const normalizeTaxBrackets = (rawBrackets) => {
  const source = Array.isArray(rawBrackets) && rawBrackets.length > 0 ? rawBrackets : DEFAULT_TAX_BRACKETS;
  const sorted = [...source].sort((a, b) => Number(a.tu || 0) - Number(b.tu || 0));
  let cumulativeDeduction = 0;
  return sorted.map((b, idx) => {
    const tu = Number(b.tu || 0);
    const isLast = idx === sorted.length - 1;
    // Bậc cao nhất luôn mở rộng đến vô cực để tránh rơi thu nhập vượt ngưỡng xuống 0 đ thuế
    const den = isLast || b.den === null || b.den === undefined || b.den === Infinity ? Infinity : Number(b.den);
    const rate = Number(b.thue_suat || 0);
    if (idx > 0) {
      const prev = sorted[idx - 1];
      const prevRate = Number(prev.thue_suat || 0);
      cumulativeDeduction += tu * (rate - prevRate);
    }
    return {
      bac: Number(b.bac || idx + 1),
      tu,
      den,
      thue_suat: rate,
      tru_nhanh: b.tru_nhanh !== undefined ? Number(b.tru_nhanh) : Math.round(cumulativeDeduction),
    };
  });
};

// Tính thuế thu nhập cá nhân lũy tiến 5 bậc từ thu nhập tính thuế
const calculatePersonalIncomeTax5Brackets = (taxableIncome, customBrackets = null) => {
  const income = Math.max(0, Number(taxableIncome) || 0);
  if (income <= 0) {
    return { taxAmount: 0, bracket: 0, details: [] };
  }

  const brackets = normalizeTaxBrackets(customBrackets);

  let taxAmount = 0;
  let activeBracket = 1;

  for (const b of brackets) {
    if (income > b.tu) {
      activeBracket = b.bac;
      if (income <= b.den) {
        taxAmount = Math.round(income * b.thue_suat - b.tru_nhanh);
        break;
      }
    }
  }

  const details = [];
  let remaining = income;
  for (const b of brackets) {
    if (remaining <= 0) break;
    const bracketSpan = b.den === Infinity ? remaining : b.den - b.tu;
    const taxableInBracket = Math.min(remaining, bracketSpan);
    const taxInBracket = Math.round(taxableInBracket * b.thue_suat);
    details.push({
      bac: b.bac,
      tu: b.tu,
      den: b.den === Infinity ? null : b.den,
      thue_suat: b.thue_suat,
      thu_nhap_tinh_thue_bac: taxableInBracket,
      tien_thue_bac: taxInBracket,
    });
    remaining -= taxableInBracket;
  }

  return {
    taxAmount: Math.max(0, taxAmount),
    bracket: activeBracket,
    details,
  };
};

// Đếm số ngày làm việc chuẩn (Thứ 2 - Thứ 6) thực tế trong một tháng/năm
const countWeekdaysInMonth = (year, month) => {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return 22;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let weekdays = 0;
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (dow !== 0 && dow !== 6) weekdays += 1;
  }
  return weekdays;
};

// Đếm số ngày nghỉ lễ trong tháng rơi vào ngày làm việc (Thứ 2 - Thứ 6) chưa có log chấm công
const countPaidWeekdayHolidaysInMonth = (holidayRows, startDateStr, endDateStr, logsByDate) => {
  const paidDates = new Set();
  for (const h of holidayRows || []) {
    const rawStart = h.ngay_bat_dau ? String(h.ngay_bat_dau).slice(0, 10) : '';
    const rawEnd = h.ngay_ket_thuc ? String(h.ngay_ket_thuc).slice(0, 10) : rawStart;
    if (!rawStart || !rawEnd) continue;
    const from = rawStart > startDateStr ? rawStart : startDateStr;
    const to = rawEnd < endDateStr ? rawEnd : endDateStr;
    if (from > to) continue;

    const cursor = new Date(`${from}T00:00:00Z`);
    const endDt = new Date(`${to}T00:00:00Z`);
    while (cursor <= endDt) {
      const weekday = cursor.getUTCDay();
      const iso = cursor.toISOString().slice(0, 10);
      if (weekday !== 0 && weekday !== 6 && !logsByDate.has(iso)) {
        paidDates.add(iso);
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return paidDates.size;
};

// Tổng hợp chỉ số giờ dạy, ngày công hợp lệ, ngày vắng không phép và số ca gian lận từ danh sách log chấm công
const aggregateAttendanceMetricsForPayroll = (attendanceLogs = [], leaveTypeMap = new Map(), { isFaculty = false } = {}) => {
  const logsByDate = new Map();
  let totalActualTeachingHours = 0;
  let fraudShiftCount = 0;

  for (const log of attendanceLogs) {
    const dateKey = String(log.ngay_cong || '').slice(0, 10);
    if (dateKey) {
      if (!logsByDate.has(dateKey)) logsByDate.set(dateKey, []);
      logsByDate.get(dateKey).push(log);
    }

    // Bản ghi còn gắn cờ gian lận (chưa được gỡ cờ hợp lệ) → không cộng công / giờ dạy
    if (log.co_gian_lan) {
      fraudShiftCount += 1;
      continue;
    }

    // Chỉ tính giờ giảng dạy cho ca thuộc lịch giảng dạy (lich_trinh_id != null) và không vắng / thiếu check-out
    if (
      isFaculty &&
      Boolean(log.lich_trinh_id) &&
      !['absent', 'excused_absence', 'thieu_check_out'].includes(log.trang_thai)
    ) {
      const teachingHours =
        Number(log.so_tiet_thuc_day || 0) > 0
          ? Number(log.so_tiet_thuc_day)
          : Number(log.so_gio_cong || 0);
      totalActualTeachingHours += teachingHours;
    }
  }

  let rawAbsenceDays = 0;
  let rawWorkedDays = 0;
  for (const dayLogs of logsByDate.values()) {
    const totalShifts = dayLogs.length || 1;
    let unpaidOrAbsentShifts = 0;
    for (const log of dayLogs) {
      if (log.co_gian_lan) {
        unpaidOrAbsentShifts += 1;
        continue;
      }
      const leaveType = log.don_tu_id ? leaveTypeMap.get(String(log.don_tu_id)) : '';
      const isUnpaidLeave = log.trang_thai === 'excused_absence' && leaveType === 'viec_rieng';
      if (log.trang_thai === 'absent' || log.trang_thai === 'thieu_check_out' || isUnpaidLeave) {
        unpaidOrAbsentShifts += 1;
      }
    }
    rawAbsenceDays += unpaidOrAbsentShifts / totalShifts;
    rawWorkedDays += (totalShifts - unpaidOrAbsentShifts) / totalShifts;
  }

  return {
    logsByDate,
    totalActualTeachingHours,
    fraudShiftCount,
    unexcusedAbsenceDays: Math.round(rawAbsenceDays * 100) / 100,
    workedDaysOnly: Math.round(rawWorkedDays * 100) / 100,
  };
};

// Tính toàn bộ khoản thu nhập, phụ cấp, vượt giờ, bảo hiểm, thuế TNCN và thực lĩnh từ đầu vào đã chuẩn hóa (thuần, khớp 100% baseline)
const computePayrollFinancials = ({
  luongCoSo,
  heSoLuong,
  heSoChucVu = 0,
  uuDaiRate = 0,
  seniorityYears = 0,
  dependentsCount = 0,
  quotaReductionRate = 0,
  isFaculty = false,
  isVisitingLecturer = false,
  isExemptFromInsurance = false,
  attendanceCount = 0,
  workedDaysOnly = 0,
  unexcusedAbsenceDays = 0,
  holidayWorkDays = 0,
  totalActualTeachingHours = 0,
  fraudShiftCount = 0,
  configParams = {},
}) => {
  const luongChinh = Math.round(luongCoSo * heSoLuong);
  const standardWorkingDays = configParams.so_ngay_cong_chuan || 22;
  const actualWorkDays =
    !isFaculty && !isVisitingLecturer
      ? Math.min(standardWorkingDays, Math.round((workedDaysOnly + holidayWorkDays) * 100) / 100)
      : workedDaysOnly;

  const clampedQuotaReduction = Math.min(0.95, Math.max(0, Number(quotaReductionRate || 0)));
  const dinhMucGoc = isVisitingLecturer
    ? 0
    : isFaculty
      ? Math.max(0, Math.round((configParams.dinh_muc_thang || 0) * (1 - clampedQuotaReduction)))
      : 0;
  const gioVuot = isFaculty ? Math.max(0, Math.round(totalActualTeachingHours - dinhMucGoc)) : 0;
  const thuLaoVuotGio = isFaculty ? Math.round(gioVuot * (configParams.don_gia_gio_chuan || 0)) : 0;

  const hasNoActualWork = attendanceCount === 0 || workedDaysOnly <= 0;
  const payRatio = isVisitingLecturer
    ? 0
    : hasNoActualWork
      ? 0
      : isFaculty
        ? unexcusedAbsenceDays > 0
          ? Math.max(0, (standardWorkingDays - unexcusedAbsenceDays) / standardWorkingDays)
          : 1
        : Math.min(1, actualWorkDays / standardWorkingDays);

  const adjustedLuongChinh = Math.round(luongChinh * payRatio);
  const phuCapChucVu = Math.round(heSoChucVu * luongCoSo * payRatio);
  const seniorityBase = adjustedLuongChinh + phuCapChucVu;
  const phuCapThamNien =
    !isVisitingLecturer && isFaculty && seniorityYears >= 5 ? Math.round(seniorityBase * (seniorityYears / 100)) : 0;
  const phuCapUuDaiNghe = !isVisitingLecturer && uuDaiRate > 0 ? Math.round(seniorityBase * uuDaiRate) : 0;
  const tongPhuCap = phuCapChucVu + phuCapThamNien + phuCapUuDaiNghe;

  const grossIncome = adjustedLuongChinh + tongPhuCap + thuLaoVuotGio;

  // Áp trần đóng bảo hiểm (BHXH/BHYT <= 20x lương cơ sở, BHTN <= 20x lương tối thiểu vùng); nghỉ không lương >=14 ngày miễn đóng
  const maxInsuranceBase = 20 * luongCoSo;
  const maxBhtnBase = 20 * (configParams.luong_toi_thieu_vung || 4960000);
  const fullPhuCapChucVu = Math.round(heSoChucVu * luongCoSo);
  const fullPhuCapThamNien =
    !isVisitingLecturer && isFaculty && seniorityYears >= 5
      ? Math.round((luongChinh + fullPhuCapChucVu) * (seniorityYears / 100))
      : 0;
  const rawInsuranceBase = luongChinh + fullPhuCapChucVu + fullPhuCapThamNien;
  const unpaidDaysForInsurance = isFaculty
    ? hasNoActualWork
      ? standardWorkingDays
      : unexcusedAbsenceDays
    : Math.max(0, standardWorkingDays - actualWorkDays);
  const skipInsurance = isExemptFromInsurance || unpaidDaysForInsurance >= 14;
  const insuranceBase = skipInsurance ? 0 : Math.min(rawInsuranceBase, maxInsuranceBase);
  const bhtnBase = skipInsurance ? 0 : Math.min(rawInsuranceBase, maxBhtnBase);

  const bhxh = skipInsurance ? 0 : Math.round(insuranceBase * (configParams.ty_le_bhxh || 0));
  const bhyt = skipInsurance ? 0 : Math.round(insuranceBase * (configParams.ty_le_bhyt || 0));
  const bhtn = skipInsurance ? 0 : Math.round(bhtnBase * (configParams.ty_le_bhtn || 0));
  const tongBaoHiem = bhxh + bhyt + bhtn;

  const giamTruBanThan = configParams.giam_tru_ban_than || 0;
  const giamTruPhuThuoc = Number(dependentsCount || 0) * (configParams.giam_tru_phu_thuoc || 0);
  const tongGiamTru = giamTruBanThan + giamTruPhuThuoc;

  let tienThue = 0;
  // Giảng viên thỉnh giảng khấu trừ thuế vãng lai 10% (từ 2 triệu); cơ hữu tính biểu thuế TNCN lũy tiến 5 bậc
  if (isVisitingLecturer) {
    const visitingThreshold =
      configParams.thue_thinh_giang?.nguong_khau_tru !== undefined
        ? Number(configParams.thue_thinh_giang.nguong_khau_tru)
        : 2000000;
    const visitingRate =
      configParams.thue_thinh_giang?.ty_le !== undefined
        ? Number(configParams.thue_thinh_giang.ty_le)
        : 0.1;
    tienThue = grossIncome >= visitingThreshold ? Math.round(grossIncome * visitingRate) : 0;
  } else {
    // TT 111/2013/TT-BTC (Điều 2, Khoản 2b): Phụ cấp ưu đãi nghề nhà giáo được miễn thuế TNCN
    const thuNhapChiuThue = Math.max(0, grossIncome - phuCapUuDaiNghe);
    const thuNhapTinhThue = Math.max(0, thuNhapChiuThue - tongBaoHiem - tongGiamTru);
    tienThue = calculatePersonalIncomeTax5Brackets(thuNhapTinhThue, configParams.bieu_thue_5_bac).taxAmount;
  }

  const absenceDeduction = Math.max(0, luongChinh - adjustedLuongChinh);
  const netSalary = Math.max(0, grossIncome - tongBaoHiem - tienThue);

  const allowances = [
    { loai_phu_cap: 'CHUC_VU', he_so_hoac_ty_le: heSoChucVu, so_tien: phuCapChucVu },
    { loai_phu_cap: 'THAM_NIEN', he_so_hoac_ty_le: seniorityYears, so_tien: phuCapThamNien },
    { loai_phu_cap: 'UU_DAI_NGHE', he_so_hoac_ty_le: uuDaiRate, so_tien: phuCapUuDaiNghe },
  ].filter((a) => a.so_tien > 0);

  const deductions = [];
  if (absenceDeduction > 0) {
    const fraudNote = fraudShiftCount > 0 ? `, ${fraudShiftCount} ca gian lận bị loại` : '';
    const reasonText =
      attendanceCount === 0
        ? 'Không phát sinh dữ liệu chấm công trong kỳ'
        : workedDaysOnly <= 0
          ? `Vắng mặt toàn bộ kỳ công trong tháng${fraudNote}`
          : isFaculty
            ? `Khấu trừ ${unexcusedAbsenceDays} ngày vắng không phép / thiếu check-out${fraudNote}`
            : `Tính theo công thực tế (${actualWorkDays}/${standardWorkingDays} ngày công chuẩn${
                holidayWorkDays > 0 ? `, gồm ${holidayWorkDays} ngày lễ` : ''
              }${fraudNote})`;
    deductions.push({
      ly_do: reasonText,
      so_tien: absenceDeduction,
    });
  }

  return {
    standardWorkingDays,
    actualWorkDays,
    dinhMucGoc,
    gioVuot,
    thuLaoVuotGio,
    adjustedLuongChinh,
    phuCapChucVu,
    phuCapThamNien,
    phuCapUuDaiNghe,
    tongPhuCap,
    grossIncome,
    bhxh,
    bhyt,
    bhtn,
    tongBaoHiem,
    tienThue,
    absenceDeduction,
    netSalary,
    allowances,
    deductions,
  };
};

module.exports = {
  DEFAULT_TAX_BRACKETS,
  normalizePositionCode,
  normalizeTaxBrackets,
  calculatePersonalIncomeTax5Brackets,
  countWeekdaysInMonth,
  countPaidWeekdayHolidaysInMonth,
  aggregateAttendanceMetricsForPayroll,
  computePayrollFinancials,
};
