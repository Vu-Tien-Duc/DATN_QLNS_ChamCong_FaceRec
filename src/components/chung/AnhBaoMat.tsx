import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiClient } from '../../services/ketNoiApi';
import {
  getCachedProtectedImageUrl,
  invalidateProtectedImageByEndpoint,
  loadProtectedImageUrl,
} from '../../utils/boNhoDemAnh';

interface AnhBaoMatProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallback?: React.ReactNode;
}

/**
 * Hiển thị ảnh được bảo vệ bởi JWT (`/api/tai-tep/tep/...`) bằng cách tải qua `apiClient`
 * kết hợp cache RAM `ObjectURL` trong phiên đăng nhập (giữ nguyên `private, no-store` theo NĐ 13/2023).
 */
export const AnhBaoMat: React.FC<AnhBaoMatProps> = ({
  src,
  alt = '',
  fallback = null,
  className = '',
  onError,
  ...rest
}) => {
  const rawSrc = (src || '').trim();
  const protectedMatch = rawSrc.match(/\/api\/tai-tep\/tep\/[^?#]+(?:\?[^#]*)?/i);
  const isProtected = Boolean(protectedMatch);
  const endpoint = protectedMatch ? protectedMatch[0].replace(/^\/api/i, '') : '';
  const cachedImmediately = isProtected && endpoint ? getCachedProtectedImageUrl(endpoint) : null;

  const [blobUrl, setBlobUrl] = useState<string | null>(cachedImmediately);
  const [loading, setLoading] = useState<boolean>(Boolean(isProtected && endpoint && !cachedImmediately));
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    setFailed(false);
    if (!rawSrc || !isProtected || !endpoint) {
      setBlobUrl(null);
      setLoading(false);
      return;
    }

    const hit = getCachedProtectedImageUrl(endpoint);
    if (hit) {
      setBlobUrl(hit);
      setLoading(false);
      return;
    }

    let active = true;
    setBlobUrl(null);
    setLoading(true);

    loadProtectedImageUrl(endpoint, async (path) => {
      const res = await apiClient.get(path, { responseType: 'blob' });
      return res.data as Blob;
    })
      .then((url) => {
        if (!active) return;
        setBlobUrl(url);
      })
      .catch(() => {
        if (!active) return;
        invalidateProtectedImageByEndpoint(endpoint);
        setFailed(true);
        onError?.({} as React.SyntheticEvent<HTMLImageElement>);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [rawSrc, isProtected, endpoint]);

  if (!rawSrc || failed) {
    return <>{fallback}</>;
  }

  if (isProtected) {
    if (loading || !blobUrl) {
      return (
        <div className="w-full h-full flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
        </div>
      );
    }
    return <img src={blobUrl} alt={alt} className={className} onError={onError} {...rest} />;
  }

  return (
    <img
      src={rawSrc}
      alt={alt}
      className={className}
      onError={(e) => {
        setFailed(true);
        if (onError) onError(e);
      }}
      {...rest}
    />
  );
};
