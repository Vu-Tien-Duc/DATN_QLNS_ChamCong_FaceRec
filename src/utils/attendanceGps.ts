export interface AttendanceGpsLocation {
  lat: number;
  lng: number;
  accuracy: number;
}

export type GpsPermissionState =
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'insecure'
  | 'unsupported'
  | 'unknown';

export interface AttendanceGpsResult {
  location: AttendanceGpsLocation | null;
  error: string | null;
  permissionState?: GpsPermissionState;
}

export const MAX_GPS_ACCURACY_METERS = 50;
export const MAX_GPS_RETRIES = 3;

const RETRY_DELAY_MS = 500;
const MAX_STABLE_DRIFT_METERS = 50;

const delay = (duration: number) => new Promise<void>((resolve) => setTimeout(resolve, duration));

const distanceBetween = (first: AttendanceGpsLocation, second: AttendanceGpsLocation) => {
  const earthRadiusMeters = 6371000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLatitude = toRadians(second.lat - first.lat);
  const deltaLongitude = toRadians(second.lng - first.lng);
  const firstLatitude = toRadians(first.lat);
  const secondLatitude = toRadians(second.lat);
  const haversine =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(deltaLongitude / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

const readCurrentPosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 5000,
      maximumAge: 0,
    });
  });

const readGpsErrorCode = (error: unknown): number | null => {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = Number((error as { code?: unknown }).code);
    return Number.isFinite(code) ? code : null;
  }
  return null;
};

const gpsErrorMessage = (error: unknown) => {
  const code = readGpsErrorCode(error);
  if (code === 1) {
    return 'Bạn chưa cấp quyền truy cập vị trí (GPS). Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ trình duyệt để Cho phép Vị trí và bật GPS trên thiết bị.';
  }
  if (code === 2) {
    return 'Không thu được tín hiệu GPS (có thể Dịch vụ Vị trí / GPS trên thiết bị đang tắt). Vui lòng bật GPS rồi nhấn "Bật GPS & Định vị lại".';
  }
  return 'Chưa lấy được tọa độ GPS từ thiết bị. Vui lòng bật GPS/Vị trí và cấp quyền cho trình duyệt để tiếp tục chấm công.';
};

/**
 * Kiểm tra trạng thái quyền truy cập GPS của trình duyệt và ngữ cảnh bảo mật (HTTPS/localhost).
 */
export const checkAttendanceGpsPermission = async (): Promise<GpsPermissionState> => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return 'unsupported';
  }
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'insecure';
  }
  if (typeof navigator.permissions?.query === 'function') {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      if (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied') {
        return status.state;
      }
    } catch {
      // Một số trình duyệt (Safari cũ / WebView) không hỗ trợ query 'geolocation'
    }
  }
  return 'unknown';
};

export const getReliableAttendanceLocation = async (): Promise<AttendanceGpsResult> => {
  const initialPermission = await checkAttendanceGpsPermission();
  if (initialPermission === 'unsupported') {
    return {
      location: null,
      error: 'Trình duyệt không hỗ trợ định vị GPS. Vui lòng dùng thiết bị hoặc trình duyệt có hỗ trợ vị trí.',
      permissionState: 'unsupported',
    };
  }
  if (initialPermission === 'insecure') {
    return {
      location: null,
      error: 'Trình duyệt chặn GPS vì trang chưa chạy qua HTTPS hoặc localhost. Hãy mở bằng https:// hoặc localhost để bật GPS.',
      permissionState: 'insecure',
    };
  }
  if (initialPermission === 'denied') {
    return {
      location: null,
      error: gpsErrorMessage({ code: 1 }),
      permissionState: 'denied',
    };
  }

  let lastLowAccuracy: AttendanceGpsLocation | null = null;
  let lastAccurateLocation: AttendanceGpsLocation | null = null;
  let previousAccurateLocation: AttendanceGpsLocation | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= MAX_GPS_RETRIES; attempt += 1) {
    try {
      const position = await readCurrentPosition();
      const { latitude, longitude, accuracy } = position.coords;
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180 ||
        !Number.isFinite(accuracy) ||
        accuracy < 0
      ) {
        previousAccurateLocation = null;
        lastError = new Error('Invalid GPS reading');
      } else {
        const location = { lat: latitude, lng: longitude, accuracy };
        if (accuracy > MAX_GPS_ACCURACY_METERS) {
          lastLowAccuracy = location;
          previousAccurateLocation = null;
        } else {
          lastAccurateLocation = location;
          if (
            previousAccurateLocation &&
            distanceBetween(previousAccurateLocation, location) <= MAX_STABLE_DRIFT_METERS
          ) {
            return { location, error: null, permissionState: 'granted' };
          }
          previousAccurateLocation = location;
        }
      }
    } catch (error) {
      lastError = error;
      previousAccurateLocation = null;
      const code = readGpsErrorCode(error);
      if (code === 1) {
        return { location: null, error: gpsErrorMessage(error), permissionState: 'denied' };
      }
      if (code === 2) {
        const latestPerm = await checkAttendanceGpsPermission();
        return { location: null, error: gpsErrorMessage(error), permissionState: latestPerm };
      }
    }

    if (attempt < MAX_GPS_RETRIES) {
      await delay(RETRY_DELAY_MS);
    }
  }

  const finalPermission = await checkAttendanceGpsPermission();

  if (lastAccurateLocation) {
    return {
      location: null,
      error: 'Vị trí GPS chưa ổn định. Vui lòng giữ thiết bị cố định và thử định vị lại.',
      permissionState: finalPermission === 'unknown' ? 'granted' : finalPermission,
    };
  }
  if (lastLowAccuracy) {
    return {
      location: lastLowAccuracy,
      error: `Tín hiệu GPS hiện chưa đủ chính xác (sai số khoảng ${Math.round(lastLowAccuracy.accuracy)} mét, yêu cầu không quá ${MAX_GPS_ACCURACY_METERS} mét). Vui lòng bật GPS chính xác cao hoặc di chuyển ra khu vực thoáng hơn rồi thử lại.`,
      permissionState: finalPermission === 'unknown' ? 'granted' : finalPermission,
    };
  }
  return { location: null, error: gpsErrorMessage(lastError), permissionState: finalPermission };
};
