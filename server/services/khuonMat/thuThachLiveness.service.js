// Tạo, ký HMAC và xác thực thử thách Liveness 3D chống giả mạo ảnh tĩnh
const crypto = require('crypto');
const { createCacheAdapter } = require('../../seams/cache.seam');
const defaultFaceService = require('./ketNoiDichVuKhuonMat');
const { ServiceError } = require('../../utils/thoiGianChamCong.utils');

const LIVENESS_CHALLENGES = ['LOOK_UP', 'LOOK_DOWN', 'TURN_LEFT', 'TURN_RIGHT'];
const FALLBACK_LIVENESS_SECRET = crypto.randomBytes(32).toString('hex');
const POSE_SYNONYMS = {
  LOOK_UP: ['LOOK_UP', 'UP', 'NGUA', 'NGUOC'],
  LOOK_DOWN: ['LOOK_DOWN', 'DOWN', 'CUI'],
  TURN_LEFT: ['TURN_LEFT', 'LEFT', 'TRAI', 'QUAY_TRAI'],
  TURN_RIGHT: ['TURN_RIGHT', 'RIGHT', 'PHAI', 'QUAY_PHAI'],
  STRAIGHT: ['STRAIGHT', 'FRONT', 'CENTER', 'CHINH_DIEN'],
};

// Kiểm tra tư thế khuôn mặt từ AI có khớp với yêu cầu thử thách liveness
const normalizePoseMatchesChallenge = (challenge, poseRes) => {
  if (!challenge) return Boolean(poseRes?.face_detected ?? true);
  const rawPoseObj = poseRes?.pose || poseRes?.data?.pose;
  const candidates = [
    poseRes?.detectedPose,
    typeof rawPoseObj === 'string' ? rawPoseObj : rawPoseObj?.pose_en,
    typeof rawPoseObj === 'object' ? rawPoseObj?.pose : null,
    typeof rawPoseObj === 'object' ? rawPoseObj?.pose_vi : null,
  ]
    .filter(Boolean)
    .map((val) => String(val).trim().toUpperCase());

  const acceptedTokens = POSE_SYNONYMS[challenge] || [challenge];
  return candidates.some((cand) => acceptedTokens.some((tok) => cand === tok || cand.includes(tok)));
};

const createLivenessChallengeService = ({
  cache = createCacheAdapter(),
  faceClient = defaultFaceService,
  getEnv = () => process.env,
} = {}) => {
  const getLivenessSecret = () => {
    const env = getEnv() || {};
    return env.JWT_SECRET || env.QR_SECRET || FALLBACK_LIVENESS_SECRET;
  };

  const assertLivenessStorageAvailable = () => {
    const env = getEnv() || {};
    if (env.NODE_ENV === 'production' && !cache.isReady()) {
      throw new ServiceError(
        'Dịch vụ lưu trữ xác thực Liveness chưa sẵn sàng. Vui lòng thử lại sau.',
        503,
        'LIVENESS_STORAGE_UNAVAILABLE'
      );
    }
  };

  // Ký payload thử thách/vé Liveness bằng HMAC-SHA256 kèm mã hóa base64url
  const signPayload = (payloadObj) => {
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const sig = crypto.createHmac('sha256', getLivenessSecret()).update(payloadB64).digest('hex');
    return `${payloadB64}.${sig}`;
  };

  // Xác minh chữ ký HMAC-SHA256 bằng crypto.timingSafeEqual (chống Timing Attack) rồi giải mã payload
  const verifySignedPayload = (token, invalidMessage, errorCode = null) => {
    if (!token || !token.includes('.')) {
      throw new ServiceError(invalidMessage, 400, errorCode);
    }
    const [payloadB64, sig] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', getLivenessSecret()).update(payloadB64).digest('hex');
    const sigBuf = Buffer.from(sig || '');
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new ServiceError(invalidMessage, 400, errorCode);
    }
    try {
      return JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch {
      throw new ServiceError(invalidMessage, 400, errorCode);
    }
  };

  // Phát hành thử thách Liveness ngẫu nhiên gắn nguoi_dung_id (hạn 120 giây)
  const issueLivenessChallenge = (nguoi_dung_id) => {
    assertLivenessStorageAvailable();
    const challenge = LIVENESS_CHALLENGES[Math.floor(Math.random() * LIVENESS_CHALLENGES.length)];
    const nonce = crypto.randomBytes(12).toString('hex');
    const exp = Date.now() + 120 * 1000;
    const challengeToken = signPayload({
      challenge,
      nonce,
      exp,
      nguoi_dung_id: nguoi_dung_id ? String(nguoi_dung_id) : '',
    });
    return { challenge, challengeToken, expiresInSeconds: 120 };
  };

  // Xác thực ảnh nhìn thẳng và ảnh thực hiện thử thách trước khi cấp vé Liveness
  const verifyLivenessChallenge = async ({ challengeToken, nguoi_dung_id, baselineImageBuffer, imageBuffer }) => {
    assertLivenessStorageAvailable();
    const tokenPayload = verifySignedPayload(
      String(challengeToken || '').trim(),
      'Thiếu hoặc sai định dạng challengeToken xác thực Liveness.',
      'LIVENESS_CHALLENGE_INVALID'
    );

    if (tokenPayload?.nguoi_dung_id && String(tokenPayload.nguoi_dung_id) !== String(nguoi_dung_id || '')) {
      throw new ServiceError('Thử thách Liveness không thuộc về tài khoản hiện tại.', 403, 'LIVENESS_USER_MISMATCH');
    }
    if (!tokenPayload?.exp || Date.now() > Number(tokenPayload.exp)) {
      throw new ServiceError(
        'Thử thách Liveness đã hết hạn. Vui lòng lấy thử thách mới.',
        400,
        'LIVENESS_CHALLENGE_EXPIRED'
      );
    }
    if (!baselineImageBuffer || !imageBuffer) {
      throw new ServiceError(
        'Vui lòng cung cấp ảnh nhìn thẳng và ảnh thực hiện thử thách Liveness.',
        400,
        'LIVENESS_IMAGES_REQUIRED'
      );
    }

    // Đánh dấu nonce thử thách đã dùng trên Redis/cache (SET NX) để chống Replay Attack
    const nonceKey = `liveness_nonce:${tokenPayload.nonce}`;
    if (!(await cache.setIfAbsent(nonceKey, '1', 150))) {
      throw new ServiceError(
        'Thử thách Liveness đã được sử dụng. Vui lòng lấy thử thách mới.',
        409,
        'LIVENESS_CHALLENGE_REPLAY'
      );
    }

    const expectedChallenge = String(tokenPayload.challenge || '').toUpperCase();
    const baselinePoseRes = await faceClient.detectFacePose({ imageBuffer: baselineImageBuffer });
    const poseRes = await faceClient.detectFacePose({ imageBuffer });
    const baselineDetectedPose =
      typeof baselinePoseRes?.pose === 'object'
        ? baselinePoseRes.pose.pose_en || baselinePoseRes.pose.pose || ''
        : baselinePoseRes?.detectedPose || baselinePoseRes?.pose || baselinePoseRes?.data?.pose || '';
    const detectedPose =
      typeof poseRes?.pose === 'object'
        ? poseRes.pose.pose_en || poseRes.pose.pose || ''
        : poseRes?.detectedPose || poseRes?.pose || poseRes?.data?.pose || '';

    const hasSingleFace = (poseResult) =>
      poseResult?.status === 'face_detected' && Number(poseResult.faceCount) === 1;
    const baselinePassed =
      hasSingleFace(baselinePoseRes) && normalizePoseMatchesChallenge('STRAIGHT', baselinePoseRes);
    const passed =
      baselinePassed &&
      hasSingleFace(poseRes) &&
      normalizePoseMatchesChallenge(expectedChallenge, poseRes);

    let livenessTicket = null;
    if (passed && nguoi_dung_id) {
      const ticketNonce = crypto.randomBytes(12).toString('hex');
      const ticketPayload = {
        nonce: ticketNonce,
        nguoi_dung_id: String(nguoi_dung_id),
        exp: Date.now() + 120 * 1000,
      };
      if (!(await cache.setIfAbsent(`liveness_ticket:${ticketNonce}`, String(nguoi_dung_id), 150))) {
        throw new ServiceError(
          'Không thể cấp vé xác thực Liveness. Vui lòng thực hiện lại thử thách.',
          503,
          'LIVENESS_TICKET_STORAGE_FAILED'
        );
      }
      livenessTicket = signPayload(ticketPayload);
    }

    return {
      passed,
      baselinePassed,
      baselinePose: String(baselineDetectedPose || '').toUpperCase(),
      detectedPose: String(detectedPose || '').toUpperCase(),
      expectedChallenge,
      ...(livenessTicket ? { livenessTicket } : {}),
    };
  };

  // Kiểm tra và đánh dấu đã dùng vé xác thực Liveness trước khi điểm danh Face ID
  const consumeLivenessTicket = async (livenessTicket, nguoi_dung_id, options = {}) => {
    const ticket = String(livenessTicket || '').trim();
    const env = getEnv() || {};
    const isTestEnv = env.NODE_ENV === 'test' || Boolean(env.NODE_TEST_CONTEXT);
    const requireTicket =
      options?.requireTicket ??
      (env.ENFORCE_LIVENESS_TICKET === 'true' || !isTestEnv);

    if (!ticket) {
      if (requireTicket) {
        throw new ServiceError(
          'Vui lòng hoàn thành thử thách xác thực người thật (Liveness) trước khi chấm công khuôn mặt.',
          400,
          'LIVENESS_TICKET_REQUIRED'
        );
      }
      return;
    }

    assertLivenessStorageAvailable();
    const ticketData = verifySignedPayload(ticket, 'Vé xác thực Liveness không hợp lệ.', 'INVALID_LIVENESS_TICKET');
    if (!ticketData?.exp || Date.now() > Number(ticketData.exp)) {
      throw new ServiceError('Vé xác thực Liveness đã hết hạn.', 400, 'LIVENESS_TICKET_EXPIRED');
    }
    if (String(ticketData.nguoi_dung_id || '') !== String(nguoi_dung_id)) {
      throw new ServiceError('Vé Liveness không khớp với tài khoản đang đăng nhập.', 403, 'LIVENESS_USER_MISMATCH');
    }

    const ticketRedisKey = `liveness_ticket:${ticketData.nonce}`;
    const storedTicketOwner = await cache.get(ticketRedisKey);
    if (String(storedTicketOwner || '') !== String(nguoi_dung_id)) {
      throw new ServiceError('Vé Liveness đã bị sử dụng hoặc không hợp lệ.', 409, 'LIVENESS_TICKET_REPLAY');
    }
    if (!(await cache.setIfAbsent(`liveness_ticket_used:${ticketData.nonce}`, 'USED', 150))) {
      throw new ServiceError('Vé Liveness đã được sử dụng.', 409, 'LIVENESS_TICKET_REPLAY');
    }
  };

  return {
    issueLivenessChallenge,
    verifyLivenessChallenge,
    consumeLivenessTicket,
  };
};

const defaultService = createLivenessChallengeService();

module.exports = {
  ...defaultService,
  createLivenessChallengeService,
};
