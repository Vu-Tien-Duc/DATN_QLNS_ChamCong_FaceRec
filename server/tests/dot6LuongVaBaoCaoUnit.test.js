// Kiểm thử đơn vị thuần (Pure Calculator & Report Formatter) cho Đợt 6 — Lương, thuế TNCN 5 bậc, bảo hiểm và định dạng báo cáo.
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULT_TAX_BRACKETS,
  normalizePositionCode,
  normalizeTaxBrackets,
  calculatePersonalIncomeTax5Brackets,
  countPaidWeekdayHolidaysInMonth,
  aggregateAttendanceMetricsForPayroll,
  computePayrollFinancials,
} = require('../services/phieuLuong/mayTinhLuongThue.utils');
const {
  calculateCalendarDays,
  sanitizeExcelCell,
  sanitizeExcelRow,
  computeWeeklyTrendBuckets,
  getStatusLabel,
  getLeaveTypeLabel,
} = require('../services/baoCao/dinhDangBaoCao.helper');

test('Đợt 6 — calculatePersonalIncomeTax5Brackets: chính xác toàn bộ 5 bậc thuế TNCN lũy tiến 2026 và thu nhập 0/âm', () => {
  assert.equal(DEFAULT_TAX_BRACKETS.length, 5);

  // <= 0 -> 0 đ thuế
  assert.deepEqual(calculatePersonalIncomeTax5Brackets(0), { taxAmount: 0, bracket: 0, details: [] });
  assert.deepEqual(calculatePersonalIncomeTax5Brackets(-500000), { taxAmount: 0, bracket: 0, details: [] });

  // Bậc 1: 8,000,000 * 5% = 400,000
  const b1 = calculatePersonalIncomeTax5Brackets(8000000);
  assert.equal(b1.bracket, 1);
  assert.equal(b1.taxAmount, 400000);

  // Bậc 2: 20,000,000 -> 10M*5% + 10M*10% = 500,000 + 1,000,000 = 1,500,000
  const b2 = calculatePersonalIncomeTax5Brackets(20000000);
  assert.equal(b2.bracket, 2);
  assert.equal(b2.taxAmount, 1500000);

  // Bậc 3: 45,000,000 -> 500k + 2,000k + 15M*20% = 5,500,000
  const b3 = calculatePersonalIncomeTax5Brackets(45000000);
  assert.equal(b3.bracket, 3);
  assert.equal(b3.taxAmount, 5500000);

  // Bậc 4: 80,000,000 -> 500k + 2,000k + 6,000k + 20M*30% = 14,500,000
  const b4 = calculatePersonalIncomeTax5Brackets(80000000);
  assert.equal(b4.bracket, 4);
  assert.equal(b4.taxAmount, 14500000);

  // Bậc 5: 120,000,000 -> 500k + 2M + 6M + 12M + 20M*35% = 27,500,000
  const b5 = calculatePersonalIncomeTax5Brackets(120000000);
  assert.equal(b5.bracket, 5);
  assert.equal(b5.taxAmount, 27500000);
  assert.equal(b5.details.length, 5);

  // Kiểm tra chuẩn hóa bậc cuối cùng mở rộng lên Infinity kể cả khi config truyền den=null
  const normalized = normalizeTaxBrackets([
    { bac: 1, tu: 0, den: 10000000, thue_suat: 0.05 },
    { bac: 2, tu: 10000000, den: null, thue_suat: 0.15 },
  ]);
  assert.equal(normalized[1].den, Infinity);
  assert.equal(normalized[1].tru_nhanh, 1000000);
});

test('Đợt 6 — computePayrollFinancials: chính xác phụ cấp, vượt giờ, trần bảo hiểm 20x, thuế thỉnh giảng 10% và làm tròn', () => {
  const baseConfig = {
    luong_co_so: 2530000,
    luong_toi_thieu_vung: 4960000,
    so_ngay_cong_chuan: 22,
    dinh_muc_thang: 45,
    don_gia_gio_chuan: 120000,
    ty_le_bhxh: 0.08,
    ty_le_bhyt: 0.015,
    ty_le_bhtn: 0.01,
    giam_tru_ban_than: 15500000,
    giam_tru_phu_thuoc: 6200000,
    bieu_thue_5_bac: DEFAULT_TAX_BRACKETS,
  };

  // Trường hợp 1: Giảng viên cơ hữu (hệ số 4.0, trưởng khoa 0.7 giảm 30% định mức, thâm niên 10 năm, ưu đãi 30%, 60 giờ dạy)
  const gv = computePayrollFinancials({
    luongCoSo: 2530000,
    heSoLuong: 4.0,
    heSoChucVu: 0.7,
    uuDaiRate: 0.3,
    seniorityYears: 10,
    dependentsCount: 1,
    quotaReductionRate: 0.3,
    isFaculty: true,
    attendanceCount: 10,
    workedDaysOnly: 10,
    unexcusedAbsenceDays: 0,
    totalActualTeachingHours: 60,
    configParams: baseConfig,
  });

  // Lương chính = 2,530,000 * 4 = 10,120,000; PC chức vụ = 2,530,000 * 0.7 = 1,771,000
  // Seniority base = 11,891,000 -> Thâm niên 10% = 1,189,100; Ưu đãi 30% = 3,567,300
  // Định mức gốc = round(45 * (1 - 0.3)) = round(31.499999999999996) = 31 -> giờ vượt = 60 - 31 = 29 -> thù lao = 29 * 120,000 = 3,480,000
  assert.equal(gv.adjustedLuongChinh, 10120000);
  assert.equal(gv.phuCapChucVu, 1771000);
  assert.equal(gv.phuCapThamNien, 1189100);
  assert.equal(gv.phuCapUuDaiNghe, 3567300);
  assert.equal(gv.dinhMucGoc, 31);
  assert.equal(gv.gioVuot, 29);
  assert.equal(gv.thuLaoVuotGio, 3480000);
  assert.equal(gv.grossIncome, 20127400);

  // Bảo hiểm trên (10,120,000 + 1,771,000 + 1,189,100 = 13,080,100) < trần 20x
  assert.equal(gv.bhxh, Math.round(13080100 * 0.08));
  assert.equal(gv.bhyt, Math.round(13080100 * 0.015));
  assert.equal(gv.bhtn, Math.round(13080100 * 0.01));
  // Thu nhập sau BH < giảm trừ (15.5M + 6.2M = 21.7M) -> thuế = 0
  assert.equal(gv.tienThue, 0);
  assert.equal(gv.netSalary, gv.grossIncome - gv.tongBaoHiem);
  assert.equal(gv.allowances.length, 3);

  // Trường hợp 2: Giảng viên thỉnh giảng (miễn bảo hiểm, 25 giờ * 120k = 3,000,000 >= 2,000,000 -> khấu trừ 10% = 300,000)
  const tg = computePayrollFinancials({
    luongCoSo: 2530000,
    heSoLuong: 0,
    isFaculty: true,
    isVisitingLecturer: true,
    isExemptFromInsurance: true,
    attendanceCount: 5,
    workedDaysOnly: 5,
    totalActualTeachingHours: 25,
    configParams: baseConfig,
  });
  assert.equal(tg.tongBaoHiem, 0);
  assert.equal(tg.thuLaoVuotGio, 3000000);
  assert.equal(tg.tienThue, 300000);
  assert.equal(tg.netSalary, 2700000);

  // Trường hợp 3: Ca gian lận bị loại bỏ khỏi công và giờ dạy
  const agg = aggregateAttendanceMetricsForPayroll(
    [
      { ngay_cong: '2026-12-01', lich_trinh_id: 's1', trang_thai: 'on_time', so_tiet_thuc_day: 4, co_gian_lan: false },
      { ngay_cong: '2026-12-02', lich_trinh_id: 's2', trang_thai: 'on_time', so_tiet_thuc_day: 4, co_gian_lan: true },
    ],
    new Map(),
    { isFaculty: true }
  );
  assert.equal(agg.fraudShiftCount, 1);
  assert.equal(agg.totalActualTeachingHours, 3); // 4 tiết * 0.75 = 3h, bỏ ca gian lận
  assert.equal(agg.workedDaysOnly, 1);
  assert.equal(agg.unexcusedAbsenceDays, 1);
});

test('Đợt 6 — normalizePositionCode, countPaidWeekdayHolidaysInMonth & dinhDangBaoCao.helper (chống Excel formula injection)', () => {
  assert.equal(normalizePositionCode('Trưởng Khoa Công Nghệ'), 'truong_khoa_cong_nghe');

  // 2026-12-04 (T6) -> 2026-12-07 (T2): gồm T6(04), T7(05-loại), CN(06-loại), T2(07). Nếu 07 đã có log -> chỉ tính 1 ngày lễ (04)
  const logsByDate = new Map([['2026-12-07', [{}]]]);
  const paidHolidays = countPaidWeekdayHolidaysInMonth(
    [{ ngay_bat_dau: '2026-12-04', ngay_ket_thuc: '2026-12-07' }],
    '2026-12-01',
    '2026-12-31',
    logsByDate
  );
  assert.equal(paidHolidays, 1);

  assert.equal(calculateCalendarDays('2026-12-01', '2026-12-05'), 5);
  assert.equal(getStatusLabel('on_time'), 'Đúng giờ');
  assert.equal(getLeaveTypeLabel('day_bu'), 'Đăng ký dạy bù');

  // Chống CSV/Excel formula injection
  assert.equal(sanitizeExcelCell('=SUM(A1:A10)'), "'=SUM(A1:A10)");
  assert.equal(sanitizeExcelCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeExcelCell('-1+2'), "'-1+2");
  assert.equal(sanitizeExcelCell('@IMPORT'), "'@IMPORT");
  assert.equal(sanitizeExcelCell('Nguyễn Văn A'), 'Nguyễn Văn A');
  assert.deepEqual(sanitizeExcelRow({ a: '=1+1', b: 42 }), { a: "'=1+1", b: 42 });

  const trend = computeWeeklyTrendBuckets(
    [
      { ngay_cong: '2026-12-02', trang_thai: 'on_time' },
      { ngay_cong: '2026-12-09', trang_thai: 'late' },
      { ngay_cong: '2026-12-25', trang_thai: 'absent' },
    ],
    new Date('2026-12-01'),
    new Date('2026-12-31')
  );
  assert.equal(trend.length, 4);
  assert.equal(trend[0].onTime, 1);
  assert.equal(trend[0].rate, 100);
  assert.equal(trend[1].late, 1);
  assert.equal(trend[1].lateRate, 100);
  assert.equal(trend[3].total, 1);
  assert.equal(trend[3].onTime, 0);
});
