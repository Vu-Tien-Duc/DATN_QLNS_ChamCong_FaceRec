// Bộ kiểm tra an toàn database test dùng chung cho kết nối SQL Server, seeder và script khởi tạo schema.
const { QueryTypes } = require('sequelize');

const DEFAULT_MAIN_DB_NAME = 'DATN_QLNS_ChamCong_FaceRec';

const REQUIRED_TEST_TABLES = Object.freeze([
  'cau_hinh_he_thong',
  'ngay_nghi_le',
  'ca_lam_viec',
  'phong_ban',
  'nguoi_dung',
  'ho_so_can_bo',
  'vai_tro_nguoi_dung',
  'xac_thuc_otp',
  'mau_khuon_mat',
  'mon_hoc',
  'lich_trinh',
  'ngoai_le_lich_trinh',
  'nhat_ky_cham_cong',
  'luot_quet_cham_cong',
  'don_nghi_phep',
  'lich_su_duyet_don',
  'phieu_luong',
  'phu_cap_luong',
  'giam_tru_luong',
  'ma_lam_moi',
  'nhat_ky_kiem_toan',
  'tai_lieu_rag',
  'phan_doan_tai_lieu',
]);

/**
 * Xây dựng tập tên database cấm dùng cho môi trường test (không phân biệt hoa/thường).
 */
const buildForbiddenDbNames = (env = process.env) => {
  const mainDbName = String(env.DB_NAME || DEFAULT_MAIN_DB_NAME).trim();
  const prodDbName = String(env.DB_PROD_NAME || '').trim();
  return new Set(
    [mainDbName, prodDbName, DEFAULT_MAIN_DB_NAME]
      .filter(Boolean)
      .map((name) => name.toLowerCase())
  );
};

/**
 * Xác thực cấu hình chạy test/seed:test/schema:test trước khi mở kết nối Sequelize.
 */
const resolveSafeTestDbConfig = (env = process.env, guardPrefix = '[Database Safety]') => {
  if (env.NODE_ENV !== 'test') {
    throw new Error(
      `${guardPrefix} Bắt buộc NODE_ENV=test trước khi khởi tạo kết nối database test (hiện tại: "${env.NODE_ENV || ''}").`
    );
  }

  const testDbName = String(env.DB_TEST_NAME || '').trim();
  const mainDbName = String(env.DB_NAME || DEFAULT_MAIN_DB_NAME).trim();
  const prodDbName = String(env.DB_PROD_NAME || '').trim();
  const forbiddenNames = buildForbiddenDbNames(env);

  if (!testDbName) {
    const legacyHint = env.TEST_DB_NAME
      ? ' (Phát hiện TEST_DB_NAME nhưng hệ thống bắt buộc dùng DB_TEST_NAME).'
      : '';
    throw new Error(
      `${guardPrefix} NODE_ENV=test bắt buộc phải cấu hình DB_TEST_NAME riêng biệt; nghiêm cấm fallback sang DB_NAME.${legacyHint}`
    );
  }

  if (forbiddenNames.has(testDbName.toLowerCase())) {
    throw new Error(
      `${guardPrefix} DB_TEST_NAME ("${testDbName}") không được trùng với database phát triển hoặc production.`
    );
  }

  return {
    testDbName,
    mainDbName,
    prodDbName,
    forbiddenNames,
  };
};

/**
 * Truy vấn SELECT DB_NAME() trực tiếp trên connection Sequelize đang dùng và đóng pool nếu lệch database.
 */
const verifyLiveTestConnection = async (
  sequelizeInstance,
  expectedTestDbName,
  forbiddenNames = buildForbiddenDbNames(),
  guardPrefix = '[Database Safety]',
  queryOptions = {}
) => {
  if (!sequelizeInstance || typeof sequelizeInstance.query !== 'function') {
    throw new Error(`${guardPrefix} Thiếu instance Sequelize hợp lệ để xác minh SELECT DB_NAME().`);
  }

  const rows = await sequelizeInstance.query('SELECT DB_NAME() AS active_db', {
    type: QueryTypes.SELECT,
    ...queryOptions,
  });
  const activeDb = String(rows?.[0]?.active_db || '').trim();

  if (
    !activeDb ||
    activeDb.toLowerCase() !== String(expectedTestDbName || '').trim().toLowerCase() ||
    forbiddenNames.has(activeDb.toLowerCase())
  ) {
    if (typeof sequelizeInstance.close === 'function') {
      await sequelizeInstance.close().catch(() => {});
    }
    throw new Error(
      `${guardPrefix} Kết nối SQL Server thực tế ("${activeDb || 'unknown'}") không khớp DB_TEST_NAME ("${expectedTestDbName}") hoặc trùng database chính.`
    );
  }

  return activeDb;
};

/**
 * Lấy danh sách bảng hiện có trong database đang kết nối.
 */
const fetchExistingTables = async (sequelizeInstance) => {
  const rows = await sequelizeInstance.query(
    "SELECT TABLE_NAME AS table_name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE'",
    { type: QueryTypes.SELECT }
  );
  return rows.map((row) => String(row?.table_name || '').trim()).filter(Boolean);
};

/**
 * Bảo đảm database test đã được khởi tạo đủ bảng trước khi chạy seeder (không tự DROP/tạo bảng).
 */
const assertTestSchemaReady = async (
  sequelizeInstance,
  expectedTestDbName,
  requiredTables = REQUIRED_TEST_TABLES,
  guardPrefix = '[Seed Safety Guard]'
) => {
  const existing = new Set((await fetchExistingTables(sequelizeInstance)).map((name) => name.toLowerCase()));
  const missingTables = requiredTables.filter((table) => !existing.has(table.toLowerCase()));
  if (missingTables.length > 0) {
    if (typeof sequelizeInstance.close === 'function') {
      await sequelizeInstance.close().catch(() => {});
    }
    throw new Error(
      `${guardPrefix} Database test "${expectedTestDbName}" chưa có đủ schema (${missingTables.length} bảng thiếu, ví dụ: ${missingTables.slice(0, 5).join(', ')}). Hãy khởi tạo schema trước bằng lệnh npm run schema:test (không tự động DROP/tạo lại bảng).`
    );
  }
  return Array.from(existing);
};

/**
 * Bộ tách T-SQL theo máy trạng thái: phân biệt comment (--, /*...* /), chuỗi ('...') và định danh ([...]),
 * tách chính xác các batch theo từ khóa GO độc lập trên một dòng.
 */
const scanSqlAndSplitBatches = (sqlText) => {
  const input = String(sqlText || '');
  const len = input.length;
  const batches = [];
  let currentBatch = '';
  let lineStart = 0;
  let state = 'NORMAL'; // NORMAL | LINE_COMMENT | BLOCK_COMMENT | STRING | BRACKET
  let lineCodeOnly = '';
  let strippedCode = '';
  let strippedCodeNoStrings = '';

  const pushCharToLineCode = (ch) => {
    lineCodeOnly += ch;
  };

  for (let i = 0; i < len; i += 1) {
    const ch = input[i];
    const next = i + 1 < len ? input[i + 1] : '';

    if (state === 'LINE_COMMENT') {
      currentBatch += ch;
      if (ch === '\n') {
        state = 'NORMAL';
        strippedCode += '\n';
        strippedCodeNoStrings += '\n';
        if (/^\s*GO\s*;?\s*$/i.test(lineCodeOnly)) {
          const beforeGo = currentBatch.slice(0, currentBatch.length - (i - lineStart + 1)).trim();
          if (beforeGo) batches.push(beforeGo);
          currentBatch = '';
        }
        lineStart = i + 1;
        lineCodeOnly = '';
      }
      continue;
    }

    if (state === 'BLOCK_COMMENT') {
      currentBatch += ch;
      if (ch === '*' && next === '/') {
        currentBatch += next;
        i += 1;
        state = 'NORMAL';
        strippedCode += ' ';
        strippedCodeNoStrings += ' ';
      } else if (ch === '\n') {
        strippedCode += '\n';
        strippedCodeNoStrings += '\n';
        if (/^\s*GO\s*;?\s*$/i.test(lineCodeOnly)) {
          const beforeGo = currentBatch.slice(0, currentBatch.length - (i - lineStart + 1)).trim();
          if (beforeGo) batches.push(beforeGo);
          currentBatch = '';
        }
        lineStart = i + 1;
        lineCodeOnly = '';
      }
      continue;
    }

    if (state === 'STRING') {
      currentBatch += ch;
      strippedCode += ch;
      if (ch === "'" && next === "'") {
        currentBatch += next;
        strippedCode += next;
        i += 1;
      } else if (ch === "'") {
        strippedCodeNoStrings += "'";
        state = 'NORMAL';
      } else if (ch === '\n') {
        lineStart = i + 1;
        lineCodeOnly = '';
      }
      continue;
    }

    if (state === 'BRACKET') {
      currentBatch += ch;
      strippedCode += ch;
      strippedCodeNoStrings += ch;
      pushCharToLineCode(ch);
      if (ch === ']' && next === ']') {
        currentBatch += next;
        strippedCode += next;
        strippedCodeNoStrings += next;
        pushCharToLineCode(next);
        i += 1;
      } else if (ch === ']') {
        state = 'NORMAL';
      } else if (ch === '\n') {
        lineStart = i + 1;
        lineCodeOnly = '';
      }
      continue;
    }

    // state === 'NORMAL'
    if (ch === '-' && next === '-') {
      currentBatch += '--';
      i += 1;
      state = 'LINE_COMMENT';
      continue;
    }
    if (ch === '/' && next === '*') {
      currentBatch += '/*';
      i += 1;
      state = 'BLOCK_COMMENT';
      continue;
    }
    if (ch === "'") {
      currentBatch += ch;
      strippedCode += ch;
      strippedCodeNoStrings += "'";
      pushCharToLineCode(ch);
      state = 'STRING';
      continue;
    }
    if (ch === '[') {
      currentBatch += ch;
      strippedCode += ch;
      strippedCodeNoStrings += ch;
      pushCharToLineCode(ch);
      state = 'BRACKET';
      continue;
    }

    currentBatch += ch;
    strippedCode += ch;
    strippedCodeNoStrings += ch;
    if (ch === '\n') {
      if (/^\s*GO\s*;?\s*$/i.test(lineCodeOnly)) {
        const beforeGo = currentBatch.slice(0, currentBatch.length - (i - lineStart + 1)).trim();
        if (beforeGo) batches.push(beforeGo);
        currentBatch = '';
      }
      lineStart = i + 1;
      lineCodeOnly = '';
    } else if (ch !== '\r') {
      pushCharToLineCode(ch);
    }
  }

  if (currentBatch.trim()) {
    if (/^\s*GO\s*;?\s*$/i.test(lineCodeOnly)) {
      const beforeGo = currentBatch.slice(0, currentBatch.length - (len - lineStart)).trim();
      if (beforeGo) batches.push(beforeGo);
    } else {
      batches.push(currentBatch.trim());
    }
  }

  return {
    batches,
    strippedCode,
    strippedCodeNoStrings,
    unterminatedState: state !== 'NORMAL' && state !== 'LINE_COMMENT' ? state : null,
  };
};

const parseSqlBatches = (sqlText) => scanSqlAndSplitBatches(sqlText).batches;

const stripSqlComments = (sql) => scanSqlAndSplitBatches(sql).strippedCode;

/**
 * Kiểm tra file SQL khởi tạo schema test an toàn:
 * Cấm USE cố định, DROP, CREATE/ALTER DATABASE, TRUNCATE, DELETE, SQL động (EXEC/sp_executesql) và cú pháp chưa đóng.
 */
const assertSafeTestSqlScript = (sqlText, requiredTables = REQUIRED_TEST_TABLES) => {
  const parsed = scanSqlAndSplitBatches(sqlText);
  if (parsed.unterminatedState) {
    throw new Error(`[Schema Safety Guard] Script SQL có ${parsed.unterminatedState} chưa được đóng đúng cú pháp.`);
  }

  const codeToInspect = parsed.strippedCodeNoStrings;
  const forbiddenPatterns = [
    { regex: /\bUSE\s+(?:\[[^\]]+\]|[A-Za-z_][A-Za-z0-9_]*)/i, reason: 'Không được chứa lệnh USE chuyển database cố định' },
    { regex: /\bDROP\s+(?:TABLE|CONSTRAINT|DATABASE|INDEX|VIEW|PROCEDURE|FUNCTION|TRIGGER)\b/i, reason: 'Không được chứa lệnh DROP phá hủy đối tượng CSDL' },
    { regex: /\b(?:CREATE|ALTER)\s+DATABASE\b/i, reason: 'Không được chứa lệnh tạo hoặc sửa đổi DATABASE' },
    { regex: /\bTRUNCATE\s+TABLE\b/i, reason: 'Không được chứa lệnh TRUNCATE TABLE' },
    { regex: /\bDELETE\s+FROM\b/i, reason: 'Không được chứa lệnh DELETE FROM' },
    { regex: /\bEXEC(?:UTE)?\b/i, reason: 'Không được chứa lệnh EXEC/EXECUTE chạy SQL động' },
    { regex: /\bsp_executesql\b/i, reason: 'Không được chứa sp_executesql chạy SQL động' },
    { regex: /\b(?:OPENROWSET|OPENDATASOURCE|xp_cmdshell)\b/i, reason: 'Không được chứa lệnh truy xuất hệ thống hoặc liên kết ngoài' },
  ];

  for (const rule of forbiddenPatterns) {
    if (rule.regex.test(codeToInspect)) {
      throw new Error(`[Schema Safety Guard] Script SQL không an toàn: ${rule.reason}.`);
    }
  }

  const missingTables = requiredTables.filter((table) => {
    const createRegex = new RegExp(`\\bCREATE\\s+TABLE\\s+(?:\\[dbo\\]\\.)?\\[${table}\\]`, 'i');
    return !createRegex.test(codeToInspect);
  });
  if (missingTables.length > 0) {
    throw new Error(
      `[Schema Safety Guard] Script SQL thiếu định nghĩa CREATE TABLE cho: ${missingTables.join(', ')}.`
    );
  }

  if (parsed.batches.length === 0) {
    throw new Error('[Schema Safety Guard] Script SQL không có batch DDL nào.');
  }

  return parsed.batches;
};

module.exports = {
  DEFAULT_MAIN_DB_NAME,
  REQUIRED_TEST_TABLES,
  buildForbiddenDbNames,
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
  fetchExistingTables,
  assertTestSchemaReady,
  scanSqlAndSplitBatches,
  parseSqlBatches,
  stripSqlComments,
  assertSafeTestSqlScript,
};
