// Cơ chế khóa phân tán (Distributed Lock) theo thứ tự dự phòng: Redis -> SQL Server -> RAM cục bộ.
const { sequelize, CauHinhHeThong } = require('../models');
const { acquireRedisLock, releaseRedisLock, isRedisReady } = require('../config/redis');

// Sinh mã định danh duy nhất cho tiến trình hiện tại (dùng PID + chuỗi ngẫu nhiên) để xác thực chủ sở hữu khóa
const generateWorkerId = () =>
  `worker_${process.pid}_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;

const DEFAULT_WORKER_ID = generateWorkerId();
const memoryLocks = new Map();

// Xóa toàn bộ khóa tạm trong RAM cục bộ (phục vụ reset trạng thái khi chạy unit test)
const resetMemoryLocks = () => {
  memoryLocks.clear();
};

// Kiểm tra kết nối SQL Server có khả dụng để làm tầng dự phòng lưu khóa phân tán hay không
const isSqlDbAvailable = async () => {
  if (process.env.NODE_ENV === 'test') return false;
  try {
    await sequelize.authenticate();
    return true;
  } catch {
    return false;
  }
};

// Giành khóa trên RAM cục bộ của tiến trình Node.js khi cả Redis và SQL Server đều không khả dụng
const acquireMemoryLock = (normalizedKey, now, expiresAt, workerId) => {
  const existing = memoryLocks.get(normalizedKey);
  if (existing && existing.isLocked && existing.expiresAt > now && existing.lockedBy !== workerId) {
    return false;
  }
  memoryLocks.set(normalizedKey, {
    isLocked: true,
    lockedBy: workerId,
    acquiredAt: now,
    expiresAt,
  });
  return true;
};

// Giành khóa phân tán (Distributed Lock) với thời hạn TTL theo thứ tự ưu tiên: Redis -> SQL Server -> RAM
const acquireLock = async (lockKey, ttlSeconds = 60, workerId = DEFAULT_WORKER_ID) => {
  if (!lockKey || typeof lockKey !== 'string') {
    throw new Error('[DistributedLock] lockKey phải là chuỗi ký tự hợp lệ.');
  }

  // Ưu tiên tầng 1: dùng khóa nguyên tử trên Redis (SET NX EX) khi Redis đang sẵn sàng
  if (isRedisReady()) {
    const redisAcquired = await acquireRedisLock(lockKey, ttlSeconds, workerId);
    if (redisAcquired !== null) return redisAcquired;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  const normalizedKey = `LOCK_${lockKey.toUpperCase().trim()}`;

  if (!(await isSqlDbAvailable())) {
    return acquireMemoryLock(normalizedKey, now, expiresAt, workerId);
  }

  // Tầng 2 (SQL Server): dùng Transaction kèm khóa bi quan (Pessimistic Lock - SELECT FOR UPDATE) chống race condition
  try {
    return await sequelize.transaction(async (transaction) => {
      const existing = await CauHinhHeThong.findOne({
        where: { khoa_cau_hinh: normalizedKey },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      const newLockVal = {
        isLocked: true,
        lockedBy: workerId,
        acquiredAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
      };

      if (existing) {
        const val = existing.gia_tri || {};
        const exp = val.expiresAt ? new Date(val.expiresAt) : null;
        // Chỉ cho phép chiếm lại khóa nếu đã mở, cùng chủ sở hữu, hoặc đã quá hạn TTL (tránh deadlock)
        const canSteal = !val.isLocked || val.lockedBy === workerId || (exp && exp <= now);
        if (!canSteal) return false;

        existing.gia_tri = newLockVal;
        await existing.save({ transaction });
        return true;
      }

      await CauHinhHeThong.create(
        {
          khoa_cau_hinh: normalizedKey,
          gia_tri: newLockVal,
          nhom: 'SYSTEM',
          mo_ta: `Khóa phân tán cho tiến trình nền (${lockKey})`,
        },
        { transaction }
      );
      return true;
    });
  } catch (error) {
    // Nếu 2 tiến trình cùng tạo khóa mới đồng thời, lỗi trùng Unique Key nghĩa là tiến trình khác đã giành khóa trước
    if (error.name === 'SequelizeUniqueConstraintError') return false;
    return acquireMemoryLock(normalizedKey, now, expiresAt, workerId);
  }
};

// Giải phóng khóa phân tán theo đúng chủ sở hữu (workerId) để không xóa nhầm khóa của tiến trình khác
const releaseLock = async (lockKey, workerId = DEFAULT_WORKER_ID) => {
  if (!lockKey || typeof lockKey !== 'string') return false;

  if (isRedisReady()) {
    const redisReleased = await releaseRedisLock(lockKey, workerId);
    if (redisReleased !== null) return redisReleased;
  }

  const normalizedKey = `LOCK_${lockKey.toUpperCase().trim()}`;
  const now = new Date();

  if (!(await isSqlDbAvailable())) {
    const existing = memoryLocks.get(normalizedKey);
    if (existing && existing.lockedBy === workerId) {
      memoryLocks.set(normalizedKey, {
        isLocked: false,
        lockedBy: null,
        releasedAt: now,
        expiresAt: now,
      });
      return true;
    }
    return false;
  }

  try {
    const existing = await CauHinhHeThong.findOne({ where: { khoa_cau_hinh: normalizedKey } });
    if (!existing) return false;
    const val = existing.gia_tri || {};
    if (val.lockedBy !== workerId) return false;

    existing.gia_tri = {
      ...val,
      isLocked: false,
      releasedAt: now.toISOString(),
    };
    await existing.save();
    return true;
  } catch (error) {
    console.error(`[DistributedLock] Lỗi khi giải phóng khóa '${lockKey}':`, error.message);
    return false;
  }
};

// Hàm bọc tác vụ trong khóa phân tán: trả lỗi 409 nếu bật throwOnBusy và luôn giải phóng khóa trong khối finally
const withDistributedLock = async (lockKey, ttlSeconds, taskFn, options = {}) => {
  const workerId = options.workerId || generateWorkerId();
  const prefix = options.logPrefix || '[DistributedLock]';

  const acquired = await acquireLock(lockKey, ttlSeconds, workerId);
  if (!acquired) {
    if (options.throwOnBusy) {
      const err = new Error(`Khóa phân tán '${lockKey}' đang được tiến trình khác xử lý.`);
      err.code = 'DISTRIBUTED_LOCK_BUSY';
      err.statusCode = 409;
      err.errorCode = 'DISTRIBUTED_LOCK_BUSY';
      throw err;
    }
    console.log(`${prefix} Khóa '${lockKey}' đang được tiến trình khác xử lý hoặc chưa hết hạn TTL. Bỏ qua lượt chạy này.`);
    return null;
  }

  try {
    return await taskFn();
  } finally {
    try {
      await releaseLock(lockKey, workerId);
    } catch (releaseErr) {
      console.warn(`${prefix} Cảnh báo khi giải phóng khóa '${lockKey}':`, releaseErr.message);
    }
  }
};

module.exports = {
  DEFAULT_WORKER_ID,
  generateWorkerId,
  acquireLock,
  releaseLock,
  withDistributedLock,
  resetMemoryLocks,
};
