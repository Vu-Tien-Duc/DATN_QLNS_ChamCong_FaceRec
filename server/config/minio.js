// Lưu tệp mới trên MinIO/S3; local paths chỉ hỗ trợ đọc dữ liệu cũ.
const Minio = require('minio');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

// Tạo instance object storage có thể tiêm env, MinioClient và fs phục vụ kiểm thử độc lập
const createObjectStorage = ({
  env = process.env,
  MinioClient = Minio.Client,
  fsModule = fs,
  fspModule = fsp,
  pathModule = path,
  baseDir = path.resolve(__dirname, '../..'),
} = {}) => {
  const MINIO_ENDPOINT = env.MINIO_ENDPOINT || 'localhost';
  const MINIO_PORT = parseInt(env.MINIO_PORT, 10) || 9000;
  const MINIO_USE_SSL = env.MINIO_USE_SSL === 'true';
  const MINIO_ACCESS_KEY = env.MINIO_ACCESS_KEY || 'minioadmin';
  const MINIO_SECRET_KEY = env.MINIO_SECRET_KEY || 'minioadmin';
  const MINIO_BUCKET_NAME = env.MINIO_BUCKET_NAME || 'datn-qlns-storage';
  const MINIO_REGION = env.MINIO_REGION || 'us-east-1';
  const STORAGE_DRIVER = String(env.STORAGE_DRIVER || 'minio').toLowerCase();

  // Giữ đường dẫn cũ để đọc/xóa dữ liệu đã được lưu trước khi chuyển sang MinIO.
  const LOCAL_STORAGE_ROOT = pathModule.resolve(
    env.STORAGE_LOCAL_DIR || pathModule.resolve(baseDir, 'storage-uploads')
  );
  const getLocalEvidenceDir = () =>
    pathModule.resolve(env.ATTENDANCE_EVIDENCE_DIR || pathModule.resolve(baseDir, 'private/attendance-evidence'));

  let minioClient = null;
  let isMinioAvailable = false;
  let bucketInitialized = false;

  // Khởi tạo hoặc tái sử dụng MinIO Client
  const getMinioClient = () => {
    if (minioClient) return minioClient;

    if (STORAGE_DRIVER === 'local') {
      isMinioAvailable = false;
      return null;
    }

    try {
      minioClient = new MinioClient({
        endPoint: MINIO_ENDPOINT,
        port: MINIO_PORT,
        useSSL: MINIO_USE_SSL,
        accessKey: MINIO_ACCESS_KEY,
        secretKey: MINIO_SECRET_KEY,
        region: MINIO_REGION,
      });
    } catch (error) {
      console.error(`[Object Storage] Không thể khởi tạo MinIO Client: ${error.message}`);
      isMinioAvailable = false;
      minioClient = null;
    }

    return minioClient;
  };

  // Kiểm tra và tự động tạo bucket MinIO nếu chưa tồn tại
  const ensureBucketExists = async (bucketName = MINIO_BUCKET_NAME) => {
    if (bucketInitialized && isMinioAvailable) return true;

    const client = getMinioClient();
    if (!client) {
      isMinioAvailable = false;
      return false;
    }

    try {
      const exists = await client.bucketExists(bucketName);
      if (!exists) {
        await client.makeBucket(bucketName, MINIO_REGION);
        console.log(`[Object Storage] Đã tạo mới Bucket '${bucketName}' trên MinIO.`);
      }
      isMinioAvailable = true;
      bucketInitialized = true;
      return true;
    } catch (error) {
      isMinioAvailable = false;
      if (env.NODE_ENV !== 'test') {
        console.error(`[Object Storage] MinIO Server (${MINIO_ENDPOINT}:${MINIO_PORT}) chưa sẵn sàng: ${error.message}`);
      }
      return false;
    }
  };

  const assertPathWithinRoot = (rootDir, targetPath) => {
    const resolvedRoot = pathModule.resolve(rootDir);
    const resolvedTarget = pathModule.resolve(targetPath);
    if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + pathModule.sep)) {
      throw new Error('Phát hiện truy cập tệp vượt quá phạm vi thư mục lưu trữ cho phép.');
    }
    return resolvedTarget;
  };

  const sanitizeObjectKey = (objectKey) => {
    if (typeof objectKey !== 'string' || !objectKey.trim()) {
      throw new Error('Đường dẫn tệp (objectKey) không hợp lệ.');
    }
    if (objectKey.includes('\0') || /^[a-zA-Z]:/.test(objectKey.trim())) {
      throw new Error('Đường dẫn tệp (objectKey) chứa ký tự không hợp lệ.');
    }
    const normalized = objectKey.replace(/\\/g, '/').replace(/^\/+/, '');
    const segments = normalized.split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((seg) => seg === '..' || seg === '.')) {
      throw new Error('Đường dẫn tệp (objectKey) chứa phân đoạn traversal không hợp lệ.');
    }
    return segments.join('/');
  };

  // Quy đổi objectKey thành đường dẫn lưu trữ cục bộ an toàn (chống Path Traversal)
  const resolveLocalPath = (objectKey) => {
    const cleanKey = sanitizeObjectKey(objectKey);
    if (cleanKey.startsWith('minh_chung/') || cleanKey.startsWith('evidence/')) {
      const filename = cleanKey.startsWith('minh_chung/')
        ? cleanKey.slice('minh_chung/'.length)
        : cleanKey.slice('evidence/'.length);
      const evidenceRoot = getLocalEvidenceDir();
      const customEvidencePath = assertPathWithinRoot(evidenceRoot, pathModule.join(evidenceRoot, filename));
      if (fsModule.existsSync(customEvidencePath)) return customEvidencePath;
      const internalEvidenceRoot = pathModule.resolve(baseDir, 'private/attendance-evidence');
      const internalEvidencePath = assertPathWithinRoot(internalEvidenceRoot, pathModule.join(internalEvidenceRoot, filename));
      if (fsModule.existsSync(internalEvidencePath)) return internalEvidencePath;
      return customEvidencePath;
    }
    const externalPath = assertPathWithinRoot(LOCAL_STORAGE_ROOT, pathModule.join(LOCAL_STORAGE_ROOT, cleanKey));
    if (fsModule.existsSync(externalPath)) {
      return externalPath;
    }
    const internalRoot = pathModule.resolve(baseDir, 'uploads');
    const internalPath = assertPathWithinRoot(internalRoot, pathModule.join(internalRoot, cleanKey));
    if (fsModule.existsSync(internalPath)) {
      return internalPath;
    }
    return externalPath;
  };

  // Chỉ ghi lên MinIO để tránh lưu dữ liệu mới ngoài object storage.
  const putObject = async (objectKey, buffer, contentType = 'application/octet-stream', metaData = {}) => {
    if (!Buffer.isBuffer(buffer)) {
      throw new Error('Dữ liệu tải lên phải là một Buffer nhị phân.');
    }

    const cleanKey = sanitizeObjectKey(objectKey);
    const hasMinio = await ensureBucketExists();
    if (!hasMinio || !minioClient) {
      throw new Error(
        `Không thể lưu tệp '${cleanKey}' lên MinIO (${MINIO_ENDPOINT}:${MINIO_PORT}). Kiểm tra kết nối, thông tin truy cập và bucket '${MINIO_BUCKET_NAME}'.`
      );
    }

    const sanitizedMeta = {};
    for (const [k, v] of Object.entries(metaData)) {
      if (typeof v === 'string') {
        sanitizedMeta[k] = encodeURIComponent(v);
      } else if (v !== undefined && v !== null) {
        sanitizedMeta[k] = String(v);
      }
    }
    const uploadMeta = {
      'Content-Type': contentType,
      ...sanitizedMeta,
    };

    try {
      await minioClient.putObject(MINIO_BUCKET_NAME, cleanKey, buffer, buffer.length, uploadMeta);
      return {
        objectKey: cleanKey,
        bucket: MINIO_BUCKET_NAME,
        size: buffer.length,
        contentType,
        storage: 'minio',
      };
    } catch (error) {
      console.error(`[Object Storage] Ghi tệp '${cleanKey}' lên MinIO thất bại: ${error.message}`);
      throw new Error(`Không thể lưu tệp '${cleanKey}' lên MinIO: ${error.message}`);
    }
  };

  // Đọc tệp thành Buffer từ MinIO hoặc thư mục cục bộ
  const getObject = async (objectKey) => {
    const cleanKey = sanitizeObjectKey(objectKey);
    const hasMinio = await ensureBucketExists();

    if (hasMinio && minioClient) {
      try {
        const dataStream = await minioClient.getObject(MINIO_BUCKET_NAME, cleanKey);
        const chunks = [];
        for await (const chunk of dataStream) {
          chunks.push(chunk);
        }
        const buffer = Buffer.concat(chunks);

        let contentType = 'application/octet-stream';
        try {
          const stat = await minioClient.statObject(MINIO_BUCKET_NAME, cleanKey);
          if (stat?.metaData?.['content-type']) {
            contentType = stat.metaData['content-type'];
          }
        } catch {}

        return {
          buffer,
          contentType,
          size: buffer.length,
          storage: 'minio',
        };
      } catch {}
    }

    const localPath = resolveLocalPath(cleanKey);
    if (!fsModule.existsSync(localPath)) {
      const error = new Error(`Không tìm thấy tệp '${cleanKey}' trong hệ thống lưu trữ.`);
      error.code = 'ENOENT';
      error.statusCode = 404;
      throw error;
    }

    const buffer = await fspModule.readFile(localPath);
    const ext = pathModule.extname(cleanKey).toLowerCase();
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    return {
      buffer,
      contentType: mimeMap[ext] || 'application/octet-stream',
      size: buffer.length,
      storage: 'local',
    };
  };

  // Lấy luồng đọc (Readable Stream) để stream trực tiếp về client
  const getObjectStream = async (objectKey) => {
    const cleanKey = sanitizeObjectKey(objectKey);
    const hasMinio = await ensureBucketExists();

    if (hasMinio && minioClient) {
      try {
        const dataStream = await minioClient.getObject(MINIO_BUCKET_NAME, cleanKey);
        let contentType = 'application/octet-stream';
        let size = 0;
        try {
          const stat = await minioClient.statObject(MINIO_BUCKET_NAME, cleanKey);
          contentType = stat?.metaData?.['content-type'] || contentType;
          size = stat?.size || 0;
        } catch {}

        return {
          stream: dataStream,
          contentType,
          size,
          storage: 'minio',
        };
      } catch {}
    }

    const localPath = resolveLocalPath(cleanKey);
    if (!fsModule.existsSync(localPath)) {
      const error = new Error(`Không tìm thấy tệp '${cleanKey}'.`);
      error.code = 'ENOENT';
      error.statusCode = 404;
      throw error;
    }

    const stat = await fspModule.stat(localPath);
    const ext = pathModule.extname(cleanKey).toLowerCase();
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    return {
      stream: fsModule.createReadStream(localPath),
      contentType: mimeMap[ext] || 'application/octet-stream',
      size: stat.size,
      storage: 'local',
    };
  };

  // Xóa tệp trên cả MinIO và bản sao cục bộ (strict: true ném lỗi nếu MinIO/cục bộ xóa thất bại)
  const deleteObject = async (objectKey, { strict = false } = {}) => {
    const cleanKey = sanitizeObjectKey(objectKey);
    const hasMinio = await ensureBucketExists();

    if (STORAGE_DRIVER !== 'local' && strict && (!hasMinio || !minioClient)) {
      throw new Error('MinIO chưa sẵn sàng hoặc mất kết nối để xóa tệp.');
    }

    if (hasMinio && minioClient) {
      try {
        await minioClient.removeObject(MINIO_BUCKET_NAME, cleanKey);
      } catch (error) {
        const code = String(error?.code || '');
        const isNotFound = code === 'NoSuchKey' || code === 'NotFound' || error?.statusCode === 404;
        if (strict && !isNotFound) {
          throw error;
        }
      }
    }

    const localPath = resolveLocalPath(cleanKey);
    if (fsModule.existsSync(localPath)) {
      try {
        await fspModule.unlink(localPath);
      } catch (err) {
        if (strict && err?.code !== 'ENOENT') {
          throw err;
        }
      }
    }
  };

  // Xóa toàn bộ ảnh khuôn mặt của một nhân sự (trên cả MinIO và thư mục cục bộ)
  const deleteUserFaceFiles = async (userId, staffCode = null, photoPath = null) => {
    if (!userId && !staffCode && !photoPath) return;
    const idStr = userId ? userId.toString() : '';
    const codeStr = staffCode ? staffCode.toString().replace(/[^a-zA-Z0-9_-]/g, '_') : '';

    const prefixes = [];
    if (codeStr) prefixes.push(`khuon_mat/face-${codeStr}-`);
    if (idStr) prefixes.push(`khuon_mat/face-${idStr}-`);

    const hasMinio = await ensureBucketExists();
    if (hasMinio && minioClient) {
      try {
        const objectsToDelete = new Set();

        if (photoPath) {
          const clean = photoPath.replace(/^\/api\/(?:v1\/)?uploads\//, '').replace(/^\/uploads\//, '');
          const objKey = clean.startsWith('khuon_mat/') ? clean : `khuon_mat/${clean}`;
          objectsToDelete.add(objKey);
        }

        for (const prefix of prefixes) {
          const stream = minioClient.listObjects(MINIO_BUCKET_NAME, prefix, true);
          for await (const obj of stream) {
            if (obj && obj.name) {
              objectsToDelete.add(obj.name);
            }
          }
        }

        if (objectsToDelete.size > 0) {
          await minioClient.removeObjects(MINIO_BUCKET_NAME, Array.from(objectsToDelete));
        }
      } catch (minioErr) {
        console.warn('[Object Storage] Lỗi khi xóa tệp MinIO cho user:', minioErr.message);
      }
    }

    const localDirs = [
      pathModule.join(LOCAL_STORAGE_ROOT, 'khuon_mat'),
      pathModule.resolve(baseDir, 'uploads/faces'),
    ];

    for (const dir of localDirs) {
      if (fsModule.existsSync(dir)) {
        try {
          const files = await fspModule.readdir(dir);
          for (const file of files) {
            const matchesCode = codeStr && file.startsWith(`face-${codeStr}-`);
            const matchesId = idStr && file.startsWith(`face-${idStr}-`);
            const matchesPhoto = photoPath && file === pathModule.basename(photoPath);
            if (matchesCode || matchesId || matchesPhoto) {
              await fspModule.unlink(pathModule.join(dir, file)).catch(() => {});
            }
          }
        } catch {}
      }
    }
  };

  // Tạo URL tải tệp có thời hạn (mặc định 15 phút); fallback về endpoint proxy nội bộ khi MinIO offline
  const getPresignedUrl = async (objectKey, expirySeconds = 900) => {
    const cleanKey = sanitizeObjectKey(objectKey);
    const hasMinio = await ensureBucketExists();

    if (hasMinio && minioClient) {
      try {
        const url = await minioClient.presignedGetObject(MINIO_BUCKET_NAME, cleanKey, expirySeconds);
        return url;
      } catch (error) {
        console.warn(`[Object Storage] Không thể sinh Presigned URL cho '${cleanKey}': ${error.message}`);
      }
    }

    return `/api/tai-tep/tep/${pathModule.basename(cleanKey)}`;
  };

  // Trả về trạng thái kết nối MinIO và driver lưu trữ hiện tại
  const getStorageStatus = () => ({
    driver: STORAGE_DRIVER,
    isMinioAvailable,
    bucketInitialized,
    bucketName: MINIO_BUCKET_NAME,
    endpoint: `${MINIO_ENDPOINT}:${MINIO_PORT}`,
  });

  return {
    getMinioClient,
    ensureBucketExists,
    putObject,
    getObject,
    getObjectStream,
    deleteObject,
    deleteUserFaceFiles,
    resolveLocalPath,
    getPresignedUrl,
    getStorageStatus,
    MINIO_BUCKET_NAME,
    LOCAL_STORAGE_ROOT,
    getLocalEvidenceDir,
  };
};

const defaultStorage = createObjectStorage();

module.exports = {
  ...defaultStorage,
  createObjectStorage,
};
