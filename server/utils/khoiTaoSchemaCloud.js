// Tiện ích nạp schema SQL Server 3NF trực tiếp qua Sequelize (tương thích cả Azure SQL Database lẫn SQL Server thường).
if (require.main === module) {
  require('dotenv').config({ quiet: true });
}

const fs = require('fs');
const path = require('path');
const { QueryTypes } = require('sequelize');
const { connectDB, sequelize } = require('../config/db');

const DEFAULT_SCHEMA_PATH = path.resolve(__dirname, '../../docs/schema_3nf_sqlserver.sql');

// Tách tệp SQL theo từ khóa GO và loại bỏ dòng USE [...] để tương thích Azure SQL Database
const splitSqlBatches = (rawSql) => {
  const cleaned = String(rawSql || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n');

  return cleaned
    .split(/^\s*GO\s*(?:--.*)?$/gim)
    .map((batch) =>
      batch
        .split('\n')
        .filter((line) => !/^\s*USE\s+\[?[^\]]+\]?\s*;?\s*$/i.test(line))
        .join('\n')
        .trim()
    )
    .filter((batch) => {
      if (!batch) return false;
      const withoutComments = batch
        .split('\n')
        .filter((line) => !/^\s*--/.test(line))
        .join('\n')
        .trim();
      return withoutComments.length > 0;
    });
};

const initCloudSchema = async (options = {}) => {
  const force = Boolean(options.force);
  const schemaPath = options.schemaPath || DEFAULT_SCHEMA_PATH;

  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Không tìm thấy tệp schema SQL tại: ${schemaPath}`);
  }

  await connectDB();

  const existing = await sequelize.query(
    "SELECT OBJECT_ID(N'dbo.nguoi_dung', N'U') AS table_id",
    { type: QueryTypes.SELECT }
  );
  const hasCoreTable = Boolean(existing?.[0]?.table_id);

  if (hasCoreTable && !force) {
    console.log('[Schema Init] SCHEMA_ALREADY_EXISTS - Bảng nguoi_dung đã tồn tại, bỏ qua bước nạp lại schema.');
    return { status: 'SCHEMA_ALREADY_EXISTS' };
  }

  const rawSql = fs.readFileSync(schemaPath, 'utf8');
  const batches = splitSqlBatches(rawSql);
  console.log(`[Schema Init] Bắt đầu thực thi ${batches.length} khối lệnh SQL 3NF...`);

  for (let i = 0; i < batches.length; i += 1) {
    try {
      await sequelize.query(batches[i]);
    } catch (err) {
      console.error(`[Schema Init] Lỗi tại khối lệnh #${i + 1}/${batches.length}:`, err.message);
      throw err;
    }
  }

  console.log('[Schema Init] SCHEMA_INITIALIZED - Nạp toàn bộ bảng và chỉ mục 3NF thành công!');
  return { status: 'SCHEMA_INITIALIZED', batchesExecuted: batches.length };
};

if (require.main === module) {
  const force = process.argv.includes('--force');
  initCloudSchema({ force })
    .then(async () => {
      await sequelize.close().catch(() => {});
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Schema Init] Thất bại:', err.message);
      await sequelize.close().catch(() => {});
      process.exit(1);
    });
}

module.exports = {
  initCloudSchema,
  splitSqlBatches,
};
