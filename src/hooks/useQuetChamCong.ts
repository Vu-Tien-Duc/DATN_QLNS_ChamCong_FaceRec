import { useState, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';
import confetti from 'canvas-confetti';
import { attendanceApi } from '@/services/chamCong.api';
import { faceApi, DetectPoseResponse } from '@/services/khuonMat.api';
import { audioFeedback } from '@/utils/amThanh';
import { useAuthStore } from '@/stores/useXacThucStore';
import { cameraManager } from '@/utils/quanLyCamera';
import { getReliableAttendanceLocation } from '@/utils/attendanceGps';
import {
  AttendanceSuccessInfo,
  extractRoleName,
  drawSmoothAttendanceHUD,
} from '@/components/sinhTracHoc/quetChamCong/veKhungHudQuetChamCong';
import {
  captureVideoFrameBlob,
  performLivenessChallengeWithPolling,
} from '@/utils/thachThucLiveness.utils';

interface UseQuetChamCongOptions {
  isOpen: boolean;
  initialMode: 'check-in' | 'check-out';
  onClose: () => void;
  onSuccess?: () => void;
}

export function useQuetChamCong({
  isOpen,
  initialMode,
  onClose,
  onSuccess,
}: UseQuetChamCongOptions) {
  const { user: authUser } = useAuthStore();
  const [activeMode, setActiveMode] = useState<'check-in' | 'check-out'>(initialMode);

  // Video, Stream & Canvases
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const processCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // LERP Box & Laser Scan
  const targetBoxRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const currentBoxRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const targetLandmarksRef = useRef<any>(null);
  const currentLandmarksRef = useRef<any>(null);
  const lastPoseInfoRef = useRef<{ icon: string; text: string }>({ icon: '👤', text: 'Chờ camera...' });

  const scanLineYRef = useRef<number>(0);
  const scanDirectionRef = useRef<number>(1);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  // States
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraLoading, setCameraLoading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [faceDetected, setFaceDetected] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string>('Đang khởi động camera...');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showMesh, setShowMesh] = useState<boolean>(true);

  // Mismatch & Registration status
  const [checkingRegistration, setCheckingRegistration] = useState<boolean>(false);
  const [isNotRegistered, setIsNotRegistered] = useState<boolean>(false);
  const [isFaceMismatch, setIsFaceMismatch] = useState<boolean>(false);
  const [mismatchMessage, setMismatchMessage] = useState<string>('');

  // Confirmation popup
  const [successInfo, setSuccessInfo] = useState<AttendanceSuccessInfo | null>(null);
  const [countdown, setCountdown] = useState<number>(15);
  const [confirming, setConfirming] = useState<boolean>(false);
  const pendingBlobRef = useRef<Blob | null>(null);
  const pendingLivenessTicketRef = useRef<string | null>(null);
  const prefetchedGpsRef = useRef<{ location: { lat: number; lng: number; accuracy: number } | null; error: string | null; fetchedAt: number } | null>(null);

  const stableFaceCountRef = useRef<number>(0);
  const isExecutingRef = useRef<boolean>(false);
  const cooldownUntilRef = useRef<number>(0);
  const scannerActiveRef = useRef<boolean>(false);

  useEffect(() => {
    setActiveMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 480;
    pCanvas.height = 360;
    processCanvasRef.current = pCanvas;
  }, []);

  // Dừng Camera
  const stopCamera = () => {
    scannerActiveRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
          t.enabled = false;
        } catch {}
      });
      cameraManager.unregisterStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
    }
    setIsCameraActive(false);
    setFaceDetected(false);
    targetBoxRef.current = null;
    currentBoxRef.current = null;
    targetLandmarksRef.current = null;
    currentLandmarksRef.current = null;
    stableFaceCountRef.current = 0;
    isExecutingRef.current = false;
  };

  // Đóng / Hủy popup xác nhận mà KHÔNG tính công
  const handleCancelPopup = () => {
    stopCamera();
    setIsFaceMismatch(false);
    setMismatchMessage('');
    setSuccessInfo(null);
    pendingBlobRef.current = null;
    pendingLivenessTicketRef.current = null;
    setConfirming(false);
    onClose();
  };

  // Đếm ngược 15 giây tự động hủy popup nếu không xác nhận (tách side-effect khỏi state updater)
  useEffect(() => {
    if (!successInfo) return;

    setCountdown(15);
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [successInfo]);

  useEffect(() => {
    if (successInfo && countdown === 0) {
      handleCancelPopup();
    }
  }, [countdown, successInfo]);

  // Chụp frame ảnh webcam chuẩn (không lật ngang) để gửi backend/AI xác thực
  const captureHighQualityBlob = (): Promise<Blob | null> =>
    captureVideoFrameBlob(videoRef.current, { mirror: false, quality: 0.92 });

  // Xác thực danh tính khuôn mặt -> Hiện Popup xác nhận (chưa trừ công)
  const executeAttendanceVerification = async () => {
    if (submitting || confirming) return;
    setSubmitting(true);
    setStatusText(`Đang xác thực ${activeMode === 'check-in' ? 'Check-in' : 'Check-out'}...`);

    try {
      const blob = await captureHighQualityBlob();
      if (!blob) throw new Error('Không thể chụp ảnh từ webcam.');

      pendingBlobRef.current = blob;
      const snapshotUrl = URL.createObjectURL(blob);

      const isCheckIn = activeMode === 'check-in';

      let verifySuccess = false;
      let finalMessage = '';
      let resultData: any = null;

      try {
        const res = await attendanceApi.checkInWithFace(blob, {
          verifyOnly: true,
          actionType: isCheckIn ? 'check_in' : 'check_out',
          deviceId: 'MODAL_SCANNER_01',
        });
        if (res && res.success && res.user) {
          verifySuccess = true;
          finalMessage = res.message || `Đã nhận diện: ${res.user.ho_ten || 'Cán bộ'}`;
          resultData = res;
          setIsFaceMismatch(false);
          setMismatchMessage('');
        } else {
          throw new Error(res?.message || 'Không nhận diện được khuôn mặt trùng khớp.');
        }
      } catch (err: any) {
        setIsFaceMismatch(true);
        setMismatchMessage(
          err?.response?.data?.message ||
            err?.message ||
            'Khuôn mặt không khớp với dữ liệu sinh trắc học đã đăng ký!'
        );
        throw err;
      }

      // Thử thách Liveness (chống dùng ảnh tĩnh): polling tư thế realtime cho tới khi khớp thử thách
      if (verifySuccess) {
        const livenessOutcome = await performLivenessChallengeWithPolling({
          captureFrame: captureHighQualityBlob,
          detectPose: (frameBlob) => faceApi.detectPose(frameBlob),
          getChallenge: () => attendanceApi.getLivenessChallenge(),
          verifyChallenge: (baselineImg, challengeImg, challengeToken) =>
            attendanceApi.verifyLivenessChallenge(baselineImg, challengeImg, challengeToken),
          onStatus: (msg) => setStatusText(msg),
          onChallengeStart: (instruction) => {
            toast(instruction, { icon: '🧑‍💻', duration: 4000 });
          },
          isCancelled: () => !scannerActiveRef.current,
        });
        if (livenessOutcome.cancelled) return;
        pendingLivenessTicketRef.current = livenessOutcome.livenessTicket;
      }

      if (verifySuccess) {
        audioFeedback.playShutterClick();
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
        const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

        const resolvedUser = resultData?.user || authUser || {};
        const roleDisplay = extractRoleName(
          resolvedUser.vai_tro_chinh || (resolvedUser.danh_sach_vai_tro && resolvedUser.danh_sach_vai_tro[0]?.ma_vai_tro)
        );

        stopCamera();

        setSuccessInfo({
          action: activeMode,
          snapshotUrl,
          user: {
            ho_ten: resolvedUser.ho_ten || 'Cán bộ',
            email: resolvedUser.email,
            anh_dai_dien: resolvedUser.anh_dai_dien,
            department: resolvedUser.don_vi_chinh?.ten_phong_ban || 'Vận hành',
            role: roleDisplay,
          },
          timeStr,
          dateStr,
          similarity: resultData?.diem_tin_cay,
          status: 'Chờ xác nhận',
          message: finalMessage,
        });
      }
    } catch (err: any) {
      cooldownUntilRef.current = Date.now() + 1500;
      stableFaceCountRef.current = 0;
      const displayMsg = err?.response?.data?.message || err?.message || 'Thao tác thất bại, vui lòng thử lại.';
      setStatusText(displayMsg);
      setErrorMsg(displayMsg);
      setIsFaceMismatch(true);
      setMismatchMessage(displayMsg);
    } finally {
      setSubmitting(false);
      isExecutingRef.current = false;
    }
  };

  // Xử lý kết quả nhận diện
  const handleDetectionResult = (data: DetectPoseResponse, canvasW: number, canvasH: number) => {
    if (!data || !data.face_detected || !data.bbox) {
      setFaceDetected(false);
      targetBoxRef.current = null;
      targetLandmarksRef.current = null;
      stableFaceCountRef.current = 0;
      return;
    }

    setFaceDetected(true);
    const scaleX = canvasW / 480;
    const scaleY = canvasH / 360;

    const rawBox = data.bbox;
    const scaledBoxW = rawBox.width * scaleX;
    const scaledBoxH = rawBox.height * scaleY;
    const scaledBoxX = canvasW - (rawBox.x * scaleX + scaledBoxW); // Mirror X
    const scaledBoxY = rawBox.y * scaleY;

    targetBoxRef.current = {
      x: scaledBoxX,
      y: scaledBoxY,
      width: scaledBoxW,
      height: scaledBoxH,
    };

    if (data.landmarks) {
      const lm = data.landmarks;
      targetLandmarksRef.current = {
        right_eye: { x: canvasW - lm.right_eye.x * scaleX, y: lm.right_eye.y * scaleY },
        left_eye: { x: canvasW - lm.left_eye.x * scaleX, y: lm.left_eye.y * scaleY },
        nose_tip: { x: canvasW - lm.nose_tip.x * scaleX, y: lm.nose_tip.y * scaleY },
        mouth_right: { x: canvasW - lm.mouth_right.x * scaleX, y: lm.mouth_right.y * scaleY },
        mouth_left: { x: canvasW - lm.mouth_left.x * scaleX, y: lm.mouth_left.y * scaleY },
      };
    }

    const pose = data.pose ? data.pose.pose : 'STRAIGHT';
    const poseMap: Record<string, { icon: string; text: string }> = {
      STRAIGHT: { icon: '👤', text: 'Nhìn thẳng' },
      TURN_LEFT: { icon: '👈', text: 'Quay trái' },
      TURN_RIGHT: { icon: '👉', text: 'Quay phải' },
      LOOK_UP: { icon: '👆', text: 'Ngước lên' },
      LOOK_DOWN: { icon: '👇', text: 'Cúi xuống' },
    };
    lastPoseInfoRef.current = poseMap[pose] || { icon: '🎯', text: pose };

    const qualityObj = data.quality && typeof data.quality === 'object' ? data.quality : null;
    if (qualityObj && qualityObj.valid === false) {
      stableFaceCountRef.current = 0;
      const reason = Array.isArray(qualityObj.reasons) && qualityObj.reasons.length > 0
        ? String(qualityObj.reasons[0])
        : 'Ảnh khuôn mặt bị mờ hoặc thiếu sáng, vui lòng điều chỉnh lại.';
      setStatusText(`⚠️ ${reason}`);
      return;
    }

    stableFaceCountRef.current += 1;
    if (
      stableFaceCountRef.current >= 2 &&
      Date.now() > cooldownUntilRef.current &&
      !isExecutingRef.current &&
      !successInfo &&
      !isNotRegistered &&
      !isFaceMismatch
    ) {
      isExecutingRef.current = true;
      executeAttendanceVerification();
    }
  };

  // Vòng lặp nhận diện 60 FPS
  const startBiometricLoop = () => {
    let isDetecting = false;
    let lastDetectTime = 0;

    const renderLoop = async () => {
      if (!videoRef.current || !overlayCanvasRef.current) {
        animationFrameRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      const video = videoRef.current;
      const overlay = overlayCanvasRef.current;

      if (video.readyState >= 2 && video.videoWidth > 0) {
        if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
          overlay.width = video.videoWidth;
          overlay.height = video.videoHeight;
        }

        const now = performance.now();

        if (!isDetecting && !isExecutingRef.current && now - lastDetectTime >= 250) {
          isDetecting = true;
          lastDetectTime = now;

          if (!processCanvasRef.current) {
            processCanvasRef.current = document.createElement('canvas');
            processCanvasRef.current.width = 480;
            processCanvasRef.current.height = 360;
          }
          const pCanvas = processCanvasRef.current;
          const pCtx = pCanvas.getContext('2d');

          if (pCtx) {
            pCtx.drawImage(video, 0, 0, 480, 360);
            pCanvas.toBlob(
              async (blob) => {
                if (blob) {
                  try {
                    const data = await faceApi.detectPose(blob);
                    handleDetectionResult(data, overlay.width, overlay.height);
                  } catch {
                    // Frame drop
                  } finally {
                    isDetecting = false;
                  }
                } else {
                  isDetecting = false;
                }
              },
              'image/jpeg',
              0.85
            );
          } else {
            isDetecting = false;
          }
        }

        drawSmoothAttendanceHUD({
          overlay,
          targetBoxRef,
          currentBoxRef,
          targetLandmarksRef,
          currentLandmarksRef,
          scanLineYRef,
          scanDirectionRef,
          lastPoseInfoRef,
          activeMode,
          isFaceMismatch,
          showMesh,
          authUserFullName: authUser?.ho_ten,
        });
      }

      animationFrameRef.current = requestAnimationFrame(renderLoop);
    };

    animationFrameRef.current = requestAnimationFrame(renderLoop);
  };

  // Khởi động Camera
  const startCamera = async () => {
    setCameraLoading(true);
    setErrorMsg('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Trình duyệt không hỗ trợ truy cập Webcam');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });

      cameraManager.registerStream(stream);

      if (!isOpenRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        cameraManager.unregisterStream(stream);
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        scannerActiveRef.current = true;
        setIsCameraActive(true);
      }
      startBiometricLoop();
    } catch (err: any) {
      setErrorMsg('Không thể mở Camera: ' + (err.message || 'Vui lòng cấp quyền webcam.'));
      setIsCameraActive(false);
    } finally {
      setCameraLoading(false);
    }
  };

  // Mở / Đóng modal
  useEffect(() => {
    let isCancelled = false;

    const initScanner = async () => {
      if (!isOpen) {
        stopCamera();
        setIsNotRegistered(false);
        setIsFaceMismatch(false);
        setMismatchMessage('');
        setCheckingRegistration(false);
        return;
      }

      setSuccessInfo(null);
      setErrorMsg('');
      setIsFaceMismatch(false);
      setMismatchMessage('');
      setFaceDetected(false);
      pendingBlobRef.current = null;
      pendingLivenessTicketRef.current = null;
      prefetchedGpsRef.current = null;
      stableFaceCountRef.current = 0;
      isExecutingRef.current = false;
      cooldownUntilRef.current = Date.now() + 600;

      // Lấy sẵn tọa độ GPS nền trong lúc quét khuôn mặt để nút xác nhận phản hồi tức thì
      void getReliableAttendanceLocation().then((res) => {
        if (!isCancelled && res.location) {
          prefetchedGpsRef.current = { ...res, fetchedAt: Date.now() };
        }
      });

      const alreadyRegistered = Boolean(authUser?.da_dang_ky_face);
      if (alreadyRegistered) {
        setIsNotRegistered(false);
        setCheckingRegistration(false);
        setStatusText(`Đang quét khuôn mặt để ${activeMode === 'check-in' ? 'Check-in (Vào ca)' : 'Check-out (Tan ca)'}...`);
        startCamera();
        return;
      }

      setCheckingRegistration(true);
      try {
        const res = await faceApi.getRegistrationStatus();
        if (isCancelled) return;

        if (res.success) {
          if (res.data.da_dang_ky_face === false) {
            setIsNotRegistered(true);
            setErrorMsg('Tài khoản của bạn chưa được đăng ký mẫu khuôn mặt trong hệ thống.');
            setCheckingRegistration(false);
            return;
          } else if (authUser && !authUser.da_dang_ky_face) {
            useAuthStore.getState().setUser({
              ...authUser,
              da_dang_ky_face: true,
            });
          }
        }
      } catch {
        if (isCancelled) return;
        setIsNotRegistered(true);
        setErrorMsg('Tài khoản của bạn chưa đăng ký khuôn mặt trong hệ thống.');
        setCheckingRegistration(false);
        return;
      } finally {
        if (!isCancelled) {
          setCheckingRegistration(false);
        }
      }

      if (isCancelled) return;
      setIsNotRegistered(false);
      setStatusText(`Đang quét khuôn mặt để ${activeMode === 'check-in' ? 'Check-in (Vào ca)' : 'Check-out (Tan ca)'}...`);
      startCamera();
    };

    initScanner();

    return () => {
      isCancelled = true;
      stopCamera();
    };
  }, [isOpen, activeMode, authUser?.id]);

  // Bấm XÁC NHẬN trên popup -> Gửi lệnh chấm công chính thức
  const handleConfirmAttendance = async () => {
    if (confirming) return;
    setConfirming(true);

    try {
      const blob = pendingBlobRef.current || (await captureHighQualityBlob());
      if (!blob) throw new Error('Không tìm thấy dữ liệu ảnh để hoàn tất.');

      const cachedGps = prefetchedGpsRef.current;
      const isFreshCachedGps =
        cachedGps &&
        cachedGps.location &&
        !cachedGps.error &&
        Date.now() - cachedGps.fetchedAt < 45_000;
      const gpsResult = isFreshCachedGps ? cachedGps : await getReliableAttendanceLocation();
      const coords = gpsResult.location;
      const isCheckIn = activeMode === 'check-in';
      const livenessTicket = pendingLivenessTicketRef.current || undefined;

      let res: any;
      try {
        if (isCheckIn) {
          res = await attendanceApi.checkInWithFace(blob, {
            location: coords,
            deviceId: 'MODAL_SCANNER_01',
            livenessTicket,
          });
        } else {
          res = await attendanceApi.checkOutWithFace(blob, {
            location: coords,
            deviceId: 'MODAL_SCANNER_01',
            livenessTicket,
          });
        }
      } catch (apiErr: any) {
        if (apiErr?.response?.data?.errorCode === 'ATTENDANCE_GPS_REQUIRED' && gpsResult.error) {
          throw new Error(gpsResult.error);
        }
        throw apiErr;
      }

      if (res && res.success) {
        if (res.co_gian_lan) {
          audioFeedback.playWarningBeep();
          toast(res.ly_do_gian_lan || res.message || 'Chấm công có cảnh báo vị trí — bản ghi đang treo cờ chờ Admin/TCCB xác minh.', {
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
          confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
          toast.success(res.message || `${isCheckIn ? 'Check-in' : 'Check-out'} thành công!`);
        }

        setSuccessInfo(null);
        pendingBlobRef.current = null;
        pendingLivenessTicketRef.current = null;
        if (onSuccess) onSuccess();
        onClose();
      } else {
        throw new Error(res?.message || 'Ghi nhận chấm công thất bại.');
      }
    } catch (err: any) {
      audioFeedback.playWarningBeep();
      const errMsg = err?.response?.data?.message || err?.message || 'Xác nhận chấm công thất bại.';
      toast.error(errMsg);
    } finally {
      setConfirming(false);
    }
  };

  // Thử lại quét sau khi mismatch
  const handleRetryScan = () => {
    setIsFaceMismatch(false);
    setMismatchMessage('');
    setErrorMsg('');
    setStatusText(`Đang quét khuôn mặt để ${activeMode === 'check-in' ? 'Check-in (Vào ca)' : 'Check-out (Tan ca)'}...`);
    cooldownUntilRef.current = Date.now() + 600;
    stableFaceCountRef.current = 0;
  };

  return {
    authUser,
    activeMode,
    setActiveMode,
    videoRef,
    overlayCanvasRef,
    isCameraActive,
    cameraLoading,
    submitting,
    faceDetected,
    statusText,
    errorMsg,
    showMesh,
    setShowMesh,
    checkingRegistration,
    isNotRegistered,
    isFaceMismatch,
    mismatchMessage,
    successInfo,
    countdown,
    confirming,
    startCamera,
    handleCancelPopup,
    handleConfirmAttendance,
    handleRetryScan,
    executeAttendanceVerification,
  };
}
