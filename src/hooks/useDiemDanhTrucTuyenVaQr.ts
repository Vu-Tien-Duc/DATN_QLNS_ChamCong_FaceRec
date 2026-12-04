import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import confetti from 'canvas-confetti';
import { apiClient, extractArray } from '../services/ketNoiApi';
import { attendanceApi, AttendancePunchResult } from '../services/chamCong.api';
import { shiftApi, ShiftItem } from '../services/caLamViec.api';
import { scheduleApi } from '../services/lichTrinh.api';
import { useAuthStore } from '../stores/useXacThucStore';
import { audioFeedback } from '../utils/amThanh';
import { cameraManager } from '../utils/quanLyCamera';
import { getReliableAttendanceLocation } from '../utils/attendanceGps';
import type { AttendanceGpsResult } from '../utils/attendanceGps';

export interface CampusConfig {
  lat: number;
  lng: number;
  radiusMeters: number;
  name?: string;
  isFallback: boolean;
}

const MAX_DYNAMIC_QR_RETRIES = 3;

function calcHaversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

interface UseDiemDanhTrucTuyenVaQrParams {
  mode: 'online' | 'qr';
  actionType: 'check_in' | 'check_out';
  allowPersonalCheckIn: boolean;
  allowKioskQrDisplay: boolean;
  onSuccess: (result: AttendancePunchResult) => void;
}

export function useDiemDanhTrucTuyenVaQr({
  mode,
  actionType,
  allowPersonalCheckIn,
  allowKioskQrDisplay,
  onSuccess,
}: UseDiemDanhTrucTuyenVaQrParams) {
  const { user: authUser } = useAuthStore();

  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const [campus, setCampus] = useState<CampusConfig | null>(null);
  const [campusConfigError, setCampusConfigError] = useState<string>('');
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string>('');

  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [qrSubMode, setQrSubMode] = useState<'scan' | 'display'>(
    allowPersonalCheckIn ? 'scan' : allowKioskQrDisplay ? 'display' : 'scan'
  );

  useEffect(() => {
    if (!allowPersonalCheckIn && allowKioskQrDisplay && qrSubMode !== 'display') {
      setQrSubMode('display');
    } else if (allowPersonalCheckIn && !allowKioskQrDisplay && qrSubMode !== 'scan') {
      setQrSubMode('scan');
    } else if (!allowPersonalCheckIn && !allowKioskQrDisplay && qrSubMode !== 'scan') {
      setQrSubMode('scan');
    }
  }, [allowPersonalCheckIn, allowKioskQrDisplay, qrSubMode]);

  const [qrTokenInput, setQrTokenInput] = useState<string>('');
  const [isQrCamActive, setIsQrCamActive] = useState<boolean>(false);
  const [qrCamLoading, setQrCamLoading] = useState<boolean>(false);
  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const qrCameraRequestIdRef = useRef<number>(0);
  const qrCameraLoadingRef = useRef<boolean>(false);
  const qrScanLockRef = useRef<boolean>(false);
  const qrRefreshInFlightRef = useRef<boolean>(false);
  const qrRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qrAutoRetryAttemptsRef = useRef<number>(0);
  const qrDisplayActiveRef = useRef<boolean>(false);
  const qrExpiresAtRef = useRef<number | null>(null);

  const [dynamicQrData, setDynamicQrData] = useState<{
    qrToken: string;
    dataUrl: string;
    expiresIn: number;
    room: string;
  } | null>(null);
  const [qrCountdown, setQrCountdown] = useState<number>(0);
  const [loadingDynamicQr, setLoadingDynamicQr] = useState<boolean>(false);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [isKioskFullscreen, setIsKioskFullscreen] = useState<boolean>(false);
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    attendanceApi
      .getCampusConfig()
      .then((cfg) => {
        if (!active) return;
        if (!cfg) throw new Error('Máy chủ không trả về cấu hình cơ sở.');
        const lat = Number(cfg.lat ?? cfg.vi_do);
        const lng = Number(cfg.lng ?? cfg.kinh_do);
        const radiusMeters = Number(cfg.radiusMeters ?? cfg.ban_kinh_met);
        if (
          !Number.isFinite(lat) ||
          lat < -90 ||
          lat > 90 ||
          !Number.isFinite(lng) ||
          lng < -180 ||
          lng > 180 ||
          !Number.isFinite(radiusMeters) ||
          radiusMeters <= 0
        ) {
          throw new Error('Cấu hình tọa độ hoặc bán kính cơ sở không hợp lệ.');
        }
        setCampus({
          lat,
          lng,
          radiusMeters,
          name: cfg.ten_co_so || 'Cơ sở chấm công',
          isFallback: cfg.la_du_phong === true,
        });
        setCampusConfigError('');
      })
      .catch((err) => {
        if (!active) return;
        setCampus(null);
        setCampusConfigError(
          err?.response?.data?.message || err?.message || 'Không thể tải cấu hình cơ sở.'
        );
      });

    shiftApi
      .getShifts()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setShifts(list.filter((s) => s.kich_hoat !== false));
        }
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err?.response?.data?.message || 'Không thể tải danh sách ca làm việc.');
      });

    return () => {
      active = false;
    };
  }, []);

  const refreshLocation = useCallback(async (): Promise<AttendanceGpsResult> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const result = {
        location: null,
        error: 'Trình duyệt không hỗ trợ định vị GPS.',
      };
      setCoords(null);
      setGpsError(result.error);
      return result;
    }
    setGpsLoading(true);
    setGpsError('');
    try {
      const result = await getReliableAttendanceLocation();
      setCoords(result.location);
      setGpsError(result.error || '');
      return result;
    } finally {
      setGpsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshLocation();
  }, [refreshLocation]);

  const distanceMeters = coords && campus
    ? calcHaversineMeters(coords.lat, coords.lng, campus.lat, campus.lng)
    : null;
  const isInsideCampus =
    distanceMeters !== null && campus ? distanceMeters <= campus.radiusMeters : null;

  const stopQrCamera = useCallback(() => {
    qrCameraRequestIdRef.current += 1;
    qrCameraLoadingRef.current = false;
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraManager.unregisterStream(qrStreamRef.current);
      qrStreamRef.current = null;
    }
    if (qrVideoRef.current) {
      qrVideoRef.current.srcObject = null;
    }
    setIsQrCamActive(false);
    setQrCamLoading(false);
  }, []);

  const startQrCamera = useCallback(async () => {
    if (!allowPersonalCheckIn || mode !== 'qr' || qrSubMode !== 'scan') return;
    if (qrStreamRef.current || qrCameraLoadingRef.current) return;
    const requestId = ++qrCameraRequestIdRef.current;
    qrCameraLoadingRef.current = true;
    setQrCamLoading(true);
    let acquiredStream: MediaStream | null = null;
    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (requestId !== qrCameraRequestIdRef.current) {
        acquiredStream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraManager.registerStream(acquiredStream);
      qrStreamRef.current = acquiredStream;
      if (qrVideoRef.current) {
        qrVideoRef.current.srcObject = acquiredStream;
        await qrVideoRef.current.play();
      }
      if (requestId !== qrCameraRequestIdRef.current) return;
      setIsQrCamActive(true);
    } catch {
      if (acquiredStream) {
        acquiredStream.getTracks().forEach((track) => track.stop());
        cameraManager.unregisterStream(acquiredStream);
        if (qrStreamRef.current === acquiredStream) {
          qrStreamRef.current = null;
          if (qrVideoRef.current?.srcObject === acquiredStream) {
            qrVideoRef.current.srcObject = null;
          }
        }
      }
      if (requestId === qrCameraRequestIdRef.current) {
        toast.error('Không thể mở camera quét QR. Hãy kiểm tra quyền truy cập hoặc nhập mã thủ công.');
      }
    } finally {
      if (requestId === qrCameraRequestIdRef.current) {
        qrCameraLoadingRef.current = false;
        setQrCamLoading(false);
      }
    }
  }, [allowPersonalCheckIn, mode, qrSubMode]);

  useEffect(() => {
    if (mode !== 'qr' || qrSubMode !== 'scan') {
      stopQrCamera();
    }
    return () => {
      stopQrCamera();
    };
  }, [mode, qrSubMode, stopQrCamera]);

  const handleOnlineSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const { location: currentCoords } = await refreshLocation();
      const endpoint = actionType === 'check_out' ? '/cham-cong/tan-ca' : '/cham-cong/vao-ca';
      const payload: Record<string, any> = {
        phuong_thuc: 'gps_mobile',
        thiet_bi_id: 'WEB_ONLINE',
      };
      if (selectedShiftId) payload.ca_id = selectedShiftId;
      if (currentCoords) {
        payload.vi_do = currentCoords.lat;
        payload.kinh_do = currentCoords.lng;
        payload.toa_do = {
          vi_do: currentCoords.lat,
          kinh_do: currentCoords.lng,
          do_chinh_xac: currentCoords.accuracy,
        };
        payload.do_chinh_xac = currentCoords.accuracy;
      }

      const res = await apiClient.post<any>(endpoint, payload);
      const data = res.data?.data || res.data || {};
      const message =
        res.data?.message ||
        (actionType === 'check_out' ? 'Tan ca trực tuyến thành công!' : 'Vào ca trực tuyến thành công!');

      audioFeedback.playSuccessChime();
      confetti({ particleCount: 40, spread: 55, origin: { y: 0.7 } });
      toast.success(message);

      onSuccess({
        success: true,
        action: actionType,
        message,
        user: {
          id: authUser?.id || '',
          ho_ten: authUser?.ho_ten || 'Cán bộ',
          ma_can_bo: authUser?.ma_can_bo,
          anh_dai_dien: authUser?.anh_dai_dien,
        },
        record: data?.attendanceLog || data?.log || data,
      });
    } catch (err: any) {
      audioFeedback.playWarningBeep();
      const msg = err?.response?.data?.message || 'Điểm danh trực tuyến thất bại.';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitQrToken = useCallback(
    async (rawToken: string) => {
      if (!allowPersonalCheckIn || mode !== 'qr' || qrSubMode !== 'scan') {
        toast.error('Bạn không có quyền quét mã QR điểm danh.');
        return;
      }
      const token = rawToken.trim();
      if (!token) {
        toast.error('Vui lòng quét hoặc nhập mã QR hợp lệ.');
        return;
      }
      if (qrScanLockRef.current) return;
      qrScanLockRef.current = true;
      setIsSubmitting(true);
      try {
        const gpsResult = await refreshLocation();
        if (!gpsResult.location || gpsResult.error) {
          throw new Error(
            gpsResult.error || 'Không thể xác minh GPS. Hãy bật định vị và thử lại.'
          );
        }
        const currentCoords = gpsResult.location;
        const payload: any = {
          ma_qr: token,
          thiet_bi_id: 'WEB_QR_SCANNER',
        };
        if (currentCoords) {
          payload.toa_do = {
            vi_do: currentCoords.lat,
            kinh_do: currentCoords.lng,
            do_chinh_xac: currentCoords.accuracy,
          };
        }
        const res = await attendanceApi.scanQRCode(payload);
        const message = res?.message || 'Điểm danh bằng mã QR thành công!';

        audioFeedback.playSuccessChime();
        confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } });
        toast.success(message);
        setQrTokenInput('');

        onSuccess({
          success: true,
          action: res?.action || actionType,
          message,
          user: {
            id: authUser?.id || '',
            ho_ten: authUser?.ho_ten || 'Cán bộ',
            ma_can_bo: authUser?.ma_can_bo,
            anh_dai_dien: authUser?.anh_dai_dien,
          },
          record: res?.nhat_ky_cham_cong || res?.attendance || res?.log || res,
        });
      } catch (err: any) {
        audioFeedback.playWarningBeep();
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          'Mã QR không hợp lệ hoặc đã hết hạn (20s).';
        toast.error(msg);
      } finally {
        setIsSubmitting(false);
        setTimeout(() => {
          qrScanLockRef.current = false;
        }, 2500);
      }
    },
    [actionType, allowPersonalCheckIn, authUser, mode, onSuccess, qrSubMode, refreshLocation]
  );

  useEffect(() => {
    if (mode !== 'qr' || qrSubMode !== 'scan' || !isQrCamActive) return;

    const timer = setInterval(() => {
      if (qrScanLockRef.current || !qrVideoRef.current || !qrCanvasRef.current) return;
      const video = qrVideoRef.current;
      if (video.readyState !== 4 || !video.videoWidth) return;

      const canvas = qrCanvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });

      if (code?.data) {
        setQrTokenInput(code.data);
        submitQrToken(code.data);
      }
    }, 250);

    return () => clearInterval(timer);
  }, [mode, qrSubMode, isQrCamActive, submitQrToken]);

  useEffect(() => {
    if (!allowKioskQrDisplay) return;
    let active = true;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    scheduleApi
      .getTodaySchedules({ ngay: todayIso })
      .then((res) => {
        if (!active) return;
        const list = extractArray<any>(res?.data || []);
        const roomSet = new Set<string>();
        list.forEach((item: any) => {
          const r = String(item?.phong_hoc || '').trim();
          if (r && !/online|zoom|meet|teams/i.test(r)) {
            roomSet.add(r);
          }
        });
        setAvailableRooms(Array.from(roomSet).sort((a, b) => a.localeCompare(b, 'vi')));
      })
      .catch((err) => {
        if (!active) return;
        toast.error(
          err?.response?.data?.message || 'Không thể tải danh sách phòng học theo lịch hôm nay.'
        );
      });

    return () => {
      active = false;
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
    } catch (err: any) {
      if (!qrDisplayActiveRef.current) return;
      const errorMessage =
        err?.response?.data?.message || err?.message || 'Không thể sinh mã QR động.';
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
        toast.error(
          `${errorMessage} Đã hết số lần thử tự động; bấm “Tạo mã mới” để thử lại.`
        );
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
    const isDisplayMode =
      mode === 'qr' && qrSubMode === 'display' && allowKioskQrDisplay;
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
  }, [allowKioskQrDisplay, mode, qrSubMode]);

  useEffect(() => {
    if (mode === 'qr' && qrSubMode === 'display') {
      loadDynamicQr();
    }
  }, [mode, qrSubMode, loadDynamicQr]);

  useEffect(() => {
    if (mode !== 'qr' || qrSubMode !== 'display' || !dynamicQrData || loadingDynamicQr) return;
    const updateCountdown = () => {
      if (qrExpiresAtRef.current === null) {
        setQrCountdown(0);
        return;
      }
      setQrCountdown(Math.max(0, Math.ceil((qrExpiresAtRef.current - Date.now()) / 1000)));
    };
    const timer = setInterval(() => {
      updateCountdown();
    }, 1000);
    document.addEventListener('visibilitychange', updateCountdown);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateCountdown);
    };
  }, [mode, qrSubMode, dynamicQrData, loadingDynamicQr]);

  useEffect(() => {
    if (
      mode !== 'qr' ||
      qrSubMode !== 'display' ||
      !dynamicQrData ||
      qrCountdown > 0 ||
      loadingDynamicQr
    ) {
      return;
    }
    void loadDynamicQr();
  }, [mode, qrSubMode, dynamicQrData, qrCountdown, loadingDynamicQr, loadDynamicQr]);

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

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas không khả dụng');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code?.data) {
          setQrTokenInput(code.data);
          submitQrToken(code.data);
        } else {
          toast.error('Không tìm thấy mã QR hợp lệ trong ảnh đã chọn.');
        }
      } catch {
        toast.error('Không thể đọc ảnh mã QR.');
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      toast.error('Tệp ảnh không hợp lệ.');
    };
    img.src = objUrl;
  };

  return {
    authUser,
    now,
    campus,
    campusConfigError,
    coords,
    gpsLoading,
    gpsError,
    shifts,
    selectedShiftId,
    setSelectedShiftId,
    isSubmitting,
    qrSubMode,
    setQrSubMode,
    qrTokenInput,
    setQrTokenInput,
    isQrCamActive,
    qrCamLoading,
    qrVideoRef,
    qrCanvasRef,
    qrFileInputRef,
    dynamicQrData,
    qrCountdown,
    loadingDynamicQr,
    copiedToken,
    isKioskFullscreen,
    setIsKioskFullscreen,
    availableRooms,
    selectedRoom,
    setSelectedRoom,
    distanceMeters,
    isInsideCampus,
    refreshLocation,
    stopQrCamera,
    startQrCamera,
    handleOnlineSubmit,
    submitQrToken,
    loadDynamicQr,
    handleCopyToken,
    handleQrImageUpload,
  };
}
