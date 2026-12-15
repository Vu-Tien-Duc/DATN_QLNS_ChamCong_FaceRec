const ServiceError = require('./loiNghiepVu');

const MAX_GPS_ACCURACY_METERS = 250;
const DEFAULT_GEOFENCE_HARD_BLOCK_MULTIPLIER = 3;

const getConfiguredMaxGpsAccuracyMeters = () => {
  try {
    const systemConfigService = require('../services/heThong/cauHinhHeThong.service');
    const configured = Number(systemConfigService.getConfigSync('SAI_SO_GPS_TOI_DA_MET', MAX_GPS_ACCURACY_METERS));
    if (Number.isFinite(configured) && configured >= 10 && configured <= 1000) {
      return Math.round(configured);
    }
  } catch {
    // Fallback sang hằng mặc định trong môi trường unit test
  }
  return MAX_GPS_ACCURACY_METERS;
};

const getConfiguredGeofenceHardBlockMultiplier = () => {
  try {
    const systemConfigService = require('../services/heThong/cauHinhHeThong.service');
    const configured = Number(
      systemConfigService.getConfigSync('GEOFENCE_HE_SO_CHAN_CUNG', DEFAULT_GEOFENCE_HARD_BLOCK_MULTIPLIER)
    );
    if (Number.isFinite(configured) && configured >= 1 && configured <= 20) {
      return configured;
    }
  } catch {
    // Fallback sang hằng mặc định trong môi trường unit test
  }
  return DEFAULT_GEOFENCE_HARD_BLOCK_MULTIPLIER;
};

const assertValidGpsCoordinates = (latitude, longitude) => {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    (typeof latitude === 'string' && !latitude.trim()) ||
    (typeof longitude === 'string' && !longitude.trim()) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new ServiceError('Tọa độ GPS không hợp lệ. Vui lòng định vị lại.', 400, 'ATTENDANCE_COORDINATES_INVALID');
  }
  return { lat, lng };
};

const assertReliableGpsAccuracy = (
  accuracy,
  { phase = 'check_in', required = false, maxAccuracyMeters = getConfiguredMaxGpsAccuracyMeters() } = {}
) => {
  const label = phase === 'check_out' ? ' khi check-out' : '';
  if (accuracy === null || accuracy === undefined || (typeof accuracy === 'string' && !accuracy.trim())) {
    if (required) {
      throw new ServiceError(
        `Thiếu thông tin độ chính xác GPS${label}. Vui lòng định vị lại.`,
        400,
        'ATTENDANCE_GPS_ACCURACY_REQUIRED'
      );
    }
    return;
  }

  const numericAccuracy = Number(accuracy);
  if (!Number.isFinite(numericAccuracy) || numericAccuracy < 0) {
    throw new ServiceError(
      `Thông tin độ chính xác GPS${label} không hợp lệ. Vui lòng định vị lại.`,
      400,
      'ATTENDANCE_GPS_ACCURACY_INVALID'
    );
  }
  if (numericAccuracy > maxAccuracyMeters) {
    throw new ServiceError(
      `Tín hiệu GPS${label} hiện không đủ chính xác (sai số khoảng ${Math.round(numericAccuracy)} mét, yêu cầu không quá ${maxAccuracyMeters} mét). Vui lòng di chuyển đến khu vực thông thoáng và thử lại.`,
      400,
      'GPS_ACCURACY_UNRELIABLE',
      { accuracy: numericAccuracy, maxAccuracyMeters }
    );
  }
};

const normalizeAttendanceAction = (action) => {
  if (action === null || action === undefined) return null;
  if (typeof action !== 'string') {
    throw new ServiceError('Loại thao tác chấm công không hợp lệ.', 400, 'ATTENDANCE_ACTION_INVALID');
  }

  const normalized = action.trim();
  if (!normalized) return null;
  if (normalized === 'check_in' || normalized === 'check_out') return normalized;

  throw new ServiceError(
    'Loại thao tác chấm công không hợp lệ. Chỉ chấp nhận check_in hoặc check_out.',
    400,
    'ATTENDANCE_ACTION_INVALID'
  );
};

module.exports = {
  MAX_GPS_ACCURACY_METERS,
  DEFAULT_GEOFENCE_HARD_BLOCK_MULTIPLIER,
  getConfiguredMaxGpsAccuracyMeters,
  getConfiguredGeofenceHardBlockMultiplier,
  assertValidGpsCoordinates,
  assertReliableGpsAccuracy,
  normalizeAttendanceAction,
};
