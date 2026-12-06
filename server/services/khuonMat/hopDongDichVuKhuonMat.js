// Định nghĩa hợp đồng giao tiếp chuẩn hai chiều Node.js Backend <-> Python FastAPI Face Service (v2.5.0).

const FACE_CONTRACT_VERSION = '2.5.0';
const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';

const FACE_ENDPOINTS = Object.freeze({
  HEALTH: '/health',
  EXTRACT: '/v1/faces/extract',
  DETECT_POSE: '/v1/face/detect-pose',
  ENROLL_MULTI_ANGLE: '/v1/face/enroll-multi-angle',
  RECOGNIZE: '/v1/face/recognize',
  VERIFY: '/v1/face/verify',
  LIVENESS: '/v1/face/liveness',
  FAISS_SYNC: '/v1/faiss/sync',
  FAISS_ADD: '/v1/faiss/add',
  FAISS_REMOVE: '/v1/faiss/remove',
  FAISS_STATS: '/v1/faiss/stats',
});

const FACE_ERROR_CODES = Object.freeze({
  TIMEOUT: 'FACE_SERVICE_TIMEOUT',
  UNAVAILABLE: 'FACE_SERVICE_UNAVAILABLE',
  AUTH_ERROR: 'FACE_SERVICE_AUTH_ERROR',
  SCHEMA_INVALID: 'FACE_SERVICE_SCHEMA_INVALID',
  SERVICE_ERROR: 'FACE_SERVICE_ERROR',
});

const createContractSchemaError = (endpoint, reason, payload = null) => {
  const err = new Error(`Phản hồi Face Service không đúng hợp đồng tại ${endpoint}: ${reason}`);
  err.status = 502;
  err.statusCode = 502;
  err.errorCode = FACE_ERROR_CODES.SCHEMA_INVALID;
  err.payload = payload;
  return err;
};

const isPlainObject = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));

const isValidEmbeddingVector = (vec, expectedDim = 512) =>
  Array.isArray(vec) && vec.length === expectedDim && vec.every((n) => typeof n === 'number' && Number.isFinite(n));

// Kiểm tra hợp đồng phản hồi của POST /v1/face/recognize
const validateRecognizeResponse = (data) => {
  if (!isPlainObject(data)) {
    throw createContractSchemaError(FACE_ENDPOINTS.RECOGNIZE, 'payload phải là JSON object', data);
  }
  if (typeof data.matched !== 'boolean') {
    throw createContractSchemaError(FACE_ENDPOINTS.RECOGNIZE, 'thiếu trường boolean matched', data);
  }
  if (typeof data.similarity !== 'number' || !Number.isFinite(data.similarity)) {
    throw createContractSchemaError(FACE_ENDPOINTS.RECOGNIZE, 'thiếu trường số similarity', data);
  }
  if (typeof data.liveness_passed !== 'boolean') {
    throw createContractSchemaError(FACE_ENDPOINTS.RECOGNIZE, 'thiếu trường boolean liveness_passed', data);
  }
  if (data.reasons !== undefined && !Array.isArray(data.reasons)) {
    throw createContractSchemaError(FACE_ENDPOINTS.RECOGNIZE, 'trường reasons phải là mảng', data);
  }
  return data;
};

// Kiểm tra hợp đồng phản hồi của POST /v1/face/enroll-multi-angle
const validateEnrollMultiAngleResponse = (data) => {
  if (!isPlainObject(data)) {
    throw createContractSchemaError(FACE_ENDPOINTS.ENROLL_MULTI_ANGLE, 'payload phải là JSON object', data);
  }
  if (typeof data.status !== 'string' || !isPlainObject(data.angles)) {
    throw createContractSchemaError(FACE_ENDPOINTS.ENROLL_MULTI_ANGLE, 'thiếu status hoặc angles', data);
  }
  if (data.average_embedding !== null && data.average_embedding !== undefined) {
    if (!isValidEmbeddingVector(data.average_embedding, 512)) {
      throw createContractSchemaError(
        FACE_ENDPOINTS.ENROLL_MULTI_ANGLE,
        'average_embedding phải là vector 512 chiều hợp lệ',
        data
      );
    }
  }
  return data;
};

// Kiểm tra hợp đồng phản hồi của POST /v1/faces/extract
const validateExtractResponse = (data) => {
  if (!isPlainObject(data) || typeof data.status !== 'string') {
    throw createContractSchemaError(FACE_ENDPOINTS.EXTRACT, 'thiếu trường status hợp lệ', data);
  }
  if (data.embedding !== null && data.embedding !== undefined && !isValidEmbeddingVector(data.embedding, 512)) {
    throw createContractSchemaError(FACE_ENDPOINTS.EXTRACT, 'embedding phải là vector 512 chiều hợp lệ', data);
  }
  return data;
};

// Kiểm tra hợp đồng phản hồi của POST /v1/face/detect-pose
const validateDetectPoseResponse = (data) => {
  if (!isPlainObject(data) || typeof data.face_detected !== 'boolean') {
    throw createContractSchemaError(FACE_ENDPOINTS.DETECT_POSE, 'thiếu trường boolean face_detected', data);
  }
  return data;
};

// Kiểm tra hợp đồng phản hồi của GET /v1/faiss/stats
const validateFaissStatsResponse = (raw) => {
  const stats = raw?.data && isPlainObject(raw.data) ? raw.data : raw;
  if (!isPlainObject(stats)) {
    throw createContractSchemaError(FACE_ENDPOINTS.FAISS_STATS, 'stats phải là object', raw);
  }
  if (typeof stats.total_vectors !== 'number' || typeof stats.total_users !== 'number') {
    throw createContractSchemaError(
      FACE_ENDPOINTS.FAISS_STATS,
      'thiếu trường số total_vectors / total_users',
      raw
    );
  }
  return stats;
};

module.exports = {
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
};
