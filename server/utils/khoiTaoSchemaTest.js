// Khởi tạo schema an toàn cho database test từ docs/schema_3nf_test_safe.sql (chặn tuyệt đối trên DB chính/production hoặc DB đã có bảng).
const fs = require('fs');
const path = require('path');
const {
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
  fetchExistingTables,
  assertSafeTestSqlScript,
} = require('../config/testDbSafety');

const DEFAULT_TEST_SCHEMA_PATH = path.resolve(__dirname, '../../docs/schema_3nf_test_safe.sql');

/**
 * Chạy quy trình khởi tạo schema test an toàn (hỗ trợ dependency injection cho unit test offline).
 */
const runTestSchemaInit = async (deps = {}) => {
  const env = deps.env || process.env;
  const guardPrefix = '[Schema Safety Guard]';

  // 1. Bắt buộc NODE_ENV=test trước khi nạp dotenv hoặc khởi tạo Sequelize
  const { testDbName, forbiddenNames } = resolveSafeTestDbConfig(env, guardPrefix);

  if (typeof deps.loadEnv === 'function') {
    deps.loadEnv();
  }

  let sequelizeInstance = deps.sequelize;
  let connectDBFn = deps.connectDB;

  if (!connectDBFn || !sequelizeInstance) {
    const dbModule = require('../config/db');
    connectDBFn = connectDBFn || dbModule.connectDB || dbModule;
    sequelizeInstance = sequelizeInstance || dbModule.sequelize;
  }

  // 2. Kết nối và xác minh SELECT DB_NAME() trên chính connection thực thi DDL
  await connectDBFn();
  const activeDb = await verifyLiveTestConnection(
    sequelizeInstance,
    testDbName,
    forbiddenNames,
    guardPrefix
  );

  // 3. Không tự động DROP TABLE hoặc ghi đè nếu database đã có bảng schema
  const existingTables = await fetchExistingTables(sequelizeInstance);
  if (existingTables.length > 0) {
    if (typeof sequelizeInstance.close === 'function') {
      await sequelizeInstance.close().catch(() => {});
    }
    throw new Error(
      `${guardPrefix} Database "${activeDb}" đã có ${existingTables.length} bảng (${existingTables.slice(0, 5).join(', ')}). Nghiêm cấm tự động DROP TABLE hoặc ghi đè schema.`
    );
  }

  // 4. Đọc và thẩm định script SQL test an toàn (không USE cố định, không DROP TABLE/CONSTRAINT)
  const schemaPath = deps.schemaPath || DEFAULT_TEST_SCHEMA_PATH;
  const readSql = deps.readFileSync || ((p) => fs.readFileSync(p, 'utf8'));
  const sqlText = readSql(schemaPath);
  const batches = assertSafeTestSqlScript(sqlText);

  // 5. Bắt buộc chạy DDL bên trong transaction trên cùng 1 connection; không cho phép fallback chạy ngoài transaction
  if (!sequelizeInstance || typeof sequelizeInstance.transaction !== 'function') {
    if (sequelizeInstance && typeof sequelizeInstance.close === 'function') {
      await sequelizeInstance.close().catch(() => {});
    }
    throw new Error(
      `${guardPrefix} Instance Sequelize bắt buộc phải hỗ trợ transaction khi chạy DDL khởi tạo schema test.`
    );
  }

  try {
    await sequelizeInstance.transaction(async (transaction) => {
      await verifyLiveTestConnection(
        sequelizeInstance,
        testDbName,
        forbiddenNames,
        guardPrefix,
        { transaction }
      );
      for (const batch of batches) {
        await sequelizeInstance.query(batch, { transaction });
      }
    });
  } catch (error) {
    // Đóng pool khi lỗi để tránh trạng thái phiên SET NOEXEC ON có thể còn sót trên connection SQL Server
    if (typeof sequelizeInstance.close === 'function') {
      await sequelizeInstance.close().catch(() => {});
    }
    throw error;
  }

  return {
    success: true,
    activeDb,
    batchesExecuted: batches.length,
    schemaPath,
  };
};

if (require.main === module) {
  if (process.env.NODE_ENV !== 'test') {
    console.error(
      `[Schema Safety Guard] Bắt buộc thiết lập NODE_ENV=test trước khi chạy khoiTaoSchemaTest.js (hiện tại: "${process.env.NODE_ENV || ''}").`
    );
    process.exit(1);
  }

  require('dotenv').config({ quiet: true });

  let dbMod = null;
  runTestSchemaInit({ loadEnv: () => {} })
    .then(async (result) => {
      dbMod = require('../config/db');
      console.log(
        `[Schema Test] Khởi tạo schema thành công trên database test "${result.activeDb}" (${result.batchesExecuted} batches).`
      );
      if (dbMod?.sequelize) {
        await dbMod.sequelize.close().catch(() => {});
      }
      process.exit(0);
    })
    .catch(async (err) => {
      console.error(err.message || err);
      try {
        dbMod = dbMod || require('../config/db');
        if (dbMod?.sequelize) await dbMod.sequelize.close().catch(() => {});
      } catch {}
      process.exit(1);
    });
}

module.exports = {
  DEFAULT_TEST_SCHEMA_PATH,
  runTestSchemaInit,
};
