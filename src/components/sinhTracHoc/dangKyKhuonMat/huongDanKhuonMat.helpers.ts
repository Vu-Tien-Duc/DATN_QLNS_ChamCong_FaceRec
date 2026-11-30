import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Target,
} from 'lucide-react';

export interface AngleConfigItem {
  key: string;
  label: string;
  poseReq: string;
  desc: string;
  instruction: string;
  tip: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

export const ANGLES_CONFIG: AngleConfigItem[] = [
  {
    key: 'straight',
    label: '1. Chính Diện',
    poseReq: 'STRAIGHT',
    desc: 'Nhìn thẳng vào camera',
    instruction: 'Hãy giữ đầu thẳng, nhìn trực diện vào camera',
    tip: 'Nhìn trực diện vào ống kính, giữ khuôn mặt cân đối ở giữa khung hình.',
    icon: Target,
    color: '#06b6d4',
  },
  {
    key: 'left',
    label: '2. Nghiêng Trái',
    poseReq: 'TURN_LEFT',
    desc: 'Từ từ quay mặt sang bên trái',
    instruction: 'Xoay đầu sang phía bên trái của bạn',
    tip: 'Từ từ quay đầu sang bên trái khoảng 15° - 25° và giữ yên trong 1 giây.',
    icon: ArrowLeft,
    color: '#818cf8',
  },
  {
    key: 'right',
    label: '3. Nghiêng Phải',
    poseReq: 'TURN_RIGHT',
    desc: 'Từ từ quay mặt sang bên phải',
    instruction: 'Xoay đầu sang phía bên phải của bạn',
    tip: 'Từ từ quay đầu sang bên phải khoảng 15° - 25° và giữ yên trong 1 giây.',
    icon: ArrowRight,
    color: '#a78bfa',
  },
  {
    key: 'up',
    label: '4. Ngước Lên',
    poseReq: 'LOOK_UP',
    desc: 'Hơi ngước cằm lên phía trên',
    instruction: 'Hơi nâng cằm hướng lên phía trên',
    tip: 'Nâng nhẹ cằm hướng lên khoảng 8° - 20° và giữ yên trong 1 giây.',
    icon: ArrowUp,
    color: '#f59e0b',
  },
  {
    key: 'down',
    label: '5. Cúi Xuống',
    poseReq: 'LOOK_DOWN',
    desc: 'Hơi cúi đầu nhẹ xuống dưới',
    instruction: 'Hơi hạ cằm cúi nhẹ hướng xuống dưới',
    tip: 'Hơi cúi cằm xuống khoảng 7° - 18° và giữ yên trong 1 giây.',
    icon: ArrowDown,
    color: '#10b981',
  },
];

export const REQUIRED_HOLD_FRAMES = 4; // Giữ để tương thích
export const HOLD_DURATION_MS = 1000; // Giữ ổn định liên tục 1.0 giây: Thời gian thực tế chuẩn để trích xuất đầy đủ 512D ArcFace vector và ảnh HD sắc nét

export function getFaceQualityStatus(quality: any): { valid: boolean; shortLabel: string; message: string } {
  if (!quality || typeof quality !== 'object') {
    return { valid: true, shortLabel: '', message: '' };
  }
  if (quality.valid !== false) {
    return { valid: true, shortLabel: '', message: '' };
  }
  const reason = Array.isArray(quality.reasons) && quality.reasons.length > 0
    ? String(quality.reasons[0])
    : 'Chất lượng ảnh chưa đạt chuẩn nhận diện';
  let shortLabel = '⚠️ ẢNH CHƯA ĐẠT CHUẨN';
  if (reason.toLowerCase().includes('tối') || reason.toLowerCase().includes('ngược sáng')) {
    shortLabel = '⚠️ THIẾU SÁNG / NGƯỢC SÁNG';
  } else if (reason.toLowerCase().includes('chói') || reason.toLowerCase().includes('lóa')) {
    shortLabel = '⚠️ ÁNH SÁNG QUÁ CHÓI';
  } else if (reason.toLowerCase().includes('mờ') || reason.toLowerCase().includes('tương phản')) {
    shortLabel = '⚠️ ẢNH BỊ MỜ / THIẾU NÉT';
  } else if (reason.toLowerCase().includes('nhỏ') || reason.toLowerCase().includes('xa')) {
    shortLabel = '⚠️ ĐƯA MẶT LẠI GẦN HƠN';
  }
  return { valid: false, shortLabel, message: reason };
}

export function checkAngleTargetMet(
  stepIndex: number,
  _pose: string,
  yawDeg: number,
  pitchDeg: number,
  isHolding = false
): boolean {
  switch (stepIndex) {
    case 0: { // 1. Chính diện (Nhìn thẳng vào camera)
      const maxStraight = isHolding ? 9.0 : 7.5;
      return Math.abs(yawDeg) <= maxStraight && Math.abs(pitchDeg) <= maxStraight;
    }

    case 1: { // 2. Nghiêng Trái (Quay sang bên trái của bạn: yawDeg > 0)
      const minLeft = isHolding ? 8.0 : 10.5;
      return yawDeg >= minLeft && yawDeg <= 45.0 && Math.abs(pitchDeg) <= 25.0;
    }

    case 2: { // 3. Nghiêng Phải (Quay sang bên phải của bạn: yawDeg < 0)
      const minRight = isHolding ? -8.0 : -10.5;
      return yawDeg <= minRight && yawDeg >= -45.0 && Math.abs(pitchDeg) <= 25.0;
    }

    case 3: { // 4. Ngước Lên (Nâng cằm hướng lên trên: pitchDeg > 0)
      const minUp = isHolding ? 4.8 : 6.2;
      return pitchDeg >= minUp && pitchDeg <= 40.0 && Math.abs(yawDeg) <= 25.0;
    }

    case 4: { // 5. Cúi Xuống (Hạ cằm cúi nhẹ xuống dưới: pitchDeg < 0)
      const minDown = isHolding ? -4.8 : -6.2;
      return pitchDeg <= minDown && pitchDeg >= -40.0 && Math.abs(yawDeg) <= 25.0;
    }

    default:
      return false;
  }
}

export function getDetailedGuidance(stepIndex: number, yaw: number, pitch: number, isTargetMet: boolean, holdProgress: number) {
  if (isTargetMet) {
    if (holdProgress >= 100) {
      return { text: '✓ Đã khóa góc! Đang chụp...', status: 'holding' };
    }
    if (holdProgress >= 70) {
      return { text: `🧬 Giữ nguyên tư thế... (${holdProgress}%)`, status: 'holding' };
    }
    if (holdProgress >= 30) {
      return { text: `⚡ Đang quét vector... (${holdProgress}%)`, status: 'holding' };
    }
    return { text: `🎯 Đã đúng góc! Giữ yên tư thế (${holdProgress}%)`, status: 'holding' };
  }

  switch (stepIndex) {
    case 0:
      if (Math.abs(yaw) > 7.5) return { text: yaw > 0 ? '👈 Xoay nhẹ lại về chính diện' : '👉 Xoay nhẹ lại về chính diện', status: 'adjusting' };
      if (pitch > 7.5) return { text: '👇 Hạ nhẹ cằm xuống', status: 'adjusting' };
      if (pitch < -7.5) return { text: '👆 Nâng nhẹ cằm lên', status: 'adjusting' };
      return { text: '👤 Nhìn thẳng trực diện vào camera', status: 'guiding' };

    case 1:
      if (yaw < 5) return { text: '👈 Từ từ quay mặt sang bên trái của bạn (~15°)', status: 'guiding' };
      if (yaw < 10.5) return { text: '👈 Sắp đạt rồi! Quay sang trái thêm chút nữa...', status: 'adjusting' };
      if (yaw > 45) return { text: '👉 Quay hơi nhiều quá rồi, quay lại một chút', status: 'adjusting' };
      return { text: '👈 Quay mặt sang phía bên trái của bạn', status: 'guiding' };

    case 2:
      if (yaw > -5) return { text: '👉 Từ từ quay mặt sang bên phải của bạn (~15°)', status: 'guiding' };
      if (yaw > -10.5) return { text: '👉 Sắp đạt rồi! Quay sang phải thêm chút nữa...', status: 'adjusting' };
      if (yaw < -45) return { text: '👈 Quay hơi nhiều quá, quay lại một chút', status: 'adjusting' };
      return { text: '👉 Quay mặt sang phía bên phải của bạn', status: 'guiding' };

    case 3:
      if (pitch < 3) return { text: '👆 Hơi ngước cằm lên trên (~10°)', status: 'guiding' };
      if (pitch < 6.2) return { text: '👆 Nâng cằm lên thêm một chút nữa...', status: 'adjusting' };
      if (pitch > 40) return { text: '👇 Ngước hơi cao quá, hạ cằm xuống một chút', status: 'adjusting' };
      return { text: '👆 Nâng cằm hướng lên phía trên', status: 'guiding' };

    case 4:
      if (pitch > -2) return { text: '👇 Cúi đầu / hạ cằm nhẹ xuống dưới (~10°)', status: 'guiding' };
      if (pitch > -6.2) return { text: '👇 Hạ cằm xuống thêm chút nữa...', status: 'adjusting' };
      if (pitch < -40) return { text: '👆 Cúi hơi sâu quá, nâng cằm lên một chút', status: 'adjusting' };
      return { text: '👇 Hơi cúi đầu nhẹ xuống dưới', status: 'guiding' };

    default:
      return { text: 'Đưa khuôn mặt vào khung hình', status: 'guiding' };
  }
}
