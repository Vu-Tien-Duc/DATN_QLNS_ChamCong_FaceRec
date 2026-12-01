import React from 'react';
import { DetectPoseResponse } from '@/services/khuonMat.api';
import { audioFeedback } from '@/utils/amThanh';
import {
  ANGLES_CONFIG,
  HOLD_DURATION_MS,
  getFaceQualityStatus,
  checkAngleTargetMet,
  getDetailedGuidance,
} from './huongDanKhuonMat.helpers';

export interface CapturedAngleItem {
  blob: Blob | null;
  previewUrl: string;
  existingUrl?: string;
}

export interface FaceTestResult {
  success: boolean;
  khop_khuon_mat: boolean;
  message: string;
  do_tuong_dong?: number;
  do_tin_cay?: number;
  nguoi_dung_id?: string;
  nguoi_dung?: {
    id: string;
    ho_ten: string;
    email: string;
    vai_tro_chinh: string;
    anh_dai_dien?: string;
    ma_can_bo?: string;
    ten_phong_ban?: string;
  };
  errorCode?: string;
  latencyMs?: number;
}

export interface HudTelemetryState {
  yaw: number;
  pitch: number;
  roll: number;
  isTargetMet: boolean;
  progress: number;
  guidanceText: string;
}

export interface RenderRegistrationHudParams {
  overlay: HTMLCanvasElement;
  currentEmployeeId?: string;
  targetDataRef: React.MutableRefObject<DetectPoseResponse | null>;
  smoothBoxRef: React.MutableRefObject<{ x: number; y: number; width: number; height: number } | null>;
  smoothLandmarksRef: React.MutableRefObject<{
    re: { x: number; y: number };
    le: { x: number; y: number };
    nose: { x: number; y: number };
    mr: { x: number; y: number };
    ml: { x: number; y: number };
  } | null>;
  smoothYawRef: React.MutableRefObject<number>;
  smoothPitchRef: React.MutableRefObject<number>;
  smoothRollRef: React.MutableRefObject<number>;
  noFaceFramesRef: React.MutableRefObject<number>;
  holdStartTimeRef: React.MutableRefObject<number | null>;
  prevYawDegRef: React.MutableRefObject<number>;
  prevPitchDegRef: React.MutableRefObject<number>;
  lastTargetMetTimeRef: React.MutableRefObject<number>;
  smoothProgressRef: React.MutableRefObject<number>;
  lastTelemetryUpdateRef: React.MutableRefObject<number>;
  scanLineYRef: React.MutableRefObject<number>;
  scanDirectionRef: React.MutableRefObject<number>;
  activeStepRef: React.MutableRefObject<number>;
  mainModeRef: React.MutableRefObject<'enroll' | 'test'>;
  autoScanEnabledRef: React.MutableRefObject<boolean>;
  isCapturingRef: React.MutableRefObject<boolean>;
  isStepTransitioningRef: React.MutableRefObject<boolean>;
  initialWarmupRef: React.MutableRefObject<boolean>;
  capturedImagesRef: React.MutableRefObject<Record<string, CapturedAngleItem | null>>;
  hasAutoTestedRef: React.MutableRefObject<boolean>;
  isExecutingTestRef: React.MutableRefObject<boolean>;
  isTestingRecognitionRef: React.MutableRefObject<boolean>;
  testResultRef: React.MutableRefObject<FaceTestResult | null>;
  testStableCountRef: React.MutableRefObject<number>;
  setFaceInFrame: (v: boolean) => void;
  setCurrentDetectedPose: (v: string) => void;
  setTelemetry: React.Dispatch<React.SetStateAction<HudTelemetryState>>;
  executeTestRecognition: () => void;
  triggerCaptureCurrentAngle: () => void;
}

const lerp = (start: number, end: number, factor: number) => start + (end - start) * factor;

// Vẽ HUD khuôn mặt, lưới 5 mốc InsightFace và cập nhật telemetry 60 FPS bằng Lerp
export function renderRegistrationHudFrame({
  overlay,
  currentEmployeeId,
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
}: RenderRegistrationHudParams) {
  const ctx = overlay.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, overlay.width, overlay.height);

  const data = targetDataRef.current;

  if (!data || !data.face_detected || !data.bbox) {
    noFaceFramesRef.current++;
    if (noFaceFramesRef.current >= 4) {
      holdStartTimeRef.current = null;
    }
    smoothProgressRef.current = lerp(smoothProgressRef.current, 0, 0.2);

    const now = performance.now();
    if (now - lastTelemetryUpdateRef.current > 75) {
      lastTelemetryUpdateRef.current = now;
      setFaceInFrame(false);
      setCurrentDetectedPose('Không có mặt trong khung');
      setTelemetry((prev) => ({
        ...prev,
        isTargetMet: false,
        progress: 0,
        guidanceText: 'Đưa khuôn mặt vào giữa khung hình',
      }));
    }

    // Vẽ khung nét đứt mờ chuẩn vị trí mặc định
    const defBoxW = Math.round(overlay.width * 0.44);
    const defBoxH = Math.round(overlay.height * 0.58);
    const defBoxX = Math.round((overlay.width - defBoxW) / 2);
    const defBoxY = Math.round((overlay.height - defBoxH) / 2.2);

    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(defBoxX, defBoxY, defBoxW, defBoxH);
    ctx.restore();
    return;
  }

  noFaceFramesRef.current = 0;

  // Tỉ lệ scale từ 320x240 sang độ phân giải thực tế của camera (1280x720)
  const scaleX = overlay.width / 320;
  const scaleY = overlay.height / 240;

  const rawBox = data.bbox;
  const targetW = rawBox ? rawBox.width * scaleX : overlay.width * 0.44;
  const targetH = rawBox ? rawBox.height * scaleY : overlay.height * 0.58;
  const targetX = rawBox ? overlay.width - (rawBox.x * scaleX + targetW) : (overlay.width - targetW) / 2;
  const targetY = rawBox ? rawBox.y * scaleY : (overlay.height - targetH) / 2.2;

  // Nội suy vị trí Bounding Box mượt mà
  if (!smoothBoxRef.current) {
    smoothBoxRef.current = { x: targetX, y: targetY, width: targetW, height: targetH };
  } else {
    smoothBoxRef.current.x = lerp(smoothBoxRef.current.x, targetX, 0.35);
    smoothBoxRef.current.y = lerp(smoothBoxRef.current.y, targetY, 0.35);
    smoothBoxRef.current.width = lerp(smoothBoxRef.current.width, targetW, 0.35);
    smoothBoxRef.current.height = lerp(smoothBoxRef.current.height, targetH, 0.35);
  }

  const boxX = smoothBoxRef.current.x;
  const boxY = smoothBoxRef.current.y;
  const boxW = smoothBoxRef.current.width;
  const boxH = smoothBoxRef.current.height;
  const centerX = boxX + boxW / 2;

  // Nội suy các điểm Landmarks 5 điểm InsightFace
  const lm = data.landmarks;
  let targetRe = { x: boxX + boxW * 0.32, y: boxY + boxH * 0.38 };
  let targetLe = { x: boxX + boxW * 0.68, y: boxY + boxH * 0.38 };
  let targetNose = { x: boxX + boxW * 0.5, y: boxY + boxH * 0.58 };
  let targetMr = { x: boxX + boxW * 0.36, y: boxY + boxH * 0.76 };
  let targetMl = { x: boxX + boxW * 0.64, y: boxY + boxH * 0.76 };

  if (lm && lm.right_eye && lm.left_eye && lm.nose_tip) {
    targetRe = { x: overlay.width - lm.right_eye.x * scaleX, y: lm.right_eye.y * scaleY };
    targetLe = { x: overlay.width - lm.left_eye.x * scaleX, y: lm.left_eye.y * scaleY };
    targetNose = { x: overlay.width - lm.nose_tip.x * scaleX, y: lm.nose_tip.y * scaleY };
    if (lm.mouth_right) targetMr = { x: overlay.width - lm.mouth_right.x * scaleX, y: lm.mouth_right.y * scaleY };
    if (lm.mouth_left) targetMl = { x: overlay.width - lm.mouth_left.x * scaleX, y: lm.mouth_left.y * scaleY };
  }

  if (!smoothLandmarksRef.current) {
    smoothLandmarksRef.current = {
      re: { ...targetRe },
      le: { ...targetLe },
      nose: { ...targetNose },
      mr: { ...targetMr },
      ml: { ...targetMl },
    };
  } else {
    const sl = smoothLandmarksRef.current;
    sl.re.x = lerp(sl.re.x, targetRe.x, 0.35);
    sl.re.y = lerp(sl.re.y, targetRe.y, 0.35);
    sl.le.x = lerp(sl.le.x, targetLe.x, 0.35);
    sl.le.y = lerp(sl.le.y, targetLe.y, 0.35);
    sl.nose.x = lerp(sl.nose.x, targetNose.x, 0.35);
    sl.nose.y = lerp(sl.nose.y, targetNose.y, 0.35);
    sl.mr.x = lerp(sl.mr.x, targetMr.x, 0.35);
    sl.mr.y = lerp(sl.mr.y, targetMr.y, 0.35);
    sl.ml.x = lerp(sl.ml.x, targetMl.x, 0.35);
    sl.ml.y = lerp(sl.ml.y, targetMl.y, 0.35);
  }

  const re = smoothLandmarksRef.current.re;
  const le = smoothLandmarksRef.current.le;
  const nose = smoothLandmarksRef.current.nose;
  const mr = smoothLandmarksRef.current.mr;
  const ml = smoothLandmarksRef.current.ml;

  // Nội suy các góc xoay đầu (Yaw, Pitch, Roll)
  const tYaw = data.pose?.yaw_deg ?? 0;
  const tPitch = data.pose?.pitch_deg ?? 0;
  const tRoll = data.pose?.roll_deg ?? 0;
  smoothYawRef.current = lerp(smoothYawRef.current, tYaw, 0.35);
  smoothPitchRef.current = lerp(smoothPitchRef.current, tPitch, 0.35);
  smoothRollRef.current = lerp(smoothRollRef.current, tRoll, 0.35);

  const yawDeg = smoothYawRef.current;
  const pitchDeg = smoothPitchRef.current;
  const rollDeg = smoothRollRef.current;
  const pose = data.pose ? data.pose.pose : 'STRAIGHT';

  const currentStepIndex = activeStepRef.current;
  const currentAngle = ANGLES_CONFIG[currentStepIndex] || ANGLES_CONFIG[0];
  const isTestMode = mainModeRef.current === 'test';

  const allAnglesDone = ANGLES_CONFIG.every((a) => Boolean(capturedImagesRef.current[a.key]?.previewUrl));
  const currentAngleCaptured = Boolean(capturedImagesRef.current[currentAngle.key]?.previewUrl);
  const hasMultipleFaces = Number(data.faceCount || 1) > 1;
  const qualityStatus = getFaceQualityStatus(data.quality);
  const isQualityValid = qualityStatus.valid && !hasMultipleFaces;

  let isTargetMet = false;
  let targetProgress = 0;

  if (isTestMode) {
    targetProgress = 0;
    if (hasMultipleFaces || !isQualityValid) {
      testStableCountRef.current = 0;
    } else if (
      !hasAutoTestedRef.current &&
      !isExecutingTestRef.current &&
      !isTestingRecognitionRef.current &&
      !testResultRef.current
    ) {
      testStableCountRef.current += 1;
      if (testStableCountRef.current >= 15) {
        hasAutoTestedRef.current = true;
        executeTestRecognition();
      }
    }
  } else if (allAnglesDone || currentAngleCaptured) {
    targetProgress = 100;
    isTargetMet = true;
    holdStartTimeRef.current = null;
  } else if (!isQualityValid) {
    isTargetMet = false;
    holdStartTimeRef.current = null;
    targetProgress = 0;
  } else if (autoScanEnabledRef.current && !isCapturingRef.current && !isStepTransitioningRef.current && initialWarmupRef.current) {
    const isCurrentlyHolding = holdStartTimeRef.current !== null;
    isTargetMet = checkAngleTargetMet(currentStepIndex, pose, yawDeg, pitchDeg, isCurrentlyHolding);
    const now = performance.now();

    if (isTargetMet) {
      lastTargetMetTimeRef.current = now;

      if (!holdStartTimeRef.current) {
        holdStartTimeRef.current = now;
        prevYawDegRef.current = yawDeg;
        prevPitchDegRef.current = pitchDeg;
        audioFeedback.playFaceTargetedBeep();
      }

      prevYawDegRef.current = yawDeg;
      prevPitchDegRef.current = pitchDeg;

      const elapsed = now - holdStartTimeRef.current;
      targetProgress = Math.min(100, Math.round((elapsed / HOLD_DURATION_MS) * 100));

      if (targetProgress >= 100 && !isCapturingRef.current && !isStepTransitioningRef.current) {
        holdStartTimeRef.current = null;
        triggerCaptureCurrentAngle();
      }
    } else {
      const timeSinceMet = now - (lastTargetMetTimeRef.current || 0);
      if (holdStartTimeRef.current && timeSinceMet < 400) {
        isTargetMet = true;
        targetProgress = Math.min(99, Math.max(0, Math.round(smoothProgressRef.current)));
      } else {
        holdStartTimeRef.current = null;
        targetProgress = 0;
      }
    }
  } else {
    holdStartTimeRef.current = null;
    targetProgress = 0;
  }

  smoothProgressRef.current = lerp(smoothProgressRef.current, targetProgress, 0.3);
  const holdProgress = (allAnglesDone || currentAngleCaptured)
    ? 100
    : Math.min(100, Math.max(0, Math.round(smoothProgressRef.current)));

  const nowTime = performance.now();
  if (nowTime - lastTelemetryUpdateRef.current > 75) {
    lastTelemetryUpdateRef.current = nowTime;
    setFaceInFrame(true);

    let guidanceText = '';
    if (hasMultipleFaces) {
      guidanceText = '⚠️ Phát hiện nhiều khuôn mặt — vui lòng chỉ để 1 người trong khung hình';
    } else if (isTestMode) {
      if (isTestingRecognitionRef.current || isExecutingTestRef.current) {
        guidanceText = '⚡ Đang đối soát vector sinh trắc học với CSDL RAM FAISS...';
      } else if (testResultRef.current?.khop_khuon_mat) {
        const scoreVal = testResultRef.current.do_tuong_dong ?? testResultRef.current.do_tin_cay;
        guidanceText = `✓ Đã khớp nhận diện: ${testResultRef.current.nguoi_dung?.ho_ten || 'Cán bộ'}${scoreVal !== undefined ? ` (${Math.round(scoreVal * 100)}%)` : ''}`;
      } else if (testResultRef.current && !testResultRef.current.khop_khuon_mat) {
        guidanceText = '✕ Không tìm thấy khuôn mặt trùng khớp trong hệ thống';
      } else {
        guidanceText = '🎯 Hướng khuôn mặt vào khung hình để kiểm thử nhận diện';
      }
    } else if (allAnglesDone) {
      guidanceText = '🎉 Đã thu thập đủ 5/5 góc khuôn mặt! Hệ thống đã dừng tự động chụp';
    } else if (isStepTransitioningRef.current) {
      guidanceText = '✓ Đã chụp xong góc này! Chuẩn bị chuyển góc tiếp theo...';
    } else if (currentAngleCaptured) {
      guidanceText = `✓ Đã hoàn thành góc ${currentAngle.label}. Chọn góc khác hoặc bấm Chụp Lại`;
    } else {
      guidanceText = getDetailedGuidance(currentStepIndex, yawDeg, pitchDeg, isTargetMet, holdProgress).text;
    }

    setTelemetry({
      yaw: Math.round(yawDeg),
      pitch: Math.round(pitchDeg),
      roll: Math.round(rollDeg),
      isTargetMet: isTestMode ? Boolean(testResultRef.current?.khop_khuon_mat) : (allAnglesDone || currentAngleCaptured || isTargetMet),
      progress: holdProgress,
      guidanceText,
    });

    const poseMap: Record<string, { icon: string; text: string }> = {
      STRAIGHT: { icon: '👤', text: 'Chính diện' },
      TURN_LEFT: { icon: '👈', text: 'Nghiêng trái' },
      TURN_RIGHT: { icon: '👉', text: 'Nghiêng phải' },
      LOOK_UP: { icon: '👆', text: 'Ngước lên' },
      LOOK_DOWN: { icon: '👇', text: 'Cúi xuống' },
    };
    const currentPoseInfo = poseMap[pose] || { icon: '🎯', text: pose };
    setCurrentDetectedPose(`${currentPoseInfo.icon} ${currentPoseInfo.text} (${Math.round(yawDeg)}°, ${Math.round(pitchDeg)}°)`);
  }

  ctx.save();

  // 1. Khung ngắm 4 góc chuẩn sinh trắc học ArcFace
  const cornerLen = Math.min(26, boxW * 0.2);
  const isMatchedTargetUser = Boolean(
    testResultRef.current?.khop_khuon_mat &&
    (!currentEmployeeId || String(testResultRef.current.nguoi_dung?.id) === String(currentEmployeeId))
  );
  const testColor = testResultRef.current?.khop_khuon_mat
    ? (isMatchedTargetUser ? '#10b981' : '#f59e0b')
    : (isTestingRecognitionRef.current || isExecutingTestRef.current)
    ? '#f59e0b'
    : testResultRef.current
    ? '#ef4444'
    : '#06b6d4';
  const isSuccessBorder = allAnglesDone || currentAngleCaptured || isTargetMet;
  const enrollFrameColor = !isQualityValid && !allAnglesDone && !currentAngleCaptured
    ? '#f59e0b'
    : (isSuccessBorder ? '#10b981' : currentAngle.color);
  ctx.strokeStyle = isTestMode ? (!isQualityValid && !testResultRef.current ? '#f59e0b' : testColor) : enrollFrameColor;
  ctx.lineWidth = isTestMode ? 3.5 : (isSuccessBorder ? 3.5 : 2.5);
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = isTestMode ? 14 : (isSuccessBorder ? 14 : 8);

  ctx.beginPath();
  ctx.moveTo(boxX, boxY + cornerLen);
  ctx.lineTo(boxX, boxY);
  ctx.lineTo(boxX + cornerLen, boxY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(boxX + boxW - cornerLen, boxY);
  ctx.lineTo(boxX + boxW, boxY);
  ctx.lineTo(boxX + boxW, boxY + cornerLen);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(boxX + boxW, boxY + boxH - cornerLen);
  ctx.lineTo(boxX + boxW, boxY + boxH);
  ctx.lineTo(boxX + boxW - cornerLen, boxY + boxH);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(boxX + cornerLen, boxY + boxH);
  ctx.lineTo(boxX, boxY + boxH);
  ctx.lineTo(boxX, boxY + boxH - cornerLen);
  ctx.stroke();

  // 2. Lưới đo đạc Vector 3D & 5 Điểm Mốc Landmark Chuẩn InsightFace
  const foreheadMid = { x: (re.x + le.x) / 2, y: boxY + boxH * 0.1 };
  const noseBridge = { x: (re.x + le.x) / 2, y: (re.y + le.y) / 2 };
  const chin = { x: (mr.x + ml.x) / 2, y: boxY + boxH * 0.95 };
  const cheekR = { x: boxX + boxW * 0.12, y: boxY + boxH * 0.6 };
  const cheekL = { x: boxX + boxW * 0.88, y: boxY + boxH * 0.6 };

  const vectorLines = [
    [re, le],
    [re, nose], [le, nose],
    [foreheadMid, noseBridge],
    [noseBridge, nose],
    [nose, chin],
    [nose, mr], [nose, ml],
    [mr, ml],
    [mr, chin], [ml, chin],
    [cheekR, re], [cheekL, le],
    [cheekR, mr], [cheekL, ml],
  ];

  ctx.shadowBlur = 0;
  ctx.strokeStyle = isTargetMet ? 'rgba(16, 185, 129, 0.45)' : 'rgba(6, 182, 212, 0.4)';
  ctx.lineWidth = 1;
  vectorLines.forEach(([p1, p2]) => {
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  });

  // 3. Các điểm mốc Landmark phát sáng
  const landmarkPoints = [re, le, nose, mr, ml];
  landmarkPoints.forEach((pt) => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = isTargetMet ? '#10b981' : '#06b6d4';
    ctx.shadowColor = isTargetMet ? '#10b981' : '#06b6d4';
    ctx.shadowBlur = 8;
    ctx.fill();
  });

  // 4. Tia quét Laser Vector chạy dọc khuôn mặt
  if (!scanLineYRef.current || scanLineYRef.current < boxY || scanLineYRef.current > boxY + boxH) {
    scanLineYRef.current = boxY;
  }
  const scanSpeed = isTargetMet ? 5 : 3;
  scanLineYRef.current += scanSpeed * (scanDirectionRef.current || 1);
  if (scanLineYRef.current >= boxY + boxH) {
    scanLineYRef.current = boxY + boxH;
    scanDirectionRef.current = -1;
  } else if (scanLineYRef.current <= boxY) {
    scanLineYRef.current = boxY;
    scanDirectionRef.current = 1;
  }

  const currentLaserY = scanLineYRef.current;
  const laserGradient = ctx.createLinearGradient(boxX, currentLaserY, boxX + boxW, currentLaserY);
  laserGradient.addColorStop(0, 'rgba(6, 182, 212, 0)');
  laserGradient.addColorStop(0.5, isTargetMet ? '#10b981' : '#06b6d4');
  laserGradient.addColorStop(1, 'rgba(6, 182, 212, 0)');

  ctx.strokeStyle = laserGradient;
  ctx.lineWidth = isTargetMet ? 3 : 2;
  ctx.shadowColor = isTargetMet ? '#10b981' : '#06b6d4';
  ctx.shadowBlur = isTargetMet ? 12 : 8;
  ctx.beginPath();
  ctx.moveTo(boxX, currentLaserY);
  ctx.lineTo(boxX + boxW, currentLaserY);
  ctx.stroke();

  // 5. Thước đo Vector Telemetry nhỏ phía dưới
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  const tagW = 185;
  const tagH = 20;
  const tagX = centerX - tagW / 2;
  const tagY = boxY + boxH + 8;
  ctx.beginPath();
  // @ts-ignore
  if (ctx.roundRect) {
    // @ts-ignore
    ctx.roundRect(tagX, tagY, tagW, tagH, 6);
  } else {
    ctx.rect(tagX, tagY, tagW, tagH);
  }
  ctx.fill();
  ctx.strokeStyle = isTargetMet ? 'rgba(16, 185, 129, 0.5)' : 'rgba(6, 182, 212, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = isTargetMet ? '#34d399' : '#38bdf8';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  const tagPoseText = isTargetMet
    ? `ARCFACE 512D: KHÓA VECTOR (${holdProgress}%)`
    : `ARCFACE 512D | ${Math.round(yawDeg)}°`;
  ctx.fillText(tagPoseText, tagX + tagW / 2, tagY + 14);

  // 6. Floating Badge chỉ dẫn ngay trên trán
  const badgeW = Math.max(240, boxW * 1.05);
  const badgeH = 32;
  const badgeX = centerX - badgeW / 2;
  const badgeY = Math.max(10, boxY - badgeH - 12);

  ctx.shadowBlur = 0;
  let badgeText = '';
  let badgeBg = 'rgba(15, 23, 42, 0.88)';
  let badgeBorder = currentAngle.color;

  if (isTestMode) {
    if (isTestingRecognitionRef.current || isExecutingTestRef.current) {
      badgeText = '⚡ ĐANG ĐỐI SOÁT AI...';
      badgeBg = 'rgba(120, 53, 15, 0.95)';
      badgeBorder = '#f59e0b';
    } else if (testResultRef.current?.khop_khuon_mat) {
      if (isMatchedTargetUser) {
        badgeText = `✓ KHỚP: ${(testResultRef.current.nguoi_dung?.ho_ten || 'HỢP LỆ').toUpperCase()}`;
        badgeBg = 'rgba(6, 95, 70, 0.95)';
        badgeBorder = '#10b981';
      } else {
        badgeText = `⚠️ KHUÔN MẶT CỦA: ${(testResultRef.current.nguoi_dung?.ho_ten || 'NHÂN SỰ KHÁC').toUpperCase()}`;
        badgeBg = 'rgba(180, 83, 9, 0.95)';
        badgeBorder = '#f59e0b';
      }
    } else if (testResultRef.current && !testResultRef.current.khop_khuon_mat) {
      badgeText = '✕ KHÔNG TRÙNG KHỚP';
      badgeBg = 'rgba(153, 27, 27, 0.95)';
      badgeBorder = '#ef4444';
    } else if (!isQualityValid) {
      badgeText = hasMultipleFaces ? '⚠️ NHIỀU KHUÔN MẶT' : qualityStatus.shortLabel;
      badgeBg = 'rgba(120, 53, 15, 0.95)';
      badgeBorder = '#f59e0b';
    } else {
      badgeText = '🎯 HƯỚNG MẶT ĐỂ KIỂM THỬ';
      badgeBg = 'rgba(15, 23, 42, 0.9)';
      badgeBorder = '#06b6d4';
    }
  } else {
    const isBadgeSuccess = allAnglesDone || currentAngleCaptured || isTargetMet;
    badgeBg = (allAnglesDone || currentAngleCaptured)
      ? 'rgba(6, 95, 70, 0.95)'
      : !isQualityValid
        ? 'rgba(120, 53, 15, 0.95)'
        : (isTargetMet ? 'rgba(6, 95, 70, 0.95)' : 'rgba(15, 23, 42, 0.88)');
    badgeBorder = isBadgeSuccess ? '#10b981' : (!isQualityValid ? '#f59e0b' : currentAngle.color);

    if (allAnglesDone) {
      badgeText = '🎉 ĐÃ ĐỦ 5/5 GÓC (DỪNG CHỤP)';
    } else if (isStepTransitioningRef.current) {
      badgeText = '✓ ĐÃ LƯU ẢNH! CHUẨN BỊ GÓC TIẾP...';
      badgeBg = 'rgba(6, 95, 70, 0.95)';
      badgeBorder = '#10b981';
    } else if (currentAngleCaptured) {
      badgeText = `✓ ĐÃ KHÓA VECTOR GÓC ${currentAngle.label.split('. ')[1].toUpperCase()}`;
    } else if (!isQualityValid) {
      badgeText = hasMultipleFaces ? '⚠️ NHIỀU KHUÔN MẶT' : qualityStatus.shortLabel;
    } else if (isTargetMet) {
      if (holdProgress >= 100) {
        badgeText = `✓ ĐÃ TRÍCH XUẤT XONG (100%)`;
      } else if (holdProgress >= 65) {
        badgeText = `🧬 CỐ ĐỊNH SINH TRẮC HỌC (${holdProgress}%)`;
      } else if (holdProgress >= 25) {
        badgeText = `⚡ ĐANG KHÓA VECTOR 512D (${holdProgress}%)`;
      } else {
        badgeText = `🎯 ĐÃ ĐÚNG GÓC - GIỮ YÊN (${holdProgress}%)`;
      }
    } else {
      badgeText = `🎯 Cần: ${currentAngle.label}`;
    }
  }

  ctx.fillStyle = badgeBg;
  ctx.beginPath();
  // @ts-ignore
  if (ctx.roundRect) {
    // @ts-ignore
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 8);
  } else {
    ctx.rect(badgeX, badgeY, badgeW, badgeH);
  }
  ctx.fill();

  ctx.strokeStyle = badgeBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 20);

  // 7. Thanh tiến trình giữ ổn định
  if (!isTestMode && !allAnglesDone && !currentAngleCaptured && holdProgress > 0) {
    const barW = badgeW;
    const barH = 4;
    const barX = badgeX;
    const barY = badgeY + badgeH + 3;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(barX, barY, barW, barH);

    ctx.fillStyle = '#10b981';
    ctx.shadowColor = '#10b981';
    ctx.shadowBlur = 8;
    ctx.fillRect(barX, barY, (barW * holdProgress) / 100, barH);
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}
