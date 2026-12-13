// Bộ đệm ảnh bảo vệ (ObjectURL) chỉ lưu trên RAM trong phiên đăng nhập — tuân thủ NĐ 13/2023 (không lưu ảnh xuống đĩa cứng).
// Tự động gộp request trùng (in-flight dedup) và giải phóng ObjectURL (revokeObjectURL) theo LRU hoặc ngay khi đăng xuất.
const MAX_CACHED_IMAGES = 150;

const imageUrlCache = new Map<string, string>();
const inFlightImageLoads = new Map<string, Promise<string>>();
let imageCacheGeneration = 0;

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

const toScopedKey = (endpoint: string): string => `${getCurrentUserScope()}::${endpoint}`;

export const getCachedProtectedImageUrl = (endpoint: string): string | null => {
  const key = toScopedKey(endpoint);
  const existing = imageUrlCache.get(key);
  if (!existing) return null;
  // Cập nhật thứ tự LRU
  imageUrlCache.delete(key);
  imageUrlCache.set(key, existing);
  return existing;
};

export const loadProtectedImageUrl = async (
  endpoint: string,
  fetchBlob: (path: string) => Promise<Blob>
): Promise<string> => {
  const cached = getCachedProtectedImageUrl(endpoint);
  if (cached) return cached;

  const key = toScopedKey(endpoint);
  const existingInFlight = inFlightImageLoads.get(key);
  if (existingInFlight) {
    return existingInFlight;
  }

  const startGeneration = imageCacheGeneration;
  let loadPromise: Promise<string> | null = null;
  loadPromise = (async () => {
    try {
      const blob = await fetchBlob(endpoint);
      if (!blob || blob.size === 0) {
        throw new Error('Empty image blob');
      }

      const objectUrl = URL.createObjectURL(blob);
      if (imageCacheGeneration !== startGeneration) {
        // Phiên đăng nhập đã thay đổi/đăng xuất trong lúc ảnh đang tải -> giải phóng ngay
        URL.revokeObjectURL(objectUrl);
        throw new Error('Image cache invalidated during load');
      }

      if (imageUrlCache.size >= MAX_CACHED_IMAGES) {
        const oldestKey = imageUrlCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldestUrl = imageUrlCache.get(oldestKey);
          imageUrlCache.delete(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
        }
      }

      imageUrlCache.set(key, objectUrl);
      return objectUrl;
    } finally {
      if (inFlightImageLoads.get(key) === loadPromise) {
        inFlightImageLoads.delete(key);
      }
    }
  })();

  inFlightImageLoads.set(key, loadPromise);
  return loadPromise;
};

export const invalidateProtectedImageByEndpoint = (endpoint: string): void => {
  const key = toScopedKey(endpoint);
  const url = imageUrlCache.get(key);
  if (url) {
    imageUrlCache.delete(key);
    URL.revokeObjectURL(url);
  }
};

export const clearProtectedImageCache = (): void => {
  imageCacheGeneration += 1;
  for (const objectUrl of imageUrlCache.values()) {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Bỏ qua lỗi revoke nếu trình duyệt đã thu hồi
    }
  }
  imageUrlCache.clear();
  inFlightImageLoads.clear();
};
