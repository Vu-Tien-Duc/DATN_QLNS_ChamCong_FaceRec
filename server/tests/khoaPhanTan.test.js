process.env.NODE_ENV = 'test';
process.env.DISABLE_REDIS = 'true';

const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const {
  acquireLock,
  releaseLock,
  resetMemoryLocks,
  withDistributedLock,
} = require('../utils/khoaPhanTan');

afterEach(() => {
  resetMemoryLocks();
});

test('throws an explicit conflict when an attendance lock is already held', async () => {
  const lockKey = `attendance_punch:test-${Date.now()}`;
  const acquired = await acquireLock(lockKey, 15, 'worker-current');
  assert.equal(acquired, true);

  let taskRan = false;

  try {
    await assert.rejects(
      withDistributedLock(
        lockKey,
        15,
        async () => {
          taskRan = true;
        },
        { workerId: 'worker-contending', throwOnBusy: true }
      ),
      (error) =>
        error.code === 'DISTRIBUTED_LOCK_BUSY' &&
        error.errorCode === 'DISTRIBUTED_LOCK_BUSY' &&
        error.statusCode === 409
    );
    assert.equal(taskRan, false);
  } finally {
    await releaseLock(lockKey, 'worker-current');
  }
});

test('preserves the default null result for callers that intentionally skip a busy job', async () => {
  const lockKey = `background_job:test-${Date.now()}`;
  assert.equal(await acquireLock(lockKey, 15, 'worker-current'), true);

  try {
    const result = await withDistributedLock(
      lockKey,
      15,
      async () => 'should not run',
      { workerId: 'worker-contending' }
    );
    assert.equal(result, null);
  } finally {
    await releaseLock(lockKey, 'worker-current');
  }
});
