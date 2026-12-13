import { describe, it, expect, beforeEach } from 'vitest';
import { formatVND, formatDateVN, formatTimeVN, getInitials } from '@/utils/dinhDang';
import {
  MAX_GPS_ACCURACY_METERS,
  setRuntimeMaxGpsAccuracyMeters,
  getMaxGpsAccuracyMeters,
} from '@/utils/attendanceGps';
import {
  LIVENESS_CHALLENGE_LABELS,
  POSE_LABELS_VI,
  captureVideoFrameBlob,
} from '@/utils/thachThucLiveness.utils';

describe('Tiện ích định dạng (src/utils/dinhDang.ts)', () => {
  it('định dạng tiền tệ VND và xử lý giá trị rỗng', () => {
    expect(formatVND(0)).toBe('0 đ');
    expect(formatVND(null)).toBe('0 đ');
    expect(formatVND(12500000)).toMatch(/12[.,]500[.,]000 đ/);
  });

  it('định dạng ngày giờ Việt Nam và tạo chữ viết tắt tên cán bộ', () => {
    expect(formatDateVN(null)).toBe('--/--/----');
    expect(formatTimeVN(null)).toBe('--:--:--');
    expect(formatDateVN('2026-12-13T08:30:00+07:00')).toMatch(/13\/12\/2026/);
    expect(getInitials('Vũ Tiến Đức')).toBe('VĐ');
    expect(getInitials('Admin')).toBe('AD');
    expect(getInitials('')).toBe('CB');
  });
});

describe('Cấu hình GPS chấm công (src/utils/attendanceGps.ts)', () => {
  beforeEach(() => {
    setRuntimeMaxGpsAccuracyMeters(MAX_GPS_ACCURACY_METERS);
  });

  it('cập nhật ngưỡng sai số GPS trong khoảng hợp lệ [10, 1000] và bỏ qua giá trị ngoài biên', () => {
    expect(getMaxGpsAccuracyMeters()).toBe(250);
    setRuntimeMaxGpsAccuracyMeters(120);
    expect(getMaxGpsAccuracyMeters()).toBe(120);

    setRuntimeMaxGpsAccuracyMeters(5);
    expect(getMaxGpsAccuracyMeters()).toBe(120);

    setRuntimeMaxGpsAccuracyMeters(5000);
    expect(getMaxGpsAccuracyMeters()).toBe(120);
  });
});

describe('Thách thức Liveness sinh trắc học (src/utils/thachThucLiveness.utils.ts)', () => {
  it('khai báo đầy đủ nhãn tiếng Việt cho 4 hướng liveness và 6 tư thế', () => {
    expect(Object.keys(LIVENESS_CHALLENGE_LABELS)).toEqual(
      expect.arrayContaining(['LOOK_UP', 'LOOK_DOWN', 'TURN_LEFT', 'TURN_RIGHT'])
    );
    expect(POSE_LABELS_VI.STRAIGHT).toBe('nhìn thẳng');
    expect(POSE_LABELS_VI.NONE).toBeTruthy();
  });

  it('trả về null an toàn khi phần tử video chưa sẵn sàng', async () => {
    await expect(captureVideoFrameBlob(null)).resolves.toBeNull();
  });
});
