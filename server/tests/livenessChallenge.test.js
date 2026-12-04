const test = require('node:test');
const assert = require('node:assert/strict');

test('liveness challenges and tickets cannot be replayed concurrently', async (t) => {
  const redis = require('../config/redis');
  const faceService = require('../services/khuonMat/ketNoiDichVuKhuonMat');
  const servicePath = require.resolve('../services/khuonMat/thuThachLiveness.service');
  const originalRedisGet = redis.redisGet;
  const originalRedisSetIfAbsent = redis.redisSetIfAbsent;
  const originalIsRedisReady = redis.isRedisReady;
  const originalDetectFacePose = faceService.detectFacePose;
  const store = new Map();
  let redisReady = true;
  let detectedPose = '';

  redis.redisGet = async (key) => store.get(key) || null;
  redis.isRedisReady = () => redisReady;
  redis.redisSetIfAbsent = async (key, value) => {
    if (store.has(key)) return false;
    store.set(key, String(value));
    return true;
  };
  faceService.detectFacePose = async ({ imageBuffer }) => ({
    status: 'face_detected',
    faceCount: 1,
    detectedPose: imageBuffer.toString() === 'baseline' ? 'STRAIGHT' : detectedPose,
  });
  delete require.cache[servicePath];
  const livenessService = require(servicePath);

  t.after(() => {
    redis.redisGet = originalRedisGet;
    redis.redisSetIfAbsent = originalRedisSetIfAbsent;
    redis.isRedisReady = originalIsRedisReady;
    faceService.detectFacePose = originalDetectFacePose;
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
    delete require.cache[servicePath];
  });

  const userId = 'liveness-test-user';
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  redisReady = false;
  assert.throws(
    () => livenessService.issueLivenessChallenge(userId),
    (error) => error.errorCode === 'LIVENESS_STORAGE_UNAVAILABLE'
  );
  process.env.NODE_ENV = 'test';
  redisReady = true;

  const baselineMismatchChallenge = livenessService.issueLivenessChallenge(userId);
  detectedPose = baselineMismatchChallenge.challenge;
  const baselineMismatch = await livenessService.verifyLivenessChallenge({
    challengeToken: baselineMismatchChallenge.challengeToken,
    nguoi_dung_id: userId,
    baselineImageBuffer: Buffer.from('not-straight'),
    imageBuffer: Buffer.from('frame'),
  });
  assert.equal(baselineMismatch.passed, false);
  assert.equal(baselineMismatch.baselinePassed, false);
  assert.equal(baselineMismatch.livenessTicket, undefined);

  const { challenge, challengeToken } = livenessService.issueLivenessChallenge(userId);
  detectedPose = challenge;

  await assert.rejects(
    livenessService.verifyLivenessChallenge({
      challengeToken,
      nguoi_dung_id: userId,
    }),
    (error) => error.errorCode === 'LIVENESS_IMAGES_REQUIRED'
  );

  const challengeAttempts = await Promise.allSettled([
    livenessService.verifyLivenessChallenge({
      challengeToken,
      nguoi_dung_id: userId,
      baselineImageBuffer: Buffer.from('baseline'),
      imageBuffer: Buffer.from('frame'),
    }),
    livenessService.verifyLivenessChallenge({
      challengeToken,
      nguoi_dung_id: userId,
      baselineImageBuffer: Buffer.from('baseline'),
      imageBuffer: Buffer.from('frame'),
    }),
  ]);
  const successfulChallenge = challengeAttempts.find((attempt) => attempt.status === 'fulfilled');
  const rejectedChallenge = challengeAttempts.find((attempt) => attempt.status === 'rejected');

  assert.ok(successfulChallenge);
  assert.equal(successfulChallenge.value.passed, true);
  assert.equal(successfulChallenge.value.baselinePassed, true);
  assert.ok(successfulChallenge.value.livenessTicket);
  assert.equal(rejectedChallenge.reason.errorCode, 'LIVENESS_CHALLENGE_REPLAY');

  const ticket = successfulChallenge.value.livenessTicket;
  const ticketAttempts = await Promise.allSettled([
    livenessService.consumeLivenessTicket(ticket, userId),
    livenessService.consumeLivenessTicket(ticket, userId),
  ]);

  assert.equal(ticketAttempts.filter((attempt) => attempt.status === 'fulfilled').length, 1);
  assert.equal(
    ticketAttempts.find((attempt) => attempt.status === 'rejected').reason.errorCode,
    'LIVENESS_TICKET_REPLAY'
  );
});
