import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getReliableAttendanceLocation } from '@/utils/attendanceGps';

const origGeo = navigator.geolocation;
const origSecure = window.isSecureContext;

beforeEach(() => {
  Object.defineProperty(window, 'isSecureContext', {
    configurable: true,
    value: true,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: origGeo,
  });
  Object.defineProperty(window, 'isSecureContext', {
    configurable: true,
    value: origSecure,
  });
});

describe('attendanceGps fallback & stability', () => {
  it('fallback sang enableHighAccuracy=false khi highAccuracy bị timeout/unavailable (code=3)', async () => {
    const getCurrentPosition = vi.fn(
      (ok: (pos: GeolocationPosition) => void, err: (e: { code: number }) => void, opts?: PositionOptions) => {
        if (opts?.enableHighAccuracy) {
          err({ code: 3 });
          return;
        }
        ok({
          coords: { latitude: 20.9752, longitude: 105.7628, accuracy: 35 },
        } as GeolocationPosition);
      }
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const res = await getReliableAttendanceLocation();
    expect(res.error).toBeNull();
    expect(res.location).toEqual({ lat: 20.9752, lng: 105.7628, accuracy: 35 });
    expect(getCurrentPosition).toHaveBeenCalled();
  });

  it('giữ lại tọa độ hợp lệ đạt chuẩn (accuracy <= 50m) nếu chỉ thu được 1 mẫu trước khi hết retry', async () => {
    let calls = 0;
    const getCurrentPosition = vi.fn(
      (ok: (pos: GeolocationPosition) => void, err: (e: { code: number }) => void) => {
        calls += 1;
        // Các lần đầu timeout, lần cuối trả về 1 mẫu chuẩn 25m
        if (calls <= 6) {
          err({ code: 3 });
          return;
        }
        ok({
          coords: { latitude: 20.9655, longitude: 105.7299, accuracy: 25 },
        } as GeolocationPosition);
      }
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const res = await getReliableAttendanceLocation();
    expect(res.error).toBeNull();
    expect(res.location).toEqual({ lat: 20.9655, lng: 105.7299, accuracy: 25 });
  });
});
