import type { AxiosRequestConfig, AxiosResponse } from 'axios';

const FRONTEND_CATALOG_TTL_MS = 60_000;

const CACHEABLE_CATALOG_PREFIXES = [
  '/phong-ban',
  '/ca-lam-viec',
  '/ngay-nghi-le',
  '/cham-cong/co-so',
  '/cham-cong/cau-hinh-khuon-vien',
  '/mon-hoc',
] as const;

// Quy tắc xóa cache liên đới khi có mutation (POST/PUT/PATCH/DELETE) thành công
const RELATED_INVALIDATION_RULES: Array<{ matchPrefix: string; invalidatePrefixes: string[] }> = [
  { matchPrefix: '/phong-ban', invalidatePrefixes: ['/phong-ban'] },
  { matchPrefix: '/ca-lam-viec', invalidatePrefixes: ['/ca-lam-viec'] },
  { matchPrefix: '/ngay-nghi-le', invalidatePrefixes: ['/ngay-nghi-le'] },
  { matchPrefix: '/cham-cong/co-so', invalidatePrefixes: ['/cham-cong/co-so', '/cham-cong/cau-hinh-khuon-vien'] },
  { matchPrefix: '/cham-cong/cau-hinh-khuon-vien', invalidatePrefixes: ['/cham-cong/co-so', '/cham-cong/cau-hinh-khuon-vien'] },
  { matchPrefix: '/he-thong/cau-hinh', invalidatePrefixes: ['/cham-cong/co-so', '/cham-cong/cau-hinh-khuon-vien'] },
  { matchPrefix: '/mon-hoc', invalidatePrefixes: ['/mon-hoc', '/phong-ban'] },
  { matchPrefix: '/nguoi-dung', invalidatePrefixes: ['/phong-ban'] },
];

interface CacheEntry {
  prefix: string;
  expiresAt: number;
  response: AxiosResponse;
}

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<AxiosResponse>>();
let cacheGeneration = 0;

const safeClone = <T,>(value: T): T => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }
  } catch {
    // Fallback sang JSON clone nếu gặp object không hỗ trợ structuredClone
  }
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
};

const cloneAxiosResponse = (res: AxiosResponse): AxiosResponse => ({
  ...res,
  data: safeClone(res.data),
});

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

const normalizeApiPath = (rawUrl?: string): { path: string; searchParams: URLSearchParams } => {
  const input = String(rawUrl || '').trim();
  const [rawPath, rawQuery = ''] = input.split('?');
  let path = rawPath.replace(/^https?:\/\/[^/]+/i, '');
  if (path.startsWith('/api/')) {
    path = path.slice(4);
  }
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  return { path, searchParams: new URLSearchParams(rawQuery) };
};

export const matchCatalogCachePrefix = (rawUrl?: string): string | null => {
  const { path } = normalizeApiPath(rawUrl);
  for (const prefix of CACHEABLE_CATALOG_PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return prefix;
    }
  }
  return null;
};

const buildNormalizedCacheKey = (rawUrl: string, params?: Record<string, unknown>): string => {
  const { path, searchParams } = normalizeApiPath(rawUrl);
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) {
        v.forEach((item) => searchParams.append(k, String(item)));
      } else {
        searchParams.set(k, String(v));
      }
    }
  }
  const sortedEntries = Array.from(searchParams.entries()).sort(([aKey, aVal], [bKey, bVal]) => {
    if (aKey !== bKey) return aKey.localeCompare(bKey);
    return aVal.localeCompare(bVal);
  });
  const queryStr = sortedEntries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const scope = getCurrentUserScope();
  return `${scope}::${path}${queryStr ? `?${queryStr}` : ''}`;
};

export const clearFrontendApiCache = (): void => {
  cacheGeneration += 1;
  responseCache.clear();
  inFlightRequests.clear();
};

export const invalidateFrontendApiCacheByPrefixes = (prefixes: string[]): void => {
  if (!prefixes.length) return;
  cacheGeneration += 1;
  const prefixSet = new Set(prefixes);
  for (const [key, entry] of responseCache.entries()) {
    if (prefixSet.has(entry.prefix)) {
      responseCache.delete(key);
    }
  }
};

export const invalidateFrontendApiCacheByUrl = (rawUrl?: string): void => {
  if (!rawUrl) return;
  const { path } = normalizeApiPath(rawUrl);
  const matchedPrefixes = new Set<string>();
  for (const rule of RELATED_INVALIDATION_RULES) {
    if (path === rule.matchPrefix || path.startsWith(`${rule.matchPrefix}/`)) {
      rule.invalidatePrefixes.forEach((p) => matchedPrefixes.add(p));
    }
  }
  if (matchedPrefixes.size > 0) {
    invalidateFrontendApiCacheByPrefixes(Array.from(matchedPrefixes));
  }
};

// Wrapper sạch cho GET danh mục: tách biệt hoàn toàn với interceptor Refresh Token 401
export const executeCachedCatalogGet = async <T = any>(
  rawGet: (url: string, config?: AxiosRequestConfig) => Promise<AxiosResponse<T>>,
  url: string,
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> => {
  const prefix = matchCatalogCachePrefix(url);
  const bypassHeader =
    config?.headers &&
    typeof config.headers === 'object' &&
    String((config.headers as Record<string, unknown>)['X-Bypass-Cache'] || '') === 'true';

  if (!prefix || bypassHeader || config?.responseType === 'blob' || config?.responseType === 'arraybuffer') {
    return rawGet(url, config);
  }

  const cacheKey = buildNormalizedCacheKey(url, config?.params as Record<string, unknown> | undefined);
  const now = Date.now();
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cloneAxiosResponse(cached.response) as AxiosResponse<T>;
  }
  if (cached) {
    responseCache.delete(cacheKey);
  }

  const existingInFlight = inFlightRequests.get(cacheKey);
  if (existingInFlight) {
    const sharedResponse = await existingInFlight;
    return cloneAxiosResponse(sharedResponse) as AxiosResponse<T>;
  }

  const startGeneration = cacheGeneration;
  let requestPromise: Promise<AxiosResponse<T>> | null = null;
  requestPromise = (async () => {
    try {
      const response = await rawGet(url, config);
      if (response && response.status >= 200 && response.status < 300 && cacheGeneration === startGeneration) {
        if (responseCache.size > 100) {
          responseCache.clear();
        }
        responseCache.set(cacheKey, {
          prefix,
          expiresAt: Date.now() + FRONTEND_CATALOG_TTL_MS,
          response: cloneAxiosResponse(response),
        });
      }
      return response;
    } finally {
      if (inFlightRequests.get(cacheKey) === requestPromise) {
        inFlightRequests.delete(cacheKey);
      }
    }
  })();

  inFlightRequests.set(cacheKey, requestPromise);
  const result = await requestPromise;
  return cloneAxiosResponse(result) as AxiosResponse<T>;
};
