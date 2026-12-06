// Client gọi API tới Python FastAPI Face Service (InsightFace 512D, Liveness) theo hợp đồng v2.5.0 và tự đồng bộ FAISS RAM cache.
const { Op } = require('sequelize');
const {
  cacheFaceVectors: defaultCacheFaceVectors,
  invalidateFaceCache: defaultInvalidateFaceCache,
} = require('../../config/redis');
const { getConfigSync: defaultGetConfigSync } = require('../heThong/cauHinhHeThong.service');
const {
  FACE_CONTRACT_VERSION,
  INTERNAL_API_KEY_HEADER,
  FACE_ENDPOINTS,
  FACE_ERROR_CODES,
  validateRecognizeResponse,
  validateEnrollMultiAngleResponse,
  validateExtractResponse,
  validateDetectPoseResponse,
  validateFaissStatsResponse,
} = require('./hopDongDichVuKhuonMat');

const FACE_SERVICE_URL = process.env.FACE_SERVICE_URL || 'http://127.0.0.1:8001';

// Đọc phản hồi HTTP và parse JSON an toàn
const safeJson = async (response) => {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const createFaceServiceClient = (deps = {}) => {
  const baseUrl = String(deps.baseUrl || FACE_SERVICE_URL).replace(/\/$/, '');
  const fetchImpl = deps.fetchImpl || global.fetch;
  const getApiKey = deps.getApiKey || (() => process.env.FACE_SERVICE_API_KEY);
  const getConfigSync = deps.getConfigSync || defaultGetConfigSync;
  const cacheFaceVectors = deps.cacheFaceVectors || defaultCacheFaceVectors;
  const invalidateFaceCache = deps.invalidateFaceCache || defaultInvalidateFaceCache;
  const getModels = deps.getModels || (() => require('../../models'));
  const logger = deps.logger || console;

  // Lấy ngưỡng so khớp khuôn mặt hiệu lực từ tham số truyền vào hoặc cấu hình NGUONG_AI
  const getEffectiveThreshold = (explicitThreshold) => {
    if (explicitThreshold !== undefined && explicitThreshold !== null && Number.isFinite(Number(explicitThreshold))) {
      return Number(explicitThreshold);
    }
    const aiCfg = getConfigSync('NGUONG_AI', null);
    if (aiCfg && typeof aiCfg === 'object') {
      const dynamicVal = aiCfg.cosine_min ?? aiCfg.nguong_khop;
      if (Number.isFinite(Number(dynamicVal))) {
        return Number(dynamicVal);
      }
    }
    return 0.45;
  };

  // Lấy biên độ chênh lệch tối thiểu Top 1 - Top 2 từ tham số truyền vào hoặc cấu hình MARGIN_TOP1_TOP2
  const getEffectiveMarginTop1Top2 = (explicitMargin) => {
    if (explicitMargin !== undefined && explicitMargin !== null && Number.isFinite(Number(explicitMargin))) {
      return Number(explicitMargin);
    }
    const configured = getConfigSync('MARGIN_TOP1_TOP2', null);
    if (configured !== null && typeof configured !== 'object' && Number.isFinite(Number(configured))) {
      return Number(configured);
    }
    if (configured && typeof configured === 'object') {
      const val = configured.gia_tri ?? configured.margin ?? configured.value;
      if (Number.isFinite(Number(val))) return Number(val);
    }
    return 0.05;
  };

  // Gọi HTTP request tới dịch vụ Python FastAPI Face Service kèm timeout và API key nội bộ
  const callFaceService = async ({ path, method = 'GET', body = null, headers = {}, timeoutMs = 20000 }) => {
    const apiKey = getApiKey();
    const mergedHeaders = {
      ...(apiKey ? { [INTERNAL_API_KEY_HEADER]: apiKey } : {}),
      ...headers,
    };
    let response;
    try {
      const fetchOptions = {
        method,
        headers: mergedHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      };
      if (method !== 'GET' && method !== 'HEAD' && body !== null && body !== undefined) {
        fetchOptions.body = body;
      }
      response = await fetchImpl(`${baseUrl}${path}`, fetchOptions);
    } catch (cause) {
      const isTimeout = cause?.name === 'TimeoutError' || cause?.name === 'AbortError';
      const error = new Error(
        isTimeout
          ? 'Face Service quá thời gian phản hồi (Timeout).'
          : 'Không thể kết nối Face Service. Vui lòng kiểm tra dịch vụ Python FastAPI đang chạy.'
      );
      error.status = isTimeout ? 504 : 503;
      error.statusCode = error.status;
      error.errorCode = isTimeout ? FACE_ERROR_CODES.TIMEOUT : FACE_ERROR_CODES.UNAVAILABLE;
      error.cause = cause;
      throw error;
    }

    const data = await safeJson(response);
    if (!response.ok) {
      const message = typeof data === 'object' && data && data.detail ? data.detail : 'Yêu cầu Face Service thất bại';
      const error = new Error(message);
      error.status = response.status;
      error.statusCode = response.status;
      error.errorCode =
        response.status === 401 || response.status === 403
          ? FACE_ERROR_CODES.AUTH_ERROR
          : FACE_ERROR_CODES.SERVICE_ERROR;
      error.payload = data;
      throw error;
    }

    return data;
  };

  // Trích xuất vector khuôn mặt 512 chiều từ 1 ảnh
  const extractFaceEmbedding = async ({ imageBuffer, mimeType = 'image/jpeg', fileName = 'capture.jpg' }) => {
    const formData = new FormData();
    formData.append('image', new Blob([imageBuffer], { type: mimeType }), fileName);

    const data = await callFaceService({
      path: FACE_ENDPOINTS.EXTRACT,
      method: 'POST',
      body: formData,
      timeoutMs: 8000,
    });
    return validateExtractResponse(data);
  };

  // Phát hiện góc nghiêng đầu và tư thế khuôn mặt từ ảnh
  const detectFacePose = async ({ imageBuffer, mimeType = 'image/jpeg', fileName = 'capture.jpg' }) => {
    const formData = new FormData();
    formData.append('image', new Blob([imageBuffer], { type: mimeType }), fileName);

    const data = await callFaceService({
      path: FACE_ENDPOINTS.DETECT_POSE,
      method: 'POST',
      body: formData,
      timeoutMs: 5000,
    });
    return validateDetectPoseResponse(data);
  };

  // Gửi 5 ảnh góc mặt để đăng ký đa góc sang Face Service
  const enrollMultiAngle = async ({ files, nguoi_dung_id, ho_ten, ten_phong_ban = null }) => {
    const formData = new FormData();
    if (nguoi_dung_id) formData.append('employee_id', nguoi_dung_id);
    if (ho_ten) formData.append('full_name', ho_ten);
    if (ten_phong_ban) formData.append('department', ten_phong_ban);

    const angleFields = [
      'image_straight',
      'image_left',
      'image_right',
      'image_up',
      'image_down',
    ];

    if (files) {
      for (const field of angleFields) {
        if (files[field] && files[field][0]) {
          const f = files[field][0];
          const buffer = f.buffer || require('fs').readFileSync(f.path);
          formData.append(field, new Blob([buffer], { type: f.mimetype || 'image/jpeg' }), `${field}.jpg`);
        }
      }
    }

    const data = await callFaceService({
      path: FACE_ENDPOINTS.ENROLL_MULTI_ANGLE,
      method: 'POST',
      body: formData,
      timeoutMs: 30000,
    });
    return validateEnrollMultiAngleResponse(data);
  };

  // Nhận diện khuôn mặt 1:N kèm kiểm tra liveness, chất lượng ảnh và biên độ Top1-Top2
  const recognizeFace = async ({
    imageBuffer,
    threshold,
    margin,
    checkLiveness = true,
    checkQuality = true,
    mimeType = 'image/jpeg',
    fileName = 'attendance.jpg',
  }) => {
    const effectiveThreshold = getEffectiveThreshold(threshold);
    const effectiveMargin = getEffectiveMarginTop1Top2(margin);
    const formData = new FormData();
    formData.append('image', new Blob([imageBuffer], { type: mimeType }), fileName);

    const data = await callFaceService({
      path: `${FACE_ENDPOINTS.RECOGNIZE}?threshold=${effectiveThreshold}&margin=${effectiveMargin}&check_liveness=${checkLiveness}&check_quality=${checkQuality}`,
      method: 'POST',
      body: formData,
      timeoutMs: 8000,
    });
    return validateRecognizeResponse(data);
  };

  // Đồng bộ toàn bộ danh sách mẫu khuôn mặt vào chỉ mục FAISS RAM
  const syncFaissTemplates = async (templates) => {
    return callFaceService({
      path: FACE_ENDPOINTS.FAISS_SYNC,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templates }),
      timeoutMs: 15000,
    });
  };

  // Thêm hoặc cập nhật vector khuôn mặt của một nhân sự vào FAISS RAM
  const addFaissTemplate = async ({ nguoi_dung_id, embedding, embeddings, ho_ten, ma_can_bo }) => {
    const result = await callFaceService({
      path: FACE_ENDPOINTS.FAISS_ADD,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: nguoi_dung_id,
        embedding,
        embeddings,
        fullName: ho_ten,
        employeeId: ma_can_bo,
      }),
      timeoutMs: 8000,
    });
    await invalidateFaceCache().catch(() => {});
    return result;
  };

  // Xóa vector khuôn mặt của một nhân sự khỏi FAISS RAM
  const removeFaissTemplate = async (nguoi_dung_id) => {
    const result = await callFaceService({
      path: FACE_ENDPOINTS.FAISS_REMOVE,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: nguoi_dung_id }),
      timeoutMs: 8000,
    });
    await invalidateFaceCache().catch(() => {});
    return result;
  };

  // Lấy thống kê bộ nhớ FAISS của Face Service (bỏ bọc lớp data ngoài để trả trực tiếp total_vectors, total_users)
  const getFaissStats = async () => {
    const raw = await callFaceService({
      path: FACE_ENDPOINTS.FAISS_STATS,
      method: 'GET',
      timeoutMs: 5000,
    });
    return validateFaissStatsResponse(raw);
  };

  // Tự đồng bộ vector từ SQL Server lên FAISS RAM khi Face Service vừa khởi động lại hoặc lệch số lượng
  const ensureRamCacheWarm = async (force = false) => {
    try {
      const stats = await getFaissStats();
      const totalVectors = typeof stats.total_vectors === 'number' ? stats.total_vectors : 0;
      const totalUsers = typeof stats.total_users === 'number' ? stats.total_users : 0;

      const { MauKhuonMat, NguoiDung } = getModels();
      const activeUserInclude = {
        model: NguoiDung,
        as: 'nguoi_dung',
        attributes: ['id', 'ho_ten', 'ma_can_bo'],
        where: {
          kich_hoat: true,
          trang_thai_lam_viec: { [Op.ne]: 'da_nghi_viec' },
        },
        required: true,
      };
      const activeTemplateWhere = {
        mac_dinh: true,
        trang_thai: { [Op.ne]: 'bi_khoa' },
      };
      const dbTemplateCount = await MauKhuonMat.count({
        where: activeTemplateWhere,
        include: [{ model: NguoiDung, as: 'nguoi_dung', attributes: [], where: activeUserInclude.where, required: true }],
      });

      const needsSync = force || (totalVectors === 0 && dbTemplateCount > 0) || (totalUsers !== dbTemplateCount);

      if (needsSync) {
        logger.log(
          `[Face AI Self-Healing] Đồng bộ RAM Index với SQL Server (RAM: ${totalUsers} users, DB: ${dbTemplateCount} templates)...`
        );

        if (dbTemplateCount === 0) {
          await syncFaissTemplates([]);
          await invalidateFaceCache().catch(() => {});
          return { healed: true, count: 0, source: 'sqlserver_empty' };
        }

        const templates = await MauKhuonMat.findAll({
          where: activeTemplateWhere,
          include: [activeUserInclude],
        });

        const payload = [];
        for (const t of templates) {
          const u = t.nguoi_dung || {};
          const resolvedUserId = String(u.id || t.nguoi_dung_id || '');
          const fullName = u.ho_ten || 'Cán bộ';
          const staffCode = u.ma_can_bo || resolvedUserId;
          const avg = t.vector_trung_binh;
          const allVecs = t.vector_dac_trung || [];

          if (Array.isArray(avg) && avg.length === 512) {
            payload.push({ userId: resolvedUserId, employeeId: staffCode, fullName, embedding: avg });
          }
          if (Array.isArray(allVecs)) {
            allVecs.forEach((vec) => {
              if (Array.isArray(vec) && vec.length === 512) {
                payload.push({ userId: resolvedUserId, employeeId: staffCode, fullName, embedding: vec });
              }
            });
          }
        }

        await syncFaissTemplates(payload);
        await cacheFaceVectors(payload, 1800).catch(() => {});
        logger.log(
          `[Face AI Self-Healing] Đã đồng bộ thành công ${payload.length} vector cho ${dbTemplateCount} nhân sự từ SQL Server lên RAM.`
        );
        return { healed: true, count: payload.length, source: 'sqlserver' };
      }
      return { healed: false, count: totalVectors };
    } catch (err) {
      logger.warn('[Face AI Self-Healing] Thông báo tự phục hồi RAM Index:', err.message);
      return { healed: false, error: err.message };
    }
  };

  return {
    FACE_CONTRACT_VERSION,
    getEffectiveThreshold,
    getEffectiveMarginTop1Top2,
    callFaceService,
    extractFaceEmbedding,
    detectFacePose,
    enrollMultiAngle,
    recognizeFace,
    syncFaissTemplates,
    addFaissTemplate,
    removeFaissTemplate,
    getFaissStats,
    ensureRamCacheWarm,
  };
};

const defaultClient = createFaceServiceClient();

module.exports = {
  FACE_SERVICE_URL,
  FACE_CONTRACT_VERSION,
  createFaceServiceClient,
  getEffectiveThreshold: defaultClient.getEffectiveThreshold,
  getEffectiveMarginTop1Top2: defaultClient.getEffectiveMarginTop1Top2,
  callFaceService: defaultClient.callFaceService,
  extractFaceEmbedding: defaultClient.extractFaceEmbedding,
  detectFacePose: defaultClient.detectFacePose,
  enrollMultiAngle: defaultClient.enrollMultiAngle,
  recognizeFace: defaultClient.recognizeFace,
  syncFaissTemplates: defaultClient.syncFaissTemplates,
  addFaissTemplate: defaultClient.addFaissTemplate,
  removeFaissTemplate: defaultClient.removeFaissTemplate,
  getFaissStats: defaultClient.getFaissStats,
  ensureRamCacheWarm: defaultClient.ensureRamCacheWarm,
};
