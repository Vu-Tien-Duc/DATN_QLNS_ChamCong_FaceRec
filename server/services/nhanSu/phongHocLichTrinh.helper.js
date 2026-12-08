// Đồng bộ tọa độ GPS phòng học giữa Thời khóa biểu (LichTrinh) và Cài đặt hệ thống (DANH_SACH_PHONG_HOC)
const systemConfigService = require('../heThong/cauHinhHeThong.service');
const ServiceError = require('../../utils/loiNghiepVu');

const MIN_ROOM_RADIUS_METERS = 5;
const MAX_ROOM_RADIUS_METERS = 5000;

let hasSyncedLegacyScheduleRooms = false;

// Chuẩn hóa mã phòng để so khớp không phân biệt hoa/thường, dấu và tiền tố "Phòng / P. / Giảng đường"
const normalizeRoomCode = (val = '') =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/^(phong|p\.?|giang\s*duong|gd\.?)\s+/i, '')
    .replace(/[^a-z0-9]/g, '');

const clampRoomRadius = (rawRadius) => {
  const parsed = Math.round(Number(rawRadius));
  if (!Number.isFinite(parsed) || parsed <= 0) return 50;
  return Math.min(MAX_ROOM_RADIUS_METERS, Math.max(MIN_ROOM_RADIUS_METERS, parsed));
};

// Lấy danh sách phòng học chuẩn đã đăng ký GPS từ cấu hình hệ thống DANH_SACH_PHONG_HOC
const getRegisteredRooms = (systemConfigSvc = systemConfigService) => {
  const rawList = systemConfigSvc.getConfigSync('DANH_SACH_PHONG_HOC', []);
  if (!Array.isArray(rawList)) return [];

  return rawList
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        String(item.ma_phong || '').trim() &&
        Array.isArray(item.toa_do) &&
        item.toa_do.length >= 2 &&
        Number.isFinite(Number(item.toa_do[0])) &&
        Number.isFinite(Number(item.toa_do[1]))
    )
    .map((item) => ({
      ma_phong: String(item.ma_phong).trim(),
      toa_do: [Number(item.toa_do[0]), Number(item.toa_do[1])],
      ban_kinh_met: clampRoomRadius(item.ban_kinh_met),
    }));
};

// Tìm phòng học đã đăng ký trong DANH_SACH_PHONG_HOC theo mã chuẩn hóa
const findRegisteredRoom = (phongHoc, rooms = null, systemConfigSvc = systemConfigService) => {
  const key = normalizeRoomCode(phongHoc);
  if (!key) return null;
  const source = Array.isArray(rooms) ? rooms : getRegisteredRooms(systemConfigSvc);
  return source.find((room) => normalizeRoomCode(room.ma_phong) === key) || null;
};

/**
 * Đối chiếu và đồng bộ tọa độ GPS phòng học khi tạo/sửa lịch trình:
 * - Nếu phòng ĐÃ CÓ trong DANH_SACH_PHONG_HOC:
 *   + Luôn tự động dùng đúng tọa độ GPS & bán kính chuẩn của phòng đã đăng ký (đảm bảo mọi lịch cùng phòng chung 1 GPS duy nhất).
 * - Nếu phòng CHƯA CÓ trong DANH_SACH_PHONG_HOC và lịch có tọa độ hợp lệ:
 *   + Tự động thêm phòng mới vào DANH_SACH_PHONG_HOC (đồng bộ DB + cache + trang Cài đặt hệ thống).
 */
const resolveAndSyncRoomGps = async ({
  phong_hoc,
  la_truc_tuyen = false,
  vi_do,
  kinh_do,
  ban_kinh_met,
  currentUser = null,
  systemConfigSvc = systemConfigService,
}) => {
  const trimmedRoom = String(phong_hoc || '').trim();
  const hasValidLat =
    vi_do !== null && vi_do !== undefined && vi_do !== '' && Number.isFinite(Number(vi_do));
  const hasValidLng =
    kinh_do !== null && kinh_do !== undefined && kinh_do !== '' && Number.isFinite(Number(kinh_do));
  const hasCoords = hasValidLat && hasValidLng;

  if (Boolean(la_truc_tuyen) || !normalizeRoomCode(trimmedRoom)) {
    return {
      vi_do: hasCoords ? Number(vi_do) : null,
      kinh_do: hasCoords ? Number(kinh_do) : null,
      ban_kinh_met: ban_kinh_met ?? 100,
      matchedRoom: null,
      autoRegistered: false,
      reusedExistingGps: false,
    };
  }

  const rooms = getRegisteredRooms(systemConfigSvc);
  const existing = findRegisteredRoom(trimmedRoom, rooms, systemConfigSvc);

  if (existing) {
    const roomLng = Number(existing.toa_do[0]);
    const roomLat = Number(existing.toa_do[1]);
    const roomRadius = existing.ban_kinh_met;

    return {
      vi_do: roomLat,
      kinh_do: roomLng,
      ban_kinh_met: roomRadius,
      matchedRoom: existing,
      autoRegistered: false,
      reusedExistingGps: true,
    };
  }

  if (!hasCoords) {
    return {
      vi_do: null,
      kinh_do: null,
      ban_kinh_met: ban_kinh_met ?? 100,
      matchedRoom: null,
      autoRegistered: false,
      reusedExistingGps: false,
    };
  }

  const latNum = Number(vi_do);
  const lngNum = Number(kinh_do);
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
    throw new ServiceError('Tọa độ GPS phòng học không hợp lệ (vĩ độ [-90..90], kinh độ [-180..180]).', 400);
  }

  const clampedRadius = clampRoomRadius(ban_kinh_met);
  const newRoom = {
    ma_phong: trimmedRoom.slice(0, 80),
    toa_do: [lngNum, latNum],
    ban_kinh_met: clampedRadius,
  };

  if (typeof systemConfigSvc.updateConfig === 'function') {
    await systemConfigSvc.updateConfig('DANH_SACH_PHONG_HOC', [...rooms, newRoom], currentUser);
  }

  return {
    vi_do: latNum,
    kinh_do: lngNum,
    ban_kinh_met: clampedRadius,
    matchedRoom: newRoom,
    autoRegistered: true,
    reusedExistingGps: false,
  };
};

/**
 * Đồng bộ 1 lần các phòng học đã tồn tại trước đó trong bảng LichTrinh nhưng chưa có trong DANH_SACH_PHONG_HOC.
 * An toàn khi gọi lặp (dùng cờ hasSyncedLegacyScheduleRooms hoặc force = true khi test).
 */
const syncExistingScheduleRoomsToConfig = async ({
  LichTrinhModel = null,
  systemConfigSvc = systemConfigService,
  force = false,
} = {}) => {
  if (!force && hasSyncedLegacyScheduleRooms) {
    return { addedCount: 0, rooms: getRegisteredRooms(systemConfigSvc) };
  }

  try {
    const model = LichTrinhModel || require('../../models').LichTrinh;
    if (!model || typeof model.findAll !== 'function') {
      return { addedCount: 0, rooms: getRegisteredRooms(systemConfigSvc) };
    }

    const schedules = await model.findAll({
      where: { la_truc_tuyen: false },
      attributes: ['phong_hoc', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      order: [['tao_luc', 'ASC']],
      raw: true,
    });

    const existingRooms = getRegisteredRooms(systemConfigSvc);
    const seenKeys = new Set(existingRooms.map((r) => normalizeRoomCode(r.ma_phong)));
    const addedRooms = [];

    for (const row of schedules || []) {
      const roomName = String(row?.phong_hoc || '').trim();
      const key = normalizeRoomCode(roomName);
      if (!key || seenKeys.has(key)) continue;

      const lat = Number(row?.vi_do);
      const lng = Number(row?.kinh_do);
      if (
        row?.vi_do === null ||
        row?.vi_do === undefined ||
        row?.kinh_do === null ||
        row?.kinh_do === undefined ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        continue;
      }

      seenKeys.add(key);
      addedRooms.push({
        ma_phong: roomName.slice(0, 80),
        toa_do: [lng, lat],
        ban_kinh_met: clampRoomRadius(row?.ban_kinh_met),
      });
    }

    const nextRooms = addedRooms.length > 0 ? [...existingRooms, ...addedRooms] : existingRooms;
    if (addedRooms.length > 0 && typeof systemConfigSvc.updateConfig === 'function') {
      await systemConfigSvc.updateConfig('DANH_SACH_PHONG_HOC', nextRooms, null);
    }

    if (!force) {
      hasSyncedLegacyScheduleRooms = true;
    }

    return { addedCount: addedRooms.length, rooms: nextRooms };
  } catch {
    return { addedCount: 0, rooms: getRegisteredRooms(systemConfigSvc) };
  }
};

/**
 * Đồng bộ ngược: khi Admin cập nhật tọa độ/bán kính trong DANH_SACH_PHONG_HOC tại /cai-dat,
 * tự động cập nhật (vi_do, kinh_do, ban_kinh_met) cho mọi lịch trực tiếp (không online) cùng mã phòng.
 */
const propagateRoomGpsToSchedules = async (
  rooms = [],
  { LichTrinhModel = null, transaction = undefined } = {}
) => {
  if (!Array.isArray(rooms) || rooms.length === 0) return { updatedCount: 0 };

  const roomMap = new Map();
  for (const room of rooms) {
    const key = normalizeRoomCode(room?.ma_phong);
    if (
      !key ||
      !Array.isArray(room?.toa_do) ||
      room.toa_do.length < 2 ||
      !Number.isFinite(Number(room.toa_do[0])) ||
      !Number.isFinite(Number(room.toa_do[1]))
    ) {
      continue;
    }
    roomMap.set(key, {
      lng: Number(room.toa_do[0]),
      lat: Number(room.toa_do[1]),
      radius: clampRoomRadius(room.ban_kinh_met),
    });
  }
  if (roomMap.size === 0) return { updatedCount: 0 };

  try {
    const model = LichTrinhModel || require('../../models').LichTrinh;
    if (!model || typeof model.findAll !== 'function' || typeof model.update !== 'function') {
      return { updatedCount: 0 };
    }

    const schedules = await model.findAll({
      where: { la_truc_tuyen: false },
      attributes: ['id', 'phong_hoc', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      raw: true,
      ...(transaction ? { transaction } : {}),
    });

    const idsByRoomKey = new Map();
    for (const row of schedules || []) {
      const key = normalizeRoomCode(row?.phong_hoc);
      if (!key || !roomMap.has(key)) continue;
      const target = roomMap.get(key);
      const sameLat = row.vi_do !== null && row.vi_do !== undefined && Number(row.vi_do) === target.lat;
      const sameLng = row.kinh_do !== null && row.kinh_do !== undefined && Number(row.kinh_do) === target.lng;
      const sameRadius = Number(row.ban_kinh_met) === target.radius;
      if (sameLat && sameLng && sameRadius) continue;

      if (!idsByRoomKey.has(key)) idsByRoomKey.set(key, []);
      idsByRoomKey.get(key).push(row.id);
    }

    let updatedCount = 0;
    for (const [key, ids] of idsByRoomKey.entries()) {
      const target = roomMap.get(key);
      await model.update(
        {
          vi_do: target.lat,
          kinh_do: target.lng,
          ban_kinh_met: target.radius,
        },
        {
          where: { id: ids },
          ...(transaction ? { transaction } : {}),
        }
      );
      updatedCount += ids.length;
    }

    return { updatedCount };
  } catch {
    return { updatedCount: 0 };
  }
};

module.exports = {
  normalizeRoomCode,
  clampRoomRadius,
  getRegisteredRooms,
  findRegisteredRoom,
  resolveAndSyncRoomGps,
  syncExistingScheduleRoomsToConfig,
  propagateRoomGpsToSchedules,
};
