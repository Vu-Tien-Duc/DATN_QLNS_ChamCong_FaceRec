// Bộ đệm danh mục chuẩn hóa dùng chung (Redis + In-Memory fallback, chống stampede & race condition).
const { redisGetJson, redisSetJson, redisDel } = require('../config/redis');

const CATALOG_CACHE_KEYS = Object.freeze({
  SHIFTS_ALL: 'catalog:shifts:all',
  HOLIDAYS_ALL: 'catalog:holidays:all',
  DEPARTMENTS_TREE: 'catalog:departments:tree',
  DEPARTMENTS_FLAT: 'catalog:departments:flat',
  DEPARTMENTS_EDGES: 'catalog:departments:edges',
});

const catalogInFlight = new Map();
const catalogKeyVersions = new Map();

const getKeyVersion = (key) => catalogKeyVersions.get(key) || 0;

const bumpKeyVersion = (key) => {
  catalogKeyVersions.set(key, getKeyVersion(key) + 1);
};

// Đọc từ cache danh mục; nếu miss thì nạp 1 lần duy nhất (in-flight dedup) và lưu lại với TTL
const getOrSetCatalogCache = async (key, ttlSeconds, loaderFn, options = {}) => {
  const isCacheEnabled = Boolean(options.forceEnable) || process.env.NODE_ENV !== 'test';
  if (!isCacheEnabled) {
    return loaderFn();
  }

  const cached = await redisGetJson(key);
  if (cached !== null && cached !== undefined) {
    return cached;
  }

  const existingInFlight = catalogInFlight.get(key);
  if (existingInFlight) {
    return existingInFlight;
  }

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

// Xóa ngay một hoặc nhiều khóa cache danh mục khỏi Redis và bộ nhớ tạm
const invalidateCatalogKeys = async (...keys) => {
  const flatKeys = keys.flat().filter((k) => typeof k === 'string' && k.length > 0);
  if (!flatKeys.length) return;
  for (const key of flatKeys) {
    bumpKeyVersion(key);
  }
  await Promise.all(flatKeys.map((key) => redisDel(key)));
};

// Xóa cache danh mục phòng ban (tùy chọn giữ lại EDGES khi chỉ thay đổi số đếm nhân sự/môn học)
const invalidateDepartmentCatalogCache = async ({ includeEdges = true } = {}) => {
  const keys = [CATALOG_CACHE_KEYS.DEPARTMENTS_TREE, CATALOG_CACHE_KEYS.DEPARTMENTS_FLAT];
  if (includeEdges) {
    keys.push(CATALOG_CACHE_KEYS.DEPARTMENTS_EDGES);
  }
  await invalidateCatalogKeys(keys);
};

// Duyệt BFS trên RAM từ danh sách cạnh (id, don_vi_cha_id) để mở rộng toàn bộ đơn vị con cháu (chống vòng lặp)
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

// Lấy danh sách cạnh phòng ban từ cache và mở rộng cây đơn vị con cháu không cần query vòng lặp DB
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
