// Bộ nhớ đệm danh mục theo mô hình Cache-Aside (Redis + fallback RAM), chống Cache Stampede và Race Condition.
const { redisGetJson, redisSetJson, redisDel } = require('../config/redis');

const CATALOG_CACHE_KEYS = Object.freeze({
  SHIFTS_ALL: 'catalog:shifts:all',
  HOLIDAYS_ALL: 'catalog:holidays:all',
  DEPARTMENTS_TREE: 'catalog:departments:tree',
  DEPARTMENTS_FLAT: 'catalog:departments:flat',
  DEPARTMENTS_EDGES: 'catalog:departments:edges',
});

// Lưu Promise đang truy vấn để gom request trùng (In-Flight Dedup) và phiên bản key chống ghi đè dữ liệu cũ
const catalogInFlight = new Map();
const catalogKeyVersions = new Map();

const getKeyVersion = (key) => catalogKeyVersions.get(key) || 0;

const bumpKeyVersion = (key) => {
  catalogKeyVersions.set(key, getKeyVersion(key) + 1);
};

// Đọc cache theo mô hình Cache-Aside: nếu Cache Miss thì chỉ 1 truy vấn chạy (chống Cache Stampede) rồi lưu TTL
const getOrSetCatalogCache = async (key, ttlSeconds, loaderFn, options = {}) => {
  const isCacheEnabled = Boolean(options.forceEnable) || process.env.NODE_ENV !== 'test';
  if (!isCacheEnabled) {
    return loaderFn();
  }

  const cached = await redisGetJson(key);
  if (cached !== null && cached !== undefined) {
    return cached;
  }

  // Chống Cache Stampede (Thundering Herd): nếu đã có request khác đang nạp key này thì dùng chung Promise
  const existingInFlight = catalogInFlight.get(key);
  if (existingInFlight) {
    return existingInFlight;
  }

  // Ghi nhận phiên bản key trước khi truy vấn DB; chỉ ghi vào cache nếu chưa bị invalidate trong lúc đang nạp
  const startVersion = getKeyVersion(key);
  const loadPromise = (async () => {
    try {
      const freshData = await loaderFn();
      if (freshData !== undefined && getKeyVersion(key) === startVersion) {
        await redisSetJson(key, freshData, ttlSeconds);
      }
      return freshData;
    } finally {
      if (catalogInFlight.get(key) === loadPromise) {
        catalogInFlight.delete(key);
      }
    }
  })();

  catalogInFlight.set(key, loadPromise);
  return loadPromise;
};

// Hủy cache (Cache Invalidation): tăng phiên bản key chống ghi ngược dữ liệu cũ rồi xóa khóa trên Redis
const invalidateCatalogKeys = async (...keys) => {
  const flatKeys = keys.flat().filter((k) => typeof k === 'string' && k.length > 0);
  if (!flatKeys.length) return;
  for (const key of flatKeys) {
    bumpKeyVersion(key);
  }
  await Promise.all(flatKeys.map((key) => redisDel(key)));
};

// Xóa cache danh mục phòng ban (tùy chọn giữ lại EDGES khi cấu trúc cây cha-con không thay đổi)
const invalidateDepartmentCatalogCache = async ({ includeEdges = true } = {}) => {
  const keys = [CATALOG_CACHE_KEYS.DEPARTMENTS_TREE, CATALOG_CACHE_KEYS.DEPARTMENTS_FLAT];
  if (includeEdges) {
    keys.push(CATALOG_CACHE_KEYS.DEPARTMENTS_EDGES);
  }
  await invalidateCatalogKeys(keys);
};

// Duyệt cây đơn vị theo chiều rộng (BFS) trên RAM từ danh sách cạnh cha-con kèm tập visited chống vòng lặp
const expandDepartmentIdsFromEdges = (rootDeptIds, edges) => {
  const normalizedRoots = (Array.isArray(rootDeptIds) ? rootDeptIds : [rootDeptIds])
    .filter((id) => id !== null && id !== undefined && String(id).trim() !== '')
    .map((id) => String(id));

  if (!normalizedRoots.length) return [];

  const childrenByParent = new Map();
  for (const edge of Array.isArray(edges) ? edges : []) {
    if (!edge || !edge.don_vi_cha_id || !edge.id) continue;
    const parentId = String(edge.don_vi_cha_id);
    const childId = String(edge.id);
    let list = childrenByParent.get(parentId);
    if (!list) {
      list = [];
      childrenByParent.set(parentId, list);
    }
    list.push(childId);
  }

  const visited = new Set(normalizedRoots);
  const result = Array.from(visited);
  let frontier = Array.from(visited);

  while (frontier.length > 0) {
    const nextFrontier = [];
    for (const parentId of frontier) {
      const children = childrenByParent.get(parentId);
      if (!children) continue;
      for (const childId of children) {
        if (!visited.has(childId)) {
          visited.add(childId);
          result.push(childId);
          nextFrontier.push(childId);
        }
      }
    }
    frontier = nextFrontier;
  }

  return result;
};

// Nạp danh sách cạnh phòng ban từ cache (TTL 180 giây) rồi mở rộng toàn bộ đơn vị con cháu bằng BFS
const expandDepartmentIdsFromCache = async (rootDeptIds, options = {}) => {
  const normalizedRoots = (Array.isArray(rootDeptIds) ? rootDeptIds : [rootDeptIds])
    .filter((id) => id !== null && id !== undefined && String(id).trim() !== '')
    .map((id) => String(id));

  if (!normalizedRoots.length) return [];

  const loadEdges =
    typeof options.edgesLoader === 'function'
      ? options.edgesLoader
      : async () => {
          const { PhongBan } = require('../models');
          return PhongBan.findAll({
            attributes: ['id', 'don_vi_cha_id'],
            raw: true,
          });
        };

  const edges = await getOrSetCatalogCache(
    CATALOG_CACHE_KEYS.DEPARTMENTS_EDGES,
    180,
    loadEdges,
    options
  );
  return expandDepartmentIdsFromEdges(normalizedRoots, edges);
};

module.exports = {
  CATALOG_CACHE_KEYS,
  getOrSetCatalogCache,
  invalidateCatalogKeys,
  invalidateDepartmentCatalogCache,
  expandDepartmentIdsFromEdges,
  expandDepartmentIdsFromCache,
};
