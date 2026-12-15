// Tiện ích đồng bộ 2 chiều dữ liệu thật giữa SQL Server local và Cloud SQL Server (Somee / Azure SQL)
// bằng tedious BulkLoad:
// - Mặc định (Push): Local -> Cloud SQL Server (`node server/utils/chuyenDuLieuLenCloud.js`)
// - Chế độ --pull (Pull): Cloud SQL Server -> Local (`node server/utils/chuyenDuLieuLenCloud.js --pull`)
// Kèm tùy chọn xuất tệp từ MinIO local để đưa lên VPS (`--export-minio` / `--export-minio-only`).
if (require.main === module) {
  require('dotenv').config({ quiet: true });
}

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { Connection, Request, TYPES } = require('tedious');

const SKIP_TABLES = new Set(['sysdiagrams']);

const CLOUD_HOST_MARKERS = [
  '.somee.com',
  '.database.windows.net',
  '.rds.amazonaws.com',
  '.azure.com',
  '.render.com',
];

const parseSqlHostAndInstance = (rawHost = '', fallbackInstance = '') => {
  const trimmed = String(rawHost || '').trim();
  const normFallback = String(fallbackInstance || '').trim() || undefined;
  if (!trimmed) return { host: '', instanceName: normFallback, portOverride: undefined };

  const [hostAndInst, portStr] = trimmed.split(',');
  const portOverride = portStr && /^\d+$/.test(portStr.trim()) ? Number(portStr.trim()) : undefined;

  if (hostAndInst.toLowerCase().startsWith('(localdb)\\')) {
    return { host: hostAndInst, instanceName: normFallback, portOverride };
  }

  const slashIdx = hostAndInst.indexOf('\\');
  if (slashIdx !== -1) {
    const parsedHost = hostAndInst.slice(0, slashIdx).trim();
    const parsedInstance = hostAndInst.slice(slashIdx + 1).trim();
    return {
      host: parsedHost === '.' ? 'localhost' : parsedHost,
      instanceName: parsedInstance || normFallback,
      portOverride,
    };
  }

  return {
    host: hostAndInst === '.' ? 'localhost' : hostAndInst.trim(),
    instanceName: normFallback,
    portOverride,
  };
};

const isLocalSqlHost = (rawHost = '') => {
  const { host } = parseSqlHostAndInstance(rawHost);
  const norm = String(host || '').trim().toLowerCase();
  if (!norm) return false;
  if (CLOUD_HOST_MARKERS.some((marker) => norm.includes(marker))) return false;
  const localMachine = String(os.hostname() || '').trim().toLowerCase();
  return (
    norm === 'localhost' ||
    norm === '127.0.0.1' ||
    norm === '::1' ||
    norm === '.' ||
    norm === '(local)' ||
    norm.startsWith('(localdb)') ||
    (localMachine && norm === localMachine)
  );
};

const formatConnLabel = (cfg) =>
  `${cfg.host}${cfg.instanceName ? `\\${cfg.instanceName}` : `:${cfg.port}`}/${cfg.database}`;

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
  const isPullMode = process.argv.includes('--pull');
  const skipConfirm = process.argv.includes('--yes');
  const exportMinioOnly = process.argv.includes('--export-minio-only');
  const shouldExportMinio = exportMinioOnly || process.argv.includes('--export-minio');

  if (shouldExportMinio) {
    await exportLocalMinio(path.resolve(process.cwd(), 'minio-export'));
    if (exportMinioOnly) return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const envDbCfg = {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 1433),
      instanceName: process.env.DB_INSTANCE || undefined,
      database: process.env.DB_NAME || 'DATN_QLNS_ChamCong_FaceRec',
      user: process.env.DB_USER || 'sa',
      password: process.env.DB_PASSWORD || '',
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
    };

    const envPointsToLocal = isLocalSqlHost(envDbCfg.host);
    let localCfg;
    let cloudCfg;

    if (isPullMode && !envPointsToLocal) {
      // .env hiện đang trỏ sẵn vào Cloud (Somee/Azure) -> dùng trực tiếp .env làm nguồn Cloud, hỏi thông số đích Local
      console.log(`[Phát hiện --pull] .env hiện đang trỏ sẵn tới Cloud: ${formatConnLabel(envDbCfg)}`);
      console.log('Sẽ dùng trực tiếp cấu hình trong .env làm NGUỒN (chỉ đọc). Vui lòng nhập SQL Server LOCAL làm ĐÍCH:\n');
      cloudCfg = {
        ...envDbCfg,
        instanceName: undefined,
      };

      const rawLocalHost =
        process.env.LOCAL_DB_HOST ||
        (await promptLine(rl, 'Local DB_HOST (vd: localhost hoặc TEN_MAY\\VUDUC)', 'localhost'));
      const parsedLocal = parseSqlHostAndInstance(rawLocalHost, process.env.LOCAL_DB_INSTANCE);
      const localHost = parsedLocal.host;
      const localInstance =
        parsedLocal.instanceName ??
        (process.env.LOCAL_DB_INSTANCE !== undefined
          ? String(process.env.LOCAL_DB_INSTANCE).trim()
          : await promptLine(
              rl,
              'Local DB_INSTANCE (để trống nếu dùng cổng 1433, vd: SQLEXPRESS hoặc VUDUC)',
              ''
            ));
      const localPort = localInstance
        ? 1433
        : parsedLocal.portOverride ||
          Number(process.env.LOCAL_DB_PORT || (await promptLine(rl, 'Local DB_PORT', '1433')));
      const localDb =
        process.env.LOCAL_DB_NAME ||
        (await promptLine(rl, 'Local DB_NAME', 'DATN_QLNS_ChamCong_FaceRec'));
      const localUser =
        process.env.LOCAL_DB_USER || (await promptLine(rl, 'Local DB_USER', 'sa'));
      const localPass =
        process.env.LOCAL_DB_PASSWORD || (await promptLine(rl, 'Local DB_PASSWORD'));

      if (!isLocalSqlHost(rawLocalHost)) {
        throw new Error(
          `[An toàn --pull] Local DB_HOST đích ("${rawLocalHost}") không phải SQL Server local. Từ chối chạy để bảo vệ Cloud.`
        );
      }
      if (!localDb || !localUser || !localPass) {
        throw new Error('Thiếu thông tin kết nối SQL Server local đích (DB_NAME / DB_USER / DB_PASSWORD).');
      }

      localCfg = {
        host: localHost,
        port: localPort,
        instanceName: localInstance || undefined,
        database: localDb,
        user: localUser,
        password: localPass,
        encrypt: false,
        trustServerCertificate: true,
      };
    } else {
      localCfg = envDbCfg;

      if (isPullMode && !isLocalSqlHost(localCfg.host)) {
        throw new Error(
          `[An toàn --pull] DB_HOST đích ("${localCfg.host}") không phải SQL Server local. Từ chối chạy để bảo vệ Cloud.`
        );
      }

      const cloudHost =
        process.env.CLOUD_DB_HOST ||
        process.env.TARGET_DB_HOST ||
        (await promptLine(rl, 'Cloud DB_HOST', 'DATN_QLNS_ChamCong.mssql.somee.com'));
      const cloudPort =
        process.env.CLOUD_DB_PORT ||
        process.env.TARGET_DB_PORT ||
        (await promptLine(rl, 'Cloud DB_PORT', '1433'));
      const cloudDb =
        process.env.CLOUD_DB_NAME ||
        process.env.TARGET_DB_NAME ||
        (await promptLine(rl, 'Cloud DB_NAME', 'DATN_QLNS_ChamCong'));
      const cloudUser =
        process.env.CLOUD_DB_USER ||
        process.env.TARGET_DB_USER ||
        (await promptLine(rl, 'Cloud DB_USER', 'vuduc_SQLLogin_1'));
      const cloudPass =
        process.env.CLOUD_DB_PASSWORD ||
        process.env.TARGET_DB_PASSWORD ||
        (await promptLine(rl, 'Cloud DB_PASSWORD'));
      const cloudEncryptStr =
        process.env.CLOUD_DB_ENCRYPT ||
        process.env.TARGET_DB_ENCRYPT ||
        (await promptLine(rl, 'Cloud DB_ENCRYPT (false cho Somee)', 'false'));
      const cloudTrustStr =
        process.env.CLOUD_DB_TRUST_SERVER_CERTIFICATE ||
        process.env.TARGET_DB_TRUST_SERVER_CERTIFICATE ||
        (await promptLine(rl, 'Cloud DB_TRUST_SERVER_CERTIFICATE', 'true'));

      if (!cloudHost || !cloudDb || !cloudUser || !cloudPass) {
        throw new Error('Thiếu thông tin kết nối Cloud SQL Server.');
      }

      cloudCfg = {
        host: cloudHost,
        port: Number(cloudPort),
        database: cloudDb,
        user: cloudUser,
        password: cloudPass,
        encrypt: cloudEncryptStr === 'true',
        trustServerCertificate: cloudTrustStr !== 'false',
      };
    }

    const sourceCfg = isPullMode ? cloudCfg : localCfg;
    const targetCfg = isPullMode ? localCfg : cloudCfg;
    const sourceRole = isPullMode ? 'Cloud SQL Server (nguồn)' : 'SQL Server local (nguồn)';
    const targetRole = isPullMode ? 'SQL Server local (đích)' : 'Cloud SQL Server (đích)';

    if (
      String(sourceCfg.host).trim().toLowerCase() === String(targetCfg.host).trim().toLowerCase() &&
      String(sourceCfg.database).trim().toLowerCase() === String(targetCfg.database).trim().toLowerCase()
    ) {
      throw new Error('CSDL nguồn và CSDL đích đang trùng nhau. Từ chối thực thi để bảo vệ dữ liệu.');
    }

    if (isPullMode && !skipConfirm) {
      console.log(`\n[XÁC NHẬN --pull]`);
      console.log(`  Nguồn (chỉ đọc)      : ${formatConnLabel(sourceCfg)}`);
      console.log(`  Đích (SẼ BỊ GHI ĐÈ)  : ${formatConnLabel(targetCfg)}`);
      const answer = await promptLine(rl, 'Nhập YES để bắt đầu đồng bộ từ Cloud về máy local', 'NO');
      if (answer.toUpperCase() !== 'YES') {
        console.log('Đã hủy thao tác đồng bộ.');
        return;
      }
    }

    rl.close();

    console.log(`[1/4] Đang kết nối ${sourceRole}: ${formatConnLabel(sourceCfg)}...`);
    const sourceConn = await connectTedious(sourceCfg);
    console.log('[1/4] Kết nối nguồn thành công.');

    console.log(`[2/4] Đang kết nối ${targetRole}: ${formatConnLabel(targetCfg)}...`);
    const targetConn = await connectTedious(targetCfg);
    console.log('[2/4] Kết nối đích thành công.');

    try {
      const sourceTables = await getAppTables(sourceConn);
      const targetTablesSet = new Set(await getAppTables(targetConn));
      const tablesToCopy = sourceTables.filter((t) => targetTablesSet.has(t));

      if (tablesToCopy.length === 0) {
        throw new Error(
          `${targetRole} chưa có bảng nào khớp schema. Hãy đảm bảo đã khởi tạo schema 3NF trước.`
        );
      }

      console.log(`[3/4] Tắt tạm khóa ngoại và làm sạch dữ liệu cũ trên ${tablesToCopy.length} bảng đích...`);
      for (const table of tablesToCopy) {
        await execSql(targetConn, `ALTER TABLE [dbo].[${table}] NOCHECK CONSTRAINT ALL;`);
      }
      for (const table of tablesToCopy) {
        await execSql(targetConn, `DELETE FROM [dbo].[${table}];`);
      }

      console.log(
        isPullMode
          ? '[4/4] Đang đồng bộ toàn bộ dữ liệu từ Cloud SQL Server về SQL Server local...'
          : '[4/4] Đang đồng bộ toàn bộ dữ liệu thật từ local lên Cloud SQL Server...'
      );
      let totalRows = 0;
      for (const table of tablesToCopy) {
        const sourceCols = await getTableColumns(sourceConn, table);
        const targetCols = await getTableColumns(targetConn, table);
        const sourceColNames = new Set(sourceCols.map((c) => c.col_name.toLowerCase()));
        const sharedCols = targetCols.filter((c) => sourceColNames.has(c.col_name.toLowerCase()));

        if (sharedCols.length === 0) {
          console.log(`  - ${table}: bỏ qua (không có cột chung)`);
          continue;
        }

        const colList = sharedCols.map((c) => `[${c.col_name}]`).join(', ');
        const rows = await execSql(sourceConn, `SELECT ${colList} FROM [dbo].[${table}];`);

        if (rows.length > 0) {
          const inserted = await bulkInsertTable(targetConn, table, sharedCols, rows);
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

      console.log(
        `\n[THÀNH CÔNG] Đã đồng bộ ${totalRows} dòng dữ liệu trên ${tablesToCopy.length} bảng từ ${formatConnLabel(sourceCfg)} -> ${formatConnLabel(targetCfg)}!`
      );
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

module.exports = { run, isLocalSqlHost, parseSqlHostAndInstance };
