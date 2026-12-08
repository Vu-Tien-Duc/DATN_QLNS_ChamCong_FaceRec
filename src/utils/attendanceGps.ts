export interface AttendanceGpsLocation {
  lat: number;
  lng: number;
  accuracy: number;
}

export interface AttendanceGpsResult {
  location: AttendanceGpsLocation | null;
  error: string | null;
}

export const MAX_GPS_ACCURACY_METERS = 250;
export const MAX_GPS_RETRIES = 3;

let runtimeMaxGpsAccuracyMeters = MAX_GPS_ACCURACY_METERS;

export const setRuntimeMaxGpsAccuracyMeters = (meters?: number | null) => {
  const num = Number(meters);
  if (Number.isFinite(num) && num >= 10 && num <= 1000) {
    runtimeMaxGpsAccuracyMeters = Math.round(num);
  }
};

export const getMaxGpsAccuracyMeters = () => runtimeMaxGpsAccuracyMeters;

const RETRY_DELAY_MS = 400;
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

const readGpsErrorCode = (error: unknown): number | null => {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = Number((error as { code?: unknown }).code);
    return Number.isFinite(code) ? code : null;
  }
  return null;
};

const requestGeoPosition = (options: PositionOptions) =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });

const readCurrentPosition = async (): Promise<GeolocationPosition> => {
  try {
    return await requestGeoPosition({
      enableHighAccuracy: true,
      timeout: 4500,
      maximumAge: 10000,
    });
  } catch (highAccError) {
    // Nếu không phải lỗi bị từ chối quyền (code=1), thử fallback sang định vị chuẩn/Wi-Fi của hệ điều hành
    if (readGpsErrorCode(highAccError) === 1) {
      throw highAccError;
    }
    return await requestGeoPosition({
      enableHighAccuracy: false,
      timeout: 4500,
      maximumAge: 30000,
    });
  }
};

const gpsErrorMessage = (error: unknown) => {
  const code = readGpsErrorCode(error);
  if (code === 1) {
    return 'Bạn chưa cấp quyền truy cập vị trí. Hãy bấm biểu tượng bên trái thanh địa chỉ trình duyệt và chọn Cho phép Vị trí.';
  }
  if (code === 2) {
    return 'Trình duyệt đã cấp quyền nhưng thiết bị chưa trả về tọa độ GPS (hãy kiểm tra Dịch vụ Vị trí / Location trên Windows hoặc điện thoại đang bật).';
  }
  if (code === 3) {
    return 'Hết thời gian chờ thiết bị trả về tọa độ GPS. Vui lòng kiểm tra Dịch vụ Vị trí (Location) của thiết bị và thử lại.';
  }
  return 'Không thể xác định vị trí của bạn. Vui lòng kiểm tra Dịch vụ Vị trí trên thiết bị và thử lại.';
};

export const getReliableAttendanceLocation = async (): Promise<AttendanceGpsResult> => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      location: null,
      error: 'Trình duyệt không hỗ trợ định vị GPS. Vui lòng dùng thiết bị có hỗ trợ vị trí.',
    };
  }
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      location: null,
      error: 'Trình duyệt chặn GPS do kết nối chưa chạy qua HTTPS hoặc localhost.',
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
        const maxAllowedAccuracy = getMaxGpsAccuracyMeters();
        const location = { lat: latitude, lng: longitude, accuracy };
        if (accuracy > maxAllowedAccuracy) {
          lastLowAccuracy = location;
          previousAccurateLocation = null;
        } else {
          lastAccurateLocation = location;
          if (
            previousAccurateLocation &&
            distanceBetween(previousAccurateLocation, location) <= MAX_STABLE_DRIFT_METERS
          ) {
            return { location, error: null };
          }
          previousAccurateLocation = location;
        }
      }
    } catch (error) {
      lastError = error;
      previousAccurateLocation = null;
      const code = readGpsErrorCode(error);
      if (code === 1) {
        return { location: null, error: gpsErrorMessage(error) };
      }
    }

    if (attempt < MAX_GPS_RETRIES) {
      await delay(RETRY_DELAY_MS);
    }
  }

  // Nếu đã thu được ít nhất 1 mẫu tọa độ đạt chuẩn (accuracy <= 50m), giữ lại thay vì vứt bỏ thành null
  if (lastAccurateLocation) {
    return {
      location: lastAccurateLocation,
      error: null,
    };
  }
  if (lastLowAccuracy) {
    const maxAllowedAccuracy = getMaxGpsAccuracyMeters();
    return {
      location: lastLowAccuracy,
      error: `Tín hiệu GPS hiện chưa đủ chính xác (sai số khoảng ${Math.round(lastLowAccuracy.accuracy)} mét, yêu cầu không quá ${maxAllowedAccuracy} mét). Vui lòng di chuyển đến khu vực thông thoáng và thử lại.`,
    };
  }
  return { location: null, error: gpsErrorMessage(lastError) };
};
