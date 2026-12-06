// Kiểm thử hợp đồng hai chiều Node <-> Python Face Service (Đợt 4), mã hóa sinh trắc học AES-256-GCM và kiểm soát GPS/geofence ở backend.
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  FACE_CONTRACT_VERSION,
  INTERNAL_API_KEY_HEADER,
  FACE_ENDPOINTS,
  FACE_ERROR_CODES,
  isValidEmbeddingVector,
  validateRecognizeResponse,
  validateEnrollMultiAngleResponse,
  validateExtractResponse,
  validateDetectPoseResponse,
  validateFaissStatsResponse,
} = require('../services/khuonMat/hopDongDichVuKhuonMat');
const { createFaceServiceClient } = require('../services/khuonMat/ketNoiDichVuKhuonMat');
const {
  ALGORITHM,
  isEncryptedEnvelope,
  encryptBiometricJson,
  decryptBiometricJson,
} = require('../utils/maHoaSinhTrac');
const { mapAiMismatchResponse } = require('../services/chamCong/nhanDienKhuonMat.service');
const {
  CAMPUS_CONFIG,
  MAX_GPS_ACCURACY_METERS,
  assertReliableGpsAccuracy,
  validateGeofence,
} = require('../utils/hoTroChamCong');

const makeUnitVector = (seedIndex = 0, dim = 512) => {
  const vec = Array.from({ length: dim }, () => 0);
  vec[seedIndex % dim] = 1;
  return vec;
};

const makeJsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

test('Đợt 4 — Hợp đồng Node <-> Python v2.5.0: kiểm tra schema phản hồi chuẩn và từ chối payload sai định dạng (502)', () => {
  assert.equal(FACE_CONTRACT_VERSION, '2.5.0');
  assert.equal(INTERNAL_API_KEY_HEADER, 'x-internal-api-key');
  assert.equal(FACE_ENDPOINTS.RECOGNIZE, '/v1/face/recognize');
  assert.equal(FACE_ENDPOINTS.ENROLL_MULTI_ANGLE, '/v1/face/enroll-multi-angle');

  const vec512 = makeUnitVector(1);
  assert.equal(isValidEmbeddingVector(vec512), true);
  assert.equal(isValidEmbeddingVector([0.1, 0.2]), false);
  assert.equal(isValidEmbeddingVector([NaN, ...vec512.slice(1)]), false);

  const validRecognize = validateRecognizeResponse({
    matched: true,
    userId: 'u-1',
    employee_id: 'GV001',
    similarity: 0.88,
    threshold: 0.45,
    liveness_passed: true,
    liveness_score: 0.96,
    reasons: [],
  });
  assert.equal(validRecognize.matched, true);

  assert.throws(
    () => validateRecognizeResponse({ matched: 'yes', similarity: 0.9, liveness_passed: true }),
    (err) => err.statusCode === 502 && err.errorCode === FACE_ERROR_CODES.SCHEMA_INVALID
  );

  const validEnroll = validateEnrollMultiAngleResponse({
    status: 'enrolled',
    angles: { straight: { embedding: vec512 } },
    average_embedding: vec512,
  });
  assert.equal(validEnroll.status, 'enrolled');

  assert.throws(
    () => validateEnrollMultiAngleResponse({ status: 'enrolled', angles: {}, average_embedding: [1, 2, 3] }),
    (err) => err.statusCode === 502 && err.errorCode === FACE_ERROR_CODES.SCHEMA_INVALID
  );

  assert.equal(validateExtractResponse({ status: 'extracted', embedding: vec512 }).status, 'extracted');
  assert.throws(
    () => validateExtractResponse({ status: 'extracted', embedding: [0.5] }),
    (err) => err.statusCode === 502 && err.errorCode === FACE_ERROR_CODES.SCHEMA_INVALID
  );

  assert.equal(validateDetectPoseResponse({ status: 'face_detected', face_detected: true }).face_detected, true);
  assert.throws(
    () => validateDetectPoseResponse({ status: 'face_detected' }),
    (err) => err.statusCode === 502 && err.errorCode === FACE_ERROR_CODES.SCHEMA_INVALID
  );

  const unwrappedStats = validateFaissStatsResponse({
    status: 'ok',
    data: { total_vectors: 15, total_users: 3 },
  });
  assert.deepEqual(unwrappedStats, { total_vectors: 15, total_users: 3 });

  assert.throws(
    () => validateFaissStatsResponse({ status: 'ok', data: { total_vectors: 'invalid' } }),
    (err) => err.statusCode === 502 && err.errorCode === FACE_ERROR_CODES.SCHEMA_INVALID
  );
});

test('Đợt 4 — createFaceServiceClient: truyền x-internal-api-key và xử lý thành công toàn bộ endpoint hợp đồng', async () => {
  const calls = [];
  const vec512 = makeUnitVector(2);

  const fetchImpl = async (url, options) => {
    const parsedUrl = new URL(url);
    const pathname = parsedUrl.pathname;
    calls.push({ url, pathname, searchParams: parsedUrl.searchParams, method: options.method, headers: options.headers });

    if (pathname === FACE_ENDPOINTS.RECOGNIZE) {
      return makeJsonResponse(200, {
        matched: true,
        userId: 'u-42',
        employee_id: 'GV042',
        full_name: 'Giảng viên Test',
        similarity: 0.91,
        threshold: 0.5,
        liveness_passed: true,
        liveness_score: 0.97,
        reasons: [],
      });
    }
    if (pathname === FACE_ENDPOINTS.ENROLL_MULTI_ANGLE) {
      return makeJsonResponse(200, {
        status: 'enrolled',
        angles: {
          straight: { embedding: vec512 },
          left: { embedding: vec512 },
        },
        average_embedding: vec512,
      });
    }
    if (pathname === FACE_ENDPOINTS.EXTRACT) {
      return makeJsonResponse(200, { status: 'extracted', embedding: vec512 });
    }
    if (pathname === FACE_ENDPOINTS.DETECT_POSE) {
      return makeJsonResponse(200, { status: 'face_detected', face_detected: true, detectedPose: 'straight' });
    }
    if (pathname === FACE_ENDPOINTS.FAISS_STATS) {
      return makeJsonResponse(200, { status: 'ok', data: { total_vectors: 5, total_users: 1 } });
    }
    if (pathname === FACE_ENDPOINTS.FAISS_SYNC || pathname === FACE_ENDPOINTS.FAISS_ADD || pathname === FACE_ENDPOINTS.FAISS_REMOVE) {
      return makeJsonResponse(200, { status: 'ok' });
    }
    return makeJsonResponse(404, { detail: 'not found' });
  };

  let invalidatedCount = 0;
  let cachedCount = 0;
  const client = createFaceServiceClient({
    baseUrl: 'http://face-service.internal:8001',
    fetchImpl,
    getApiKey: () => 'secret-internal-key',
    getConfigSync: (key) => (key === 'NGUONG_AI' ? { cosine_min: 0.5 } : 0.06),
    cacheFaceVectors: async () => {
      cachedCount += 1;
    },
    invalidateFaceCache: async () => {
      invalidatedCount += 1;
    },
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });

  const rec = await client.recognizeFace({ imageBuffer: Buffer.from('jpg') });
  assert.equal(rec.matched, true);
  assert.equal(rec.userId, 'u-42');

  const enroll = await client.enrollMultiAngle({
    files: { image_straight: [{ buffer: Buffer.from('jpg'), mimetype: 'image/jpeg' }] },
    nguoi_dung_id: 'u-42',
    ho_ten: 'Giảng viên Test',
  });
  assert.equal(enroll.status, 'enrolled');
  assert.equal(enroll.average_embedding.length, 512);

  const ext = await client.extractFaceEmbedding({ imageBuffer: Buffer.from('jpg') });
  assert.equal(ext.status, 'extracted');

  const pose = await client.detectFacePose({ imageBuffer: Buffer.from('jpg') });
  assert.equal(pose.face_detected, true);

  const stats = await client.getFaissStats();
  assert.equal(stats.total_users, 1);

  await client.syncFaissTemplates([{ userId: 'u-42', embedding: vec512 }]);
  await client.addFaissTemplate({ nguoi_dung_id: 'u-42', vector_dac_trung: vec512, ho_ten: 'GV', ma_can_bo: 'GV042' });
  await client.removeFaissTemplate('u-42');

  assert.equal(cachedCount, 0);
  assert.equal(invalidatedCount, 2);
  assert.equal(calls.length, 8);
  assert.equal(calls[0].searchParams.get('threshold'), '0.5');
  assert.equal(calls[0].searchParams.get('margin'), '0.06');
  assert.equal(calls[0].searchParams.get('check_liveness'), 'true');
  assert.equal(calls[0].searchParams.get('check_quality'), 'true');
  for (const call of calls) {
    assert.equal(call.headers[INTERNAL_API_KEY_HEADER], 'secret-internal-key');
  }
});

test('Đợt 4 — createFaceServiceClient: ánh xạ chuẩn các lỗi 401/403, Timeout 504, Unavailable 503 và Schema Invalid 502', async () => {
  const makeClient = (fetchImpl) =>
    createFaceServiceClient({
      baseUrl: 'http://face-service.internal:8001',
      fetchImpl,
      getApiKey: () => 'k',
      getConfigSync: () => null,
      logger: { log: () => {}, warn: () => {}, error: () => {} },
    });

  // 401 Auth Error
  const authClient = makeClient(async () => makeJsonResponse(401, { detail: 'Unauthorized internal key' }));
  await assert.rejects(
    () => authClient.getFaissStats(),
    (err) => err.statusCode === 401 && err.errorCode === FACE_ERROR_CODES.AUTH_ERROR
  );

  // 403 Auth Error
  const forbiddenClient = makeClient(async () => makeJsonResponse(403, { detail: 'Forbidden' }));
  await assert.rejects(
    () => forbiddenClient.getFaissStats(),
    (err) => err.statusCode === 403 && err.errorCode === FACE_ERROR_CODES.AUTH_ERROR
  );

  // TimeoutError -> 504 FACE_SERVICE_TIMEOUT
  const timeoutClient = makeClient(async () => {
    const err = new Error('The operation was aborted due to timeout');
    err.name = 'TimeoutError';
    throw err;
  });
  await assert.rejects(
    () => timeoutClient.recognizeFace({ imageBuffer: Buffer.from('jpg') }),
    (err) => err.statusCode === 504 && err.errorCode === FACE_ERROR_CODES.TIMEOUT
  );

  // Network error -> 503 FACE_SERVICE_UNAVAILABLE
  const offlineClient = makeClient(async () => {
    throw new Error('fetch failed: ECONNREFUSED');
  });
  await assert.rejects(
    () => offlineClient.getFaissStats(),
    (err) => err.statusCode === 503 && err.errorCode === FACE_ERROR_CODES.UNAVAILABLE
  );

  // Malformed payload -> 502 FACE_SERVICE_SCHEMA_INVALID
  const badSchemaClient = makeClient(async () => makeJsonResponse(200, { unexpected: true }));
  await assert.rejects(
    () => badSchemaClient.recognizeFace({ imageBuffer: Buffer.from('jpg') }),
    (err) => err.statusCode === 502 && err.errorCode === FACE_ERROR_CODES.SCHEMA_INVALID
  );
});

test('Đợt 4 — ensureRamCacheWarm: tự đồng bộ khi lệch số lượng, bỏ qua khi đã khớp và xóa RAM khi DB rỗng', async () => {
  const vec512 = makeUnitVector(7);
  const syncedPayloads = [];
  let currentStats = { total_vectors: 0, total_users: 0 };
  let dbRecords = [
    {
      nguoi_dung_id: 'u-1',
      vector_trung_binh: vec512,
      vector_dac_trung: [vec512],
      nguoi_dung: { id: 'u-1', ho_ten: 'Nguyễn A', ma_can_bo: 'GV001' },
    },
  ];

  let cacheCalls = 0;
  let invalidateCalls = 0;
  const client = createFaceServiceClient({
    baseUrl: 'http://face-service.internal:8001',
    getApiKey: () => 'k',
    getConfigSync: () => null,
    cacheFaceVectors: async () => {
      cacheCalls += 1;
    },
    invalidateFaceCache: async () => {
      invalidateCalls += 1;
    },
    logger: { log: () => {}, warn: () => {}, error: () => {} },
    getModels: () => ({
      NguoiDung: {},
      MauKhuonMat: {
        count: async () => dbRecords.length,
        findAll: async () => dbRecords,
      },
    }),
    fetchImpl: async (url, options) => {
      if (url.endsWith(FACE_ENDPOINTS.FAISS_STATS)) {
        return makeJsonResponse(200, { status: 'ok', data: currentStats });
      }
      if (url.endsWith(FACE_ENDPOINTS.FAISS_SYNC)) {
        const parsed = JSON.parse(options.body);
        syncedPayloads.push(parsed.templates);
        const uniqueUsers = new Set(parsed.templates.map((t) => t.userId)).size;
        currentStats = { total_vectors: parsed.templates.length, total_users: uniqueUsers };
        return makeJsonResponse(200, { status: 'ok', data: currentStats });
      }
      return makeJsonResponse(404, {});
    },
  });

  // 1. RAM rỗng, DB có 1 mẫu (1 vector trung bình + 1 vector góc = 2 vector) -> tự động đồng bộ
  const first = await client.ensureRamCacheWarm();
  assert.equal(first.healed, true);
  assert.equal(first.count, 2);
  assert.equal(syncedPayloads.length, 1);

  // 2. RAM đã khớp DB -> bỏ qua đồng bộ
  const second = await client.ensureRamCacheWarm();
  assert.equal(second.healed, false);
  assert.equal(syncedPayloads.length, 1);

  // 3. DB xóa hết mẫu (0) nhưng RAM còn 1 -> tự đồng bộ mảng rỗng
  dbRecords = [];
  const third = await client.ensureRamCacheWarm();
  assert.equal(third.healed, true);
  assert.equal(third.count, 0);
  assert.equal(third.source, 'sqlserver_empty');
  assert.deepEqual(syncedPayloads[1], []);
  assert.equal(cacheCalls, 1);
  assert.equal(invalidateCalls, 1);
});

test('Đợt 4 — Bảo mật sinh trắc học AES-256-GCM: mã hóa 512D, phát hiện giả mạo ciphertext, tương thích ngược và fail-fast production', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBioKey = process.env.BIOMETRIC_ENCRYPTION_KEY;

  try {
    process.env.NODE_ENV = 'test';
    process.env.BIOMETRIC_ENCRYPTION_KEY = 'dot4-test-biometric-secret-key';

    const vector = makeUnitVector(9);
    const enc1 = encryptBiometricJson(vector);
    const enc2 = encryptBiometricJson(vector);

    assert.notEqual(enc1, enc2, 'Mỗi lần mã hóa phải sinh IV ngẫu nhiên riêng biệt');
    const env1 = JSON.parse(enc1);
    assert.equal(env1.alg, ALGORITHM);
    assert.equal(isEncryptedEnvelope(env1), true);

    const decrypted = decryptBiometricJson(enc1, null);
    assert.deepEqual(decrypted, vector);

    // Giả mạo auth tag -> giải mã thất bại an toàn và trả về fallback
    const tampered = JSON.stringify({ ...env1, tag: Buffer.alloc(16, 0).toString('base64') });
    assert.equal(decryptBiometricJson(tampered, 'SAFE_FALLBACK'), 'SAFE_FALLBACK');

    // Tương thích ngược với JSON thuần cũ
    assert.deepEqual(decryptBiometricJson(JSON.stringify(vector), null), vector);

    // Production fail-fast nếu thiếu BIOMETRIC_ENCRYPTION_KEY
    process.env.NODE_ENV = 'production';
    delete process.env.BIOMETRIC_ENCRYPTION_KEY;
    assert.throws(
      () => encryptBiometricJson(vector),
      /BIOMETRIC_ENCRYPTION_KEY/
    );
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    if (prevBioKey === undefined) delete process.env.BIOMETRIC_ENCRYPTION_KEY;
    else process.env.BIOMETRIC_ENCRYPTION_KEY = prevBioKey;
  }
});

test('Đợt 4 — Ánh xạ lỗi nhận diện AI và kiểm soát GPS/geofence ở backend', () => {
  assert.equal(
    mapAiMismatchResponse({ reasons: ['AMBIGUOUS_MATCH: Margin quá nhỏ'], similarity: 0.52 }).errorCode,
    'AMBIGUOUS_MATCH'
  );
  assert.equal(
    mapAiMismatchResponse({ reasons: ['SPOOF_DETECTED: Ảnh màn hình'], similarity: 0.7 }).errorCode,
    'LIVENESS_FAILED'
  );
  assert.equal(
    mapAiMismatchResponse({ reasons: ['MULTIPLE_FACES: 2 người'], similarity: 0 }).errorCode,
    'MULTIPLE_FACES'
  );
  assert.equal(
    mapAiMismatchResponse({ reasons: [], similarity: 0.21 }).errorCode,
    'FACE_NOT_MATCHED'
  );

  // GPS nằm trong khuôn viên trường -> hợp lệ
  const inside = validateGeofence(
    { lat: CAMPUS_CONFIG.lat, lng: CAMPUS_CONFIG.lng, accuracy: 15 },
    null,
    500,
    '127.0.0.1'
  );
  assert.equal(inside.isInside, true);
  assert.equal(inside.valid, true);

  // GPS cách xa khuôn viên (> 5km) -> bị backend từ chối dù client tự gửi bất kỳ cờ nào
  const outside = validateGeofence(
    { lat: CAMPUS_CONFIG.lat + 0.1, lng: CAMPUS_CONFIG.lng + 0.1, accuracy: 15, isInside: true },
    null,
    500,
    '8.8.8.8'
  );
  assert.equal(outside.isInside, false);
  assert.equal(outside.valid, false);

  // Độ chính xác GPS quá kém (vượt MAX_GPS_ACCURACY_METERS) -> bị backend từ chối
  assert.throws(
    () => assertReliableGpsAccuracy(MAX_GPS_ACCURACY_METERS + 50),
    (err) => err.statusCode === 400
  );
});
