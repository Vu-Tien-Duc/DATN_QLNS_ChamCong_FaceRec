export interface AttendanceGpsLocation {
  lat: number;
  lng: number;
  accuracy: number;
}

export interface AttendanceGpsResult {
  location: AttendanceGpsLocation | null;
  error: string | null;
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

const gpsErrorMessage = (error: unknown) => {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 1) {
    return 'Bạn chưa cấp quyền truy cập vị trí. Hãy bật GPS và cấp quyền cho trình duyệt.';
  }
  return 'Không thể xác định vị trí của bạn. Vui lòng bật GPS và cấp quyền truy cập vị trí để tiếp tục chấm công.';
};

export const getReliableAttendanceLocation = async (): Promise<AttendanceGpsResult> => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      location: null,
      error: 'Trình duyệt không hỗ trợ định vị GPS. Vui lòng dùng thiết bị có hỗ trợ vị trí.',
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
            return { location, error: null };
          }
          previousAccurateLocation = location;
        }
      }
    } catch (error) {
      lastError = error;
      previousAccurateLocation = null;
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 1) {
        return { location: null, error: gpsErrorMessage(error) };
      }
    }

    if (attempt < MAX_GPS_RETRIES) {
      await delay(RETRY_DELAY_MS);
    }
  }

  if (lastAccurateLocation) {
    return {
      location: null,
      error: 'Vị trí GPS chưa ổn định. Vui lòng giữ thiết bị cố định và thử định vị lại.',
    };
  }
  if (lastLowAccuracy) {
    return {
      location: lastLowAccuracy,
      error: `Tín hiệu GPS hiện chưa đủ chính xác (sai số khoảng ${Math.round(lastLowAccuracy.accuracy)} mét, yêu cầu không quá ${MAX_GPS_ACCURACY_METERS} mét). Vui lòng di chuyển đến khu vực thông thoáng và thử lại.`,
    };
  }
  return { location: null, error: gpsErrorMessage(lastError) };
};
