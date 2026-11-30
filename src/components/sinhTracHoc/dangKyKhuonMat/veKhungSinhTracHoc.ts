import { AngleConfigItem } from './huongDanKhuonMat.helpers';

interface Point2D {
  x: number;
  y: number;
}

export interface DrawBiometricHudCanvasParams {
  ctx: CanvasRenderingContext2D;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  centerX: number;
  re: Point2D;
  le: Point2D;
  nose: Point2D;
  mr: Point2D;
  ml: Point2D;
  yawDeg: number;
  holdProgress: number;
  isTargetMet: boolean;
  isTestMode: boolean;
  isTestingBusy: boolean;
  testResult: any;
  isMatchedTargetUser: boolean;
  allAnglesDone: boolean;
  currentAngleCaptured: boolean;
  isStepTransitioning: boolean;
  isQualityValid: boolean;
  hasMultipleFaces: boolean;
  qualityShortLabel: string;
  currentAngle: AngleConfigItem;
  currentLaserY: number;
}

// Vẽ khung HUD 4 góc, lưới 5 điểm mốc InsightFace, tia laser và floating badge sinh trắc học
export function drawBiometricHudCanvas({
  ctx,
  boxX,
  boxY,
  boxW,
  boxH,
  centerX,
  re,
  le,
  nose,
  mr,
  ml,
  yawDeg,
  holdProgress,
  isTargetMet,
  isTestMode,
  isTestingBusy,
  testResult,
  isMatchedTargetUser,
  allAnglesDone,
  currentAngleCaptured,
  isStepTransitioning,
  isQualityValid,
  hasMultipleFaces,
  qualityShortLabel,
  currentAngle,
  currentLaserY,
}: DrawBiometricHudCanvasParams) {
  ctx.save();

  // 1. Khung ngắm 4 góc chuẩn sinh trắc học ArcFace (Sci-Fi Biometric Corner Brackets)
  const cornerLen = Math.min(26, boxW * 0.2);
  const testColor = testResult?.khop_khuon_mat
    ? (isMatchedTargetUser ? '#10b981' : '#f59e0b')
    : isTestingBusy
    ? '#f59e0b'
    : testResult
    ? '#ef4444'
    : '#06b6d4';
  const isSuccessBorder = allAnglesDone || currentAngleCaptured || isTargetMet;
  const enrollFrameColor = !isQualityValid && !allAnglesDone && !currentAngleCaptured
    ? '#f59e0b'
    : (isSuccessBorder ? '#10b981' : currentAngle.color);
  ctx.strokeStyle = isTestMode ? (!isQualityValid && !testResult ? '#f59e0b' : testColor) : enrollFrameColor;
  ctx.lineWidth = isTestMode ? 3.5 : (isSuccessBorder ? 3.5 : 2.5);
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = isTestMode ? 14 : (isSuccessBorder ? 14 : 8);

  // Góc trên-trái
  ctx.beginPath();
  ctx.moveTo(boxX, boxY + cornerLen);
  ctx.lineTo(boxX, boxY);
  ctx.lineTo(boxX + cornerLen, boxY);
  ctx.stroke();

  // Góc trên-phải
  ctx.beginPath();
  ctx.moveTo(boxX + boxW - cornerLen, boxY);
  ctx.lineTo(boxX + boxW, boxY);
  ctx.lineTo(boxX + boxW, boxY + cornerLen);
  ctx.stroke();

  // Góc dưới-phải
  ctx.beginPath();
  ctx.moveTo(boxX + boxW, boxY + boxH - cornerLen);
  ctx.lineTo(boxX + boxW, boxY + boxH);
  ctx.lineTo(boxX + boxW - cornerLen, boxY + boxH);
  ctx.stroke();

  // Góc dưới-trái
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
    if (isTestingBusy) {
      badgeText = '⚡ ĐANG ĐỐI SOÁT AI...';
      badgeBg = 'rgba(120, 53, 15, 0.95)';
      badgeBorder = '#f59e0b';
    } else if (testResult?.khop_khuon_mat) {
      if (isMatchedTargetUser) {
        badgeText = `✓ KHỚP: ${(testResult.nguoi_dung?.ho_ten || 'HỢP LỆ').toUpperCase()}`;
        badgeBg = 'rgba(6, 95, 70, 0.95)';
        badgeBorder = '#10b981';
      } else {
        badgeText = `⚠️ KHUÔN MẶT CỦA: ${(testResult.nguoi_dung?.ho_ten || 'NHÂN SỰ KHÁC').toUpperCase()}`;
        badgeBg = 'rgba(180, 83, 9, 0.95)';
        badgeBorder = '#f59e0b';
      }
    } else if (testResult && !testResult.khop_khuon_mat) {
      badgeText = '✕ KHÔNG TRÙNG KHỚP';
      badgeBg = 'rgba(153, 27, 27, 0.95)';
      badgeBorder = '#ef4444';
    } else if (!isQualityValid) {
      badgeText = hasMultipleFaces ? '⚠️ NHIỀU KHUÔN MẶT' : qualityShortLabel;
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
    } else if (isStepTransitioning) {
      badgeText = '✓ ĐÃ LƯU ẢNH! CHUẨN BỊ GÓC TIẾP...';
      badgeBg = 'rgba(6, 95, 70, 0.95)';
      badgeBorder = '#10b981';
    } else if (currentAngleCaptured) {
      badgeText = `✓ ĐÃ KHÓA VECTOR GÓC ${currentAngle.label.split('. ')[1].toUpperCase()}`;
    } else if (!isQualityValid) {
      badgeText = hasMultipleFaces ? '⚠️ NHIỀU KHUÔN MẶT' : qualityShortLabel;
    } else if (isTargetMet) {
      if (holdProgress >= 100) {
        badgeText = '✓ ĐÃ TRÍCH XUẤT XONG (100%)';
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

  // 7. Thanh tiến trình giữ ổn định dưới floating badge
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
