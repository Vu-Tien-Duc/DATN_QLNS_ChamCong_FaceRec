// Bộ nhớ đệm Stale-While-Revalidate (SWR) nhẹ trên RAM cho dữ liệu các trang chính.
// Hiển thị ngay dữ liệu lần xem trước (<5ms) khi quay lại trang, đồng thời làm mới ngầm ở nền.

const DEFAULT_PAGE_CACHE_TTL_MS = 5 * 60_000; // 5 phút
const MAX_PAGE_CACHE_ENTRIES = 50;

interface PageCacheEntry<T = unknown> {
  data: T;
  updatedAt: number;
  baseKey: string;
}

const pageCacheStore = new Map<string, PageCacheEntry>();

const getCurrentUserScope = (): string => {
  if (typeof window === 'undefined') return 'anon';
  try {
    const rawUser = sessionStorage.getItem('user') || localStorage.getItem('user');
    if (!rawUser) return 'anon';
    const parsed = JSON.parse(rawUser) as { id?: string | number };
    return parsed?.id ? String(parsed.id) : 'anon';
  } catch {
    return 'anon';
  }
};

const toScopedKey = (key: string): string => `${getCurrentUserScope()}::${key}`;

export const getPageCache = <T>(key: string, maxAgeMs: number = DEFAULT_PAGE_CACHE_TTL_MS): T | null => {
  const scopedKey = toScopedKey(key);
  const entry = pageCacheStore.get(scopedKey);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > maxAgeMs) {
    pageCacheStore.delete(scopedKey);
    return null;
  }
  return entry.data as T;
};

export const setPageCache = <T>(key: string, data: T): void => {
  const scopedKey = toScopedKey(key);
  if (pageCacheStore.has(scopedKey)) {
    pageCacheStore.delete(scopedKey);
  } else if (pageCacheStore.size >= MAX_PAGE_CACHE_ENTRIES) {
    const oldestKey = pageCacheStore.keys().next().value;
    if (oldestKey !== undefined) {
      pageCacheStore.delete(oldestKey);
    }
  }
  pageCacheStore.set(scopedKey, {
    data,
    updatedAt: Date.now(),
    baseKey: key,
  });
};

export const invalidatePageCache = (keyPrefix?: string): void => {
  if (!keyPrefix) {
    pageCacheStore.clear();
    return;
  }
  for (const [scopedKey, entry] of pageCacheStore.entries()) {
    if (entry.baseKey === keyPrefix || entry.baseKey.startsWith(`${keyPrefix}:`)) {
      pageCacheStore.delete(scopedKey);
    }
  }
};

export const clearAllPageCaches = (): void => {
  pageCacheStore.clear();
};

const PAGE_CACHE_MUTATION_RULES: Array<{ apiPrefix: string; pagePrefixes: string[] }> = [
  { apiPrefix: '/nguoi-dung', pagePrefixes: ['nguoi-dung', 'tong-quan', 'lich-trinh'] },
  { apiPrefix: '/phong-ban', pagePrefixes: ['tong-quan', 'nguoi-dung', 'lich-trinh', 'bao-cao'] },
  { apiPrefix: '/lich-trinh', pagePrefixes: ['lich-trinh', 'tong-quan'] },
  { apiPrefix: '/cham-cong', pagePrefixes: ['quan-ly-cham-cong', 'cham-cong-ca-nhan', 'tong-quan', 'bao-cao'] },
  { apiPrefix: '/don-nghi-phep', pagePrefixes: ['don-nghi-phep', 'tong-quan', 'cham-cong-ca-nhan', 'bao-cao'] },
  { apiPrefix: '/phieu-luong', pagePrefixes: ['phieu-luong', 'tong-quan'] },
  { apiPrefix: '/ca-lam-viec', pagePrefixes: ['lich-trinh'] },
  { apiPrefix: '/ngay-nghi-le', pagePrefixes: ['lich-trinh'] },
  { apiPrefix: '/mon-hoc', pagePrefixes: ['lich-trinh'] },
];

export const invalidatePageCacheByApiUrl = (rawUrl?: string): void => {
  if (!rawUrl) return;
  let path = String(rawUrl).split('?')[0].replace(/^https?:\/\/[^/]+/i, '');
  if (path.startsWith('/api/')) path = path.slice(4);
  if (!path.startsWith('/')) path = `/${path}`;

  for (const rule of PAGE_CACHE_MUTATION_RULES) {
    if (path === rule.apiPrefix || path.startsWith(`${rule.apiPrefix}/`)) {
      rule.pagePrefixes.forEach((p) => invalidatePageCache(p));
    }
  }
};
