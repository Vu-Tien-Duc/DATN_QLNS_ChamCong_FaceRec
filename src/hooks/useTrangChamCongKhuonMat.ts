import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import confetti from 'canvas-confetti';
import { attendanceApi, AttendancePunchResult, AttendanceHistoryItem } from '@/services/chamCong.api';
import { faceApi } from '@/services/khuonMat.api';
import { audioFeedback } from '@/utils/amThanh';
import { useAuthStore } from '@/stores/useXacThucStore';
import { canPersonalCheckIn, canOperateAttendanceKiosk } from '@/utils/phanQuyen';
import { cameraManager } from '@/utils/quanLyCamera';

export function useTrangChamCongKhuonMat() {
  const { user: authUser } = useAuthStore();

  const [isScannerModalOpen, setIsScannerModalOpen] = useState<boolean>(false);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef<boolean>(true);

  // States: Điều khiển Camera
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraLoading, setCameraLoading] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Phân quyền điểm danh rõ ràng theo vai trò (CSDL v2.5 RBAC)
  const allowPersonalCheckIn = canPersonalCheckIn(authUser);
  const allowKioskQrDisplay = canOperateAttendanceKiosk(authUser);

  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  // Chế độ & Tính năng tự động (Admin mặc định mở thẳng tab phát mã QR Kiosk)
  const [attendanceMethod, setAttendanceMethod] = useState<'face' | 'online' | 'qr'>(() => {
    if (initialTab === 'qr') return 'qr';
    if (initialTab === 'online' && allowPersonalCheckIn) return 'online';
    if (!allowPersonalCheckIn && allowKioskQrDisplay) return 'qr';
    return 'face';
  });
  const [actionType, setActionType] = useState<'check_in' | 'check_out'>('check_in');
  const [isAutoScan, setIsAutoScan] = useState<boolean>(true);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(audioFeedback.getIsMuted());

  // Kết quả & Lịch sử
  const [lastResult, setLastResult] = useState<AttendancePunchResult | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [recentPunches, setRecentPunches] = useState<AttendanceHistoryItem[]>([]);
  const [serviceHealth, setServiceHealth] = useState<{ status: string; ready?: boolean } | null>(null);
  // C1: Khối ca hôm nay
  const [khoiHomNay, setKhoiHomNay] = useState<{
    co_the_check_in: boolean; trang_thai: string; thong_bao?: string;
    khoi?: { ds_lich_trinh_id: string[]; gio_bat_dau: string; gio_ket_thuc: string; co_so?: string } | null;
    ca?: { ten_ca: string; gio_bat_dau: string; gio_ket_thuc: string } | null;
  } | null>(null);
  const [scanStatus, setScanStatus] = useState<{
    type: 'idle' | 'scanning' | 'success' | 'error';
    message: string;
    detail?: string;
  }>({
    type: 'idle',
    message: 'Hệ thống đã sẵn sàng',
    detail: 'Đang theo dõi khuôn mặt trước camera...',
  });

  // C1: Tải thông tin khối ca hôm nay
  const loadKhoiHomNay = async () => {
    try {
      const d = await attendanceApi.getKhoiHomNay();
      if (isMountedRef.current) setKhoiHomNay(d);
    } catch (_) {}
  };

  // Kiểm tra trạng thái kết nối dịch vụ Face AI
  const loadAiHealth = async () => {
    try {
      const h = await faceApi.getHealth();
      if (isMountedRef.current) setServiceHealth(h);
    } catch (_) {
      if (isMountedRef.current) setServiceHealth({ status: 'offline' });
    }
  };

  // Tải danh sách lượt quét hôm nay của chính tài khoản đang đăng nhập
  const loadRecentHistory = async () => {
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const res = await attendanceApi.getMyAttendanceHistory({
        tu_ngay: todayIso,
        den_ngay: todayIso,
        gioi_han: 8,
      });
      setRecentPunches(res.records || []);
    } catch (_) {}
  };

  // 2. Tắt Camera hoàn toàn (Dập tắt đèn webcam phần cứng ngay lập tức)
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.enabled = false;
          t.stop();
        } catch (_) {}
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
        if (videoRef.current.srcObject) {
          const s = videoRef.current.srcObject as MediaStream;
          if (s?.getTracks) {
            s.getTracks().forEach((t) => {
              try {
                t.enabled = false;
                t.stop();
              } catch (_) {}
            });
          }
          videoRef.current.srcObject = null;
        }
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      } catch (_) {}
    }

    cameraManager.stopAllStreams();
    setIsCameraActive(false);
    setIsProcessing(false);
  };

  // Khởi tạo camera khi vào trang và dập tắt hoàn toàn khi unmount
  useEffect(() => {
    isMountedRef.current = true;
    if (!allowPersonalCheckIn && allowKioskQrDisplay) {
      setAttendanceMethod('qr');
    }
    loadRecentHistory();
    loadAiHealth();
    loadKhoiHomNay();

    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, [allowPersonalCheckIn, allowKioskQrDisplay]);

  // 1. Khởi động Camera (Độ phân giải chuẩn 640x480 siêu mượt)
  const startCamera = async () => {
    setCameraLoading(true);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => {
          try {
            t.enabled = false;
            t.stop();
          } catch (_) {}
        });
        streamRef.current = null;
      }

      if (!isMountedRef.current || (typeof window !== 'undefined' && window.location.pathname !== '/diem-danh-khuon-mat')) {
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (!isMountedRef.current || (typeof window !== 'undefined' && window.location.pathname !== '/diem-danh-khuon-mat')) {
        stream.getTracks().forEach((t) => {
          try {
            t.enabled = false;
            t.stop();
          } catch (_) {}
        });
        cameraManager.stopAllStreams();
        return;
      }

      streamRef.current = stream;
      cameraManager.registerStream(stream);

      if (videoRef.current) {
        cameraManager.registerVideoElement(videoRef.current);
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setIsCameraActive(true);
    } catch (err: any) {
      if (isMountedRef.current) {
        toast.error('Không thể mở Camera: ' + (err.message || 'Vui lòng cho phép quyền webcam.'));
        setIsCameraActive(false);
      }
    } finally {
      if (isMountedRef.current) {
        setCameraLoading(false);
      }
    }
  };

  // 3. Chụp frame từ video stream
  const captureFrameBlob = (): Promise<{ blob: Blob; dataUrl: string } | null> => {
    return new Promise((resolve) => {
      if (!videoRef.current || videoRef.current.readyState < 2) {
        return resolve(null);
      }
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(null);

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

      canvas.toBlob(
        (blob) => {
          if (blob) resolve({ blob, dataUrl });
          else resolve(null);
        },
        'image/jpeg',
        0.88
      );
    });
  };

  // 4. Thực hiện Chấm công (Dùng chung cho cả Tự Động & Nút Bấm Thủ Công)
  const executePunch = useCallback(
    async (isAutoTrigger = false) => {
      if (!isCameraActive || isProcessing || cooldownRemaining > 0) return;

      setIsProcessing(true);
      setScanStatus({
        type: 'scanning',
        message: 'Đang nhận diện...',
        detail: 'Đang so khớp vector 512 chiều với hệ thống CSDL v2.5...',
      });

      try {
        const capture = await captureFrameBlob();
        if (!capture) {
          if (!isAutoTrigger) toast.error('Camera chưa sẵn sàng, vui lòng thử lại.');
          setScanStatus({
            type: 'error',
            message: 'Camera chưa sẵn sàng',
            detail: 'Không thể chụp ảnh từ webcam, vui lòng kiểm tra thiết bị.',
          });
          return;
        }

        setCapturedPreview(capture.dataUrl);

        let coords: { lat: number; lng: number } | null = null;
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          try {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                timeout: 2500,
                enableHighAccuracy: true,
                maximumAge: 60000,
              });
            });
            coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          } catch {
            // Fallback sang cấu hình khuôn viên từ Backend
          }
        }
        if (!coords) {
          try {
            const cfg = await attendanceApi.getCampusConfig();
            const cfgLat = cfg?.lat ?? cfg?.vi_do;
            const cfgLng = cfg?.lng ?? cfg?.kinh_do;
            if (typeof cfgLat === 'number' && typeof cfgLng === 'number') {
              coords = { lat: cfgLat, lng: cfgLng };
            }
          } catch {
            coords = { lat: 20.9752, lng: 105.7628 };
          }
        }

        const LIVENESS_LABELS: Record<string, string> = {
          LOOK_UP: 'ngẩng mặt lên',
          LOOK_DOWN: 'cúi mặt xuống',
          TURN_LEFT: 'quay mặt sang trái',
          TURN_RIGHT: 'quay mặt sang phải',
        };
        const { challenge, challengeToken } = await attendanceApi.getLivenessChallenge();
        const instruction = `Vui lòng ${LIVENESS_LABELS[challenge] || 'thực hiện tư thế yêu cầu'}`;
        setScanStatus({
          type: 'scanning',
          message: 'Xác thực người thật (Liveness)...',
          detail: instruction,
        });
        toast(instruction, { id: 'face-liveness-toast', icon: '🧑‍💻', duration: 3000 });
        await new Promise((resolve) => setTimeout(resolve, 2200));
        const livenessCapture = await captureFrameBlob();
        if (!livenessCapture) {
          throw new Error('Không thể chụp khung hình xác thực Liveness.');
        }
        const livenessRes = await attendanceApi.verifyLivenessChallenge(livenessCapture.blob, challengeToken);
        if (!livenessRes?.passed || !livenessRes?.livenessTicket) {
          throw new Error(`Chưa thực hiện đúng thử thách: ${instruction.toLowerCase()}. Vui lòng thử lại.`);
        }

        let res: AttendancePunchResult;
        if (actionType === 'check_out') {
          res = await attendanceApi.checkOutWithFace(capture.blob, {
            actionType: 'check_out',
            location: coords,
            deviceId: 'STATION_CAMERA_01',
            livenessTicket: livenessRes.livenessTicket,
          });
        } else {
          res = await attendanceApi.checkInWithFace(capture.blob, {
            actionType: 'check_in',
            location: coords,
            deviceId: 'STATION_CAMERA_01',
            livenessTicket: livenessRes.livenessTicket,
          });
        }

        if (res && res.success) {
          audioFeedback.playSuccessChime();
          confetti({
            particleCount: 40,
            spread: 55,
            origin: { y: 0.7 },
          });

          setLastResult(res);
          toast.success(res.message, { id: 'face-attendance-toast' });
          loadRecentHistory();
          loadKhoiHomNay();

          setScanStatus({
            type: 'success',
            message: `Điểm danh thành công: ${res.user?.ho_ten || 'Cán bộ'}`,
            detail: `${
              res.diem_tin_cay !== undefined && res.diem_tin_cay !== null
                ? `Độ tin cậy: ${(res.diem_tin_cay * 100).toFixed(1)}% • `
                : ''
            }${
              res.record?.trang_thai === 'on_time' ? 'Đúng giờ' : 'Ghi nhận'
            }`,
          });

          setCooldownRemaining(4);
        } else {
          const failMsg = res?.message || 'Khuôn mặt chưa khớp với nhân sự nào trong hệ thống.';
          audioFeedback.playWarningBeep();
          toast.error(failMsg, { id: 'face-attendance-toast', duration: 2500 });

          setScanStatus({
            type: 'error',
            message: 'Không nhận diện được',
            detail: failMsg,
          });

          setCooldownRemaining(3);
        }
      } catch (err: any) {
        audioFeedback.playWarningBeep();
        const msg = err.response?.data?.message || err.message || 'Không nhận diện được khuôn mặt.';
        toast.error(msg, { id: 'face-attendance-toast', duration: 2500 });

        const isScheduleIssue = msg.toLowerCase().includes('lịch') || msg.toLowerCase().includes('ca');
        setScanStatus({
          type: 'error',
          message: isScheduleIssue ? 'Thông báo ca làm việc / lịch dạy' : 'Lỗi nhận diện',
          detail: msg,
        });
        setCooldownRemaining(3);
      } finally {
        setIsProcessing(false);
      }
    },
    [actionType, cooldownRemaining, isCameraActive, isProcessing]
  );

  // 5. Đếm ngược Cooldown
  useEffect(() => {
    if (cooldownRemaining <= 0) {
      if (scanStatus.type !== 'idle' && !isProcessing) {
        setScanStatus({
          type: 'idle',
          message: 'Hệ thống đã sẵn sàng',
          detail: isAutoScan ? 'Nhìn thẳng vào khung hình để hệ thống tự động điểm danh' : 'Nhấn nút Điểm Danh Ngay hoặc phím Space',
        });
      }
      return;
    }
    const interval = setInterval(() => {
      setCooldownRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownRemaining, isAutoScan, isProcessing, scanStatus.type]);

  // 6. Vòng lặp TỰ ĐỘNG QUÉT (Mỗi 2 giây thử quét 1 lần)
  useEffect(() => {
    if (!isAutoScan || !isCameraActive) return;

    const autoScanTimer = setInterval(() => {
      if (isCameraActive && !isProcessing && cooldownRemaining === 0) {
        executePunch(true);
      }
    }, 2000);

    return () => clearInterval(autoScanTimer);
  }, [cooldownRemaining, executePunch, isAutoScan, isCameraActive, isProcessing]);

  // 7. Phím tắt Space để chụp thủ công
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && isCameraActive && !isProcessing) {
        e.preventDefault();
        executePunch(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [executePunch, isCameraActive, isProcessing]);

  return {
    authUser,
    isScannerModalOpen,
    setIsScannerModalOpen,
    isEnrollModalOpen,
    setIsEnrollModalOpen,
    videoRef,
    isCameraActive,
    cameraLoading,
    isProcessing,
    allowPersonalCheckIn,
    allowKioskQrDisplay,
    attendanceMethod,
    setAttendanceMethod,
    actionType,
    setActionType,
    isAutoScan,
    setIsAutoScan,
    cooldownRemaining,
    isMuted,
    setIsMuted,
    lastResult,
    setLastResult,
    capturedPreview,
    setCapturedPreview,
    recentPunches,
    serviceHealth,
    khoiHomNay,
    scanStatus,
    loadKhoiHomNay,
    loadAiHealth,
    loadRecentHistory,
    startCamera,
    stopCamera,
    executePunch,
  };
}
