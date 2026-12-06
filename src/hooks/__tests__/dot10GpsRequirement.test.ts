import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import {
  checkAttendanceGpsPermission,
  getReliableAttendanceLocation,
} from '@/utils/attendanceGps';
import { useDiemDanhTrucTuyenVaQr } from '@/hooks/useDiemDanhTrucTuyenVaQr';
import { attendanceApi } from '@/services/chamCong.api';
import { shiftApi } from '@/services/caLamViec.api';

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

const origGeo = navigator.geolocation;
const origPerms = navigator.permissions;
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
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: origPerms,
  });
  Object.defineProperty(window, 'isSecureContext', {
    configurable: true,
    value: origSecure,
  });
});

describe('attendanceGps & useDiemDanhTrucTuyenVaQr GPS requirement', () => {
  it('phát hiện ngữ cảnh không phải HTTPS/localhost (insecure)', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: vi.fn() },
    });
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: false,
    });

    const perm = await checkAttendanceGpsPermission();
    expect(perm).toBe('insecure');

    const res = await getReliableAttendanceLocation();
    expect(res.location).toBeNull();
    expect(res.permissionState).toBe('insecure');
    expect(res.error).toMatch(/HTTPS|localhost/i);
  });

  it('trả về lỗi yêu cầu mở GPS ngay lập tức khi bị chặn quyền hoặc thiết bị tắt GPS (code=2)', async () => {
    const getCurrentPosition = vi.fn((_ok: unknown, errCb: (err: { code: number }) => void) => {
      errCb({ code: 2 });
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn().mockResolvedValue({ state: 'prompt' }) },
    });

    const res = await getReliableAttendanceLocation();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(res.location).toBeNull();
    expect(res.error).toMatch(/bật GPS/i);
  });

  it('chặn gửi điểm danh trực tuyến khi chưa bật hoặc bị từ chối quyền GPS', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: vi.fn() },
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn().mockResolvedValue({ state: 'denied' }) },
    });

    vi.spyOn(attendanceApi, 'getCampusConfig').mockResolvedValue({
      lat: 20.9752,
      lng: 105.7628,
      radiusMeters: 300,
      name: 'Cơ sở 1',
    });
    vi.spyOn(shiftApi, 'getShifts').mockResolvedValue([]);
    const checkInSpy = vi.spyOn(attendanceApi, 'manualCheckIn').mockResolvedValue({ success: true });

    const { result } = renderHook(() =>
      useDiemDanhTrucTuyenVaQr({
        mode: 'online',
        actionType: 'check_in',
        allowPersonalCheckIn: true,
        allowKioskQrDisplay: false,
        onSuccess: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(result.current.gpsPermission).toBe('denied');
      expect(result.current.gpsError).not.toBe('');
    });

    await act(async () => {
      await result.current.handleOnlineSubmit();
    });

    expect(checkInSpy).not.toHaveBeenCalled();
  });

  it('gửi tọa độ GPS hợp lệ khi đã bật GPS và đạt độ ổn định', async () => {
    const mockPosition = {
      coords: {
        latitude: 20.9752,
        longitude: 105.7628,
        accuracy: 15,
      },
    } as GeolocationPosition;

    const getCurrentPosition = vi.fn((ok: (pos: GeolocationPosition) => void) => {
      ok(mockPosition);
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn().mockResolvedValue({ state: 'granted' }) },
    });

    vi.spyOn(attendanceApi, 'getCampusConfig').mockResolvedValue({
      lat: 20.9752,
      lng: 105.7628,
      radiusMeters: 300,
      name: 'Cơ sở 1',
    });
    vi.spyOn(shiftApi, 'getShifts').mockResolvedValue([]);
    const checkInSpy = vi.spyOn(attendanceApi, 'manualCheckIn').mockResolvedValue({
      success: true,
      message: 'Vào ca trực tuyến thành công!',
    });
    const onSuccess = vi.fn();

    const { result } = renderHook(() =>
      useDiemDanhTrucTuyenVaQr({
        mode: 'online',
        actionType: 'check_in',
        allowPersonalCheckIn: true,
        allowKioskQrDisplay: false,
        onSuccess,
      })
    );

    await waitFor(() => {
      expect(result.current.gpsPermission).toBe('granted');
      expect(result.current.coords).toEqual({ lat: 20.9752, lng: 105.7628, accuracy: 15 });
    });

    await act(async () => {
      await result.current.handleOnlineSubmit();
    });

    expect(checkInSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        phuong_thuc: 'gps_mobile',
        vi_do: 20.9752,
        kinh_do: 105.7628,
        do_chinh_xac: 15,
        toa_do: { vi_do: 20.9752, kinh_do: 105.7628, do_chinh_xac: 15 },
      })
    );
    expect(onSuccess).toHaveBeenCalled();
  });
});
