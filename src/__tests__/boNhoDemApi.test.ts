import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import {
  matchCatalogCachePrefix,
  clearFrontendApiCache,
  invalidateFrontendApiCacheByPrefixes,
  invalidateFrontendApiCacheByUrl,
  executeCachedCatalogGet,
} from '@/utils/boNhoDemApi';

const buildMockResponse = <T,>(data: T, status = 200): AxiosResponse<T> => ({
  data,
  status,
  statusText: 'OK',
  headers: {},
  config: {} as AxiosResponse['config'],
});

describe('Frontend Catalog API Cache (boNhoDemApi)', () => {
  beforeEach(() => {
    clearFrontendApiCache();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('chỉ cho phép cache 5 nhóm endpoint danh mục và bỏ qua các endpoint dynamic', () => {
    expect(matchCatalogCachePrefix('/phong-ban')).toBe('/phong-ban');
    expect(matchCatalogCachePrefix('/api/phong-ban/cay?active=true')).toBe('/phong-ban');
    expect(matchCatalogCachePrefix('/ca-lam-viec')).toBe('/ca-lam-viec');
    expect(matchCatalogCachePrefix('/ngay-nghi-le?nam=2026')).toBe('/ngay-nghi-le');
    expect(matchCatalogCachePrefix('/cham-cong/co-so')).toBe('/cham-cong/co-so');
    expect(matchCatalogCachePrefix('/mon-hoc/123')).toBe('/mon-hoc');

    // Các endpoint biến động tuyệt đối không cache
    expect(matchCatalogCachePrefix('/cham-cong/lich-su')).toBeNull();
    expect(matchCatalogCachePrefix('/phieu-luong')).toBeNull();
    expect(matchCatalogCachePrefix('/don-nghi-phep')).toBeNull();
    expect(matchCatalogCachePrefix('/nguoi-dung')).toBeNull();
  });

  it('trả về cache hit ở lần gọi sau và bỏ qua cache khi có X-Bypass-Cache hoặc responseType blob/arraybuffer', async () => {
    let calls = 0;
    const rawGet = vi.fn(async () => {
      calls += 1;
      return buildMockResponse({ items: [`shift-${calls}`] });
    });

    const first = await executeCachedCatalogGet(rawGet, '/ca-lam-viec');
    const second = await executeCachedCatalogGet(rawGet, '/ca-lam-viec');

    expect(calls).toBe(1);
    expect(first.data).toEqual({ items: ['shift-1'] });
    expect(second.data).toEqual({ items: ['shift-1'] });

    // Bypass qua header
    const bypassed = await executeCachedCatalogGet(rawGet, '/ca-lam-viec', {
      headers: { 'X-Bypass-Cache': 'true' },
    });
    expect(calls).toBe(2);
    expect(bypassed.data).toEqual({ items: ['shift-2'] });

    // Bypass qua responseType blob / arraybuffer
    await executeCachedCatalogGet(rawGet, '/ca-lam-viec', { responseType: 'blob' });
    await executeCachedCatalogGet(rawGet, '/ca-lam-viec', { responseType: 'arraybuffer' });
    expect(calls).toBe(4);
  });

  it('chuẩn hóa Cache Key (sort query params từ URL & config.params) và cô lập theo userScope', async () => {
    sessionStorage.setItem('user', JSON.stringify({ id: 'user-A' }));
    let calls = 0;
    const rawGet = vi.fn(async (_url: string, _config?: AxiosRequestConfig) => {
      calls += 1;
      return buildMockResponse({ callSeq: calls });
    });

    const res1 = await executeCachedCatalogGet(rawGet, '/phong-ban?b=2&a=1');
    const res2 = await executeCachedCatalogGet(rawGet, '/phong-ban', {
      params: { a: 1, b: 2 },
    });

    expect(calls).toBe(1);
    expect(res1.data).toEqual({ callSeq: 1 });
    expect(res2.data).toEqual({ callSeq: 1 });

    // Đổi tài khoản -> phải tạo cache key riêng biệt, không trả dữ liệu user-A
    sessionStorage.setItem('user', JSON.stringify({ id: 'user-B' }));
    const resUserB = await executeCachedCatalogGet(rawGet, '/phong-ban?a=1&b=2');
    expect(calls).toBe(2);
    expect(resUserB.data).toEqual({ callSeq: 2 });
  });

  it('chống mutation (trả về bản sao dữ liệu độc lập khi cache hit)', async () => {
    const rawGet = vi.fn(async () =>
      buildMockResponse({ departments: [{ id: 'd1', name: 'Khoa CNTT' }] })
    );

    const first = await executeCachedCatalogGet<{ departments: Array<{ id: string; name: string }> }>(
      rawGet,
      '/phong-ban'
    );
    first.data.departments[0].name = 'MUTATED_BY_COMPONENT';
    first.data.departments.push({ id: 'd2', name: 'FAKE' });

    const second = await executeCachedCatalogGet<{ departments: Array<{ id: string; name: string }> }>(
      rawGet,
      '/phong-ban'
    );
    expect(rawGet).toHaveBeenCalledTimes(1);
    expect(second.data.departments).toEqual([{ id: 'd1', name: 'Khoa CNTT' }]);
  });

  it('gộp 4 request song song (in-flight deduplication) và dọn sạch khi gặp lỗi mạng', async () => {
    let calls = 0;
    const slowGet = vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return buildMockResponse({ ok: true, seq: calls });
    });

    const results = await Promise.all([
      executeCachedCatalogGet(slowGet, '/ngay-nghi-le?nam=2026'),
      executeCachedCatalogGet(slowGet, '/ngay-nghi-le?nam=2026'),
      executeCachedCatalogGet(slowGet, '/ngay-nghi-le?nam=2026'),
      executeCachedCatalogGet(slowGet, '/ngay-nghi-le?nam=2026'),
    ]);

    expect(calls).toBe(1);
    results.forEach((r) => expect(r.data).toEqual({ ok: true, seq: 1 }));

    // Kiểm tra phục hồi sau lỗi (inFlightRequests phải được dọn trong finally)
    clearFrontendApiCache();
    let flakyCalls = 0;
    const flakyGet = vi.fn(async () => {
      flakyCalls += 1;
      if (flakyCalls === 1) {
        throw new Error('Network Error');
      }
      return buildMockResponse({ recovered: true });
    });

    await expect(executeCachedCatalogGet(flakyGet, '/mon-hoc')).rejects.toThrow('Network Error');
    const recovered = await executeCachedCatalogGet(flakyGet, '/mon-hoc');
    expect(flakyCalls).toBe(2);
    expect(recovered.data).toEqual({ recovered: true });
  });

  it('xóa cache liên đới theo RELATED_INVALIDATION_RULES mà không ảnh hưởng danh mục khác', async () => {
    let deptCalls = 0;
    let shiftCalls = 0;
    let subjectCalls = 0;

    const rawGet = vi.fn(async (url: string) => {
      if (url.startsWith('/phong-ban')) {
        deptCalls += 1;
        return buildMockResponse({ type: 'dept', v: deptCalls });
      }
      if (url.startsWith('/ca-lam-viec')) {
        shiftCalls += 1;
        return buildMockResponse({ type: 'shift', v: shiftCalls });
      }
      subjectCalls += 1;
      return buildMockResponse({ type: 'subject', v: subjectCalls });
    });

    await executeCachedCatalogGet(rawGet, '/phong-ban');
    await executeCachedCatalogGet(rawGet, '/ca-lam-viec');
    await executeCachedCatalogGet(rawGet, '/mon-hoc');

    // Mutation trên /nguoi-dung -> phải invalidate /phong-ban nhưng giữ nguyên /ca-lam-viec và /mon-hoc
    invalidateFrontendApiCacheByUrl('/nguoi-dung/user-123');

    const deptAfterUserMut = await executeCachedCatalogGet(rawGet, '/phong-ban');
    const shiftAfterUserMut = await executeCachedCatalogGet(rawGet, '/ca-lam-viec');
    const subjectAfterUserMut = await executeCachedCatalogGet(rawGet, '/mon-hoc');

    expect(deptAfterUserMut.data).toEqual({ type: 'dept', v: 2 });
    expect(shiftAfterUserMut.data).toEqual({ type: 'shift', v: 1 });
    expect(subjectAfterUserMut.data).toEqual({ type: 'subject', v: 1 });

    // Mutation trên /mon-hoc -> phải invalidate cả /mon-hoc lẫn /phong-ban
    invalidateFrontendApiCacheByUrl('/mon-hoc/mh-1');

    const deptAfterSubjMut = await executeCachedCatalogGet(rawGet, '/phong-ban');
    const subjectAfterSubjMut = await executeCachedCatalogGet(rawGet, '/mon-hoc');
    expect(deptAfterSubjMut.data).toEqual({ type: 'dept', v: 3 });
    expect(subjectAfterSubjMut.data).toEqual({ type: 'subject', v: 2 });

    // Kiểm tra invalidate trực tiếp theo prefix
    invalidateFrontendApiCacheByPrefixes(['/ca-lam-viec']);
    const shiftAfterDirectInv = await executeCachedCatalogGet(rawGet, '/ca-lam-viec');
    expect(shiftAfterDirectInv.data).toEqual({ type: 'shift', v: 2 });
  });

  it('chống race condition (cacheGeneration guard): không ghi dữ liệu cũ nếu invalidate xảy ra giữa lúc request đang bay', async () => {
    let calls = 0;
    let resolvePending!: () => void;

    const slowGet = vi.fn(
      () =>
        new Promise<AxiosResponse<{ version: string }>>((resolve) => {
          calls += 1;
          resolvePending = () => resolve(buildMockResponse({ version: 'stale-v1' }));
        })
    );

    const inFlightPromise = executeCachedCatalogGet(slowGet, '/phong-ban');
    await new Promise((r) => setTimeout(r, 5));

    // Giả lập mutation xảy ra khi GET vẫn chưa trả về
    invalidateFrontendApiCacheByUrl('/phong-ban/dept-1');
    resolvePending();

    const staleResult = await inFlightPromise;
    expect(staleResult.data).toEqual({ version: 'stale-v1' });

    // Lần gọi sau phải gọi lại mạng vì staleResult không được phép lưu vào cache
    const freshGet = vi.fn(async () => {
      calls += 1;
      return buildMockResponse({ version: 'fresh-v2' });
    });
    const freshResult = await executeCachedCatalogGet(freshGet, '/phong-ban');
    expect(calls).toBe(2);
    expect(freshResult.data).toEqual({ version: 'fresh-v2' });
  });
});
