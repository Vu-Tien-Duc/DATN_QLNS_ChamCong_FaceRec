// Kết nối SQL Server qua Sequelize (mặc định dùng cột snake_case và giữ nguyên tên bảng tiếng Việt).
const { Sequelize } = require('sequelize');
const {
  DEFAULT_MAIN_DB_NAME,
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
} = require('./testDbSafety');

const isTestEnv = process.env.NODE_ENV === 'test';
const rawMainDbName = String(process.env.DB_NAME || DEFAULT_MAIN_DB_NAME).trim();
const testConfig = isTestEnv ? resolveSafeTestDbConfig(process.env, '[Database Safety]') : null;
const dbName = isTestEnv ? testConfig.testDbName : rawMainDbName;
const dbUser = process.env.DB_USER || 'sa';
const dbPassword = process.env.DB_PASSWORD || '';
const dbHost = process.env.DB_HOST || 'localhost';
const dbPort = parseInt(process.env.DB_PORT || '1433', 10);
const dbInstance = process.env.DB_INSTANCE || undefined;
const dbEncrypt = process.env.DB_ENCRYPT === 'true';
const dbTrustServerCertificate = process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false';

const dialectOptions = {
  options: {
    encrypt: dbEncrypt,
    trustServerCertificate: dbTrustServerCertificate,
    enableArithAbort: true,
    requestTimeout: 30000,
    connectTimeout: 15000,
  },
};

if (dbInstance) {
  dialectOptions.instanceName = dbInstance;
}

const parsePositiveInt = (rawValue, fallback, minAllowed = 0) => {
  const parsed = parseInt(String(rawValue ?? ''), 10);
  return Number.isFinite(parsed) && parsed >= minAllowed ? parsed : fallback;
};

const poolMax = parsePositiveInt(process.env.DB_POOL_MAX, 20, 1);
const poolMin = isTestEnv ? 0 : Math.min(parsePositiveInt(process.env.DB_POOL_MIN, 4, 0), poolMax);
const poolIdle = parsePositiveInt(process.env.DB_POOL_IDLE, 120000, 1000);
const poolEvict = parsePositiveInt(process.env.DB_POOL_EVICT, 30000, 1000);

const sequelize = new Sequelize(dbName, dbUser, dbPassword, {
  host: dbHost,
  port: dbInstance ? undefined : dbPort,
  dialect: 'mssql',
  dialectOptions,
  logging: process.env.NODE_ENV === 'development' ? false : false,
  pool: {
    max: poolMax,
    min: poolMin,
    acquire: 30000,
    idle: poolIdle,
    evict: poolEvict,
  },
  define: {
    timestamps: true,
    underscored: true,
    freezeTableName: true,
    createdAt: 'tao_luc',
    updatedAt: 'cap_nhat_luc',
  },
});

// Kiểm tra và mở kết nối tới SQL Server
const connectDB = async () => {
  try {
    await sequelize.authenticate();
    if (isTestEnv) {
      await verifyLiveTestConnection(sequelize, dbName, testConfig.forbiddenNames, '[Database Safety]');
    }
    console.log(
      `[Database] Kết nối Microsoft SQL Server thành công: ${dbHost}${dbInstance ? '\\' + dbInstance : ':' + dbPort}/${dbName}`
    );
    return sequelize;
  } catch (error) {
    console.error(`[Database Error] Không thể kết nối tới Microsoft SQL Server:`, error.message);
    throw error;
  }
};

module.exports = connectDB;
module.exports.sequelize = sequelize;
module.exports.Sequelize = Sequelize;
module.exports.connectDB = connectDB;
module.exports.dbName = dbName;
