// Chạy khởi tạo dữ liệu mẫu an toàn dành riêng cho database test (npm run seed:test).
const {
  REQUIRED_TEST_TABLES,
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
  assertTestSchemaReady,
} = require('../config/testDbSafety');

/**
 * Thực thi seed database test có khóa bảo vệ môi trường, DB_TEST_NAME, SELECT DB_NAME() và kiểm tra schema sẵn sàng.
 */
const runTestSeeder = async (deps = {}) => {
  const env = deps.env || process.env;
  const guardPrefix = '[Seed Safety Guard]';

  // 1. Bắt buộc NODE_ENV=test và DB_TEST_NAME hợp lệ (không trùng DB chính/production) TRƯỚC khi nạp db.js hoặc models
  const { testDbName, forbiddenNames } = resolveSafeTestDbConfig(env, guardPrefix);

  if (typeof deps.loadEnv === 'function') {
    deps.loadEnv();
  }

  let connectDBFn = deps.connectDB;
  let sequelizeInstance = deps.sequelize;
  if (!connectDBFn || !sequelizeInstance) {
    const dbModule = require('../config/db');
    connectDBFn = connectDBFn || dbModule.connectDB || dbModule;
    sequelizeInstance = sequelizeInstance || dbModule.sequelize;
  }

  // 2. Kết nối thông qua connectDB() và đối chiếu SELECT DB_NAME() thực tế với DB_TEST_NAME
  await connectDBFn();
  const activeDb = await verifyLiveTestConnection(
    sequelizeInstance,
    testDbName,
    forbiddenNames,
    guardPrefix
  );

  // 3. Kiểm tra các bảng bắt buộc đã tồn tại (không tự DROP hoặc tạo lại bảng)
  await assertTestSchemaReady(sequelizeInstance, activeDb, REQUIRED_TEST_TABLES, guardPrefix);

  // 4. Thực thi seedDatabase() sau khi mọi chốt an toàn đã đạt (truyền env/db deps để guard bên trong seedDatabase cũng kiểm tra)
  let seedDatabaseFn = deps.seedDatabase;
  if (!seedDatabaseFn) {
    ({ seedDatabase: seedDatabaseFn } = require('./khoiTaoDuLieuMau'));
  }

  const seedResult = await seedDatabaseFn({
    silent: Boolean(deps.silent),
    env,
    confirmedTargetDb: testDbName,
    connectDB: connectDBFn,
    sequelize: sequelizeInstance,
    models: deps.models,
    transactionRunner: deps.transactionRunner,
  });
  return {
    success: true,
    activeDb,
    seedResult,
  };
};

if (require.main === module) {
  if (process.env.NODE_ENV !== 'test') {
    console.error(
      `[Seed Safety Guard] Bắt buộc thiết lập NODE_ENV=test trước khi chạy seed:test (hiện tại: "${process.env.NODE_ENV || ''}").`
    );
    process.exit(1);
  }

  require('dotenv').config({ quiet: true });

  let dbMod = null;
  runTestSeeder({ loadEnv: () => {} })
    .then(async (res) => {
      dbMod = require('../config/db');
      console.log(`[Seeder Test] Hoàn tất khởi tạo dữ liệu mẫu trên database test "${res.activeDb}".`);
      if (dbMod?.sequelize) {
        await dbMod.sequelize.close().catch(() => {});
      }
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Seeder Test Error]', err.message || err);
      try {
        dbMod = dbMod || require('../config/db');
        if (dbMod?.sequelize) await dbMod.sequelize.close().catch(() => {});
      } catch {}
      process.exit(1);
    });
}

module.exports = {
  runTestSeeder,
};
