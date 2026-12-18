// Tiện ích định vị hàng rào địa lý Geofence (Haversine GPS), kiểm tra dải mạng IP CIDR và ghép nối QR/sinh trắc học.

const net = require('net');
const User = require('../models/nguoiDung.model');
const systemConfigService = require('../services/heThong/cauHinhHeThong.service');

const {
  MAX_GPS_ACCURACY_METERS,
  DEFAULT_GEOFENCE_HARD_BLOCK_MULTIPLIER,
  getConfiguredGeofenceHardBlockMultiplier,
  getConfiguredMaxGpsAccuracyMeters,
  assertValidGpsCoordinates,
  assertReliableGpsAccuracy,
} = require('./chamCongDauVao.utils');

const {
  euclideanDistance,
  cosineSimilarity,
  FACE_MATCH_THRESHOLD,
  DUPLICATE_FACE_THRESHOLD,
  computeNormalizedCentroid,
  checkDuplicateFace,
  getCachedUsersWithFace,
  invalidateFaceCache,
  findBestFaceMatch,
} = require('./hoTroKhuonMat');

// Tọa độ GPS và bán kính khuôn viên mặc định từ biến môi trường (dùng dự phòng khi CSDL chưa nạp)
const CAMPUS_CONFIG = {
  name: process.env.CAMPUS_NAME || 'Khuôn viên Cơ sở chính - Trường Đại học',
  lat: Number(process.env.CAMPUS_LAT || '20.965483'),
  lng: Number(process.env.CAMPUS_LNG || '105.729905'),
  radiusMeters: Number(process.env.CAMPUS_RADIUS_METERS || '500'),
};

// Tính khoảng cách đường chim bay (mét) giữa 2 tọa độ GPS bằng công thức cầu Haversine
const calculateDistanceMeters = (lat1, lon1, lat2, lon2) => {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) {
    return Infinity;
  }
  // Bán kính trung bình Trái Đất tính theo mét (6.371 km)
  const R = 6371e3;
  const rad = Math.PI / 180;
  const phi1 = lat1 * rad;
  const phi2 = lat2 * rad;
  const deltaPhi = (lat2 - lat1) * rad;
  const deltaLambda = (lon2 - lon1) * rad;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

// Kiểm tra địa chỉ IP client có thuộc dải mạng nội bộ trường (CIDR Subnet) hay không
const verifyCampusNetwork = (ip, customSubnets = null) => {
  if (!ip) {
    return { isCampusIp: false, ip: null, reason: 'Không có thông tin địa chỉ IP.' };
  }

  const cleanIp = String(ip).replace(/^::ffff:/, '').trim();

  // Luôn chấp nhận địa chỉ loopback localhost phục vụ kiểm thử nội bộ
  if (['127.0.0.1', '::1', 'localhost'].includes(cleanIp)) {
    return { isCampusIp: true, ip: cleanIp, matchedSubnet: '127.0.0.1/32 (Localhost)' };
  }

  const defaultSubnets = [
    '10.0.0.0/8',
    '172.16.0.0/12',
    '192.168.0.0/16',
    '127.0.0.1/32',
  ];

  const configuredSubnets =
    customSubnets ||
    systemConfigService.getConfigSync('CAMPUS_IP_SUBNETS') ||
    (process.env.CAMPUS_IP_WHITELIST
      ? process.env.CAMPUS_IP_WHITELIST.split(',').map((s) => s.trim())
      : null) ||
    defaultSubnets;

  const subnetsList = Array.isArray(configuredSubnets) ? configuredSubnets : defaultSubnets;

  // Chuyển chuỗi IPv4 sang số nguyên không dấu 32-bit bằng phép dịch bit để so sánh mặt nạ mạng
  const ipToInt = (ipStr) => {
    return ipStr.split('.').reduce((acc, octet) => ((acc << 8) + parseInt(octet, 10)) >>> 0, 0);
  };

  // Kiểm tra IPv4 có nằm trong dải CIDR bằng phép toán bitwise AND với subnet mask
  const isIpInCidr = (testIp, cidr) => {
    if (!net.isIPv4(testIp)) {
      return testIp === cidr;
    }
    if (!cidr.includes('/')) {
      return testIp === cidr;
    }
    const [range, bits = '32'] = cidr.split('/');
    const prefixLen = parseInt(bits, 10);
    if (!net.isIPv4(range) || !Number.isInteger(prefixLen) || prefixLen < 0 || prefixLen > 32) {
      return false;
    }
    const mask = prefixLen === 0 ? 0 : ~(2 ** (32 - prefixLen) - 1);
    try {
      return (ipToInt(testIp) & mask) === (ipToInt(range) & mask);
    } catch {
      return false;
    }
  };

  for (const subnet of subnetsList) {
    if (isIpInCidr(cleanIp, subnet)) {
      return { isCampusIp: true, ip: cleanIp, matchedSubnet: subnet };
    }
  }

  return { isCampusIp: false, ip: cleanIp, reason: 'Địa chỉ IP ngoài dải mạng trường học.' };
};

// Đọc tọa độ GeoJSON ([kinh_do, vi_do]) và bán kính khuôn viên trường từ cache GEOFENCE_TRUONG
const resolveCachedCampus = () => {
  const geofenceTruong = systemConfigService.getConfigSync('GEOFENCE_TRUONG');
  if (
    geofenceTruong &&
    typeof geofenceTruong === 'object' &&
    Array.isArray(geofenceTruong.toa_do) &&
    geofenceTruong.toa_do.length >= 2 &&
    Number.isFinite(Number(geofenceTruong.toa_do[0])) &&
    Number.isFinite(Number(geofenceTruong.toa_do[1]))
  ) {
    return {
      name: geofenceTruong.ten_co_so || CAMPUS_CONFIG.name,
      lat: Number(geofenceTruong.toa_do[1]),
      lng: Number(geofenceTruong.toa_do[0]),
      radiusMeters: Number(geofenceTruong.ban_kinh_met) || CAMPUS_CONFIG.radiusMeters,
      isFallback: false,
    };
  }

  return { ...CAMPUS_CONFIG, isFallback: true };
};

// Kiểm định hàng rào địa lý Geofence kết hợp GPS và IP mạng trường theo mô hình 3 vùng (inside, warning, blocked)
const validateGeofence = (clientLocation, targetLocation = null, maxRadius = null, clientIp = null) => {
  const activeCampus = resolveCachedCampus();
  const hasClientCoordinates =
    clientLocation &&
    ((clientLocation.lat !== null && clientLocation.lat !== undefined) ||
      (clientLocation.lng !== null && clientLocation.lng !== undefined));
  if (hasClientCoordinates) {
    assertValidGpsCoordinates(clientLocation.lat, clientLocation.lng);
  }

  const cachedRadius = systemConfigService.getConfigSync('CAMPUS_GPS_RADIUS_METERS');
  // Cho phép mở rộng bán kính theo hệ số radiusMultiplier khi áp dụng ngoại lệ đặc thù
  const radiusMultiplier =
    maxRadius && typeof maxRadius === 'object' && Number.isFinite(Number(maxRadius.radiusMultiplier)) && Number(maxRadius.radiusMultiplier) > 0
      ? Number(maxRadius.radiusMultiplier)
      : 1;
  let resolvedRadius;
  if (maxRadius && typeof maxRadius === 'object' && Number.isFinite(Number(maxRadius.radiusMultiplier))) {
    const baseR = cachedRadius || activeCampus.radiusMeters;
    resolvedRadius = Math.round(Number(baseR) * radiusMultiplier);
  } else {
    resolvedRadius = maxRadius;
  }
  const allowedRadius = resolvedRadius || cachedRadius || activeCampus.radiusMeters;
  const effectiveRadius = allowedRadius;

  const campusTarget = {
    name: activeCampus.name,
    lat: activeCampus.lat,
    lng: activeCampus.lng,
  };

  const targets = (Array.isArray(targetLocation)
    ? targetLocation
    : targetLocation
      ? [targetLocation]
      : []
  ).filter((t) => t && t.lat !== undefined && t.lat !== null && t.lng !== undefined && t.lng !== null);

  // Áp dụng Strict Room Geofence: nếu lịch dạy gắn tọa độ phòng học cụ thể thì bắt buộc khớp đúng phòng đó
  const offCampusScheduleTargets = targets.filter((t) => {
    if (!t.isScheduleLocation) return false;
    const distFromCampus = calculateDistanceMeters(
      Number(t.lat),
      Number(t.lng),
      Number(activeCampus.lat),
      Number(activeCampus.lng)
    );
    return distFromCampus >= 0;
  });
  const enforceOffCampusSchedule = offCampusScheduleTargets.length > 0;
  const primaryFallbackTarget = enforceOffCampusSchedule ? offCampusScheduleTargets[0] : campusTarget;
  const primaryFallbackBaseRadius =
    enforceOffCampusSchedule && Number.isFinite(Number(primaryFallbackTarget?.radiusMeters)) && Number(primaryFallbackTarget?.radiusMeters) > 0
      ? Number(primaryFallbackTarget.radiusMeters)
      : allowedRadius;
  const primaryFallbackEffectiveRadius =
    enforceOffCampusSchedule && Number.isFinite(Number(primaryFallbackTarget?.radiusMeters)) && Number(primaryFallbackTarget?.radiusMeters) > 0
      ? Math.round(Number(primaryFallbackTarget.radiusMeters) * radiusMultiplier)
      : effectiveRadius;

  const netCheck = clientIp ? verifyCampusNetwork(clientIp) : null;

  if (!clientLocation || clientLocation.lat === undefined || clientLocation.lat === null ||
      clientLocation.lng === undefined || clientLocation.lng === null) {
    return {
      valid: false,
      isInside: false,
      distance: Infinity,
      distanceMeters: Infinity,
      allowedRadius: primaryFallbackBaseRadius,
      effectiveRadius: primaryFallbackEffectiveRadius,
      target: primaryFallbackTarget,
      closest: primaryFallbackTarget,
      isFraud: true,
      fraudReason: enforceOffCampusSchedule
        ? `Lịch giảng dạy tại ${primaryFallbackTarget?.name || 'phòng học phân công'} bắt buộc phải gửi tọa độ GPS hợp lệ tại đúng địa điểm dạy.`
        : 'Không thể xác định vị trí của bạn. Vui lòng bật GPS và cấp quyền truy cập vị trí để tiếp tục chấm công.',
      clientIp: netCheck?.ip || null,
      isCampusNetwork: Boolean(netCheck?.isCampusIp),
      isSuspicious: false,
      suspiciousReason: null,
      verificationMethod: 'OUTSIDE_BOTH',
      confidence: 'NONE',
    };
  }

  let isInside = false;
  let minDistance = Infinity;
  let closestTarget = primaryFallbackTarget;
  let closestAllowedRadius = primaryFallbackBaseRadius;
  let closestEffectiveRadius = primaryFallbackEffectiveRadius;

  if (!enforceOffCampusSchedule) {
    const campusDistance = calculateDistanceMeters(
      Number(clientLocation.lat),
      Number(clientLocation.lng),
      Number(activeCampus.lat),
      Number(activeCampus.lng)
    );
    minDistance = campusDistance;
    closestTarget = campusTarget;
    if (campusDistance <= effectiveRadius) {
      isInside = true;
    }
  }

  if (!isInside) {
    const candidateTargets = enforceOffCampusSchedule ? offCampusScheduleTargets : targets;
    for (const target of candidateTargets) {
      const lat = target?.lat;
      const lng = target?.lng;
      const distance = calculateDistanceMeters(
        Number(clientLocation.lat),
        Number(clientLocation.lng),
        Number(lat),
        Number(lng)
      );
      const hasCustomRadius = Number.isFinite(Number(target?.radiusMeters)) && Number(target?.radiusMeters) > 0;
      const targetAllowedRadius = hasCustomRadius ? Number(target.radiusMeters) : allowedRadius;
      const targetEffectiveRadius = hasCustomRadius
        ? Math.round(targetAllowedRadius * radiusMultiplier)
        : effectiveRadius;

      if (distance <= targetEffectiveRadius) {
        isInside = true;
        closestTarget = {
          name: target.name || activeCampus.name,
          lat: Number(lat),
          lng: Number(lng),
        };
        closestAllowedRadius = targetAllowedRadius;
        closestEffectiveRadius = targetEffectiveRadius;
        minDistance = distance;
        break;
      }

      if (distance < minDistance) {
        minDistance = distance;
        closestTarget = {
          name: target.name || activeCampus.name,
          lat: Number(lat),
          lng: Number(lng),
        };
        closestAllowedRadius = targetAllowedRadius;
        closestEffectiveRadius = targetEffectiveRadius;
      }
    }
  }

  const roundedDistance = Math.round(minDistance);
  const hardBlockMultiplier = getConfiguredGeofenceHardBlockMultiplier();
  const closestHardBlockRadius = Math.round(closestEffectiveRadius * hardBlockMultiplier);
  const targetDisplayName = closestTarget?.name || 'Khuôn viên trường';

  // Vùng 1 (inside): trong bán kính hợp lệ; nếu dùng IP ngoài mạng trường (4G/5G) chỉ gắn cảnh báo nhẹ isSuspicious
  if (isInside) {
    const isSuspicious = Boolean(netCheck && !netCheck.isCampusIp);
    return {
      valid: true,
      zone: 'inside',
      isInside: true,
      hardBlocked: false,
      distance: roundedDistance,
      distanceMeters: roundedDistance,
      allowedRadius: closestAllowedRadius,
      effectiveRadius: closestEffectiveRadius,
      hardBlockRadius: closestHardBlockRadius,
      hardBlockMultiplier,
      target: closestTarget,
      closest: closestTarget,
      isFraud: false,
      fraudReason: null,
      isSuspicious,
      suspiciousReason: isSuspicious
        ? 'Tọa độ GPS trong trường nhưng địa chỉ IP nằm ngoài mạng trường (4G/5G hoặc cảnh báo nghi vấn vị trí).'
        : null,
      clientIp: netCheck?.ip || null,
      isCampusNetwork: netCheck ? netCheck.isCampusIp : null,
      verificationMethod: netCheck?.isCampusIp ? 'GPS_AND_CAMPUS_IP' : 'GPS_ONLY',
      confidence: netCheck?.isCampusIp ? 'HIGH' : isSuspicious ? 'MEDIUM' : 'HIGH',
    };
  }

  // Vùng 2 (warning): ngoài bán kính chuẩn nhưng chưa vượt ngưỡng chặn cứng, cho ghi nhận kèm cờ gian lận chờ xác minh
  if (roundedDistance <= closestHardBlockRadius) {
    return {
      valid: true,
      zone: 'warning',
      isInside: false,
      hardBlocked: false,
      distance: roundedDistance,
      distanceMeters: roundedDistance,
      allowedRadius: closestAllowedRadius,
      effectiveRadius: closestEffectiveRadius,
      hardBlockRadius: closestHardBlockRadius,
      hardBlockMultiplier,
      target: closestTarget,
      closest: closestTarget,
      isFraud: true,
      fraudReason: `Vị trí chấm công (${roundedDistance}m) vượt bán kính cho phép (${closestAllowedRadius}m) của ${targetDisplayName} (ngưỡng cảnh báo tối đa ${closestHardBlockRadius}m). Bản ghi được gắn cờ nghi vấn gian lận, tạm chưa tính công và chờ Admin/TCCB xác minh.`,
      isSuspicious: true,
      suspiciousReason: `Quẹt ngoài bán kính cho phép (${roundedDistance}m > ${closestAllowedRadius}m, trong ngưỡng cảnh báo ${closestHardBlockRadius}m).`,
      clientIp: netCheck?.ip || null,
      isCampusNetwork: Boolean(netCheck?.isCampusIp),
      verificationMethod: netCheck?.isCampusIp ? 'CAMPUS_IP_OUTSIDE_GPS' : 'OUTSIDE_WARNING_ZONE',
      confidence: 'LOW',
    };
  }

  // Vùng 3 (blocked): khoảng cách vượt quá ngưỡng chặn cứng (hardBlockRadius), từ chối chấm công 403
  return {
    valid: false,
    zone: 'blocked',
    isInside: false,
    hardBlocked: true,
    distance: roundedDistance,
    distanceMeters: roundedDistance,
    allowedRadius: closestAllowedRadius,
    effectiveRadius: closestEffectiveRadius,
    hardBlockRadius: closestHardBlockRadius,
    hardBlockMultiplier,
    target: closestTarget,
    closest: closestTarget,
    isFraud: true,
    fraudReason: `Vị trí chấm công (${roundedDistance}m) vượt quá giới hạn tối đa cho phép (${closestHardBlockRadius}m — gấp ${hardBlockMultiplier} lần bán kính ${closestAllowedRadius}m của ${targetDisplayName}). Không thể chấm công.`,
    isSuspicious: true,
    suspiciousReason: `Quẹt vượt quá ngưỡng chặn cứng (${roundedDistance}m > ${closestHardBlockRadius}m).`,
    clientIp: netCheck?.ip || null,
    isCampusNetwork: Boolean(netCheck?.isCampusIp),
    verificationMethod: 'OUTSIDE_BOTH',
    confidence: 'NONE',
  };
};

// Trả về cấu hình tọa độ GPS khuôn viên trường và các ngưỡng kiểm tra hiện hành
const getCampusConfig = () => {
  const campus = resolveCachedCampus();
  return {
    ten_co_so: campus.name,
    vi_do: campus.lat,
    kinh_do: campus.lng,
    ban_kinh_met: campus.radiusMeters,
    he_so_chan_cung: getConfiguredGeofenceHardBlockMultiplier(),
    sai_so_gps_toi_da_met: getConfiguredMaxGpsAccuracyMeters(),
    la_du_phong: campus.isFallback,
  };
};

// Chuẩn hóa mã phòng học (bỏ dấu Unicode NFD và tiền tố Phòng/Giảng đường) để đối chiếu tọa độ GPS
const normalizeRoomCodeForGps = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/^(phong|p\.?|giang\s*duong|gd\.?)\s+/i, '')
    .replace(/[^a-z0-9]/g, '');

// Tổng hợp danh sách mục tiêu Geofence theo thứ tự ưu tiên: danh mục phòng học, tọa độ lịch dạy, rồi khoa/phòng ban
const resolveUserGeofenceTargets = async (nguoi_dung_id, lich_trinh_id = null) => {
  if (!nguoi_dung_id && !lich_trinh_id) return [];
  try {
    const { PhongBan, LichTrinh } = require('../models');
    const targets = [];

    if (lich_trinh_id) {
      const schedule = await LichTrinh.findByPk(String(lich_trinh_id), {
        attributes: ['id', 'phong_hoc', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      });

      const scheduleRoomKey = normalizeRoomCodeForGps(schedule?.phong_hoc);
      const roomConfigs = scheduleRoomKey ? systemConfigService.getConfigSync('DANH_SACH_PHONG_HOC') : null;
      const hasCanonicalRoom =
        Array.isArray(roomConfigs) &&
        roomConfigs.some(
          (room) =>
            room &&
            normalizeRoomCodeForGps(room.ma_phong) === scheduleRoomKey &&
            Array.isArray(room.toa_do) &&
            room.toa_do.length >= 2 &&
            Number.isFinite(Number(room.toa_do[0])) &&
            Number.isFinite(Number(room.toa_do[1]))
        );
      if (!hasCanonicalRoom && schedule && schedule.vi_do != null && schedule.kinh_do != null) {
        targets.push({
          name: schedule.phong_hoc ? `Phòng ${schedule.phong_hoc}` : 'Phòng học phân công',
          lat: Number(schedule.vi_do),
          lng: Number(schedule.kinh_do),
          radiusMeters: schedule.ban_kinh_met ? Number(schedule.ban_kinh_met) : null,
          isScheduleLocation: true,
        });
      }


      if (scheduleRoomKey) {

        if (Array.isArray(roomConfigs)) {
          for (const room of roomConfigs) {
            if (
              room &&
              normalizeRoomCodeForGps(room.ma_phong) === scheduleRoomKey &&
              Array.isArray(room.toa_do) &&
              room.toa_do.length >= 2 &&
              Number.isFinite(Number(room.toa_do[0])) &&
              Number.isFinite(Number(room.toa_do[1]))
            ) {
              targets.push({
                name: `Phòng/Cơ sở ${room.ma_phong}`,
                lat: Number(room.toa_do[1]),
                lng: Number(room.toa_do[0]),
                radiusMeters: Number(room.ban_kinh_met) > 0 ? Number(room.ban_kinh_met) : null,
                isScheduleLocation: true,
              });
            }
          }
        }
      }
    }

    if (!nguoi_dung_id) return targets;

    const user = await User.findByPk(String(nguoi_dung_id), {
      attributes: ['id', 'don_vi_chinh_id'],
      include: [
        {
          model: PhongBan,
          as: 'don_vi_chinh',
          attributes: ['id', 'ten_phong_ban', 'vi_do', 'kinh_do', 'ban_kinh_met', 'don_vi_cha_id'],
        },
      ],
    });
    const dept = user?.don_vi_chinh;
    if (!dept) return targets;

    if (dept.vi_do !== null && dept.vi_do !== undefined && dept.kinh_do !== null && dept.kinh_do !== undefined) {
      targets.push({
        name: dept.ten_phong_ban,
        lat: Number(dept.vi_do),
        lng: Number(dept.kinh_do),
        radiusMeters: dept.ban_kinh_met ? Number(dept.ban_kinh_met) : null,
      });
    } else if (dept.don_vi_cha_id) {
      const parentDept = await PhongBan.findByPk(dept.don_vi_cha_id, {
        attributes: ['id', 'ten_phong_ban', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      });
      if (parentDept && parentDept.vi_do != null && parentDept.kinh_do != null) {
        targets.push({
          name: parentDept.ten_phong_ban,
          lat: Number(parentDept.vi_do),
          lng: Number(parentDept.kinh_do),
          radiusMeters: parentDept.ban_kinh_met ? Number(parentDept.ban_kinh_met) : null,
        });
      }
    }
    return targets;
  } catch {
    return [];
  }
};

// Kiểm tra phạm vi vĩ độ/kinh độ/bán kính và cập nhật cấu hình khuôn viên trường trong bộ nhớ
const updateCampusConfig = (newConfig = {}) => {
  const updatedConfig = { ...CAMPUS_CONFIG };
  const validateNumber = (field, value, min, max) => {
    const number = Number(value);
    if (!Number.isFinite(number) || number < min || number > max) {
      const error = new Error(`Giá trị ${field} không hợp lệ.`);
      error.statusCode = 400;
      throw error;
    }
    return number;
  };

  const incomingName = newConfig.ten_co_so;
  const incomingLat = newConfig.vi_do;
  const incomingLng = newConfig.kinh_do;
  const incomingRadius = newConfig.ban_kinh_met;

  if (incomingName !== undefined) {
    const name = String(incomingName).trim();
    if (!name) {
      const error = new Error('Tên khuôn viên không được để trống.');
      error.statusCode = 400;
      throw error;
    }
    updatedConfig.name = name;
  }
  if (incomingLat !== undefined) {
    updatedConfig.lat = validateNumber('lat', incomingLat, -90, 90);
  }
  if (incomingLng !== undefined) {
    updatedConfig.lng = validateNumber('lng', incomingLng, -180, 180);
  }
  if (incomingRadius !== undefined) {
    const radius = validateNumber('radiusMeters', incomingRadius, 1, 100000);
    if (!Number.isInteger(radius)) {
      const error = new Error('Giá trị radiusMeters phải là số nguyên.');
      error.statusCode = 400;
      throw error;
    }
    updatedConfig.radiusMeters = radius;
  }

  Object.assign(CAMPUS_CONFIG, updatedConfig);
  return { ...CAMPUS_CONFIG };
};

const { createDynamicQRCode, verifyDynamicQRCode } = require('./hoTroMaQrChamCong');

// Tạo mã QR động chấm công ký HMAC-SHA256 kèm thông tin khuôn viên trường
const generateDynamicQRCode = (meta = {}) => createDynamicQRCode(meta, CAMPUS_CONFIG);

module.exports = {
  euclideanDistance,
  cosineSimilarity,
  FACE_MATCH_THRESHOLD,
  DUPLICATE_FACE_THRESHOLD,
  computeNormalizedCentroid,
  checkDuplicateFace,
  getCachedUsersWithFace,
  invalidateFaceCache,
  findBestFaceMatch,

  CAMPUS_CONFIG,
  MAX_GPS_ACCURACY_METERS,
  DEFAULT_GEOFENCE_HARD_BLOCK_MULTIPLIER,
  getConfiguredGeofenceHardBlockMultiplier,
  getConfiguredMaxGpsAccuracyMeters,
  assertReliableGpsAccuracy,
  calculateDistanceMeters,
  validateGeofence,
  verifyCampusNetwork,
  getCampusConfig,
  updateCampusConfig,
  resolveUserGeofenceTargets,

  generateDynamicQRCode,
  verifyDynamicQRCode,
};
