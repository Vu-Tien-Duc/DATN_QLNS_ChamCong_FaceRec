import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  getVietnamTime,
  getVietnamDayRange,
  timeStringToMinutes,
  calculateAttendanceStatus,
  calculateCheckOutStatus,
} = require('../utils/thoiGianChamCong.utils');
const {
  gomKhoiCaDay,
  LOAI_GIANG_DAY,
  LOAI_HANH_CHINH,
} = require('../utils/gomKhoiCaDay.utils');

describe('Quy tắc thời gian chấm công (thoiGianChamCong.utils.js)', () => {
  it('chuyển đổi múi giờ Việt Nam (UTC+7) idempotent và tính đúng khung ngày', () => {
    const utcMorning = new Date('2026-12-13T00:30:00.000Z'); // 07:30 VN
    const vn1 = getVietnamTime(utcMorning);
    const vn2 = getVietnamTime(vn1);

    expect(vn1.getHours()).toBe(7);
    expect(vn1.getMinutes()).toBe(30);
    expect(vn2.getHours()).toBe(7);
    expect(vn2.getMinutes()).toBe(30);

    const range = getVietnamDayRange(vn1);
    expect(range.dateStr).toBe('2026-12-13');
    expect(range.startOfDay.toISOString()).toBe('2026-12-12T17:00:00.000Z');
    expect(range.endOfDay.toISOString()).toBe('2026-12-13T16:59:59.999Z');
  });

  it('quy đổi chuỗi HH:mm sang số phút chính xác', () => {
    expect(timeStringToMinutes('07:30')).toBe(450);
    expect(timeStringToMinutes('17:15')).toBe(1035);
    expect(timeStringToMinutes('')).toBe(0);
  });

  it('xác định đúng trạng thái vào ca (on_time / late)', () => {
    const shift = { gio_bat_dau: '08:00', gio_ket_thuc: '17:00' };
    const onTime = new Date('2026-12-13T07:55:00+07:00');
    const exact = new Date('2026-12-13T08:00:00+07:00');
    const late = new Date('2026-12-13T08:05:00+07:00');

    expect(calculateAttendanceStatus(onTime, shift)).toBe('on_time');
    expect(calculateAttendanceStatus(exact, shift)).toBe('on_time');
    expect(calculateAttendanceStatus(late, shift)).toBe('late');
  });

  it('tính trạng thái tan ca (về sớm / đủ giờ / giữ trạng thái late)', () => {
    const shift = { gio_bat_dau: '08:00', gio_ket_thuc: '17:00' };

    const earlyFromOnTime = calculateCheckOutStatus(new Date('2026-12-13T16:30:00+07:00'), shift, 'on_time');
    expect(earlyFromOnTime.isEarlyLeave).toBe(true);
    expect(earlyFromOnTime.earlyMinutes).toBe(30);
    expect(earlyFromOnTime.finalStatus).toBe('early_leave');

    const earlyFromLate = calculateCheckOutStatus(new Date('2026-12-13T16:30:00+07:00'), shift, 'late');
    expect(earlyFromLate.isEarlyLeave).toBe(true);
    expect(earlyFromLate.finalStatus).toBe('late');

    const fullDay = calculateCheckOutStatus(new Date('2026-12-13T17:05:00+07:00'), shift, 'on_time');
    expect(fullDay.isEarlyLeave).toBe(false);
    expect(fullDay.earlyMinutes).toBe(0);
    expect(fullDay.finalStatus).toBe('on_time');
  });
});

describe('Gom khối ca giảng dạy (gomKhoiCaDay.utils.js)', () => {
  it('gộp các ca giảng dạy liên tiếp cùng cơ sở cách nhau <= 15 phút thành 1 khối', () => {
    const blocks = gomKhoiCaDay([
      {
        id: 'lt-1',
        loai: LOAI_GIANG_DAY,
        ca_id: 'ca-1',
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        co_so: 'Cơ sở 1',
        phong_hoc: 'A101',
        so_tiet: 3,
      },
      {
        id: 'lt-2',
        loai: LOAI_GIANG_DAY,
        ca_id: 'ca-2',
        gio_bat_dau: '09:40',
        gio_ket_thuc: '11:20',
        co_so: 'cơ sở 1',
        phong_hoc: 'A102',
        so_tiet: 2,
      },
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0].so_ca).toBe(2);
    expect(blocks[0].so_tiet).toBe(5);
    expect(blocks[0].gio_bat_dau).toBe('07:00');
    expect(blocks[0].gio_ket_thuc).toBe('11:20');
    expect(blocks[0].ds_lich_trinh_id).toEqual(['lt-1', 'lt-2']);
  });

  it('không gộp ca khác cơ sở hoặc ca hành chính với ca giảng dạy', () => {
    const blocks = gomKhoiCaDay([
      {
        id: 'hc-1',
        loai: LOAI_HANH_CHINH,
        ca_id: 'ca-hc',
        gio_bat_dau: '08:00',
        gio_ket_thuc: '12:00',
        co_so: 'Cơ sở 1',
        so_tiet: 0,
      },
      {
        id: 'lt-1',
        loai: LOAI_GIANG_DAY,
        ca_id: 'ca-1',
        gio_bat_dau: '12:10',
        gio_ket_thuc: '14:00',
        co_so: 'Cơ sở 1',
        so_tiet: 2,
      },
      {
        id: 'lt-2',
        loai: LOAI_GIANG_DAY,
        ca_id: 'ca-2',
        gio_bat_dau: '14:10',
        gio_ket_thuc: '16:00',
        co_so: 'Cơ sở 2',
        so_tiet: 2,
      },
    ]);

    expect(blocks).toHaveLength(3);
  });
});
