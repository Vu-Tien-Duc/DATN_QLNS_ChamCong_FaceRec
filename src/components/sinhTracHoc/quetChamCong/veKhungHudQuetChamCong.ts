import { getRoleLabel } from '@/utils/phanQuyen';

export interface AttendanceSuccessInfo {
  action: 'check-in' | 'check-out';
  snapshotUrl?: string;
  user: {
    ho_ten: string;
    email?: string;
    anh_dai_dien?: string | null;
    department?: string;
    role: string;
  };
  timeStr: string;
  dateStr: string;
  similarity?: number;
  status?: string;
  message: string;
}

export const getRoleBadgeStyle = (roleName: string) => {
  const name = String(roleName || '').toLowerCase();
  if (name.includes('admin') || name.includes('quản trị')) return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  if (name.includes('bgh') || name.includes('giám hiệu')) return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  if (name.includes('trưởng khoa') || name.includes('truong_khoa')) return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
  if (name.includes('phó khoa') || name.includes('pho_khoa')) return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40';
  if (name.includes('giảng viên') || name.includes('giang_vien')) return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
  if (name.includes('kế toán') || name.includes('ke_toan')) return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  return 'bg-slate-500/20 text-slate-300 border-slate-500/40';
};

export const extractRoleName = (roleRaw: any): string => {
  return getRoleLabel(roleRaw);
};

export interface DrawAttendanceHudParams {
  overlay: HTMLCanvasElement;
  targetBoxRef: React.MutableRefObject<{ x: number; y: number; width: number; height: number } | null>;
  currentBoxRef: React.MutableRefObject<{ x: number; y: number; width: number; height: number } | null>;
  targetLandmarksRef: React.MutableRefObject<any>;
  currentLandmarksRef: React.MutableRefObject<any>;
  scanLineYRef: React.MutableRefObject<number>;
  scanDirectionRef: React.MutableRefObject<number>;
  lastPoseInfoRef: React.MutableRefObject<{ icon: string; text: string }>;
  activeMode: 'check-in' | 'check-out';
  isFaceMismatch: boolean;
  showMesh: boolean;
  authUserFullName?: string;
}

/**
 * Vẽ HUD (Mesh 3D, Viền LERP, Laser Scan) trên canvas overlay
 */
export function drawSmoothAttendanceHUD({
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
  authUserFullName,
}: DrawAttendanceHudParams) {
  const ctx = overlay.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, overlay.width, overlay.height);

  const targetBox = targetBoxRef.current;
  if (!targetBox) {
    currentBoxRef.current = null;
    currentLandmarksRef.current = null;
    return;
  }

  // LERP 0.40
  if (!currentBoxRef.current) {
    currentBoxRef.current = { ...targetBox };
  } else {
    const lerp = 0.4;
    currentBoxRef.current.x += (targetBox.x - currentBoxRef.current.x) * lerp;
    currentBoxRef.current.y += (targetBox.y - currentBoxRef.current.y) * lerp;
    currentBoxRef.current.width += (targetBox.width - currentBoxRef.current.width) * lerp;
    currentBoxRef.current.height += (targetBox.height - currentBoxRef.current.height) * lerp;
  }

  const box = currentBoxRef.current;
  const isCheckIn = activeMode === 'check-in';
  const mainColor = isFaceMismatch ? '#ef4444' : isCheckIn ? '#10b981' : '#f59e0b';
  const glowColor = isFaceMismatch
    ? 'rgba(239, 68, 68, 0.45)'
    : isCheckIn
    ? 'rgba(16, 185, 129, 0.45)'
    : 'rgba(245, 158, 11, 0.45)';

  ctx.save();

  // 1. 3D Wireframe Mesh & Landmarks
  if (showMesh && targetLandmarksRef.current) {
    const tLm = targetLandmarksRef.current;
    if (!currentLandmarksRef.current) {
      currentLandmarksRef.current = {
        right_eye: { ...tLm.right_eye },
        left_eye: { ...tLm.left_eye },
        nose_tip: { ...tLm.nose_tip },
        mouth_right: { ...tLm.mouth_right },
        mouth_left: { ...tLm.mouth_left },
      };
    } else {
      const cLm = currentLandmarksRef.current;
      const lLerp = 0.45;
      ['right_eye', 'left_eye', 'nose_tip', 'mouth_right', 'mouth_left'].forEach((k) => {
        cLm[k].x += (tLm[k].x - cLm[k].x) * lLerp;
        cLm[k].y += (tLm[k].y - cLm[k].y) * lLerp;
      });
    }

    const lm = currentLandmarksRef.current;
    const re = lm.right_eye;
    const le = lm.left_eye;
    const nose = lm.nose_tip;
    const mr = lm.mouth_right;
    const ml = lm.mouth_left;

    const foreheadL = { x: box.x + box.width * 0.7, y: box.y + box.height * 0.1 };
    const foreheadR = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.1 };
    const foreheadMid = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.05 };
    const templeL = { x: box.x + box.width * 0.92, y: box.y + box.height * 0.28 };
    const templeR = { x: box.x + box.width * 0.08, y: box.y + box.height * 0.28 };
    const cheekL = { x: box.x + box.width * 0.88, y: box.y + box.height * 0.62 };
    const cheekR = { x: box.x + box.width * 0.12, y: box.y + box.height * 0.62 };
    const jawL = { x: box.x + box.width * 0.75, y: box.y + box.height * 0.9 };
    const jawR = { x: box.x + box.width * 0.25, y: box.y + box.height * 0.9 };
    const chin = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.98 };
    const noseBridge = { x: (re.x + le.x) / 2, y: (re.y + le.y) / 2 - box.height * 0.05 };

    const meshLines = [
      [foreheadMid, foreheadL],
      [foreheadMid, foreheadR],
      [foreheadL, templeL],
      [foreheadR, templeR],
      [templeL, cheekL],
      [templeR, cheekR],
      [cheekL, jawL],
      [cheekR, jawR],
      [jawL, chin],
      [jawR, chin],
      [foreheadL, le],
      [foreheadR, re],
      [foreheadMid, noseBridge],
      [templeL, le],
      [templeR, re],
      [re, le],
      [re, noseBridge],
      [le, noseBridge],
      [noseBridge, nose],
      [re, nose],
      [le, nose],
      [cheekL, ml],
      [cheekR, mr],
      [cheekL, nose],
      [cheekR, nose],
      [nose, mr],
      [nose, ml],
      [mr, ml],
      [mr, jawR],
      [ml, jawL],
      [mr, chin],
      [ml, chin],
    ];

    ctx.strokeStyle = isFaceMismatch ? 'rgba(239, 68, 68, 0.45)' : 'rgba(6, 182, 212, 0.45)';
    ctx.lineWidth = 1;
    meshLines.forEach(([p1, p2]) => {
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    });

    ctx.fillStyle = mainColor;
    [re, le, nose, mr, ml].forEach((pt) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // 2. Khung Bo Viền Bounding Box
  ctx.strokeStyle = mainColor;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 12;

  const cornerLen = Math.min(26, box.width * 0.18);
  ctx.beginPath();
  ctx.moveTo(box.x, box.y + cornerLen);
  ctx.lineTo(box.x, box.y);
  ctx.lineTo(box.x + cornerLen, box.y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(box.x + box.width - cornerLen, box.y);
  ctx.lineTo(box.x + box.width, box.y);
  ctx.lineTo(box.x + box.width, box.y + cornerLen);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(box.x + box.width, box.y + box.height - cornerLen);
  ctx.lineTo(box.x + box.width, box.y + box.height);
  ctx.lineTo(box.x + box.width - cornerLen, box.y + box.height);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(box.x + cornerLen, box.y + box.height);
  ctx.lineTo(box.x, box.y + box.height);
  ctx.lineTo(box.x, box.y + box.height - cornerLen);
  ctx.stroke();

  // 3. Laser Scan Animation Beam
  if (!scanLineYRef.current || scanLineYRef.current < box.y || scanLineYRef.current > box.y + box.height) {
    scanLineYRef.current = box.y;
  }
  scanLineYRef.current += 3.5 * scanDirectionRef.current;
  if (scanLineYRef.current >= box.y + box.height) {
    scanLineYRef.current = box.y + box.height;
    scanDirectionRef.current = -1;
  } else if (scanLineYRef.current <= box.y) {
    scanLineYRef.current = box.y;
    scanDirectionRef.current = 1;
  }

  const currentLaserY = scanLineYRef.current;
  const laserGradient = ctx.createLinearGradient(box.x, currentLaserY, box.x + box.width, currentLaserY);
  laserGradient.addColorStop(0, 'rgba(0, 255, 200, 0)');
  laserGradient.addColorStop(0.5, mainColor);
  laserGradient.addColorStop(1, 'rgba(0, 255, 200, 0)');

  ctx.strokeStyle = laserGradient;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = mainColor;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(box.x, currentLaserY);
  ctx.lineTo(box.x + box.width, currentLaserY);
  ctx.stroke();

  // 4. Floating Badge trên đầu
  const badgeH = 30;
  const badgeW = Math.max(210, box.width * 1.05);
  const badgeX = box.x + (box.width - badgeW) / 2;
  const badgeY = box.y - badgeH - 12;

  ctx.shadowBlur = 0;
  ctx.fillStyle = isFaceMismatch
    ? 'rgba(153, 27, 27, 0.95)'
    : isCheckIn
    ? 'rgba(6, 78, 59, 0.95)'
    : 'rgba(120, 53, 15, 0.95)';
  ctx.beginPath();
  // @ts-ignore
  if (ctx.roundRect) {
    // @ts-ignore
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
  } else {
    ctx.rect(badgeX, badgeY, badgeW, badgeH);
  }
  ctx.fill();

  ctx.strokeStyle = mainColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  const modeText = isCheckIn ? 'CHECK-IN' : 'CHECK-OUT';
  const badgeText = isFaceMismatch
    ? `⚠️ KHÔNG KHỚP: ${authUserFullName ? authUserFullName.toUpperCase() : 'CHỦ TÀI KHOẢN'}`
    : `🎯 ${modeText} • ${lastPoseInfoRef.current.text}`;
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 19);

  ctx.restore();
}
