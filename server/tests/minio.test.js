const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Minio = require('minio');

let minioAvailable = false;
const uploadedObjects = [];

process.env.STORAGE_DRIVER = 'minio';
process.env.MINIO_ENDPOINT = '127.0.0.1';
process.env.MINIO_PORT = '9000';
process.env.MINIO_BUCKET_NAME = 'test-bucket';
process.env.STORAGE_LOCAL_DIR = path.join(os.tmpdir(), `minio-write-test-${process.pid}`);
process.env.NODE_ENV = 'test';

const originalClient = Minio.Client;
Minio.Client = class {
  async bucketExists() {
    if (!minioAvailable) {
      throw new Error('MinIO unavailable');
    }
    return true;
  }

  async putObject(bucket, objectKey) {
    uploadedObjects.push({ bucket, objectKey });
  }
};

const storage = require('../config/minio');

test('putObject rejects when MinIO is unavailable and does not create local storage', async () => {
  await assert.rejects(
    storage.putObject('avatars/test.png', Buffer.from('image')),
    /Không thể lưu tệp 'avatars\/test\.png' lên MinIO/
  );
  assert.equal(fs.existsSync(process.env.STORAGE_LOCAL_DIR), false);
});

test('putObject stores files on MinIO without creating a local mirror', async () => {
  minioAvailable = true;
  const result = await storage.putObject('avatars/test.png', Buffer.from('image'));

  assert.equal(result.storage, 'minio');
  assert.deepEqual(uploadedObjects, [{ bucket: 'test-bucket', objectKey: 'avatars/test.png' }]);
  assert.equal(fs.existsSync(process.env.STORAGE_LOCAL_DIR), false);
});

test.after(() => {
  Minio.Client = originalClient;
});
