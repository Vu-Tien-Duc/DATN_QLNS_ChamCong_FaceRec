import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  captureVideoFrameBlob,
  performLivenessChallengeWithPolling,
} from '@/utils/thachThucLiveness.utils';
import type { DetectPoseResponse } from '@/services/khuonMat.api';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('thachThucLiveness.utils', () => {
  it('chụp ảnh webcam gốc không lật ngang theo mặc định để khớp pose_estimator 3D', async () => {
    const drawImage = vi.fn();
    const scale = vi.fn();
    const translate = vi.fn();
    const fakeBlob = new Blob(['frame'], { type: 'image/jpeg' });
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage, scale, translate })),
      toBlob: vi.fn((cb: (b: Blob | null) => void) => cb(fakeBlob)),
    };

    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') return fakeCanvas as unknown as HTMLCanvasElement;
      return origCreateElement(tagName);
    });

    const mockVideo = {
      readyState: 4,
      videoWidth: 640,
      videoHeight: 480,
    } as unknown as HTMLVideoElement;

    const blob = await captureVideoFrameBlob(mockVideo);
    expect(blob).toBe(fakeBlob);
    expect(translate).not.toHaveBeenCalled();
    expect(scale).not.toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalledWith(mockVideo, 0, 0, 640, 480);
  });

  it('polling chộp đúng frame STRAIGHT rồi TURN_LEFT ngay khi khớp và trả livenessTicket', async () => {
    const straightBlob = new Blob(['straight'], { type: 'image/jpeg' });
    const intermediateBlob = new Blob(['intermediate'], { type: 'image/jpeg' });
    const leftBlob = new Blob(['left'], { type: 'image/jpeg' });

    const captureFrame = vi
      .fn<() => Promise<Blob | null>>()
      .mockResolvedValueOnce(straightBlob)
      .mockResolvedValueOnce(intermediateBlob)
      .mockResolvedValueOnce(leftBlob);

    const detectPose = vi
      .fn<(b: Blob) => Promise<DetectPoseResponse>>()
      .mockResolvedValueOnce({ face_detected: true, faceCount: 1, pose: { pose: 'STRAIGHT', yaw_deg: 0, pitch_deg: 0, roll_deg: 0 } })
      .mockResolvedValueOnce({ face_detected: true, faceCount: 1, pose: { pose: 'STRAIGHT', yaw_deg: 2, pitch_deg: 0, roll_deg: 0 } })
      .mockResolvedValueOnce({ face_detected: true, faceCount: 1, pose: { pose: 'TURN_LEFT', yaw_deg: 18, pitch_deg: 0, roll_deg: 0 } });

    const getChallenge = vi.fn().mockResolvedValue({
      challenge: 'TURN_LEFT',
      challengeToken: 'signed-token-123',
      expiresInSeconds: 120,
    });

    const verifyChallenge = vi.fn().mockResolvedValue({
      passed: true,
      baselinePassed: true,
      baselinePose: 'STRAIGHT',
      detectedPose: 'TURN_LEFT',
      expectedChallenge: 'TURN_LEFT',
      livenessTicket: 'liveness-ticket-xyz',
    });

    const statusMessages: string[] = [];
    const result = await performLivenessChallengeWithPolling({
      captureFrame,
      detectPose,
      getChallenge,
      verifyChallenge,
      onStatus: (m) => statusMessages.push(m),
      pollIntervalMs: 1,
      baselineTimeoutMs: 500,
      challengeTimeoutMs: 500,
    });

    expect(result).toEqual({
      cancelled: false,
      livenessTicket: 'liveness-ticket-xyz',
      challenge: 'TURN_LEFT',
      baselineBlob: straightBlob,
      challengeBlob: leftBlob,
    });
    expect(verifyChallenge).toHaveBeenCalledWith(straightBlob, leftBlob, 'signed-token-123');
    expect(statusMessages.some((m) => m.includes('hiện thấy: nhìn thẳng'))).toBe(true);
  });

  it('báo lỗi rõ ràng kèm tư thế đang nhận diện khi hết thời gian thực hiện thử thách', async () => {
    const straightBlob = new Blob(['straight'], { type: 'image/jpeg' });
    const rightBlob = new Blob(['right'], { type: 'image/jpeg' });

    const captureFrame = vi
      .fn<() => Promise<Blob | null>>()
      .mockResolvedValueOnce(straightBlob)
      .mockResolvedValue(rightBlob);

    const detectPose = vi
      .fn<(b: Blob) => Promise<DetectPoseResponse>>()
      .mockResolvedValueOnce({ face_detected: true, faceCount: 1, pose: { pose: 'STRAIGHT', yaw_deg: 0, pitch_deg: 0, roll_deg: 0 } })
      .mockResolvedValue({ face_detected: true, faceCount: 1, pose: { pose: 'TURN_RIGHT', yaw_deg: -20, pitch_deg: 0, roll_deg: 0 } });

    const getChallenge = vi.fn().mockResolvedValue({
      challenge: 'TURN_LEFT',
      challengeToken: 'token-timeout',
      expiresInSeconds: 120,
    });
    const verifyChallenge = vi.fn();

    await expect(
      performLivenessChallengeWithPolling({
        captureFrame,
        detectPose,
        getChallenge,
        verifyChallenge,
        pollIntervalMs: 5,
        baselineTimeoutMs: 200,
        challengeTimeoutMs: 30,
      })
    ).rejects.toThrow(/hệ thống đang thấy: quay phải/i);

    expect(verifyChallenge).not.toHaveBeenCalled();
  });

  it('thoát êm khi người dùng đóng modal giữa chừng (isCancelled = true)', async () => {
    let cancelled = false;
    const captureFrame = vi.fn().mockResolvedValue(new Blob(['a'], { type: 'image/jpeg' }));
    const detectPose = vi.fn<() => Promise<DetectPoseResponse>>().mockImplementation(async () => {
      cancelled = true;
      return { face_detected: true, faceCount: 1, pose: { pose: 'STRAIGHT', yaw_deg: 0, pitch_deg: 0, roll_deg: 0 } };
    });
    const getChallenge = vi.fn();
    const verifyChallenge = vi.fn();

    const result = await performLivenessChallengeWithPolling({
      captureFrame,
      detectPose,
      getChallenge,
      verifyChallenge,
      isCancelled: () => cancelled,
      pollIntervalMs: 5,
    });

    expect(result).toEqual({ cancelled: true });
    expect(getChallenge).not.toHaveBeenCalled();
    expect(verifyChallenge).not.toHaveBeenCalled();
  });
});
