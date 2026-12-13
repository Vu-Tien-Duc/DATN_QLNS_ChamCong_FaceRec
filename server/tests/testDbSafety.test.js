import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  DEFAULT_MAIN_DB_NAME,
  REQUIRED_TEST_TABLES,
  buildForbiddenDbNames,
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
  scanSqlAndSplitBatches,
  assertSafeTestSqlScript,
} = require('../config/testDbSafety');

describe('Database Safety Guard (server/config/testDbSafety.js)', () => {
  it('chặn khởi tạo kết nối nếu NODE_ENV không phải test', () => {
    expect(() =>
      resolveSafeTestDbConfig({ NODE_ENV: 'development', DB_TEST_NAME: 'DATN_TEST_DB' })
    ).toThrow(/Bắt buộc NODE_ENV=test/i);
  });

  it('chặn khi thiếu DB_TEST_NAME và không fallback sang DB_NAME', () => {
    expect(() =>
      resolveSafeTestDbConfig({ NODE_ENV: 'test', DB_NAME: DEFAULT_MAIN_DB_NAME })
    ).toThrow(/DB_TEST_NAME/i);
  });

  it('chặn khi DB_TEST_NAME trùng database chính hoặc production (không phân biệt hoa thường)', () => {
    expect(() =>
      resolveSafeTestDbConfig({
        NODE_ENV: 'test',
        DB_NAME: DEFAULT_MAIN_DB_NAME,
        DB_TEST_NAME: 'datn_qlns_chamcong_facerec',
      })
    ).toThrow(/không được trùng/i);

    expect(() =>
      resolveSafeTestDbConfig({
        NODE_ENV: 'test',
        DB_NAME: 'DevDb',
        DB_PROD_NAME: 'ProdDb',
        DB_TEST_NAME: 'proddb',
      })
    ).toThrow(/không được trùng/i);
  });

  it('cho phép khi NODE_ENV=test và DB_TEST_NAME tách biệt hoàn toàn', () => {
    const cfg = resolveSafeTestDbConfig({
      NODE_ENV: 'test',
      DB_NAME: DEFAULT_MAIN_DB_NAME,
      DB_TEST_NAME: 'DATN_QLNS_TEST_ISOLATED',
    });
    expect(cfg.testDbName).toBe('DATN_QLNS_TEST_ISOLATED');
    expect(cfg.forbiddenNames.has(DEFAULT_MAIN_DB_NAME.toLowerCase())).toBe(true);
  });

  it('xác minh kết nối live SELECT DB_NAME() và đóng pool khi lệch DB', async () => {
    let closed = false;
    const fakeSequelize = {
      query: async () => [{ active_db: DEFAULT_MAIN_DB_NAME }],
      close: async () => {
        closed = true;
      },
    };
    const forbidden = buildForbiddenDbNames({ DB_NAME: DEFAULT_MAIN_DB_NAME });

    await expect(
      verifyLiveTestConnection(fakeSequelize, 'DATN_QLNS_TEST_ISOLATED', forbidden)
    ).rejects.toThrow(/không khớp DB_TEST_NAME/i);
    expect(closed).toBe(true);

    const okSequelize = {
      query: async () => [{ active_db: 'DATN_QLNS_TEST_ISOLATED' }],
      close: async () => {},
    };
    await expect(
      verifyLiveTestConnection(okSequelize, 'DATN_QLNS_TEST_ISOLATED', forbidden)
    ).resolves.toBe('DATN_QLNS_TEST_ISOLATED');
  });

  it('tách chính xác T-SQL batches theo GO độc lập, bỏ qua GO trong string/comment', () => {
    const sql = [
      "-- comment containing GO\nSELECT 'line with\nGO\ninside string' AS txt;",
      'GO',
      '/* block comment\nGO\n*/',
      'SELECT 1;',
      'GO',
    ].join('\n');

    const { batches, unterminatedState } = scanSqlAndSplitBatches(sql);
    expect(unterminatedState).toBeNull();
    expect(batches).toHaveLength(2);
    expect(batches[0]).toContain("inside string");
    expect(batches[1]).toContain('SELECT 1;');
  });

  it('chặn script SQL chứa lệnh nguy hiểm (DROP, USE, TRUNCATE, DELETE, EXEC)', () => {
    const validTablesSql = REQUIRED_TEST_TABLES.map((t) => `CREATE TABLE [dbo].[${t}] ([id] INT);`).join('\nGO\n');
    expect(assertSafeTestSqlScript(validTablesSql)).toHaveLength(REQUIRED_TEST_TABLES.length);

    expect(() => assertSafeTestSqlScript(`${validTablesSql}\nGO\nDROP TABLE [dbo].[nguoi_dung];`)).toThrow(
      /DROP/i
    );
    expect(() => assertSafeTestSqlScript(`USE [master];\nGO\n${validTablesSql}`)).toThrow(/USE/i);
    expect(() => assertSafeTestSqlScript(`${validTablesSql}\nGO\nTRUNCATE TABLE [dbo].[nguoi_dung];`)).toThrow(
      /TRUNCATE/i
    );
    expect(() => assertSafeTestSqlScript(`${validTablesSql}\nGO\nDELETE FROM [dbo].[nguoi_dung];`)).toThrow(
      /DELETE FROM/i
    );
    expect(() => assertSafeTestSqlScript(`${validTablesSql}\nGO\nEXEC sp_who;`)).toThrow(/EXEC/i);
  });
});
