import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  normalizePositionCode,
  calculatePersonalIncomeTax5Brackets,
  countWeekdaysInMonth,
  computePayrollFinancials,
} = require('../services/phieuLuong/mayTinhLuongThue.utils');
const { calculateLeaveDays } = require('../services/donNghiPhep/tinhPhepNam.helper');
const {
  VALID_LEAVE_TYPES,
  validateBaseLeaveDates,
} = require('../services/donNghiPhep/quyTacTaoDon.helper');

describe('Tính toán lương, bảo hiểm & thuế TNCN 5 bậc (mayTinhLuongThue.utils.js)', () => {
  it('chuẩn hóa tên chức vụ tiếng Việt về snake_case không dấu', () => {
    expect(normalizePositionCode('Trưởng Khoa')).toBe('truong_khoa');
    expect(normalizePositionCode('Phó Hiệu Trưởng')).toBe('pho_hieu_truong');
  });

  it('tính đúng thuế TNCN lũy tiến 5 bậc cho các mức thu nhập tính thuế', () => {
    expect(calculatePersonalIncomeTax5Brackets(0).taxAmount).toBe(0);
    expect(calculatePersonalIncomeTax5Brackets(-500000).taxAmount).toBe(0);

    // Bậc 1: 8 triệu * 5% = 400,000
    const b1 = calculatePersonalIncomeTax5Brackets(8_000_000);
    expect(b1.bracket).toBe(1);
    expect(b1.taxAmount).toBe(400_000);

    // Bậc 2: 20 triệu -> 10tr*5% + 10tr*10% = 1,500,000
    const b2 = calculatePersonalIncomeTax5Brackets(20_000_000);
    expect(b2.bracket).toBe(2);
    expect(b2.taxAmount).toBe(1_500_000);

    // Bậc 5: 120 triệu -> 0.5 + 2 + 6 + 12 + 7 = 27,500,000
    const b5 = calculatePersonalIncomeTax5Brackets(120_000_000);
    expect(b5.bracket).toBe(5);
    expect(b5.taxAmount).toBe(27_500_000);
  });

  it('đếm chính xác số ngày làm việc Thứ 2 - Thứ 6 trong tháng', () => {
    // Tháng 12/2026 có 23 ngày làm việc (Thứ 2 - Thứ 6)
    expect(countWeekdaysInMonth(2026, 12)).toBe(23);
    expect(countWeekdaysInMonth(2026, 2)).toBe(20);
  });

  it('tính toán đầy đủ gross, bảo hiểm, thuế và net cho nhân sự đi làm đủ công', () => {
    const result = computePayrollFinancials({
      luongCoSo: 2_340_000,
      heSoLuong: 4.0,
      heSoChucVu: 0.5,
      uuDaiRate: 0.25,
      seniorityYears: 6,
      dependentsCount: 1,
      isFaculty: true,
      attendanceCount: 22,
      workedDaysOnly: 22,
      unexcusedAbsenceDays: 0,
      totalActualTeachingHours: 50,
      configParams: {
        so_ngay_cong_chuan: 22,
        dinh_muc_thang: 40,
        don_gia_gio_chuan: 150_000,
        luong_toi_thieu_vung: 4_960_000,
      },
    });

    expect(result.gioVuot).toBe(10);
    expect(result.thuLaoVuotGio).toBe(1_500_000);
    expect(result.grossIncome).toBeGreaterThan(result.adjustedLuongChinh);
    expect(result.tongBaoHiem).toBe(result.bhxh + result.bhyt + result.bhtn);
    expect(result.netSalary).toBeGreaterThan(0);
    expect(result.netSalary).toBeLessThanOrEqual(result.grossIncome);
  });
});

describe('Quy tắc đơn nghỉ phép, dạy bù, đổi ca (quyTacTaoDon + tinhPhepNam)', () => {
  it('chỉ chấp nhận các mã loại đơn chuẩn chữ thường snake_case', () => {
    expect(VALID_LEAVE_TYPES).toContain('nghi_phep');
    expect(VALID_LEAVE_TYPES).toContain('day_bu');
    expect(VALID_LEAVE_TYPES).toContain('doi_ca');

    const now = new Date('2026-12-13T09:00:00+07:00');
    expect(() =>
      validateBaseLeaveDates({
        loai_don: 'COMPENSATORY',
        ly_do: 'Xin dạy bù môn lập trình web',
        ngay_bat_dau: '2026-12-15',
        ngay_ket_thuc: '2026-12-15',
        now,
      })
    ).toThrow(/Loại đơn không hợp lệ/i);
  });

  it('chặn nộp đơn nghỉ phép lùi về quá khứ nhưng cho phép đơn hợp lệ ở tương lai', () => {
    const now = new Date('2026-12-13T09:00:00+07:00');

    expect(() =>
      validateBaseLeaveDates({
        loai_don: 'nghi_phep',
        ly_do: 'Xin nghỉ việc gia đình có kế hoạch',
        ngay_bat_dau: '2026-12-10',
        ngay_ket_thuc: '2026-12-11',
        now,
      })
    ).toThrow(/quá khứ/i);

    const valid = validateBaseLeaveDates({
      loai_don: 'nghi_phep',
      ly_do: 'Xin nghỉ phép năm theo kế hoạch cá nhân',
      ngay_bat_dau: '2026-12-15',
      ngay_ket_thuc: '2026-12-16',
      now,
    });
    expect(valid.canonicalType).toBe('nghi_phep');
    expect(valid.isTimeOffLeaveType).toBe(true);
  });

  it('tính số ngày nghỉ thực tế loại trừ Chủ nhật và ngày lễ', () => {
    // 2026-12-12 (Thứ 7) -> 2026-12-15 (Thứ 3): có Chủ nhật 2026-12-13, thêm lễ 2026-12-14 -> còn 2 ngày
    const holidays = new Set(['2026-12-14']);
    expect(calculateLeaveDays('2026-12-12', '2026-12-15', false, holidays)).toBe(2);
    expect(calculateLeaveDays('2026-12-15', '2026-12-15', true, holidays)).toBe(0.5);
    expect(calculateLeaveDays('2026-12-13', '2026-12-13', true, holidays)).toBe(0); // Chủ nhật
  });
});
