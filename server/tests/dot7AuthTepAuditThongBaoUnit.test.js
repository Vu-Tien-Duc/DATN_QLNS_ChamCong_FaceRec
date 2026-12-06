// Kiểm thử đơn vị & seam cho Đợt 7 — Chính sách quyền tải tệp nhạy cảm, phân biệt lỗi 404/503 storage và retry/idempotency gửi email.
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  FILE_SENSITIVITY_LEVELS,
  normalizeSafeAvatarUrl,
  classifyFileByName,
  authorizeDownloadPolicy,
} = require('../services/heThong/chinhSachQuyenTep.helper');
const {
  createFileStorageService,
  isStorageNotFoundError,
} = require('../services/heThong/taiTep.service');
const {
  sendMailWithRetryAndIdempotency,
  executePostCommitSideEffect,
} = require('../services/heThong/dieuPhoiGuiEmail.helper');
const { createInMemoryCacheAdapter } = require('../seams/cache.seam');
const { PERMISSIONS } = require('../config/permissions');

test('Đợt 7 — chinhSachQuyenTep: phân loại tệp nhạy cảm, chuẩn hóa URL avatar và kiểm soát quyền theo owner/role/phạm vi khoa', async () => {
  // 1. Phân loại độ nhạy cảm: chỉ avatar- được public
  assert.equal(classifyFileByName('avatar-123.png').sensitivity, FILE_SENSITIVITY_LEVELS.PUBLIC);
  assert.equal(classifyFileByName('face-abc.jpg').sensitivity, FILE_SENSITIVITY_LEVELS.SENSITIVE_BIOMETRIC);
  assert.equal(classifyFileByName('attendance-xyz.jpg').sensitivity, FILE_SENSITIVITY_LEVELS.SENSITIVE_ATTENDANCE);
  assert.equal(classifyFileByName('leave-doc.pdf').sensitivity, FILE_SENSITIVITY_LEVELS.SENSITIVE_LEAVE);

  // 2. normalizeSafeAvatarUrl chặn URL độc hại hoặc tệp không phải avatar-
  assert.equal(normalizeSafeAvatarUrl('/api/tai-tep/tep/avatar-u1.png'), '/api/tai-tep/tep/avatar-u1.png');
  assert.equal(normalizeSafeAvatarUrl('https://cdn.example.edu.vn/a.jpg'), 'https://cdn.example.edu.vn/a.jpg');
  assert.throws(() => normalizeSafeAvatarUrl('/api/tai-tep/tep/face-secret.jpg'), (e) => e.statusCode === 400);
  assert.throws(() => normalizeSafeAvatarUrl('javascript:alert(1)'), (e) => e.statusCode === 400);

  // 3. Điểm quyết định quyền duy nhất authorizeDownloadPolicy
  const inScope = async (_leader, ownerId) => ownerId === 'u-same-dept';

  // Public avatar không cần đăng nhập
  assert.equal((await authorizeDownloadPolicy(null, { access: 'public' })).allowed, true);

  // Tệp nhạy cảm thiếu user -> 401
  const noUserFace = await authorizeDownloadPolicy(null, { access: 'face', ownerId: 'u-same-dept' });
  assert.equal(noUserFace.allowed, false);
  assert.equal(noUserFace.status, 401);

  // Chính chủ được phép xem ảnh sinh trắc học / tệp đơn nghỉ phép / tệp đính kèm tạm của mình
  const owner = { id: 'u-same-dept', vai_tro_chinh: 'giang_vien' };
  assert.equal((await authorizeDownloadPolicy(owner, { access: 'face', ownerId: 'u-same-dept' })).allowed, true);
  assert.equal((await authorizeDownloadPolicy(owner, { access: 'leave_attachment', ownerId: 'u-same-dept' })).allowed, true);
  assert.equal((await authorizeDownloadPolicy(owner, { access: 'pending_attachment', ownerId: 'u-same-dept' })).allowed, true);

  // Người khác bị chặn 403 trên mọi tệp riêng tư
  const stranger = { id: 'u-stranger', vai_tro_chinh: 'giang_vien' };
  assert.equal((await authorizeDownloadPolicy(stranger, { access: 'face', ownerId: 'u-same-dept' })).allowed, false);
  assert.equal((await authorizeDownloadPolicy(stranger, { access: 'attendance_evidence', ownerId: 'u-same-dept' })).allowed, false);
  assert.equal((await authorizeDownloadPolicy(stranger, { access: 'pending_attachment', ownerId: 'u-same-dept' })).allowed, false);
  assert.equal((await authorizeDownloadPolicy(stranger, { access: 'restricted_admin' })).allowed, false);

  // TCCB được xem ảnh chấm công & ảnh sinh trắc học, KHÔNG xem được restricted_admin hay leave_attachment của người khác
  const tccb = { id: 'u-tccb', vai_tro_chinh: 'tccb' };
  assert.equal((await authorizeDownloadPolicy(tccb, { access: 'attendance_evidence', ownerId: 'u-same-dept' })).allowed, true);
  assert.equal((await authorizeDownloadPolicy(tccb, { access: 'face', ownerId: 'u-same-dept' })).allowed, true);
  assert.equal((await authorizeDownloadPolicy(tccb, { access: 'restricted_admin' })).allowed, false);

  // Phó khoa chưa có quyền DON_TU_DUYET_CAP_1 bị chặn xem tệp đơn nghỉ phép của giảng viên cùng khoa
  const viceNoAuth = { id: 'u-vice', vai_tro_chinh: 'pho_khoa', quyen_hieu_luc: [] };
  const viceLeaveCheck = await authorizeDownloadPolicy(
    viceNoAuth,
    { access: 'leave_attachment', ownerId: 'u-same-dept' },
    { checkDeanScope: inScope }
  );
  assert.equal(viceLeaveCheck.allowed, false);
  assert.equal(viceLeaveCheck.status, 403);

  // Trưởng khoa xem được trong khoa, bị chặn ngoài khoa
  const dean = { id: 'u-dean', vai_tro_chinh: 'truong_khoa', quyen_hieu_luc: [PERMISSIONS.DON_TU_DUYET_CAP_1] };
  assert.equal(
    (await authorizeDownloadPolicy(dean, { access: 'leave_attachment', ownerId: 'u-same-dept' }, { checkDeanScope: inScope })).allowed,
    true
  );
  assert.equal(
    (await authorizeDownloadPolicy(dean, { access: 'leave_attachment', ownerId: 'u-other-dept' }, { checkDeanScope: inScope })).allowed,
    false
  );
});

test('Đợt 7 — taiTep.service.readStoredFileStream: phân biệt rạch ròi 404 FILE_NOT_FOUND vs 503 STORAGE_UNAVAILABLE', async () => {
  assert.equal(isStorageNotFoundError({ code: 'NoSuchKey' }), true);
  assert.equal(isStorageNotFoundError({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' }), false);

  const notFoundService = createFileStorageService({
    storage: {
      getObjectStream: async () => {
        const err = new Error('The specified key does not exist');
        err.code = 'NoSuchKey';
        throw err;
      },
    },
  });
  await assert.rejects(
    () => notFoundService.readStoredFileStream('khuon_mat/face-missing.jpg'),
    (err) => err.statusCode === 404 && err.errorCode === 'FILE_NOT_FOUND'
  );

  // Khi MinIO offline -> phải báo 503 STORAGE_UNAVAILABLE, KHÔNG báo 404 hay thành công giả
  const offlineService = createFileStorageService({
    storage: {
      getObjectStream: async () => {
        const err = new Error('connect ECONNREFUSED 127.0.0.1:9000');
        err.code = 'ECONNREFUSED';
        throw err;
      },
    },
  });
  await assert.rejects(
    () => offlineService.readStoredFileStream('khuon_mat/face-valid.jpg'),
    (err) => err.statusCode === 503 && err.errorCode === 'STORAGE_UNAVAILABLE'
  );
});

test('Đợt 7 — dieuPhoiGuiEmail: retry lỗi tạm thời, idempotency chống gửi trùng, báo 503 khi thất bại và post-commit degraded status', async () => {
  const cache = createInMemoryCacheAdapter();

  // 1. Lần 1 lỗi mạng tạm thời, lần 2 gửi thành công -> retry thành công
  let sendCount = 0;
  const flakyMailer = {
    sendMail: async (msg) => {
      sendCount += 1;
      if (sendCount === 1) throw new Error('ETIMEDOUT smtp temporary failure');
      return { messageId: 'msg-ok-1', accepted: [msg.to] };
    },
  };

  const firstResult = await sendMailWithRetryAndIdempotency({
    to: 'gv@example.edu.vn',
    subject: 'Thông báo test',
    html: '<p>OK</p>',
    idempotencyKey: 'leave-approved:req-1',
    maxRetries: 1,
    retryDelayMs: 5,
    mailer: flakyMailer,
    cache,
  });
  assert.equal(firstResult.messageId, 'msg-ok-1');
  assert.equal(sendCount, 2);

  // 2. Gọi lại cùng idempotencyKey -> deduplicated, KHÔNG gọi mailer thêm lần nào
  const dupResult = await sendMailWithRetryAndIdempotency({
    to: 'gv@example.edu.vn',
    subject: 'Thông báo test',
    html: '<p>OK</p>',
    idempotencyKey: 'leave-approved:req-1',
    maxRetries: 1,
    retryDelayMs: 5,
    mailer: flakyMailer,
    cache,
  });
  assert.equal(dupResult.deduplicated, true);
  assert.equal(dupResult.status, 'deduplicated');
  assert.equal(sendCount, 2);

  // 3. Khi SMTP lỗi cả 2 lần -> ném lỗi 503 EMAIL_DELIVERY_FAILED (không báo thành công giả)
  const brokenMailer = {
    sendMail: async () => {
      throw new Error('ECONNREFUSED smtp down');
    },
  };
  await assert.rejects(
    () =>
      sendMailWithRetryAndIdempotency({
        to: 'gv@example.edu.vn',
        subject: 'Fail test',
        html: '<p>Fail</p>',
        maxRetries: 1,
        retryDelayMs: 5,
        mailer: brokenMailer,
        cache,
      }),
    (err) => err.statusCode === 503 && err.errorCode === 'EMAIL_DELIVERY_FAILED' && err.attempts === 2
  );

  // 4. executePostCommitSideEffect phản ánh đúng trạng thái completed vs degraded khi SQL đã commit nhưng hạ tầng ngoài lỗi
  const okEffect = await executePostCommitSideEffect({
    name: 'send_email',
    task: async () => ({ sent: true }),
  });
  assert.equal(okEffect.ok, true);
  assert.equal(okEffect.status, 'completed');

  let failureObserved = false;
  const degradedEffect = await executePostCommitSideEffect({
    name: 'send_email',
    task: async () =>
      sendMailWithRetryAndIdempotency({
        to: 'gv@example.edu.vn',
        subject: 'Degraded',
        html: '<p>x</p>',
        maxRetries: 0,
        retryDelayMs: 0,
        mailer: brokenMailer,
        cache,
      }),
    onFailure: () => {
      failureObserved = true;
    },
  });
  assert.equal(degradedEffect.ok, false);
  assert.equal(degradedEffect.status, 'degraded');
  assert.equal(degradedEffect.errorCode, 'EMAIL_DELIVERY_FAILED');
  assert.equal(failureObserved, true);
});
