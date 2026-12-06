import { useState, useEffect, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { extractArray } from '../services/ketNoiApi';
import { attendanceApi } from '../services/chamCong.api';
import { scheduleApi } from '../services/lichTrinh.api';
import type { ScheduleItem } from '@/types/index';

export const MAX_DYNAMIC_QR_RETRIES = 3;

export interface DynamicQrState {
  qrToken: string;
  dataUrl: string;
  expiresIn: number;
  room: string;
}

interface UseKioskQrDongParams {
  active: boolean;
  allowKioskQrDisplay: boolean;
}

const getLocalIsoDate = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const readErrMsg = (err: unknown, fallback: string) => {
  const e = err as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || e?.message || fallback;
};

/**
 * Custom hook quản lý màn hình hiển thị mã QR động cho Kiosk:
 * nạp danh sách phòng học trong ngày, tự động sinh & đếm ngược 20s, retry backoff khi lỗi mạng.
 */
export function useKioskQrDong({ active, allowKioskQrDisplay }: UseKioskQrDongParams) {
  const qrRefreshInFlightRef = useRef<boolean>(false);
  const qrRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qrAutoRetryAttemptsRef = useRef<number>(0);
  const qrDisplayActiveRef = useRef<boolean>(false);
  const qrExpiresAtRef = useRef<number | null>(null);

  const [dynamicQrData, setDynamicQrData] = useState<DynamicQrState | null>(null);
  const [qrCountdown, setQrCountdown] = useState<number>(0);
  const [loadingDynamicQr, setLoadingDynamicQr] = useState<boolean>(false);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [isKioskFullscreen, setIsKioskFullscreen] = useState<boolean>(false);
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<string>('');

  useEffect(() => {
    if (!allowKioskQrDisplay) return;
    let isMounted = true;

    scheduleApi
      .getTodaySchedules({ ngay: getLocalIsoDate() })
      .then((res) => {
        if (!isMounted) return;
        const list = extractArray<ScheduleItem>(res?.data || []);
        const roomSet = new Set<string>();
        list.forEach((item) => {
          const r = String(item?.phong_hoc || '').trim();
          if (r && !/online|zoom|meet|teams/i.test(r)) {
            roomSet.add(r);
          }
        });
        setAvailableRooms(Array.from(roomSet).sort((a, b) => a.localeCompare(b, 'vi')));
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        toast.error(readErrMsg(err, 'Không thể tải danh sách phòng học theo lịch hôm nay.'));
      });

    return () => {
      isMounted = false;
    };
  }, [allowKioskQrDisplay]);

  const requestDynamicQr = useCallback(async () => {
    if (!qrDisplayActiveRef.current || qrRefreshInFlightRef.current) return;
    qrRefreshInFlightRef.current = true;
    const requestStartedAt = Date.now();
    setLoadingDynamicQr(true);
    setDynamicQrData(null);
    setQrCountdown(0);
    qrExpiresAtRef.current = null;
    try {
      const res = await attendanceApi.generateQRCode(
        selectedRoom ? { phong_hoc: selectedRoom } : undefined
      );
      const token = res?.qrToken || res?.ma_qr || '';
      if (!token) throw new Error('Không nhận được mã QR từ máy chủ.');
      const dataUrl = await QRCode.toDataURL(token, {
        width: 240,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      const expiresInValue = Number(res?.expiresIn);
      const expiresIn =
        Number.isFinite(expiresInValue) && expiresInValue > 0 ? expiresInValue : 20;
      const expiresAt = requestStartedAt + expiresIn * 1000;
      const remainingSeconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      if (remainingSeconds <= 0) {
        throw new Error('Mã QR đã hết hạn trước khi tải xong. Vui lòng tạo mã mới.');
      }
      if (!qrDisplayActiveRef.current) return;
      qrExpiresAtRef.current = expiresAt;
      setDynamicQrData({
        qrToken: token,
        dataUrl,
        expiresIn,
        room: res?.qrPayload?.room || selectedRoom || 'MAY_CHAM_CONG',
      });
      setQrCountdown(remainingSeconds);
      qrAutoRetryAttemptsRef.current = 0;
    } catch (err: unknown) {
      if (!qrDisplayActiveRef.current) return;
      const errorMessage = readErrMsg(err, 'Không thể sinh mã QR động.');
      const nextAttempt = qrAutoRetryAttemptsRef.current + 1;
      if (nextAttempt <= MAX_DYNAMIC_QR_RETRIES) {
        qrAutoRetryAttemptsRef.current = nextAttempt;
        const retryDelayMs = 1000 * 2 ** (nextAttempt - 1);
        toast.error(
          `${errorMessage} Tự động thử lại lần ${nextAttempt}/${MAX_DYNAMIC_QR_RETRIES} sau ${retryDelayMs / 1000} giây.`
        );
        qrRetryTimeoutRef.current = setTimeout(() => {
          qrRetryTimeoutRef.current = null;
          void requestDynamicQr();
        }, retryDelayMs);
      } else {
        toast.error(`${errorMessage} Đã hết số lần thử tự động; bấm “Tạo mã mới” để thử lại.`);
      }
    } finally {
      qrRefreshInFlightRef.current = false;
      if (qrDisplayActiveRef.current) setLoadingDynamicQr(false);
    }
  }, [selectedRoom]);

  const loadDynamicQr = useCallback(() => {
    if (qrRetryTimeoutRef.current) {
      clearTimeout(qrRetryTimeoutRef.current);
      qrRetryTimeoutRef.current = null;
    }
    qrAutoRetryAttemptsRef.current = 0;
    void requestDynamicQr();
  }, [requestDynamicQr]);

  useEffect(() => {
    const isDisplayMode = active && allowKioskQrDisplay;
    qrDisplayActiveRef.current = isDisplayMode;
    if (!isDisplayMode && qrRetryTimeoutRef.current) {
      clearTimeout(qrRetryTimeoutRef.current);
      qrRetryTimeoutRef.current = null;
    }
    return () => {
      qrDisplayActiveRef.current = false;
      if (qrRetryTimeoutRef.current) {
        clearTimeout(qrRetryTimeoutRef.current);
        qrRetryTimeoutRef.current = null;
      }
    };
  }, [active, allowKioskQrDisplay]);

  useEffect(() => {
    if (active) {
      loadDynamicQr();
    }
  }, [active, loadDynamicQr]);

  useEffect(() => {
    if (!active || !dynamicQrData || loadingDynamicQr) return;
    const updateCountdown = () => {
      if (qrExpiresAtRef.current === null) {
        setQrCountdown(0);
        return;
      }
      setQrCountdown(Math.max(0, Math.ceil((qrExpiresAtRef.current - Date.now()) / 1000)));
    };
    const timer = setInterval(updateCountdown, 1000);
    document.addEventListener('visibilitychange', updateCountdown);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateCountdown);
    };
  }, [active, dynamicQrData, loadingDynamicQr]);

  useEffect(() => {
    if (!active || !dynamicQrData || qrCountdown > 0 || loadingDynamicQr) return;
    void loadDynamicQr();
  }, [active, dynamicQrData, qrCountdown, loadingDynamicQr, loadDynamicQr]);

  const handleCopyToken = async () => {
    if (!dynamicQrData?.qrToken) return;
    try {
      await navigator.clipboard.writeText(dynamicQrData.qrToken);
      setCopiedToken(true);
      toast.success('Đã sao chép mã QR Token!');
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      toast.error('Không thể sao chép vào bộ nhớ tạm.');
    }
  };

  return {
    dynamicQrData,
    qrCountdown,
    loadingDynamicQr,
    copiedToken,
    isKioskFullscreen,
    setIsKioskFullscreen,
    availableRooms,
    selectedRoom,
    setSelectedRoom,
    loadDynamicQr,
    handleCopyToken,
  };
}
