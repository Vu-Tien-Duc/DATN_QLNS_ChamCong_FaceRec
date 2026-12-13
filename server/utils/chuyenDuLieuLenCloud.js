// Tiện ích chuyển toàn bộ dữ liệu thật từ SQL Server local sang Cloud SQL Server (Somee / Azure SQL)
// bằng tedious BulkLoad, kèm tùy chọn xuất tệp từ MinIO local để đưa lên VPS.
if (require.main === module) {
  require('dotenv').config({ quiet: true });
}

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Connection, Request, TYPES } = require('tedious');

const SKIP_TABLES = new Set(['sysdiagrams']);

const promptLine = (rl, question, defaultVal = '') =>
  new Promise((resolve) => {
    const suffix = defaultVal ? ` [${defaultVal}]: ` : ': ';
    rl.question(`${question}${suffix}`, (answer) => {
      const trimmed = String(answer || '').trim();
      resolve(trimmed || defaultVal);
    });
  });

const connectTedious = (cfg) =>
  new Promise((resolve, reject) => {
    const options = {
      database: cfg.database,
      encrypt: cfg.encrypt,
      trustServerCertificate: cfg.trustServerCertificate,
      connectTimeout: 30000,
      requestTimeout: 120000,
      rowCollectionOnRequestCompletion: true,
    };
    if (cfg.instanceName) {
      options.instanceName = cfg.instanceName;
    } else {
      options.port = Number(cfg.port || 1433);
    }

    const conn = new Connection({
      server: cfg.host,
      authentication: {
        type: 'default',
        options: {
          userName: cfg.user,
          password: cfg.password,
        },
      },
      options,
    });

    conn.on('connect', (err) => {
      if (err) return reject(err);
      resolve(conn);
    });
    conn.on('error', (err) => {
      reject(err);
    });
    conn.connect();
  });

const execSql = (conn, sql) =>
  new Promise((resolve, reject) => {
    const req = new Request(sql, (err, _rowCount, rows) => {
      if (err) return reject(err);
      const parsed = (rows || []).map((cols) => {
        const obj = {};
        for (const col of cols) {
          obj[col.metadata.colName] = col.value;
        }
        return obj;
      });
      resolve(parsed);
    });
    conn.execSql(req);
  });

const mapTediousType = (col) => {
  const t = String(col.type_name || '').toLowerCase();
  const nullable = Boolean(col.is_nullable);
  const maxLen = Number(col.max_length);

  switch (t) {
    case 'bigint':
      return { type: TYPES.BigInt, opts: { nullable } };
    case 'int':
      return { type: TYPES.Int, opts: { nullable } };
    case 'smallint':
      return { type: TYPES.SmallInt, opts: { nullable } };
    case 'tinyint':
      return { type: TYPES.TinyInt, opts: { nullable } };
    case 'bit':
      return { type: TYPES.Bit, opts: { nullable } };
    case 'float':
      return { type: TYPES.Float, opts: { nullable } };
    case 'real':
      return { type: TYPES.Real, opts: { nullable } };
    case 'decimal':
    case 'numeric':
      return {
        type: TYPES.Decimal,
        opts: { nullable, precision: Number(col.precision), scale: Number(col.scale) },
      };
    case 'date':
      return { type: TYPES.Date, opts: { nullable } };
    case 'datetime':
      return { type: TYPES.DateTime, opts: { nullable } };
    case 'datetime2':
      return { type: TYPES.DateTime2, opts: { nullable, scale: Number(col.scale) } };
    case 'time':
      return { type: TYPES.Time, opts: { nullable, scale: Number(col.scale) } };
    case 'uniqueidentifier':
      return { type: TYPES.UniqueIdentifier, opts: { nullable } };
    case 'nvarchar':
      return {
        type: TYPES.NVarChar,
        opts: { nullable, length: maxLen === -1 ? Infinity : Math.floor(maxLen / 2) },
      };
    case 'nchar':
      return {
        type: TYPES.NChar,
        opts: { nullable, length: Math.floor(maxLen / 2) },
      };
    case 'varchar':
      return {
        type: TYPES.VarChar,
        opts: { nullable, length: maxLen === -1 ? Infinity : maxLen },
      };
    case 'char':
      return {
        type: TYPES.Char,
        opts: { nullable, length: maxLen },
      };
    case 'varbinary':
      return {
        type: TYPES.VarBinary,
        opts: { nullable, length: maxLen === -1 ? Infinity : maxLen },
      };
    default:
      throw new Error(`Chưa hỗ trợ kiểu dữ liệu SQL Server: ${t} (cột ${col.col_name})`);
  }
};

const bulkInsertTable = (targetConn, tableName, columns, rows) =>
  new Promise((resolve, reject) => {
    const bulkLoad = targetConn.newBulkLoad(
      `[dbo].[${tableName}]`,
      { keepNulls: true, checkConstraints: false },
      (err, rowCount) => {
        if (err) return reject(err);
        resolve(rowCount);
      }
    );

    for (const col of columns) {
      const { type, opts } = mapTediousType(col);
      bulkLoad.addColumn(col.col_name, type, opts);
    }

    targetConn.execBulkLoad(bulkLoad, rows);
  });

const getAppTables = async (conn) => {
  const rows = await execSql(
    conn,
    `SELECT t.name AS table_name
     FROM sys.tables t
     INNER JOIN sys.schemas s ON t.schema_id = s.schema_id
     WHERE s.name = 'dbo' AND t.is_ms_shipped = 0
     ORDER BY t.name`
  );
  return rows.map((r) => r.table_name).filter((name) => !SKIP_TABLES.has(name));
};

const getTableColumns = async (conn, tableName) =>
  execSql(
    conn,
    `SELECT c.name AS col_name, ty.name AS type_name, c.max_length, c.precision, c.scale, c.is_nullable
     FROM sys.columns c
     INNER JOIN sys.types ty ON c.user_type_id = ty.user_type_id
     INNER JOIN sys.tables t ON c.object_id = t.object_id
     INNER JOIN sys.schemas s ON t.schema_id = s.schema_id
     WHERE s.name = 'dbo' AND t.name = N'${tableName.replace(/'/g, "''")}' AND c.is_computed = 0
     ORDER BY c.column_id`
  );

const exportLocalMinio = async (outDir) => {
  const Minio = require('minio');
  const client = new Minio.Client({
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: Number(process.env.MINIO_PORT || 9002),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY,
    secretKey: process.env.MINIO_SECRET_KEY,
  });
  const bucket = process.env.MINIO_BUCKET_NAME || 'datn-qlns-storage';

  const objects = await new Promise((resolve, reject) => {
    const list = [];
    const stream = client.listObjectsV2(bucket, '', true);
    stream.on('data', (obj) => {
      if (obj && obj.name) list.push(obj.name);
    });
    stream.on('end', () => resolve(list));
    stream.on('error', reject);
  });

  fs.mkdirSync(outDir, { recursive: true });
  for (const name of objects) {
    const dest = path.join(outDir, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await client.fGetObject(bucket, name, dest);
  }
  console.log(`[MinIO Export] Đã xuất ${objects.length} tệp từ bucket '${bucket}' vào: ${outDir}`);
};

const run = async () => {
  const exportMinioOnly = process.argv.includes('--export-minio-only');
  const shouldExportMinio = exportMinioOnly || process.argv.includes('--export-minio');

  if (shouldExportMinio) {
    await exportLocalMinio(path.resolve(process.cwd(), 'minio-export'));
    if (exportMinioOnly) return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const sourceCfg = {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 1433,
      instanceName: process.env.DB_INSTANCE || undefined,
      database: process.env.DB_NAME || 'DATN_QLNS_ChamCong_FaceRec',
      user: process.env.DB_USER || 'sa',
      password: process.env.DB_PASSWORD || '',
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
    };

    const targetHost =
      process.env.TARGET_DB_HOST ||
      (await promptLine(rl, 'Cloud DB_HOST', 'DATN_QLNS_ChamCong.mssql.somee.com'));
    const targetPort =
      process.env.TARGET_DB_PORT || (await promptLine(rl, 'Cloud DB_PORT', '1433'));
    const targetDb =
      process.env.TARGET_DB_NAME || (await promptLine(rl, 'Cloud DB_NAME', 'DATN_QLNS_ChamCong'));
    const targetUser =
      process.env.TARGET_DB_USER || (await promptLine(rl, 'Cloud DB_USER', 'vuduc_SQLLogin_1'));
    const targetPass =
      process.env.TARGET_DB_PASSWORD || (await promptLine(rl, 'Cloud DB_PASSWORD'));
    const targetEncryptStr =
      process.env.TARGET_DB_ENCRYPT || (await promptLine(rl, 'Cloud DB_ENCRYPT (false cho Somee)', 'false'));
    const targetTrustStr =
      process.env.TARGET_DB_TRUST_SERVER_CERTIFICATE ||
      (await promptLine(rl, 'Cloud DB_TRUST_SERVER_CERTIFICATE', 'true'));

    rl.close();

    if (!targetHost || !targetDb || !targetUser || !targetPass) {
      throw new Error('Thiếu thông tin kết nối Cloud SQL Server đích.');
    }

    const targetCfg = {
      host: targetHost,
      port: Number(targetPort),
      database: targetDb,
      user: targetUser,
      password: targetPass,
      encrypt: targetEncryptStr === 'true',
      trustServerCertificate: targetTrustStr !== 'false',
    };

    console.log(`[1/4] Đang kết nối SQL Server nguồn (local): ${sourceCfg.host}${sourceCfg.instanceName ? '\\' + sourceCfg.instanceName : ':' + sourceCfg.port}/${sourceCfg.database}...`);
    const sourceConn = await connectTedious(sourceCfg);
    console.log('[1/4] Kết nối nguồn thành công.');

    console.log(`[2/4] Đang kết nối Cloud SQL Server đích: ${targetCfg.host}:${targetCfg.port}/${targetCfg.database}...`);
    const targetConn = await connectTedious(targetCfg);
    console.log('[2/4] Kết nối đích thành công.');

    try {
      const sourceTables = await getAppTables(sourceConn);
      const targetTablesSet = new Set(await getAppTables(targetConn));
      const tablesToCopy = sourceTables.filter((t) => targetTablesSet.has(t));

      if (tablesToCopy.length === 0) {
        throw new Error('Cloud SQL Server đích chưa có bảng nào. Hãy đảm bảo đã chạy schema 3NF trước.');
      }

      console.log(`[3/4] Tắt tạm khóa ngoại và làm sạch dữ liệu mẫu trên ${tablesToCopy.length} bảng đích...`);
      for (const table of tablesToCopy) {
        await execSql(targetConn, `ALTER TABLE [dbo].[${table}] NOCHECK CONSTRAINT ALL;`);
      }
      for (const table of tablesToCopy) {
        await execSql(targetConn, `DELETE FROM [dbo].[${table}];`);
      }

      console.log('[4/4] Đang đồng bộ toàn bộ dữ liệu thật từ local lên Cloud SQL Server...');
      let totalRows = 0;
      for (const table of tablesToCopy) {
        const columns = await getTableColumns(targetConn, table);
        const colList = columns.map((c) => `[${c.col_name}]`).join(', ');
        const rows = await execSql(sourceConn, `SELECT ${colList} FROM [dbo].[${table}];`);

        if (rows.length > 0) {
          const inserted = await bulkInsertTable(targetConn, table, columns, rows);
          totalRows += inserted;
          console.log(`  - ${table}: ${inserted}/${rows.length} dòng`);
        } else {
          console.log(`  - ${table}: 0 dòng`);
        }
      }

      console.log('[Hoàn tất] Bật lại toàn bộ khóa ngoại và kiểm tra toàn vẹn dữ liệu...');
      for (const table of tablesToCopy) {
        await execSql(targetConn, `ALTER TABLE [dbo].[${table}] WITH CHECK CHECK CONSTRAINT ALL;`);
      }

      console.log(`\n[THÀNH CÔNG] Đã chuyển ${totalRows} dòng dữ liệu thật trên ${tablesToCopy.length} bảng lên ${targetCfg.host}/${targetCfg.database}!`);
    } finally {
      sourceConn.close();
      targetConn.close();
    }
  } finally {
    rl.close();
  }
};

if (require.main === module) {
  run().catch((err) => {
    console.error('[LỖI ĐỒNG BỘ]', err.message);
    process.exit(1);
  });
}

module.exports = { run };
