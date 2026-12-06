import type { DetectPoseResponse } from '@/services/khuonMat.api';
import type { LivenessChallengeResponse, LivenessVerifyResponse } from '@/services/chamCong.api';

export const LIVENESS_CHALLENGE_LABELS: Record<string, string> = {
  LOOK_UP: 'ngẩng mặt lên',
  LOOK_DOWN: 'cúi mặt xuống',
  TURN_LEFT: 'quay mặt sang trái',
  TURN_RIGHT: 'quay mặt sang phải',
};

export const POSE_LABELS_VI: Record<string, string> = {
  STRAIGHT: 'nhìn thẳng',
  TURN_LEFT: 'quay trái',
  TURN_RIGHT: 'quay phải',
  LOOK_UP: 'ngẩng lên',
  LOOK_DOWN: 'cúi xuống',
  NONE: 'chưa rõ tư thế',
};

export interface CaptureFrameOptions {
  /** Mặc định false để giữ nguyên ảnh webcam gốc (không lật ngang) khớp với thuật toán ước lượng góc đầu 3D phía backend/AI */
  mirror?: boolean;
  quality?: number;
}

export interface WaitForPoseOptions {
  targetPose: string;
  captureFrame: () => Promise<Blob | null>;
  detectPose: (blob: Blob) => Promise<DetectPoseResponse>;
  timeoutMs?: number;
  pollIntervalMs?: number;
  onProgress?: (info: { detectedPose: string; faceDetected: boolean; elapsedMs: number; timeoutMs: number }) => void;
  isCancelled?: () => boolean;
}

export type WaitForPoseResult =
  | { status: 'matched'; blob: Blob; detectedPose: string; offline?: boolean }
  | { status: 'timeout'; lastPose: string; faceDetected: boolean }
  | { status: 'cancelled' };

export interface PerformLivenessPollingOptions {
  captureFrame: () => Promise<Blob | null>;
  detectPose: (blob: Blob) => Promise<DetectPoseResponse>;
  getChallenge: () => Promise<LivenessChallengeResponse>;
  verifyChallenge: (
    baselineBlob: Blob,
    challengeBlob: Blob,
    challengeToken: string
  ) => Promise<LivenessVerifyResponse>;
  onStatus?: (message: string) => void;
  onChallengeStart?: (instruction: string, challenge: string) => void;
  isCancelled?: () => boolean;
  baselineTimeoutMs?: number;
  challengeTimeoutMs?: number;
  pollIntervalMs?: number;
}

export type PerformLivenessPollingResult =
  | {
      cancelled: false;
      livenessTicket: string;
      challenge: string;
      baselineBlob: Blob;
      challengeBlob: Blob;
    }
  | { cancelled: true };

const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Chụp 1 frame từ thẻ `<video>` dưới dạng JPEG Blob.
 * Lưu ý: KHÔNG lật ngang ảnh gửi AI (`mirror = false`), vì giao diện chỉ lật preview bằng CSS (`-scale-x-100`).
 */
export function captureVideoFrameBlob(
  video: HTMLVideoElement | null,
  options: CaptureFrameOptions = {}
): Promise<Blob | null> {
  const { mirror = false, quality = 0.92 } = options;
  return new Promise((resolve) => {
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return resolve(null);
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return resolve(null);

    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

/**
 * Chụp 1 frame từ `<video>` kèm dataUrl để hiển thị preview nếu cần.
 */
export function captureVideoFrameWithDataUrl(
  video: HTMLVideoElement | null,
  options: CaptureFrameOptions = {}
): Promise<{ blob: Blob; dataUrl: string } | null> {
  const { mirror = false, quality = 0.92 } = options;
  return new Promise((resolve) => {
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return resolve(null);
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return resolve(null);

    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    canvas.toBlob((blob) => {
      if (!blob) return resolve(null);
      resolve({ blob, dataUrl });
    }, 'image/jpeg', quality);
  });
}

/**
 * Chủ động polling `detectPose` theo chu kỳ ngắn để chộp đúng frame ngay khi người dùng xoay đúng tư thế.
 */
export async function waitForTargetPoseFrame({
  targetPose,
  captureFrame,
  detectPose,
  timeoutMs = 8000,
  pollIntervalMs = 260,
  onProgress,
  isCancelled,
}: WaitForPoseOptions): Promise<WaitForPoseResult> {
  const startedAt = Date.now();
  let lastPose = 'NONE';
  let lastFaceDetected = false;

  while (Date.now() - startedAt <= timeoutMs) {
    if (isCancelled?.()) return { status: 'cancelled' };

    const blob = await captureFrame();
    if (isCancelled?.()) return { status: 'cancelled' };

    if (blob) {
      try {
        const poseRes = await detectPose(blob);
        if (isCancelled?.()) return { status: 'cancelled' };

        if (poseRes?.offline) {
          return { status: 'matched', blob, detectedPose: targetPose, offline: true };
        }

        const faceDetected = Boolean(poseRes?.face_detected);
        const faceCount = typeof poseRes?.faceCount === 'number' ? poseRes.faceCount : faceDetected ? 1 : 0;
        const detectedPose = String(poseRes?.pose?.pose || 'NONE');

        lastFaceDetected = faceDetected;
        lastPose = detectedPose;

        if (faceDetected && faceCount === 1 && detectedPose === targetPose) {
          return { status: 'matched', blob, detectedPose };
        }

        onProgress?.({
          detectedPose,
          faceDetected,
          elapsedMs: Date.now() - startedAt,
          timeoutMs,
        });
      } catch {
        // Bỏ qua lỗi frame đơn lẻ khi polling
      }
    }

    const remainingMs = timeoutMs - (Date.now() - startedAt);
    if (remainingMs <= 0) break;
    await sleepMs(Math.min(pollIntervalMs, remainingMs));
  }

  if (isCancelled?.()) return { status: 'cancelled' };
  return { status: 'timeout', lastPose, faceDetected: lastFaceDetected };
}

/**
 * Quy trình Liveness Challenge đầy đủ:
 * 1. Polling lấy frame nhìn thẳng (`STRAIGHT`) rõ 1 khuôn mặt.
 * 2. Xin challenge HMAC ngẫu nhiên từ server.
 * 3. Polling liên tục tới khi người dùng đạt đúng tư thế yêu cầu (hoặc hết timeout).
 * 4. Gửi cặp ảnh baseline + challenge lên server cấp `livenessTicket`.
 */
export async function performLivenessChallengeWithPolling({
  captureFrame,
  detectPose,
  getChallenge,
  verifyChallenge,
  onStatus,
  onChallengeStart,
  isCancelled,
  baselineTimeoutMs = 4500,
  challengeTimeoutMs = 8500,
  pollIntervalMs = 260,
}: PerformLivenessPollingOptions): Promise<PerformLivenessPollingResult> {
  if (isCancelled?.()) return { cancelled: true };

  const baselineInstruction = 'Nhìn thẳng vào camera để bắt đầu xác thực người thật';
  onStatus?.(baselineInstruction);

  const baselineResult = await waitForTargetPoseFrame({
    targetPose: 'STRAIGHT',
    captureFrame,
    detectPose,
    timeoutMs: baselineTimeoutMs,
    pollIntervalMs,
    isCancelled,
    onProgress: ({ faceDetected, detectedPose }) => {
      if (!faceDetected) {
        onStatus?.(`${baselineInstruction} (chưa thấy rõ khuôn mặt)`);
      } else if (detectedPose && detectedPose !== 'STRAIGHT') {
        const label = POSE_LABELS_VI[detectedPose] || detectedPose;
        onStatus?.(`${baselineInstruction} (đang thấy: ${label})`);
      }
    },
  });

  if (baselineResult.status === 'cancelled') return { cancelled: true };
  if (baselineResult.status === 'timeout') {
    const hint = baselineResult.faceDetected
      ? `đang thấy tư thế "${POSE_LABELS_VI[baselineResult.lastPose] || baselineResult.lastPose}"`
      : 'chưa nhận diện được rõ 1 khuôn mặt';
    throw new Error(
      `Chưa ghi nhận được tư thế nhìn thẳng để xác thực Liveness (${hint}). Vui lòng nhìn thẳng vào camera và thử lại.`
    );
  }

  const { challenge, challengeToken } = await getChallenge();
  if (isCancelled?.()) return { cancelled: true };

  const instruction = `Vui lòng ${LIVENESS_CHALLENGE_LABELS[challenge] || 'thực hiện tư thế yêu cầu'}`;
  onStatus?.(instruction);
  onChallengeStart?.(instruction, challenge);

  const challengeResult = await waitForTargetPoseFrame({
    targetPose: challenge,
    captureFrame,
    detectPose,
    timeoutMs: challengeTimeoutMs,
    pollIntervalMs,
    isCancelled,
    onProgress: ({ faceDetected, detectedPose }) => {
      if (!faceDetected) {
        onStatus?.(`${instruction} (giữ khuôn mặt trong khung hình)`);
      } else {
        const label = POSE_LABELS_VI[detectedPose] || detectedPose;
        onStatus?.(`${instruction} (hiện thấy: ${label})`);
      }
    },
  });

  if (challengeResult.status === 'cancelled') return { cancelled: true };
  if (challengeResult.status === 'timeout') {
    const seenLabel = challengeResult.faceDetected
      ? POSE_LABELS_VI[challengeResult.lastPose] || challengeResult.lastPose
      : 'chưa thấy khuôn mặt';
    throw new Error(
      `Hết thời gian thực hiện thử thách "${instruction.toLowerCase()}" (hệ thống đang thấy: ${seenLabel}). Vui lòng thử lại.`
    );
  }

  onStatus?.('Đang đối chiếu xác thực người thật với máy chủ...');
  const livenessRes = await verifyChallenge(baselineResult.blob, challengeResult.blob, challengeToken);
  if (isCancelled?.()) return { cancelled: true };

  if (livenessRes && !livenessRes.baselinePassed) {
    throw new Error('Ảnh đầu tiên chưa ở tư thế nhìn thẳng. Vui lòng giữ mặt thẳng và thử lại.');
  }
  if (!livenessRes?.passed || !livenessRes?.livenessTicket) {
    const detectedLabel = livenessRes?.detectedPose
      ? POSE_LABELS_VI[livenessRes.detectedPose] || livenessRes.detectedPose
      : 'chưa đạt yêu cầu';
    throw new Error(
      `Chưa vượt qua thử thách ${instruction.toLowerCase()} (hệ thống ghi nhận: ${detectedLabel}). Vui lòng thử lại.`
    );
  }

  return {
    cancelled: false,
    livenessTicket: livenessRes.livenessTicket,
    challenge,
    baselineBlob: baselineResult.blob,
    challengeBlob: challengeResult.blob,
  };
}
