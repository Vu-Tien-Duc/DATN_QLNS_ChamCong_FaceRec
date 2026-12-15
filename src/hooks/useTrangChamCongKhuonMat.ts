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
import { getReliableAttendanceLocation } from '@/utils/attendanceGps';
import { performLivenessChallengeWithPolling } from '@/utils/thachThucLiveness.utils';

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

  // Phân quyền điểm danh rõ ràng theo vai trò (RBAC)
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
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);

  // Kết quả & Lịch sử
  const [lastResult, setLastResult] = useState<AttendancePunchResult | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [recentPunches, setRecentPunches] = useState<AttendanceHistoryItem[]>([]);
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

  // C1: Tải thông tin khối ca hôm nay (chỉ gọi khi tài khoản có quyền chấm công cá nhân)
  const loadKhoiHomNay = async () => {
    if (!allowPersonalCheckIn) return;
    try {
      const d = await attendanceApi.getKhoiHomNay();
      if (isMountedRef.current) setKhoiHomNay(d);
    } catch {}
  };

  // Tải danh sách lượt quét hôm nay của chính tài khoản đang đăng nhập
  const loadRecentHistory = async () => {
    if (!allowPersonalCheckIn) return;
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
    } catch {}
  };

  // 2. Tắt Camera hoàn toàn (Dập tắt đèn webcam phần cứng ngay lập tức)
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.enabled = false;
          t.stop();
        } catch {}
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
              } catch {}
            });
          }
          videoRef.current.srcObject = null;
        }
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      } catch {}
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
    if (allowPersonalCheckIn) {
      loadRecentHistory();
      loadKhoiHomNay();
    } else {
      setRecentPunches([]);
      setKhoiHomNay(null);
    }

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
          } catch {}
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
          } catch {}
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

  // 4. Thực hiện Chấm công
  const executePunch = useCallback(
    async () => {
      if (!isCameraActive || isProcessing || cooldownRemaining > 0) return;

      setIsProcessing(true);
      setScanStatus({
        type: 'scanning',
        message: 'Đang nhận diện...',
        detail: 'Đang so khớp vector 512 chiều với hệ thống dữ liệu sinh trắc học...',
      });

      try {
        const capture = await captureFrameBlob();
        if (!capture) {
          toast.error('Camera chưa sẵn sàng, vui lòng thử lại.');
          setScanStatus({
            type: 'error',
            message: 'Camera chưa sẵn sàng',
            detail: 'Không thể chụp ảnh từ webcam, vui lòng kiểm tra thiết bị.',
          });
          return;
        }

        setCapturedPreview(capture.dataUrl);

        const gpsResult = await getReliableAttendanceLocation();
        const coords = gpsResult.location;

        const livenessOutcome = await performLivenessChallengeWithPolling({
          captureFrame: async () => {
            const frame = await captureFrameBlob();
            return frame ? frame.blob : null;
          },
          detectPose: (frameBlob) => faceApi.detectPose(frameBlob),
          getChallenge: () => attendanceApi.getLivenessChallenge(),
          verifyChallenge: (baselineBlob, challengeBlob, challengeToken) =>
            attendanceApi.verifyLivenessChallenge(baselineBlob, challengeBlob, challengeToken),
          onStatus: (detail) => {
            setScanStatus({
              type: 'scanning',
              message: 'Xác thực người thật (Liveness)...',
              detail,
            });
          },
          onChallengeStart: (instruction) => {
            toast(instruction, { id: 'face-liveness-toast', icon: '🧑‍💻', duration: 3500 });
          },
          isCancelled: () => !isMountedRef.current,
        });
        if (livenessOutcome.cancelled) return;

        const recognitionBlob = livenessOutcome.baselineBlob || capture.blob;
        let res: AttendancePunchResult;
        try {
          if (actionType === 'check_out') {
            res = await attendanceApi.checkOutWithFace(recognitionBlob, {
              actionType: 'check_out',
              location: coords,
              deviceId: 'STATION_CAMERA_01',
              livenessTicket: livenessOutcome.livenessTicket,
            });
          } else {
            res = await attendanceApi.checkInWithFace(recognitionBlob, {
              actionType: 'check_in',
              location: coords,
              deviceId: 'STATION_CAMERA_01',
              livenessTicket: livenessOutcome.livenessTicket,
            });
          }
        } catch (apiErr: any) {
          if (apiErr?.response?.data?.errorCode === 'ATTENDANCE_GPS_REQUIRED' && gpsResult.error) {
            throw new Error(gpsResult.error);
          }
          throw apiErr;
        }

        if (res && res.success) {
          setLastResult(res);
          if (res.co_gian_lan) {
            audioFeedback.playWarningBeep();
            toast(res.ly_do_gian_lan || res.message, {
              id: 'face-attendance-toast',
              icon: '⚠️',
              duration: 7000,
              style: {
                background: '#FEF3C7',
                color: '#92400E',
                border: '1px solid #F59E0B',
                fontWeight: 600,
              },
            });
          } else {
            audioFeedback.playSuccessChime();
            confetti({
              particleCount: 40,
              spread: 55,
              origin: { y: 0.7 },
            });
            toast.success(res.message, { id: 'face-attendance-toast' });
          }
          loadRecentHistory();
          loadKhoiHomNay();

          setScanStatus({
            type: 'success',
            message: res.co_gian_lan
              ? `Điểm danh có cảnh báo vị trí: ${res.user?.ho_ten || 'Cán bộ'}`
              : `Điểm danh thành công: ${res.user?.ho_ten || 'Cán bộ'}`,
            detail: res.co_gian_lan
              ? res.ly_do_gian_lan || 'Bản ghi đang gắn cờ nghi vấn gian lận, tạm chưa tính công và chờ Admin/TCCB xác minh.'
              : `${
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
          detail: 'Nhấn nút Điểm Danh Ngay hoặc phím Space',
        });
      }
      return;
    }
    const interval = setInterval(() => {
      setCooldownRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownRemaining, isProcessing, scanStatus.type]);

  // 6. Phím tắt Space để chụp thủ công
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && isCameraActive && !isProcessing) {
        e.preventDefault();
        executePunch();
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
    cooldownRemaining,
    lastResult,
    setLastResult,
    capturedPreview,
    setCapturedPreview,
    recentPunches,
    khoiHomNay,
    scanStatus,
    loadKhoiHomNay,
    loadRecentHistory,
    startCamera,
    stopCamera,
    executePunch,
  };
}
