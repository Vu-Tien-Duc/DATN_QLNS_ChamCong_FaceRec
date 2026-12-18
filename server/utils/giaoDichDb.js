// Tiện ích bọc giao dịch ACID (Transaction) trên SQL Server qua Sequelize, tự động rollback khi có lỗi.
const { sequelize } = require('../config/db');

// Tạo hàm thực thi Transaction từ instance Sequelize (hỗ trợ Dependency Injection khi unit test)
const createTransactionRunner = (db = sequelize) => {
  if (!db || typeof db.transaction !== 'function') {
    throw new Error('Transaction provider không hợp lệ (thiếu phương thức transaction).');
  }
  return async (workFn) => db.transaction(async (t) => workFn(t));
};

// Chạy nghiệp vụ trong 1 Transaction ACID: tự động commit khi thành công và rollback toàn bộ nếu phát sinh lỗi
const runInTransaction = async (workFn, options = {}) => {
  const runner =
    typeof options?.transactionRunner === 'function'
      ? options.transactionRunner
      : createTransactionRunner(options?.db || sequelize);
  return runner(workFn);
};

module.exports = {
  runInTransaction,
  createTransactionRunner,
};
