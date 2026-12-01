// Tiện ích tính toán vector sinh trắc học khuôn mặt, phát hiện trùng lặp và quản lý cache mẫu khuôn mặt.
const User = require('../models/nguoiDung.model');
const FaceTemplate = require('../models/mauKhuonMat.model');

// Kiểm tra mảng vector khuôn mặt hợp lệ (mảng số hữu hạn khác rỗng)
const isValidFaceDescriptor = (descriptor) =>
  Array.isArray(descriptor) &&
  descriptor.length > 0 &&
  descriptor.every((value) => typeof value === 'number' && Number.isFinite(value));

// Tính khoảng cách Euclidean giữa hai vector khuôn mặt
const euclideanDistance = (vecA, vecB) => {
  if (!vecA || !vecB || vecA.length !== vecB.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < vecA.length; i++) {
    sum += (vecA[i] - vecB[i]) ** 2;
  }
  return Math.sqrt(sum);
};

// Tính độ tương đồng Cosine giữa hai vector khuôn mặt
const cosineSimilarity = (vecA, vecB) => {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dotProduct / denom : 0;
};

// Ngưỡng so khớp nhận diện khuôn mặt Máy chấm công Face ID (1-to-N matching).
const FACE_MATCH_THRESHOLD = 0.48;

// Ngưỡng kiểm tra trùng lặp khi Đăng Ký Khuôn Mặt (Anti-duplicate registration).
const DUPLICATE_FACE_THRESHOLD = 0.28;

// Tính vector trung tâm và chuẩn hóa L2 = 1.0
const computeNormalizedCentroid = (descriptors) => {
  if (!Array.isArray(descriptors) || descriptors.length === 0) return null;
  const validDesc = descriptors.filter(isValidFaceDescriptor);
  if (validDesc.length === 0) return null;

  const dim = validDesc[0].length;
  if (validDesc.some((descriptor) => descriptor.length !== dim)) return null;

  const centroid = Array.from({ length: dim }, () => 0);
  for (const desc of validDesc) {
    for (let i = 0; i < dim; i++) {
      centroid[i] += desc[i];
    }
  }

  let norm = 0;
  for (let i = 0; i < dim; i++) {
    norm += centroid[i] * centroid[i];
  }
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) {
      centroid[i] /= norm;
    }
  }
  return centroid;
};

// Kiểm tra khuôn mặt mới có trùng với người dùng khác đã đăng ký hay không
const checkDuplicateFace = (incomingDescriptors, otherUsersWithFace) => {
  if (!Array.isArray(incomingDescriptors) || incomingDescriptors.length === 0) {
    return { isDuplicate: false, duplicateUser: null, distance: Infinity, similarity: 0, threshold: 0.88 };
  }

  const inputPrimary = incomingDescriptors[0];
  const inputCentroid = computeNormalizedCentroid(incomingDescriptors);
  let closestDuplicateUser = null;
  let minRecordedDistance = Infinity;
  let maxRecordedSimilarity = -1;

  for (const other of otherUsersWithFace) {
    const otherCandidates = Array.isArray(other.faceDescriptors)
      ? other.faceDescriptors.filter(
          (descriptor) => isValidFaceDescriptor(descriptor) && descriptor.length === inputPrimary.length
        )
      : [];

    if (otherCandidates.length === 0) continue;

    const otherPrimary = otherCandidates[0];
    const otherCentroid = computeNormalizedCentroid(otherCandidates);

    const primaryDist =
      inputPrimary && otherPrimary ? euclideanDistance(inputPrimary, otherPrimary) : Infinity;
    const primarySim =
      inputPrimary && otherPrimary ? cosineSimilarity(inputPrimary, otherPrimary) : -1;

    const centroidDist =
      inputCentroid && otherCentroid ? euclideanDistance(inputCentroid, otherCentroid) : Infinity;
    const centroidSim =
      inputCentroid && otherCentroid ? cosineSimilarity(inputCentroid, otherCentroid) : -1;

    let minPairDist = Infinity;
    let maxPairSim = -1;
    for (const inVec of incomingDescriptors) {
      for (const exVec of otherCandidates) {
        const d = euclideanDistance(inVec, exVec);
        if (d < minPairDist) minPairDist = d;
        const s = cosineSimilarity(inVec, exVec);
        if (s > maxPairSim) maxPairSim = s;
      }
    }

    const effectiveMinDist = Math.min(primaryDist, centroidDist, minPairDist);
    if (effectiveMinDist < minRecordedDistance) {
      minRecordedDistance = effectiveMinDist;
    }

    const effectiveMaxSim = Math.max(primarySim, centroidSim, maxPairSim);
    if (effectiveMaxSim > maxRecordedSimilarity) {
      maxRecordedSimilarity = effectiveMaxSim;
    }

    const is512 = inputPrimary?.length === 512;
    const isDup = is512
      ? primarySim >= 0.58 ||
        centroidSim >= 0.58 ||
        maxPairSim >= 0.62 ||
        primaryDist <= 0.88 ||
        centroidDist <= 0.88 ||
        minPairDist <= 0.84
      : primaryDist < 0.28 || centroidDist < 0.28 || minPairDist < 0.25;

    if (isDup) {
      closestDuplicateUser = other;
      break;
    }
  }

  const effectiveThreshold = inputPrimary?.length === 512 ? 0.88 : DUPLICATE_FACE_THRESHOLD;
  return {
    isDuplicate: Boolean(closestDuplicateUser),
    duplicateUser: closestDuplicateUser,
    distance: minRecordedDistance < Infinity ? +minRecordedDistance.toFixed(4) : 0,
    similarity: maxRecordedSimilarity >= 0 ? +maxRecordedSimilarity.toFixed(4) : 0,
    threshold: effectiveThreshold,
  };
};

// In-memory Cache cho danh sách vector Face ID của người dùng (TTL 5 phút)
let _cachedUsersWithFace = null;
let _faceCacheExpiry = 0;
const FACE_CACHE_TTL_MS = 5 * 60 * 1000;

// Lấy danh sách khuôn mặt đã đăng ký từ cache RAM (tránh đọc DB mỗi frame)
const getCachedUsersWithFace = async () => {
  const now = Date.now();
  if (_cachedUsersWithFace && now < _faceCacheExpiry) {
    return _cachedUsersWithFace;
  }

  const { Op } = require('sequelize');
  const templates = await FaceTemplate.findAll({
    where: {
      mac_dinh: true,
      trang_thai: { [Op.ne]: 'bi_khoa' },
    },
  });

  const validTemplates = (templates || [])
    .map((template) => {
      const uId = template.nguoi_dung_id ? String(template.nguoi_dung_id) : null;
      const descs = template.vector_dac_trung || [];
      return {
        userId: uId,
        descriptors: Array.isArray(descs) ? descs : [],
      };
    })
    .filter((t) => t.userId && t.descriptors.length > 0);

  if (validTemplates.length === 0) {
    _cachedUsersWithFace = [];
    _faceCacheExpiry = now + FACE_CACHE_TTL_MS;
    return [];
  }

  const users = await User.findAll({
    where: {
      id: { [Op.in]: validTemplates.map((t) => t.userId) },
      kich_hoat: true,
      trang_thai_lam_viec: { [Op.ne]: 'da_nghi_viec' },
    },
    attributes: ['id', 'ho_ten', 'email', 'ma_can_bo', 'vai_tro_chinh', 'anh_dai_dien'],
  });

  const descriptorsByUserId = new Map(
    validTemplates.map((template) => [template.userId, template.descriptors])
  );

  const usersWithFace = users
    .map((user) => {
      const uIdStr = String(user.id);
      return {
        id: user.id,
        ho_ten: user.ho_ten || 'Nhân sự',
        email: user.email || '',
        ma_can_bo: user.ma_can_bo || '',
        vai_tro_chinh: user.vai_tro_chinh || '',
        anh_dai_dien: user.anh_dai_dien || '',
        faceDescriptors: descriptorsByUserId.get(uIdStr) || [],
      };
    })
    .filter((user) => user.faceDescriptors.length > 0);

  _cachedUsersWithFace = usersWithFace;
  _faceCacheExpiry = now + FACE_CACHE_TTL_MS;
  return usersWithFace;
};

// Xóa cache khuôn mặt trong RAM và Redis khi có thay đổi đăng ký
const invalidateFaceCache = () => {
  _cachedUsersWithFace = null;
  _faceCacheExpiry = 0;
  try {
    const { invalidateFaceCache: invalidateRedisFaceCache } = require('../config/redis');
    invalidateRedisFaceCache().catch(() => {});
  } catch {}
};

// Tìm người dùng khớp nhất với vector khuôn mặt truyền vào
const findBestFaceMatch = (descriptor, usersWithFace, threshold = FACE_MATCH_THRESHOLD) => {
  let bestMatch = null;
  let bestDistance = Infinity;

  for (const u of usersWithFace) {
    const candidates = Array.isArray(u.faceDescriptors) ? u.faceDescriptors : [];

    if (candidates.length === 0) continue;

    for (const cand of candidates) {
      if (!isValidFaceDescriptor(cand) || cand.length !== descriptor.length) continue;
      const dist = euclideanDistance(descriptor, cand);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestMatch = u;
      }
    }
  }

  const confidenceScore = bestDistance < Infinity ? +(1 - bestDistance).toFixed(4) : 0;
  return {
    bestMatch: bestDistance < threshold ? bestMatch : null,
    bestDistance: +bestDistance.toFixed(4),
    confidenceScore,
  };
};

module.exports = {
  isValidFaceDescriptor,
  euclideanDistance,
  cosineSimilarity,
  FACE_MATCH_THRESHOLD,
  DUPLICATE_FACE_THRESHOLD,
  computeNormalizedCentroid,
  checkDuplicateFace,
  getCachedUsersWithFace,
  invalidateFaceCache,
  findBestFaceMatch,
};
