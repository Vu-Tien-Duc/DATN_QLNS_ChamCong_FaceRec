import { useState, useRef, useEffect } from 'react';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import { faceApi, DetectPoseResponse } from '@/services/khuonMat.api';
import { audioFeedback } from '@/utils/amThanh';
import { useAuthStore } from '@/stores/useXacThucStore';
import { hasRole } from '@/utils/phanQuyen';
import { cameraManager } from '@/utils/quanLyCamera';
import {
  ANGLES_CONFIG,
  getFaceQualityStatus,
} from '@/components/sinhTracHoc/dangKyKhuonMat/huongDanKhuonMat.helpers';
import {
  CapturedAngleItem,
  FaceTestResult,
  HudTelemetryState,
  renderRegistrationHudFrame,
} from '@/components/sinhTracHoc/dangKyKhuonMat/veKhungHudDangKy';

export interface UseDangKyKhuonMatParams {
  isOpen: boolean;
  initialMode?: 'enroll' | 'test';
  currentEmployee: any;
  onClose: () => void;
  onSuccess?: () => void;
}

export function useDangKyKhuonMat({
  isOpen,
  initialMode = 'enroll',
  currentEmployee,
  onClose,
  onSuccess,
}: UseDangKyKhuonMatParams) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const isCameraActiveRef = useRef<boolean>(false);
  const isStartingCameraRef = useRef<boolean>(false);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  const isWorkerRunningRef = useRef<boolean>(false);

  // Dữ liệu đối soát & hoạt ảnh mượt mà 60 FPS
  const targetDataRef = useRef<DetectPoseResponse | null>(null);
  const smoothBoxRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const smoothLandmarksRef = useRef<{
    re: { x: number; y: number };
    le: { x: number; y: number };
    nose: { x: number; y: number };
    mr: { x: number; y: number };
    ml: { x: number; y: number };
  } | null>(null);
  const smoothYawRef = useRef<number>(0);
  const smoothPitchRef = useRef<number>(0);
  const smoothRollRef = useRef<number>(0);

  // Bộ đếm thời gian tiến trình liên tục 0-100%
  const holdStartTimeRef = useRef<number | null>(null);
  const prevYawDegRef = useRef<number>(0);
  const prevPitchDegRef = useRef<number>(0);
  const lastTargetMetTimeRef = useRef<number>(0);
  const smoothProgressRef = useRef<number>(0);
  const lastTelemetryUpdateRef = useRef<number>(0);

  const holdCounterRef = useRef<number>(0);
  const lastCaptureTimeRef = useRef<number>(0);
  const scanLineYRef = useRef<number>(0);
  const scanDirectionRef = useRef<number>(1);

  const [activeStep, setActiveStep] = useState<number>(0);
  const activeStepRef = useRef<number>(0);
  const autoScanEnabledRef = useRef<boolean>(true);
  const isCapturingRef = useRef<boolean>(false);
  const isStepTransitioningRef = useRef<boolean>(false);

  const [stepSuccessFlash, setStepSuccessFlash] = useState<string | null>(null);
  const noFaceFramesRef = useRef<number>(0);

  const initialWarmupRef = useRef<boolean>(false);
  const [initialWarmupSeconds, setInitialWarmupSeconds] = useState<number>(2);
  const warmupTimerRef = useRef<any>(null);

  const [capturedImages, setCapturedImages] = useState<Record<string, CapturedAngleItem | null>>({
    straight: null,
    left: null,
    right: null,
    up: null,
    down: null,
  });

  const capturedImagesRef = useRef<Record<string, CapturedAngleItem | null>>({
    straight: null,
    left: null,
    right: null,
    up: null,
    down: null,
  });

  useEffect(() => {
    capturedImagesRef.current = capturedImages;
  }, [capturedImages]);

  const authUser = useAuthStore((s) => s.user);
  const canTestRecognition = hasRole(authUser, ['admin', 'bgh', 'tccb']);

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [currentDetectedPose, setCurrentDetectedPose] = useState<string>('Chờ camera...');
  const [faceInFrame, setFaceInFrame] = useState<boolean>(false);
  const [autoScanEnabled, setAutoScanEnabled] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [duplicateConflict, setDuplicateConflict] = useState<{ message: string; ho_ten_trung?: string } | null>(null);
  const [tabMode, setTabMode] = useState<'camera' | 'upload'>('camera');
  const [consentAgreed, setConsentAgreed] = useState<boolean>(true);

  const resolvedInitialMode = initialMode === 'test' && !canTestRecognition ? 'enroll' : initialMode;
  const [mainMode, setMainMode] = useState<'enroll' | 'test'>(resolvedInitialMode);
  const mainModeRef = useRef<'enroll' | 'test'>(resolvedInitialMode);

  const [testResult, setTestResult] = useState<FaceTestResult | null>(null);
  const testResultRef = useRef<FaceTestResult | null>(null);
  const [isTestingRecognition, setIsTestingRecognition] = useState<boolean>(false);
  const isTestingRecognitionRef = useRef<boolean>(false);
  const testStableCountRef = useRef<number>(0);
  const isExecutingTestRef = useRef<boolean>(false);
  const hasAutoTestedRef = useRef<boolean>(false);
  const stepTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const switchToTestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revokePreviewUrl = (url?: string | null) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    return () => {
      if (stepTransitionTimerRef.current) clearTimeout(stepTransitionTimerRef.current);
      if (switchToTestTimerRef.current) clearTimeout(switchToTestTimerRef.current);
      Object.values(capturedImagesRef.current).forEach((item) => revokePreviewUrl(item?.previewUrl));
    };
  }, []);

  const [telemetry, setTelemetry] = useState<HudTelemetryState>({
    yaw: 0,
    pitch: 0,
    roll: 0,
    isTargetMet: false,
    progress: 0,
    guidanceText: 'Đưa khuôn mặt vào giữa khung hình',
  });

  useEffect(() => {
    mainModeRef.current = mainMode;
    testStableCountRef.current = 0;
    isExecutingTestRef.current = false;
    isTestingRecognitionRef.current = false;
    hasAutoTestedRef.current = false;
    testResultRef.current = null;
    setTestResult(null);
  }, [mainMode]);

  useEffect(() => {
    if (isOpen) {
      const mode = initialMode === 'test' && !canTestRecognition ? 'enroll' : initialMode || 'enroll';
      setMainMode(mode);
      mainModeRef.current = mode;
      setTestResult(null);
      testResultRef.current = null;
      testStableCountRef.current = 0;
      isExecutingTestRef.current = false;
      isTestingRecognitionRef.current = false;
      hasAutoTestedRef.current = false;
    }
  }, [isOpen, initialMode, canTestRecognition]);

  const captureFullBlob = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!videoRef.current) return resolve(null);
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth || 1280;
      canvas.height = videoRef.current.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(null);
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.95);
    });
  };

  const executeTestRecognition = async () => {
    if (isExecutingTestRef.current || isTestingRecognitionRef.current) return;
    isExecutingTestRef.current = true;
    isTestingRecognitionRef.current = true;
    hasAutoTestedRef.current = true;
    setIsTestingRecognition(true);
    const startT = performance.now();

    try {
      const blob = await captureFullBlob();
      if (!blob) throw new Error('Không thể chụp frame từ camera.');

      const data = await faceApi.testRecognition(blob);
      const elapsed = Math.round(performance.now() - startT);

      const resObj = { ...data, latencyMs: elapsed };
      testResultRef.current = resObj;
      setTestResult(resObj);

      if (data.khop_khuon_mat) {
        const isMatchedCurrent = !currentEmployee?.id || String(data.nguoi_dung?.id) === String(currentEmployee.id);
        if (isMatchedCurrent) {
          audioFeedback.playSuccessChime();
          toast.success(`✓ Khớp đúng nhân sự: ${data.nguoi_dung?.ho_ten || 'Cán bộ'}!`);
        } else {
          audioFeedback.playWarningBeep();
          toast(`⚠️ Nhận diện thấy: ${data.nguoi_dung?.ho_ten || 'Cán bộ'} (Khác với hồ sơ ${currentEmployee?.ho_ten || 'đang chọn'})`, {
            icon: '⚠️',
            duration: 6000,
          });
        }
      } else {
        audioFeedback.playWarningBeep();
        toast.error('Không tìm thấy khuôn mặt trùng khớp trong hệ thống.');
      }
    } catch (err: any) {
      const resObj = {
        success: false,
        khop_khuon_mat: false,
        message: err.response?.data?.message || err.message || 'Lỗi khi kiểm thử nhận diện khuôn mặt.',
        latencyMs: Math.round(performance.now() - startT),
      };
      testResultRef.current = resObj;
      setTestResult(resObj);
      audioFeedback.playWarningBeep();
    } finally {
      setIsTestingRecognition(false);
      isTestingRecognitionRef.current = false;
      isExecutingTestRef.current = false;
    }
  };

  const handleRetryTest = () => {
    testResultRef.current = null;
    setTestResult(null);
    testStableCountRef.current = 0;
    hasAutoTestedRef.current = false;
    isExecutingTestRef.current = false;
    isTestingRecognitionRef.current = false;
  };

  useEffect(() => {
    if (isOpen && currentEmployee) {
      const freshAngles: Record<string, null> = {
        straight: null,
        left: null,
        right: null,
        up: null,
        down: null,
      };
      setCapturedImages(freshAngles);
      capturedImagesRef.current = freshAngles;
      setActiveStep(0);
      activeStepRef.current = 0;
      holdCounterRef.current = 0;
      holdStartTimeRef.current = null;
      smoothProgressRef.current = 0;
      noFaceFramesRef.current = 0;
      lastCaptureTimeRef.current = Date.now();
      isStepTransitioningRef.current = false;
      setStepSuccessFlash(null);
      setErrorMsg('');
      setDuplicateConflict(null);
      setTestResult(null);
      setCurrentDetectedPose('Đang khởi tạo camera...');
      setTelemetry({
        yaw: 0, pitch: 0, roll: 0,
        isTargetMet: false,
        progress: 0,
        guidanceText: 'Đưa khuôn mặt vào giữa khung hình',
      });
    }
  }, [isOpen, currentEmployee?.id]);

  useEffect(() => {
    activeStepRef.current = activeStep;
    holdCounterRef.current = 0;
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
  }, [activeStep]);

  useEffect(() => {
    autoScanEnabledRef.current = autoScanEnabled;
  }, [autoScanEnabled]);

  const triggerCaptureCurrentAngle = () => {
    if (!videoRef.current || isCapturingRef.current) return;

    if (Number(targetDataRef.current?.faceCount || 1) > 1) {
      holdStartTimeRef.current = null;
      smoothProgressRef.current = 0;
      toast.error('Phát hiện nhiều khuôn mặt trong khung hình. Vui lòng chỉ để 1 người trước camera.');
      return;
    }

    const latestQuality = getFaceQualityStatus(targetDataRef.current?.quality);
    if (!latestQuality.valid) {
      holdStartTimeRef.current = null;
      smoothProgressRef.current = 0;
      toast.error(latestQuality.message || 'Ảnh khuôn mặt chưa đủ nét hoặc thiếu sáng, vui lòng điều chỉnh lại trước khi chụp.');
      return;
    }

    const currentStepIndex = activeStepRef.current;
    isCapturingRef.current = true;
    lastCaptureTimeRef.current = Date.now();
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 100;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      isCapturingRef.current = false;
      return;
    }

    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          isCapturingRef.current = false;
          return;
        }
        audioFeedback.playShutterClick();

        const angleKey = ANGLES_CONFIG[currentStepIndex].key;
        revokePreviewUrl(capturedImagesRef.current[angleKey]?.previewUrl);
        const previewUrl = URL.createObjectURL(blob);

        const nextImages = {
          ...capturedImagesRef.current,
          [angleKey]: { blob, previewUrl },
        };
        capturedImagesRef.current = nextImages;
        setCapturedImages(nextImages);

        setStepSuccessFlash(ANGLES_CONFIG[currentStepIndex].label);
        isStepTransitioningRef.current = true;

        const allFinished = ANGLES_CONFIG.every((a) => Boolean(nextImages[a.key]?.previewUrl));

        if (stepTransitionTimerRef.current) clearTimeout(stepTransitionTimerRef.current);
        stepTransitionTimerRef.current = setTimeout(() => {
          stepTransitionTimerRef.current = null;
          if (!isOpenRef.current) return;
          setStepSuccessFlash(null);
          isStepTransitioningRef.current = false;
          isCapturingRef.current = false;
          lastCaptureTimeRef.current = Date.now();
          holdStartTimeRef.current = null;
          smoothProgressRef.current = 0;

          if (allFinished) {
            audioFeedback.playSuccessChime();
            confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
            toast.success('🎉 Đã chụp hoàn tất đủ 5/5 góc khuôn mặt! Hệ thống đã dừng tự động chụp.');
          } else {
            const nextUncapturedIndex = ANGLES_CONFIG.findIndex(
              (ang, idx) => idx > currentStepIndex && !nextImages[ang.key]?.previewUrl
            );
            if (nextUncapturedIndex !== -1) {
              activeStepRef.current = nextUncapturedIndex;
              setActiveStep(nextUncapturedIndex);
            } else {
              const anyUncapturedIndex = ANGLES_CONFIG.findIndex((ang) => !nextImages[ang.key]?.previewUrl);
              if (anyUncapturedIndex !== -1) {
                activeStepRef.current = anyUncapturedIndex;
                setActiveStep(anyUncapturedIndex);
              }
            }
          }
        }, 1300);
      },
      'image/jpeg',
      0.95
    );
  };

  const startFastDetectionWorker = () => {
    if (isWorkerRunningRef.current) return;
    isWorkerRunningRef.current = true;

    const runDetection = async () => {
      if (!isWorkerRunningRef.current || !isCameraActiveRef.current) return;

      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        if (!sampleCanvasRef.current) {
          sampleCanvasRef.current = document.createElement('canvas');
          sampleCanvasRef.current.width = 320;
          sampleCanvasRef.current.height = 240;
        }
        const sCanvas = sampleCanvasRef.current;
        const sCtx = sCanvas.getContext('2d');

        if (sCtx) {
          sCtx.drawImage(video, 0, 0, 320, 240);
          await new Promise<void>((resolve) => {
            sCanvas.toBlob(
              async (blob) => {
                if (blob && isWorkerRunningRef.current) {
                  try {
                    const data = await faceApi.detectPose(blob);
                    if (data && isWorkerRunningRef.current) {
                      targetDataRef.current = data;
                    }
                  } catch {
                    targetDataRef.current = null;
                  }
                }
                resolve();
              },
              'image/jpeg',
              0.65
            );
          });
        }
      }

      if (isWorkerRunningRef.current) {
        setTimeout(runDetection, 120);
      }
    };

    runDetection();
  };

  const start60FpsRenderLoop = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    const loop = () => {
      if (!isCameraActiveRef.current) {
        animationFrameRef.current = null;
        return;
      }
      if (!videoRef.current || !canvasRef.current || !overlayCanvasRef.current) {
        animationFrameRef.current = requestAnimationFrame(loop);
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const overlay = overlayCanvasRef.current;

      if (video.readyState >= 2 && video.videoWidth > 0) {
        if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
          overlay.width = video.videoWidth;
          overlay.height = video.videoHeight;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        renderRegistrationHudFrame({
          overlay,
          currentEmployeeId: currentEmployee?.id,
          targetDataRef,
          smoothBoxRef,
          smoothLandmarksRef,
          smoothYawRef,
          smoothPitchRef,
          smoothRollRef,
          noFaceFramesRef,
          holdStartTimeRef,
          prevYawDegRef,
          prevPitchDegRef,
          lastTargetMetTimeRef,
          smoothProgressRef,
          lastTelemetryUpdateRef,
          scanLineYRef,
          scanDirectionRef,
          activeStepRef,
          mainModeRef,
          autoScanEnabledRef,
          isCapturingRef,
          isStepTransitioningRef,
          initialWarmupRef,
          capturedImagesRef,
          hasAutoTestedRef,
          isExecutingTestRef,
          isTestingRecognitionRef,
          testResultRef,
          testStableCountRef,
          setFaceInFrame,
          setCurrentDetectedPose,
          setTelemetry,
          executeTestRecognition,
          triggerCaptureCurrentAngle,
        });
      }

      animationFrameRef.current = requestAnimationFrame(loop);
    };

    animationFrameRef.current = requestAnimationFrame(loop);
  };

  const startCamera = async () => {
    if (streamRef.current && streamRef.current.active && isCameraActiveRef.current) {
      if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
      setIsCameraActive(true);
      return;
    }

    if (isStartingCameraRef.current) return;
    isStartingCameraRef.current = true;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Trình duyệt không hỗ trợ truy cập Webcam');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          facingMode: 'user',
          frameRate: { ideal: 30, min: 20 },
        },
      });

      cameraManager.registerStream(stream);

      if (!isOpenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        cameraManager.unregisterStream(stream);
        return;
      }

      streamRef.current = stream;
      isCameraActiveRef.current = true;
      setIsCameraActive(true);
      setErrorMsg('');

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      initialWarmupRef.current = false;
      setInitialWarmupSeconds(1);
      if (warmupTimerRef.current) clearTimeout(warmupTimerRef.current);

      warmupTimerRef.current = setTimeout(() => {
        initialWarmupRef.current = true;
        setInitialWarmupSeconds(0);
      }, 500);

      start60FpsRenderLoop();
      startFastDetectionWorker();
    } catch (err: any) {
      setErrorMsg('Không thể mở Camera: ' + err.message + '. Bạn có thể chuyển qua tab "Tải Ảnh Lên".');
      setIsCameraActive(false);
      isCameraActiveRef.current = false;
    } finally {
      isStartingCameraRef.current = false;
    }
  };

  const stopCamera = () => {
    isCameraActiveRef.current = false;
    isWorkerRunningRef.current = false;

    if (warmupTimerRef.current) {
      clearTimeout(warmupTimerRef.current);
      warmupTimerRef.current = null;
    }
    if (stepTransitionTimerRef.current) {
      clearTimeout(stepTransitionTimerRef.current);
      stepTransitionTimerRef.current = null;
    }
    if (switchToTestTimerRef.current) {
      clearTimeout(switchToTestTimerRef.current);
      switchToTestTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
          track.enabled = false;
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
    isStartingCameraRef.current = false;
    setIsCameraActive(false);
    initialWarmupRef.current = false;
    setInitialWarmupSeconds(0);
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
    targetDataRef.current = null;
    smoothBoxRef.current = null;
    smoothLandmarksRef.current = null;
    setCurrentDetectedPose('Đang khởi tạo camera...');
    setTelemetry({
      yaw: 0, pitch: 0, roll: 0,
      isTargetMet: false,
      progress: 0,
      guidanceText: 'Đưa khuôn mặt vào giữa khung hình',
    });
  };

  useEffect(() => {
    if (isOpen) {
      if (tabMode === 'camera') {
        startCamera();
      } else {
        stopCamera();
      }
    } else {
      stopCamera();
    }

    return () => {
      if (!isOpen) stopCamera();
    };
  }, [isOpen, tabMode]);

  const handleSelectStep = (idx: number) => {
    setActiveStep(idx);
    activeStepRef.current = idx;
    holdCounterRef.current = 0;
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
  };

  const handleRetakeCurrentAngle = () => {
    const currentStepIndex = activeStepRef.current;
    const angleKey = ANGLES_CONFIG[currentStepIndex].key;
    const nextImages = { ...capturedImagesRef.current, [angleKey]: null };
    capturedImagesRef.current = nextImages;
    setCapturedImages(nextImages);
    holdCounterRef.current = 0;
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
    lastCaptureTimeRef.current = Date.now();
    toast(`Sẵn sàng chụp lại góc "${ANGLES_CONFIG[currentStepIndex].label}". Hãy giữ đúng tư thế để chụp!`, { icon: '🔄' });
  };

  const handleRetakeSpecificAngle = (key: string) => {
    const targetIdx = ANGLES_CONFIG.findIndex((a) => a.key === key);
    const nextImages = { ...capturedImagesRef.current, [key]: null };
    capturedImagesRef.current = nextImages;
    setCapturedImages(nextImages);
    if (targetIdx !== -1) {
      setActiveStep(targetIdx);
      activeStepRef.current = targetIdx;
    }
    holdCounterRef.current = 0;
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
    lastCaptureTimeRef.current = Date.now();
    toast(`Sẵn sàng chụp lại góc "${ANGLES_CONFIG.find((a) => a.key === key)?.label}".`, { icon: '🔄' });
  };

  const handleRetakeAllAngles = () => {
    Object.values(capturedImagesRef.current).forEach((item) => revokePreviewUrl(item?.previewUrl));
    const emptyImages: Record<string, null> = {
      straight: null,
      left: null,
      right: null,
      up: null,
      down: null,
    };
    capturedImagesRef.current = emptyImages;
    setCapturedImages(emptyImages);
    setActiveStep(0);
    activeStepRef.current = 0;
    holdCounterRef.current = 0;
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
    lastCaptureTimeRef.current = Date.now();
    toast('Đã xóa tất cả 5 góc. Bắt đầu chụp lại từ góc 1 (Chính diện)!', { icon: '🔄' });
  };

  const handleManualUpload = (key: string, file: File | null) => {
    if (!file) return;
    revokePreviewUrl(capturedImagesRef.current[key]?.previewUrl);
    const previewUrl = URL.createObjectURL(file);
    const nextImages = {
      ...capturedImagesRef.current,
      [key]: { blob: file, previewUrl },
    };
    capturedImagesRef.current = nextImages;
    setCapturedImages(nextImages);
  };

  const handleRemoveAngle = (key: string) => {
    revokePreviewUrl(capturedImagesRef.current[key]?.previewUrl);
    const nextImages = { ...capturedImagesRef.current, [key]: null };
    capturedImagesRef.current = nextImages;
    setCapturedImages(nextImages);
    holdCounterRef.current = 0;
    holdStartTimeRef.current = null;
    smoothProgressRef.current = 0;
  };

  const handleSaveAllAngles = async (forceOverride = false) => {
    const validCount = Object.values(capturedImages).filter((item) => Boolean(item?.blob)).length;
    if (validCount === 0) {
      setErrorMsg('Vui lòng chụp hoặc tải lên ít nhất 1 góc khuôn mặt mới.');
      return;
    }

    if (!consentAgreed) {
      toast.error('Vui lòng tích chọn đồng ý điều khoản bảo vệ dữ liệu sinh trắc học theo Nghị định 13/2023/NĐ-CP.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setDuplicateConflict(null);

    try {
      const formData = new FormData();
      formData.append('ma_can_bo', currentEmployee.id || currentEmployee.email || currentEmployee.ma_can_bo);
      if (currentEmployee.ho_ten) formData.append('ho_ten', currentEmployee.ho_ten);
      formData.append('dong_y_thu_thap', 'true');
      if (forceOverride === true) {
        formData.append('ghi_de', 'true');
      }

      for (const [key, item] of Object.entries(capturedImages)) {
        if (!item?.blob) continue;
        const mimeType = String(item.blob.type || '').toLowerCase();
        const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
        formData.append(`image_${key}`, item.blob, `${key}.${ext}`);
      }

      const res = await faceApi.enrollMultiAngle(formData);

      if (res.success) {
        toast.success(res.message || `Đăng ký Face ID thành công cho ${currentEmployee.ho_ten}!`);
        audioFeedback.playSuccessChime();
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.5 } });

        void useAuthStore.getState().fetchMe().catch(() => {});

        if (onSuccess) onSuccess();

        if (canTestRecognition) {
          if (switchToTestTimerRef.current) clearTimeout(switchToTestTimerRef.current);
          switchToTestTimerRef.current = setTimeout(() => {
            switchToTestTimerRef.current = null;
            if (!isOpenRef.current) return;
            setMainMode('test');
            setTestResult(null);
            testStableCountRef.current = 0;
            isExecutingTestRef.current = false;
            toast.success('Chuyển sang kiểm thử: Hãy nhìn vào camera để kiểm tra AI nhận diện bạn!');
          }, 1200);
        } else {
          onClose();
        }
      } else {
        throw new Error(res.message || 'Lỗi khi lưu dữ liệu khuôn mặt.');
      }
    } catch (err: any) {
      const status = err.response?.status;
      const errCode = err.response?.data?.errorCode;
      const msg = err.response?.data?.message || err.message || 'Lỗi kết nối máy chủ.';
      if (status === 409 || errCode === 'USER_FACE_ALREADY_REGISTERED') {
        setDuplicateConflict({
          message: msg,
          ho_ten_trung: err.response?.data?.data?.ho_ten_trung,
        });
      }
      setErrorMsg(msg);
      audioFeedback.playWarningBeep();
      toast.error(msg, { duration: 6000 });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFace = async () => {
    const targetId = currentEmployee?.id;
    if (!targetId) return;
    if (!window.confirm(`Xác nhận xóa sạch dữ liệu sinh trắc học khuôn mặt của "${currentEmployee.ho_ten}" khỏi hệ thống theo Nghị định 13/2023/NĐ-CP?`)) {
      return;
    }

    try {
      setDeleting(true);
      const res = await faceApi.deleteFaceData(targetId);
      if (res.success) {
        toast.success(`Đã xóa sạch dữ liệu sinh trắc học của ${currentEmployee.ho_ten}`);
        try {
          useAuthStore.getState().fetchMe();
        } catch {}
        stopCamera();
        if (onSuccess) onSuccess();
        onClose();
      } else {
        toast.error(res.message || 'Không thể xóa dữ liệu khuôn mặt.');
      }
    } catch (err: any) {
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Không thể xóa dữ liệu khuôn mặt.';
      toast.error(errMsg);
    } finally {
      setDeleting(false);
    }
  };

  const switchToTestMode = () => {
    setMainMode('test');
    setTestResult(null);
    testStableCountRef.current = 0;
    isExecutingTestRef.current = false;
  };

  const switchToEnrollMode = () => {
    setMainMode('enroll');
    setTestResult(null);
  };

  const currentAngleObj = ANGLES_CONFIG[activeStep] || ANGLES_CONFIG[0];
  const capturedCount = Object.values(capturedImages).filter(Boolean).length;
  const allAnglesDone = ANGLES_CONFIG.every((a) => Boolean(capturedImages[a.key]?.previewUrl));
  const isCurrentAngleCaptured = Boolean(capturedImages[currentAngleObj.key]?.previewUrl);

  return {
    videoRef,
    canvasRef,
    overlayCanvasRef,
    authUser,
    canTestRecognition,
    activeStep,
    currentAngleObj,
    capturedImages,
    capturedCount,
    allAnglesDone,
    isCurrentAngleCaptured,
    stepSuccessFlash,
    initialWarmupSeconds,
    isCameraActive,
    currentDetectedPose,
    faceInFrame,
    autoScanEnabled,
    setAutoScanEnabled,
    submitting,
    deleting,
    errorMsg,
    duplicateConflict,
    tabMode,
    setTabMode,
    consentAgreed,
    setConsentAgreed,
    mainMode,
    testResult,
    isTestingRecognition,
    telemetry,
    executeTestRecognition,
    handleRetryTest,
    triggerCaptureCurrentAngle,
    handleSelectStep,
    handleRetakeCurrentAngle,
    handleRetakeSpecificAngle,
    handleRetakeAllAngles,
    handleManualUpload,
    handleRemoveAngle,
    handleSaveAllAngles,
    handleDeleteFace,
    switchToTestMode,
    switchToEnrollMode,
  };
}
