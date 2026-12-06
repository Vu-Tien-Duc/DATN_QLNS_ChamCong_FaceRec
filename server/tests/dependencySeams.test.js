const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');

const { createTransactionRunner, runInTransaction } = require('../utils/giaoDichDb');
const { createObjectStorage } = require('../config/minio');
const { createStorageAdapter, createInMemoryStorageAdapter } = require('../seams/storage.seam');
const { createInMemoryCacheAdapter } = require('../seams/cache.seam');
const { createRecordingEventPublisher } = require('../seams/eventPublisher.seam');
const { createFakeMailerAdapter } = require('../seams/mailer.seam');
const { createLivenessChallengeService } = require('../services/khuonMat/thuThachLiveness.service');
const { createFileStorageService } = require('../services/heThong/taiTep.service');
const { createEmailService } = require('../services/heThong/guiEmail.service');

test('createTransactionRunner and runInTransaction support fake transaction providers', async () => {
  let committed = 0;
  let rolledBack = 0;
  const fakeDb = {
    async transaction(callback) {
      const tx = { id: 'tx-1' };
      try {
        const res = await callback(tx);
        committed += 1;
        return res;
      } catch (err) {
        rolledBack += 1;
        throw err;
      }
    },
  };

  const runner = createTransactionRunner(fakeDb);
  const okResult = await runInTransaction(async (tx) => tx.id, { transactionRunner: runner });
  assert.equal(okResult, 'tx-1');
  assert.equal(committed, 1);

  await assert.rejects(
    runInTransaction(async () => {
      throw new Error('rollback me');
    }, { transactionRunner: runner }),
    /rollback me/
  );
  assert.equal(rolledBack, 1);
});

test('createObjectStorage works with injected env and MinIO client without mutating globals', async () => {
  const puts = [];
  class FakeMinioClient {
    async bucketExists() {
      return true;
    }
    async putObject(bucket, key, buf) {
      puts.push({ bucket, key, size: buf.length });
    }
  }

  const storage = createObjectStorage({
    env: {
      NODE_ENV: 'test',
      STORAGE_DRIVER: 'minio',
      MINIO_ENDPOINT: 'minio.local',
      MINIO_PORT: '9000',
      MINIO_BUCKET_NAME: 'unit-bucket',
      STORAGE_LOCAL_DIR: path.join(os.tmpdir(), 'unused-seam-dir'),
    },
    MinioClient: FakeMinioClient,
  });

  const saved = await storage.putObject('avatars/a.png', Buffer.from('abc'), 'image/png');
  assert.equal(saved.bucket, 'unit-bucket');
  assert.equal(saved.storage, 'minio');
  assert.deepEqual(puts, [{ bucket: 'unit-bucket', key: 'avatars/a.png', size: 3 }]);
});

test('in-memory cache, event publisher and mailer seams behave consistently', async () => {
  let fakeNow = 1000;
  const cache = createInMemoryCacheAdapter({ ready: true, nowFn: () => fakeNow });
  assert.equal(await cache.setIfAbsent('k1', 'v1', 5), true);
  assert.equal(await cache.setIfAbsent('k1', 'v2', 5), false);
  fakeNow = 7000;
  assert.equal(await cache.get('k1'), null);
  assert.equal(await cache.acquireLock('sched', 10, 'w1'), true);
  assert.equal(await cache.acquireLock('sched', 10, 'w2'), false);
  assert.equal(await cache.releaseLock('sched', 'w1'), true);

  const publisher = createRecordingEventPublisher();
  assert.equal(publisher.emitNewPunch({ id: 'p1', nguoi_dung_id: 'u1' }), true);
  assert.equal(publisher.disconnectUserSockets('u1', 'LOGOUT'), 1);
  assert.equal(publisher.events.length, 2);

  const mailer = createFakeMailerAdapter();
  const emailSvc = createEmailService({ mailer });
  await emailSvc.sendLeaveApprovedEmail({
    to: 'gv@example.edu.vn',
    fullName: 'Nguyen Van A',
    fromDate: '2026-12-07',
    toDate: '2026-12-08',
    approvalNote: 'Đồng ý',
  });
  assert.equal(mailer.sentEmails.length, 1);
  assert.equal(mailer.sentEmails[0].to, 'gv@example.edu.vn');
});

test('target services run end-to-end against fake seams (liveness + file upload/policy)', async () => {
  const cache = createInMemoryCacheAdapter({ ready: true });
  let challengePose = 'LOOK_UP';
  const livenessSvc = createLivenessChallengeService({
    cache,
    faceClient: {
      async detectFacePose({ imageBuffer }) {
        return {
          status: 'face_detected',
          faceCount: 1,
          detectedPose: imageBuffer.toString() === 'straight' ? 'STRAIGHT' : challengePose,
        };
      },
    },
    getEnv: () => ({
      NODE_ENV: 'production',
      JWT_SECRET: 'seam_test_secret_key_for_liveness_hmac_123456',
    }),
  });

  const issued = livenessSvc.issueLivenessChallenge('user-42');
  challengePose = issued.challenge;

  const verified = await livenessSvc.verifyLivenessChallenge({
    challengeToken: issued.challengeToken,
    nguoi_dung_id: 'user-42',
    baselineImageBuffer: Buffer.from('straight'),
    imageBuffer: Buffer.from('pose'),
  });
  assert.equal(verified.passed, true);
  assert.ok(verified.livenessTicket);

  await livenessSvc.consumeLivenessTicket(verified.livenessTicket, 'user-42');
  await assert.rejects(
    livenessSvc.consumeLivenessTicket(verified.livenessTicket, 'user-42'),
    (err) => err.errorCode === 'LIVENESS_TICKET_REPLAY'
  );

  const memStorage = createInMemoryStorageAdapter();
  const fileSvc = createFileStorageService({
    storage: createStorageAdapter(memStorage),
    cache,
    models: {
      MauKhuonMat: { findOne: async () => null },
      DonNghiPhep: { findOne: async () => null },
      LuotQuetChamCong: { findOne: async () => null },
    },
  });

  const saved = await fileSvc.saveUploadedAttachment(
    {
      fieldname: 'file',
      originalname: 'don-xin-nghi.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 sample'),
    },
    'user-42'
  );
  assert.equal(saved.storage, 'memory');
  const policy = await fileSvc.resolveDownloadPolicy(saved.filename);
  assert.equal(policy.access, 'pending_attachment');
  assert.equal(policy.ownerId, 'user-42');

  const stored = await memStorage.getObject(policy.objectKey);
  assert.equal(stored.buffer.toString(), '%PDF-1.4 sample');
});
