// Contract/adapter nhỏ cho Cache & Lock (tách phụ thuộc Redis khỏi nghiệp vụ cần kiểm thử)
const defaultRedisConfig = require('../config/redis');

// Bọc dynamic qua `impl` để tương thích với cả singleton Redis và test mock/patch trên config/redis
const createCacheAdapter = (impl = defaultRedisConfig) => {
  if (!impl || typeof impl.redisGet !== 'function' || typeof impl.redisSetIfAbsent !== 'function') {
    throw new Error('Cache adapter không hợp lệ (thiếu redisGet / redisSetIfAbsent).');
  }

  return {
    isReady: () => Boolean(impl.isRedisReady?.()),
    get: (...args) => impl.redisGet(...args),
    set: (...args) => impl.redisSet(...args),
    setIfAbsent: (...args) => impl.redisSetIfAbsent(...args),
    del: (...args) => impl.redisDel(...args),
    getJson: (...args) => impl.redisGetJson(...args),
    setJson: (...args) => impl.redisSetJson(...args),
    checkAndSetCooldown: (...args) => impl.checkAndSetCooldown(...args),
    getCooldownRemaining: (...args) => impl.getCooldownRemaining(...args),
    resetCooldown: (...args) => impl.resetCooldown(...args),
    acquireLock: (...args) => impl.acquireRedisLock(...args),
    releaseLock: (...args) => impl.releaseRedisLock(...args),
  };
};

// Tạo cache/lock giả thuần RAM cho unit test (không kết nối Redis, không sinh interval)
const createInMemoryCacheAdapter = ({ ready = true, nowFn = () => Date.now() } = {}) => {
  const store = new Map();
  const locks = new Map();
  let storageReady = Boolean(ready);

  const readValidEntry = (key) => {
    const item = store.get(key);
    if (!item) return null;
    if (item.expiresAt !== null && item.expiresAt <= nowFn()) {
      store.delete(key);
      return null;
    }
    return item;
  };

  return {
    store,
    setReady(nextReady) {
      storageReady = Boolean(nextReady);
    },
    isReady() {
      return storageReady;
    },
    async get(key) {
      const item = readValidEntry(key);
      return item ? item.value : null;
    },
    async set(key, value, ttlSeconds = null) {
      const ttl = Number(ttlSeconds);
      const expiresAt = Number.isFinite(ttl) && ttl > 0 ? nowFn() + ttl * 1000 : null;
      store.set(key, { value: typeof value === 'string' ? value : String(value), expiresAt });
      return true;
    },
    async setIfAbsent(key, value, ttlSeconds = null) {
      if (readValidEntry(key)) return false;
      const ttl = Number(ttlSeconds);
      const expiresAt = Number.isFinite(ttl) && ttl > 0 ? nowFn() + ttl * 1000 : null;
      store.set(key, { value: typeof value === 'string' ? value : String(value), expiresAt });
      return true;
    },
    async del(key) {
      store.delete(key);
      return true;
    },
    async getJson(key) {
      const raw = await this.get(key);
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    },
    async setJson(key, data, ttlSeconds = null) {
      return this.set(key, JSON.stringify(data), ttlSeconds);
    },
    async checkAndSetCooldown(userId, cooldownSeconds = 60) {
      const key = `ATTENDANCE_COOLDOWN:${userId}`;
      const existing = readValidEntry(key);
      if (existing) {
        const remainingSeconds = Math.max(1, Math.ceil((existing.expiresAt - nowFn()) / 1000));
        return { allowed: false, remainingSeconds };
      }
      await this.set(key, String(nowFn()), cooldownSeconds);
      return { allowed: true, remainingSeconds: 0 };
    },
    async getCooldownRemaining(userId) {
      const existing = readValidEntry(`ATTENDANCE_COOLDOWN:${userId}`);
      if (!existing || !existing.expiresAt) return 0;
      return Math.max(0, Math.ceil((existing.expiresAt - nowFn()) / 1000));
    },
    async resetCooldown(userId) {
      return this.del(`ATTENDANCE_COOLDOWN:${userId}`);
    },
    async acquireLock(lockKey, ttlSeconds = 60, workerId = 'worker') {
      const key = String(lockKey).toUpperCase().trim();
      const current = locks.get(key);
      if (current && current.expiresAt > nowFn()) return false;
      locks.set(key, { workerId, expiresAt: nowFn() + ttlSeconds * 1000 });
      return true;
    },
    async releaseLock(lockKey, workerId = 'worker') {
      const key = String(lockKey).toUpperCase().trim();
      const current = locks.get(key);
      if (!current || current.workerId !== workerId) return false;
      locks.delete(key);
      return true;
    },
  };
};

module.exports = {
  createCacheAdapter,
  createInMemoryCacheAdapter,
};
