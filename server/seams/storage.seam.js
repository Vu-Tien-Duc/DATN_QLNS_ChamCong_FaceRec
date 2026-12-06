// Contract/adapter nhỏ cho Object Storage (tách phụ thuộc MinIO/filesystem khỏi nghiệp vụ)
const defaultMinioStorage = require('../config/minio');
const { Readable } = require('stream');

const createStorageAdapter = (impl = defaultMinioStorage) => {
  if (!impl || typeof impl.putObject !== 'function' || typeof impl.getObject !== 'function') {
    throw new Error('Storage adapter không hợp lệ (yêu cầu putObject và getObject).');
  }

  return {
    putObject: (...args) => impl.putObject(...args),
    getObject: (...args) => impl.getObject(...args),
    getObjectStream: (...args) =>
      typeof impl.getObjectStream === 'function' ? impl.getObjectStream(...args) : null,
    deleteObject: (...args) =>
      typeof impl.deleteObject === 'function' ? impl.deleteObject(...args) : Promise.resolve(),
    deleteUserFaceFiles: (...args) =>
      typeof impl.deleteUserFaceFiles === 'function' ? impl.deleteUserFaceFiles(...args) : Promise.resolve(),
    getPresignedUrl: (...args) =>
      typeof impl.getPresignedUrl === 'function' ? impl.getPresignedUrl(...args) : Promise.resolve(''),
    getStorageStatus: () =>
      typeof impl.getStorageStatus === 'function'
        ? impl.getStorageStatus()
        : { driver: 'custom', isMinioAvailable: true },
  };
};

// Tạo storage giả trong RAM phục vụ unit test không đụng MinIO hoặc ổ đĩa
const createInMemoryStorageAdapter = () => {
  const objects = new Map();

  return {
    objects,
    async putObject(objectKey, buffer, contentType = 'application/octet-stream', metaData = {}) {
      if (!Buffer.isBuffer(buffer)) {
        throw new Error('Dữ liệu tải lên phải là một Buffer nhị phân.');
      }
      const key = String(objectKey).replace(/^\/+/, '');
      objects.set(key, {
        buffer: Buffer.from(buffer),
        contentType,
        metaData,
      });
      return {
        objectKey: key,
        bucket: 'in-memory',
        size: buffer.length,
        contentType,
        storage: 'memory',
      };
    },
    async getObject(objectKey) {
      const key = String(objectKey).replace(/^\/+/, '');
      const entry = objects.get(key);
      if (!entry) {
        const err = new Error(`Không tìm thấy tệp '${key}' trong bộ nhớ.`);
        err.code = 'ENOENT';
        err.statusCode = 404;
        throw err;
      }
      return {
        buffer: Buffer.from(entry.buffer),
        contentType: entry.contentType,
        size: entry.buffer.length,
        storage: 'memory',
      };
    },
    async getObjectStream(objectKey) {
      const result = await this.getObject(objectKey);
      return {
        stream: Readable.from(result.buffer),
        contentType: result.contentType,
        size: result.size,
        storage: 'memory',
      };
    },
    async deleteObject(objectKey) {
      const key = String(objectKey).replace(/^\/+/, '');
      objects.delete(key);
    },
    async deleteUserFaceFiles(userId, staffCode = null, photoPath = null) {
      const prefixes = [];
      if (staffCode) prefixes.push(`khuon_mat/face-${staffCode}-`);
      if (userId) prefixes.push(`khuon_mat/face-${userId}-`);
      for (const key of Array.from(objects.keys())) {
        if (prefixes.some((p) => key.startsWith(p)) || (photoPath && key.endsWith(photoPath))) {
          objects.delete(key);
        }
      }
    },
    async getPresignedUrl(objectKey) {
      return `/api/tai-tep/tep/${String(objectKey).split('/').pop()}`;
    },
    getStorageStatus() {
      return {
        driver: 'memory',
        isMinioAvailable: true,
        bucketInitialized: true,
        bucketName: 'in-memory',
        endpoint: 'memory://local',
      };
    },
  };
};

module.exports = {
  createStorageAdapter,
  createInMemoryStorageAdapter,
};
