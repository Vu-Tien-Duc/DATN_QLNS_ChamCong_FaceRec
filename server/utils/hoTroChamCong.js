// Tiện ích sinh trắc học khuôn mặt, định vị GPS/IP nội bộ trường và mã QR động chấm công.

const net = require('net');
const User = require('../models/nguoiDung.model');
const systemConfigService = require('../services/heThong/cauHinhHeThong.service');
const ServiceError = require('./loiNghiepVu');

// Ngưỡng sai số GPS tối đa cho phép (500m để hỗ trợ định vị Wi-Fi trên laptop/web, vẫn chặn sai số IP đa km)
const MAX_GPS_ACCURACY_METERS = 500;

const assertReliableGpsAccuracy = (accuracy, { phase = 'check_in', maxAccuracyMeters = MAX_GPS_ACCURACY_METERS } = {}) => {
  if (accuracy === null || accuracy === undefined || !Number.isFinite(accuracy)) return;
  if (accuracy > maxAccuracyMeters) {
    const label = phase === 'check_out' ? ' khi check-out' : '';
    throw new ServiceError(
      `Độ chính xác GPS không đủ tin cậy${label} (sai số ${Math.round(accuracy)}m vượt ngưỡng cho phép <= ${maxAccuracyMeters}m). Vui lòng di chuyển ra nơi thoáng hoặc dùng điện thoại có GPS.`,
      400,
      'GPS_ACCURACY_UNRELIABLE',
      { accuracy }
    );
  }
};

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
// Hàng rào địa lý GPS và mạng nội bộ

// Cấu hình mặc định khuôn viên trường từ biến môi trường (fallback khi DB CauHinhHeThong chưa nạp)
const CAMPUS_CONFIG = {
  name: process.env.CAMPUS_NAME || 'Khuôn viên Cơ sở chính - Trường Đại học',
  lat: Number(process.env.CAMPUS_LAT || '20.965483'),
  lng: Number(process.env.CAMPUS_LNG || '105.729905'),
  radiusMeters: Number(process.env.CAMPUS_RADIUS_METERS || '500'),
};

// Tính khoảng cách theo mét giữa 2 tọa độ GPS (công thức Haversine)
const calculateDistanceMeters = (lat1, lon1, lat2, lon2) => {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) {
    return Infinity;
  }
  const R = 6371e3; // Bán kính Trái Đất (mét)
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

// Kiểm tra địa chỉ IP có thuộc dải mạng nội bộ trường hay không
const verifyCampusNetwork = (ip, customSubnets = null) => {
  if (!ip) {
    return { isCampusIp: false, ip: null, reason: 'Không có thông tin địa chỉ IP.' };
  }

  const cleanIp = String(ip).replace(/^::ffff:/, '').trim();

  // Cho phép localhost phục vụ kiểm thử nội bộ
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

  const ipToInt = (ipStr) => {
    return ipStr.split('.').reduce((acc, octet) => ((acc << 8) + parseInt(octet, 10)) >>> 0, 0);
  };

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
    };
  }

  return { ...CAMPUS_CONFIG };
};

// Kiểm tra vị trí GPS và IP có nằm trong phạm vi trường hoặc đơn vị hay không
const validateGeofence = (clientLocation, targetLocation = null, maxRadius = null, clientIp = null) => {
  const activeCampus = resolveCachedCampus();

  const cachedRadius = systemConfigService.getConfigSync('CAMPUS_GPS_RADIUS_METERS');
  // Hỗ trợ maxRadius là số hoặc object { radiusMultiplier }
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
  const accuracyTolerance = Math.min(Number(clientLocation?.accuracy) || 0, 100);
  const effectiveRadius = allowedRadius + accuracyTolerance;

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

  // Nếu lịch dạy có tọa độ/phòng riêng nằm ngoài khuôn viên chính (cơ sở phụ), bắt buộc khớp đúng cơ sở phụ đó
  const offCampusScheduleTargets = targets.filter((t) => {
    if (!t.isScheduleLocation) return false;
    const distFromCampus = calculateDistanceMeters(
      Number(t.lat),
      Number(t.lng),
      Number(activeCampus.lat),
      Number(activeCampus.lng)
    );
    return distFromCampus > activeCampus.radiusMeters;
  });
  const enforceOffCampusSchedule = offCampusScheduleTargets.length > 0;
  const primaryFallbackTarget = enforceOffCampusSchedule ? offCampusScheduleTargets[0] : campusTarget;
  const primaryFallbackBaseRadius =
    enforceOffCampusSchedule && Number.isFinite(Number(primaryFallbackTarget?.radiusMeters)) && Number(primaryFallbackTarget?.radiusMeters) > 0
      ? Number(primaryFallbackTarget.radiusMeters)
      : allowedRadius;
  const primaryFallbackEffectiveRadius =
    enforceOffCampusSchedule && Number.isFinite(Number(primaryFallbackTarget?.radiusMeters)) && Number(primaryFallbackTarget?.radiusMeters) > 0
      ? Math.round(Number(primaryFallbackTarget.radiusMeters) * radiusMultiplier) + accuracyTolerance
      : effectiveRadius;

  const netCheck = clientIp ? verifyCampusNetwork(clientIp) : null;

  if (!clientLocation || clientLocation.lat === undefined || clientLocation.lng === undefined) {
    // Trường hợp không có GPS nhưng đang quẹt từ máy tính/thiết bị nối mạng nội bộ trường (không áp dụng khi lịch ở cơ sở phụ)
    if (!enforceOffCampusSchedule && netCheck && netCheck.isCampusIp) {
      return {
        valid: true,
        isInside: true,
        distance: 0,
        distanceMeters: 0,
        allowedRadius,
        effectiveRadius,
        target: campusTarget,
        closest: campusTarget,
        isFraud: false,
        fraudReason: null,
        isSuspicious: false,
        suspiciousReason: null,
        clientIp: netCheck.ip,
        isCampusNetwork: true,
        verificationMethod: 'CAMPUS_IP_ONLY',
        confidence: 'HIGH',
      };
    }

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
        ? `Lịch giảng dạy tại ${primaryFallbackTarget?.name || 'cơ sở phụ'} bắt buộc phải gửi tọa độ GPS hợp lệ tại đúng địa điểm dạy.`
        : 'Không tìm thấy dữ liệu tọa độ GPS từ thiết bị và IP không thuộc mạng trường.',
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
        ? Math.round(targetAllowedRadius * radiusMultiplier) + accuracyTolerance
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

  // Kết hợp đối chiếu GPS và IP mạng trường
  if (isInside) {
    const isSuspicious = Boolean(netCheck && !netCheck.isCampusIp);
    return {
      valid: true,
      isInside: true,
      distance: roundedDistance,
      distanceMeters: roundedDistance,
      allowedRadius: closestAllowedRadius,
      effectiveRadius: closestEffectiveRadius,
      target: closestTarget,
      closest: closestTarget,
      isFraud: false,
      fraudReason: null,
      isSuspicious,
      suspiciousReason: isSuspicious
        ? 'Tọa độ GPS trong trường nhưng địa chỉ IP nằm ngoài mạng trường (Cảnh báo nghi vấn Fake GPS).'
        : null,
      clientIp: netCheck?.ip || null,
      isCampusNetwork: netCheck ? netCheck.isCampusIp : null,
      verificationMethod: netCheck?.isCampusIp ? 'GPS_AND_CAMPUS_IP' : 'GPS_ONLY',
      confidence: netCheck?.isCampusIp ? 'HIGH' : isSuspicious ? 'MEDIUM' : 'HIGH',
    };
  }

  // Chỉ cho phép Campus IP bù sai số GPS khi vị trí GPS ở vùng lân cận khuôn viên chính (không áp dụng khi lịch ở cơ sở phụ).
  // Nếu GPS báo cách quá xa (> max(effectiveRadius * 2, 500m)), vẫn coi là nghi vấn/không hợp lệ để chống VPN/Proxy giả mạo.
  const maxDriftAllowance = Math.max(closestEffectiveRadius * 2, 500);
  if (!enforceOffCampusSchedule && netCheck && netCheck.isCampusIp && roundedDistance <= maxDriftAllowance) {
    return {
      valid: true,
      isInside: true,
      distance: roundedDistance,
      distanceMeters: roundedDistance,
      allowedRadius: closestAllowedRadius,
      effectiveRadius: closestEffectiveRadius,
      target: closestTarget,
      closest: closestTarget,
      isFraud: false,
      fraudReason: null,
      isSuspicious: false,
      suspiciousReason: null,
      networkVerified: true,
      clientIp: netCheck.ip,
      isCampusNetwork: true,
      verificationMethod: 'CAMPUS_IP_OVERRIDE',
      confidence: 'HIGH',
    };
  }

  return {
    valid: false,
    isInside: false,
    distance: roundedDistance,
    distanceMeters: roundedDistance,
    allowedRadius: closestAllowedRadius,
    effectiveRadius: closestEffectiveRadius,
    target: closestTarget,
    closest: closestTarget,
    isFraud: true,
    fraudReason: `Vị trí quẹt thẻ (${roundedDistance}m) nằm ngoài bán kính cho phép (${closestAllowedRadius}m) của ${closestTarget?.name || 'Khuôn viên trường'} và không thuộc dải mạng trường học.`,
    isSuspicious: true,
    suspiciousReason: 'Quẹt ngoài bán kính và IP ngoài khuôn viên trường.',
    clientIp: netCheck?.ip || null,
    isCampusNetwork: false,
    verificationMethod: 'OUTSIDE_BOTH',
    confidence: 'NONE',
  };
};

// Lấy cấu hình tọa độ và bán kính khuôn viên trường hiện hành (chuẩn hóa tiếng Việt)
const getCampusConfig = () => {
  const campus = resolveCachedCampus();
  return {
    ten_co_so: campus.name,
    vi_do: campus.lat,
    kinh_do: campus.lng,
    ban_kinh_met: campus.radiusMeters,
  };
};

const normalizeRoomCodeForGps = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/^(phong|p\.?)\s+/i, '')
    .replace(/[^a-z0-9]/g, '');

// Lấy danh sách tọa độ geofence bổ sung theo lịch giảng dạy, danh mục phòng học (DANH_SACH_PHONG_HOC) và khoa/phòng ban
const resolveUserGeofenceTargets = async (nguoi_dung_id, lich_trinh_id = null) => {
  if (!nguoi_dung_id && !lich_trinh_id) return [];
  try {
    const { PhongBan, LichTrinh } = require('../models');
    const targets = [];

    if (lich_trinh_id) {
      const schedule = await LichTrinh.findByPk(String(lich_trinh_id), {
        attributes: ['id', 'phong_hoc', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      });
      if (schedule && schedule.vi_do != null && schedule.kinh_do != null) {
        targets.push({
          name: schedule.phong_hoc ? `Phòng ${schedule.phong_hoc}` : 'Phòng học phân công',
          lat: Number(schedule.vi_do),
          lng: Number(schedule.kinh_do),
          radiusMeters: schedule.ban_kinh_met ? Number(schedule.ban_kinh_met) : null,
          isScheduleLocation: true,
        });
      }

      const scheduleRoomKey = normalizeRoomCodeForGps(schedule?.phong_hoc);
      if (scheduleRoomKey) {
        const roomConfigs = systemConfigService.getConfigSync('DANH_SACH_PHONG_HOC');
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

// Cập nhật và lưu cấu hình tọa độ/bán kính khuôn viên trường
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

// Mã QR động chấm công

// Lấy khóa bí mật dùng để ký và xác minh mã QR động
const { createDynamicQRCode, verifyDynamicQRCode } = require('./hoTroMaQrChamCong');

// T?o m? QR ??ng k? HMAC c? th?i h?n 20 gi?y
const generateDynamicQRCode = (meta = {}) => createDynamicQRCode(meta, CAMPUS_CONFIG);

module.exports = {
  // Sinh trắc học khuôn mặt
  euclideanDistance,
  cosineSimilarity,
  FACE_MATCH_THRESHOLD,
  DUPLICATE_FACE_THRESHOLD,
  computeNormalizedCentroid,
  checkDuplicateFace,
  getCachedUsersWithFace,
  invalidateFaceCache,
  findBestFaceMatch,

  // Định vị GPS và mạng nội bộ trường
  CAMPUS_CONFIG,
  MAX_GPS_ACCURACY_METERS,
  assertReliableGpsAccuracy,
  calculateDistanceMeters,
  validateGeofence,
  verifyCampusNetwork,
  getCampusConfig,
  updateCampusConfig,
  resolveUserGeofenceTargets,

  // Mã QR động
  generateDynamicQRCode,
  verifyDynamicQRCode,
};
