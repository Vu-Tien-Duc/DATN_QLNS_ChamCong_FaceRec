const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_GPS_ACCURACY_METERS,
  assertReliableGpsAccuracy,
  assertValidGpsCoordinates,
  normalizeAttendanceAction,
} = require('../utils/chamCongDauVao.utils');
const { getCampusConfig, validateGeofence } = require('../utils/hoTroChamCong');

test('accepts geographic coordinate boundaries and rejects out-of-range values', () => {
  assert.deepEqual(assertValidGpsCoordinates(90, 180), { lat: 90, lng: 180 });
  assert.deepEqual(assertValidGpsCoordinates('-90', '-180'), { lat: -90, lng: -180 });

  for (const [lat, lng] of [[90.01, 0], [-90.01, 0], [0, 180.01], [0, -180.01], ['bad', 0], [0, null]]) {
    assert.throws(
      () => assertValidGpsCoordinates(lat, lng),
      (error) => error.errorCode === 'ATTENDANCE_COORDINATES_INVALID'
    );
  }
});

test('requires accurate GPS and enforces the 50 meter limit', () => {
  assert.equal(MAX_GPS_ACCURACY_METERS, 50);
  assert.doesNotThrow(() => assertReliableGpsAccuracy(50, { required: true }));
  assert.doesNotThrow(() => assertReliableGpsAccuracy(0, { required: true }));
  assert.throws(
    () => assertReliableGpsAccuracy(50.1, { required: true }),
    (error) => error.errorCode === 'GPS_ACCURACY_UNRELIABLE'
  );
  assert.throws(
    () => assertReliableGpsAccuracy(null, { required: true }),
    (error) => error.errorCode === 'ATTENDANCE_GPS_ACCURACY_REQUIRED'
  );
});

test('accepts only explicit check-in and check-out action values', () => {
  assert.equal(normalizeAttendanceAction(null), null);
  assert.equal(normalizeAttendanceAction(' check_in '), 'check_in');
  assert.equal(normalizeAttendanceAction('check_out'), 'check_out');
  assert.throws(
    () => normalizeAttendanceAction('checkin'),
    (error) => error.errorCode === 'ATTENDANCE_ACTION_INVALID'
  );
});

test('GPS accuracy does not expand the configured geofence radius', () => {
  const campus = getCampusConfig();
  const campusLocation = {
    lat: Number(campus.vi_do),
    lng: Number(campus.kinh_do),
    accuracy: MAX_GPS_ACCURACY_METERS,
  };
  const centerResult = validateGeofence(campusLocation);
  const outsideLatitude =
    campusLocation.lat + (centerResult.allowedRadius + 25) / 111320;
  const outsideResult = validateGeofence({
    ...campusLocation,
    lat: outsideLatitude,
  });

  assert.equal(centerResult.valid, true);
  assert.equal(outsideResult.valid, false);
  assert.ok(outsideResult.distance > outsideResult.allowedRadius);
});
