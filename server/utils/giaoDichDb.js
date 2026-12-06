// Quản lý giao dịch ACID với SQL Server qua Sequelize (hỗ trợ dependency seam khi kiểm thử).
const { sequelize } = require('../config/db');

// Tạo transaction runner từ một instance Sequelize hoặc adapter tương thích
const createTransactionRunner = (db = sequelize) => {
  if (!db || typeof db.transaction !== 'function') {
    throw new Error('Transaction provider không hợp lệ (thiếu phương thức transaction).');
  }
  return async (workFn) => db.transaction(async (t) => workFn(t));
};

// Thực thi hàm nghiệp vụ bên trong một transaction ACID của Sequelize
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
