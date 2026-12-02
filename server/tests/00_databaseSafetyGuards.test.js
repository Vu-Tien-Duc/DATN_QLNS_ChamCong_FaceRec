// Kiểm thử đơn vị offline (mock/stub, 0 kết nối SQL Server) cho chốt an toàn schema, seeder và teardown nhật ký SHA-256.
const fs = require('node:fs');
const { Readable } = require('node:stream');
const express = require('express');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  REQUIRED_TEST_TABLES,
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
  scanSqlAndSplitBatches,
  stripSqlComments,
  assertSafeTestSqlScript,
} = require('../config/testDbSafety');
const { runTestSchemaInit, DEFAULT_TEST_SCHEMA_PATH } = require('../utils/khoiTaoSchemaTest');
const { runTestSeeder } = require('../utils/chaySeedTest');
const { seedDatabase, runDevSeederCli } = require('../utils/khoiTaoDuLieuMau');
const {
  GENESIS_HASH,
  createTestAuditOwnershipMatcher,
  evaluateSafeAuditTailCleanup,
  buildTeardownDeletionPlan,
} = require('./auditTeardown.helper');
const {
  auditRequestContextMiddleware,
  runWithAuditRequestContext,
  trackPendingAuditWrite,
  waitForPendingAuditWrites,
} = require('../utils/nguCanhKiemToan');
const { computeLogHash } = require('../models/nhatKyKiemToan.model');

const buildMockAuditLog = ({ id, prevHash, thoi_diem, nguoi_thuc_hien_id = null, doi_tuong_id = null, user_agent = null, hanh_dong = 'TEST_ACTION' }) => {
  const row = {
    id,
    nguoi_thuc_hien_id,
    loai_chu_the: 'user',
    hanh_dong,
    loai_doi_tuong: 'test',
    doi_tuong_id,
    chi_tiet: null,
    ket_qua: 'success',
    dia_chi_ip: '127.0.0.1',
    ly_do_that_bai: null,
    user_agent,
    thoi_diem,
    ma_bam_truoc: prevHash,
  };
  row.ma_bam_hien_tai = computeLogHash(row, prevHash);
  return row;
};

const verifyInMemoryChain = (logs, initialPrevHash = GENESIS_HASH) => {
  let prev = initialPrevHash;
  let brokenChainCount = 0;
  for (const log of logs) {
    if ((log.ma_bam_truoc || GENESIS_HASH) !== prev) {
      brokenChainCount += 1;
    }
    const expected = computeLogHash(log, log.ma_bam_truoc || GENESIS_HASH);
    if (expected !== log.ma_bam_hien_tai) {
      brokenChainCount += 1;
    }
    prev = log.ma_bam_hien_tai;
  }
  return { isValid: brokenChainCount === 0, brokenChainCount };
};

describe('1. Chốt an toàn cấu hình DB test (testDbSafety)', () => {
  it('từ chối khi NODE_ENV khác test, thiếu DB_TEST_NAME hoặc trùng DB_NAME / DB_PROD_NAME', () => {
    assert.throws(
      () => resolveSafeTestDbConfig({ NODE_ENV: 'development', DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test' }),
      /Bắt buộc NODE_ENV=test/
    );
    assert.throws(
      () => resolveSafeTestDbConfig({ NODE_ENV: 'test', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec' }),
      /bắt buộc phải cấu hình DB_TEST_NAME/
    );
    assert.throws(
      () => resolveSafeTestDbConfig({
        NODE_ENV: 'test',
        DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
        TEST_DB_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
      }),
      /Phát hiện TEST_DB_NAME nhưng hệ thống bắt buộc dùng DB_TEST_NAME/
    );
    assert.throws(
      () => resolveSafeTestDbConfig({
        NODE_ENV: 'test',
        DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
        DB_TEST_NAME: 'datn_qlns_chamcong_facerec',
      }),
      /không được trùng/
    );
    assert.throws(
      () => resolveSafeTestDbConfig({
        NODE_ENV: 'test',
        DB_NAME: 'DATN_Dev',
        DB_PROD_NAME: 'NTU_PROD_DB',
        DB_TEST_NAME: 'ntu_prod_db',
      }),
      /không được trùng/
    );
  });

  it('xác minh SELECT DB_NAME() trên connection giả lập và đóng pool khi lệch database', async () => {
    let closedCount = 0;
    const wrongSequelize = {
      async query() {
        return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec' }];
      },
      async close() {
        closedCount += 1;
      },
    };
    const { testDbName, forbiddenNames } = resolveSafeTestDbConfig({
      NODE_ENV: 'test',
      DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
      DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
    });

    await assert.rejects(
      () => verifyLiveTestConnection(wrongSequelize, testDbName, forbiddenNames, '[Guard]'),
      /không khớp DB_TEST_NAME/
    );
    assert.equal(closedCount, 1);

    const okSequelize = {
      async query() {
        return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
      },
      async close() {},
    };
    const active = await verifyLiveTestConnection(okSequelize, testDbName, forbiddenNames, '[Guard]');
    assert.equal(active, 'DATN_QLNS_ChamCong_FaceRec_test');
  });
});

describe('2. Chốt an toàn Seeder (seed:test và seed dev)', () => {
  it('chặn runTestSeeder trước khi mở kết nối khi NODE_ENV sai, thiếu DB_TEST_NAME hoặc trùng DB chính/production', async () => {
    let connectCalled = false;
    let seedCalled = false;
    const depsBase = {
      connectDB: async () => {
        connectCalled = true;
      },
      sequelize: { query: async () => [], close: async () => {} },
      seedDatabase: async () => {
        seedCalled = true;
      },
    };

    for (const envCase of [
      { NODE_ENV: 'development', DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test' },
      { NODE_ENV: 'test', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec' },
      { NODE_ENV: 'test', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec', DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec' },
      { NODE_ENV: 'test', DB_NAME: 'DATN_Dev', DB_PROD_NAME: 'DATN_Prod', DB_TEST_NAME: 'DATN_Prod' },
    ]) {
      await assert.rejects(() => runTestSeeder({ ...depsBase, env: envCase }), /\[Seed Safety Guard\]/);
    }

    assert.equal(connectCalled, false);
    assert.equal(seedCalled, false);
  });

  it('chặn runTestSeeder khi SELECT DB_NAME() trả về database khác hoặc thiếu bảng schema', async () => {
    let closed = 0;
    let seedCalled = 0;

    await assert.rejects(
      () =>
        runTestSeeder({
          env: {
            NODE_ENV: 'test',
            DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
            DB_PROD_NAME: 'DATN_PROD',
            DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
          },
          connectDB: async () => {},
          sequelize: {
            query: async (sql) => {
              if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_Dev_Other' }];
              return [];
            },
            close: async () => {
              closed += 1;
            },
          },
          seedDatabase: async () => {
            seedCalled += 1;
          },
        }),
      /không khớp DB_TEST_NAME/
    );
    assert.equal(closed, 1);
    assert.equal(seedCalled, 0);

    await assert.rejects(
      () =>
        runTestSeeder({
          env: {
            NODE_ENV: 'test',
            DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
            DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
          },
          connectDB: async () => {},
          sequelize: {
            query: async (sql) => {
              if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
              return [{ table_name: 'nguoi_dung' }];
            },
            close: async () => {
              closed += 1;
            },
          },
          seedDatabase: async () => {
            seedCalled += 1;
          },
        }),
      /chưa có đủ schema/
    );
    assert.equal(closed, 2);
    assert.equal(seedCalled, 0);
  });

  it('cho phép runTestSeeder khi đúng DB test và đủ 23 bảng schema', async () => {
    let seedCalled = 0;
    const res = await runTestSeeder({
      env: {
        NODE_ENV: 'test',
        DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
        DB_PROD_NAME: 'DATN_PROD',
        DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
      },
      connectDB: async () => {},
      sequelize: {
        query: async (sql) => {
          if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
          if (sql.includes('INFORMATION_SCHEMA.TABLES')) {
            return REQUIRED_TEST_TABLES.map((name) => ({ table_name: name }));
          }
          return [];
        },
        close: async () => {},
      },
      seedDatabase: async () => {
        seedCalled += 1;
        return { success: true };
      },
    });

    assert.equal(res.success, true);
    assert.equal(res.activeDb, 'DATN_QLNS_ChamCong_FaceRec_test');
    assert.equal(seedCalled, 1);
  });

  it('chặn runDevSeederCli khi ở NODE_ENV=test, production, hoặc thiếu --confirm', async () => {
    await assert.rejects(
      () => runDevSeederCli({ env: { NODE_ENV: 'test' }, argv: ['--confirm'], seedFn: async () => {} }),
      /npm run seed:test/
    );
    await assert.rejects(
      () => runDevSeederCli({ env: { NODE_ENV: 'production' }, argv: ['--confirm'], seedFn: async () => {} }),
      /production/
    );
    await assert.rejects(
      () => runDevSeederCli({ env: { NODE_ENV: 'development', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec' }, argv: [], seedFn: async () => {} }),
      /--confirm/
    );
    await assert.rejects(
      () =>
        runDevSeederCli({
          env: { NODE_ENV: 'development', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec' },
          argv: ['--confirm'],
          connectDBFn: async () => {},
          sequelizeInstance: {
            query: async () => [{ active_db: 'DATN_Wrong_Dev' }],
            close: async () => {},
          },
        }),
      /không khớp DB_NAME/
    );
  });

  it('bảo vệ khi gọi trực tiếp seedDatabase() không qua CLI (sai NODE_ENV, thiếu DB_TEST_NAME, trùng DB chính/prod, sai SELECT DB_NAME)', async () => {
    let connectCalled = false;
    let closedCount = 0;

    for (const badEnv of [
      { NODE_ENV: 'production', DB_NAME: 'DATN_Prod' },
      { NODE_ENV: 'staging' },
      { NODE_ENV: 'development', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec' },
      { NODE_ENV: 'test', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec' },
      { NODE_ENV: 'test', DB_NAME: 'DATN_QLNS_ChamCong_FaceRec', DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec' },
      { NODE_ENV: 'test', DB_NAME: 'DATN_Dev', DB_PROD_NAME: 'DATN_Prod', DB_TEST_NAME: 'DATN_Prod' },
    ]) {
      await assert.rejects(
        () =>
          seedDatabase({
            silent: true,
            env: badEnv,
            connectDB: async () => {
              connectCalled = true;
            },
            sequelize: { query: async () => [], close: async () => {} },
          }),
        /\[Seed(er)?( Safety)? Guard\]/
      );
    }
    assert.equal(connectCalled, false);

    // SELECT DB_NAME() trả về database khác dự kiến -> đóng kết nối & dừng
    await assert.rejects(
      () =>
        seedDatabase({
          silent: true,
          env: {
            NODE_ENV: 'test',
            DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
            DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
          },
          connectDB: async () => {},
          sequelize: {
            query: async () => [{ active_db: 'DATN_Wrong_Db' }],
            close: async () => {
              closedCount += 1;
            },
          },
        }),
      /không khớp DB_TEST_NAME/
    );
    assert.equal(closedCount, 1);

    // Chỉ thực thi transaction findOrCreate + PhongBan.update giới hạn sau khi toàn bộ guard đạt
    let writeCount = 0;
    let deptUpdateArgs = null;
    const makeFindOrCreateModel = (name) => ({
      async findOrCreate() {
        writeCount += 1;
        return [{ id: `${name}-id-1` }, true];
      },
      async update(values, opts) {
        if (name === 'PhongBan') deptUpdateArgs = { values, opts };
        return [1];
      },
    });

    const okResult = await seedDatabase({
      silent: true,
      env: {
        NODE_ENV: 'test',
        DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
        DB_PROD_NAME: 'DATN_Prod',
        DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
      },
      connectDB: async () => {},
      sequelize: {
        async query(sql) {
          if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
          if (sql.includes('INFORMATION_SCHEMA.TABLES')) {
            return REQUIRED_TEST_TABLES.map((table) => ({ table_name: table }));
          }
          return [];
        },
        close: async () => {},
      },
      transactionRunner: {
        runInTransaction: async (fn) => fn({ id: 'mock-tx' }),
      },
      models: {
        CauHinhHeThong: makeFindOrCreateModel('CauHinhHeThong'),
        NgayNghiLe: makeFindOrCreateModel('NgayNghiLe'),
        CaLamViec: makeFindOrCreateModel('CaLamViec'),
        PhongBan: makeFindOrCreateModel('PhongBan'),
        NguoiDung: makeFindOrCreateModel('NguoiDung'),
        HoSoCanBo: makeFindOrCreateModel('HoSoCanBo'),
        VaiTroNguoiDung: makeFindOrCreateModel('VaiTroNguoiDung'),
        MonHoc: makeFindOrCreateModel('MonHoc'),
      },
    });

    assert.equal(okResult.success, true);
    assert.ok(writeCount > 0);
    assert.equal(deptUpdateArgs.opts.where.truong_don_vi_id, null);
  });
});

describe('3. An toàn file SQL schema test và khoiTaoSchemaTest', () => {
  it('docs/schema_3nf_test_safe.sql không chứa USE/DROP và đủ 23 bảng CREATE TABLE hợp lệ', () => {
    const sqlText = fs.readFileSync(DEFAULT_TEST_SCHEMA_PATH, 'utf8');
    const strippedSql = stripSqlComments(sqlText);
    const batches = assertSafeTestSqlScript(sqlText);
    assert.ok(batches.length >= 20);
    assert.equal(/\bDROP\s+TABLE\b/i.test(strippedSql), false);
    assert.equal(/\bDROP\s+CONSTRAINT\b/i.test(strippedSql), false);
    assert.equal(/\bUSE\s+\[DATN_QLNS_ChamCong_FaceRec\]/i.test(strippedSql), false);
    assert.ok(/IF DB_NAME\(\)\s+IN/i.test(sqlText));
    assert.ok(/is_ms_shipped\s*=\s*0/i.test(sqlText));
    assert.ok(/SET NOEXEC ON;/i.test(sqlText));
    assert.ok(batches[batches.length - 1].includes('SET NOEXEC OFF'));

    for (const batch of batches) {
      let depth = 0;
      for (const ch of batch) {
        if (ch === '(') depth += 1;
        if (ch === ')') depth -= 1;
        assert.ok(depth >= 0, 'Phát hiện dấu ngoặc đóng dư thừa trong batch SQL');
      }
      assert.equal(depth, 0, 'Phát hiện dấu ngoặc mở chưa đóng trong batch SQL');
    }
  });

  it('assertSafeTestSqlScript chặn EXEC/sp_executesql/CREATE DATABASE nhưng không bị nhiễu bởi chuỗi hoặc comment chứa GO', () => {
    assert.throws(
      () => assertSafeTestSqlScript('USE [DATN_QLNS_ChamCong_FaceRec];\nGO\nCREATE TABLE [a]([id] int);'),
      /Không được chứa lệnh USE/
    );
    assert.throws(
      () => assertSafeTestSqlScript('DROP TABLE [nguoi_dung];\nGO'),
      /Không được chứa lệnh DROP/
    );
    assert.throws(
      () => assertSafeTestSqlScript("EXEC('DROP TABLE [nguoi_dung]');\nGO"),
      /EXEC\/EXECUTE/
    );
    assert.throws(
      () => assertSafeTestSqlScript("EXEC sp_executesql N'CREATE TABLE [a](id int)';\nGO"),
      /EXEC|sp_executesql/
    );
    assert.throws(
      () => assertSafeTestSqlScript('CREATE DATABASE [EvilDb];\nGO'),
      /DATABASE/
    );

    const parsed = scanSqlAndSplitBatches(
      "-- Comment có từ GO\nSELECT N'Chuỗi không tách\nGO\nvẫn cùng batch';\nGO\n/* block \nGO\n comment */\nSELECT 1;"
    );
    assert.equal(parsed.batches.length, 2);
  });

  it('runTestSchemaInit bắt buộc transaction, đóng pool & rollback khi batch giữa lỗi và không chạy batch tiếp theo', async () => {
    let executedBatches = 0;
    let closeCount = 0;
    let rolledBack = false;
    let committed = false;

    // 1. Từ chối nếu Sequelize instance không hỗ trợ transaction
    await assert.rejects(
      () =>
        runTestSchemaInit({
          env: {
            NODE_ENV: 'test',
            DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
            DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
          },
          connectDB: async () => {},
          sequelize: {
            query: async (sql) => {
              if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
              return [];
            },
            close: async () => {
              closeCount += 1;
            },
          },
        }),
      /bắt buộc phải hỗ trợ transaction/
    );
    assert.equal(closeCount, 1);

    // 2. Từ chối nếu DB đích đã có bảng
    await assert.rejects(
      () =>
        runTestSchemaInit({
          env: {
            NODE_ENV: 'test',
            DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
            DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
          },
          connectDB: async () => {},
          sequelize: {
            async transaction(fn) {
              return fn({ id: 'mock-txn' });
            },
            query: async (sql) => {
              if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
              if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [{ table_name: 'nguoi_dung' }];
              executedBatches += 1;
              return [];
            },
            close: async () => {
              closeCount += 1;
            },
          },
        }),
      /Nghiêm cấm tự động DROP TABLE/
    );
    assert.equal(executedBatches, 0);

    // 3. Batch đầu chạy, batch giữa lỗi -> rollback transaction, dừng ngay không chạy batch sau, và đóng pool
    let ddlStep = 0;
    await assert.rejects(
      () =>
        runTestSchemaInit({
          env: {
            NODE_ENV: 'test',
            DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
            DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
          },
          connectDB: async () => {},
          sequelize: {
            async transaction(fn) {
              try {
                const result = await fn({ id: 'txn-rollback-test' });
                committed = true;
                return result;
              } catch (err) {
                rolledBack = true;
                throw err;
              }
            },
            async query(sql, opts) {
              if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
              if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [];
              assert.equal(opts?.transaction?.id, 'txn-rollback-test');
              ddlStep += 1;
              if (ddlStep === 3) {
                throw new Error('MOCK_MID_BATCH_DDL_FAILURE');
              }
              return [];
            },
            close: async () => {
              closeCount += 1;
            },
          },
        }),
      /MOCK_MID_BATCH_DDL_FAILURE/
    );
    assert.equal(rolledBack, true);
    assert.equal(committed, false);
    assert.equal(ddlStep, 3);
    assert.equal(closeCount, 3);

    // 4. Khi DB trống + đúng SELECT DB_NAME() -> chạy toàn bộ batch trong 1 transaction và commit
    committed = false;
    rolledBack = false;
    const res = await runTestSchemaInit({
      env: {
        NODE_ENV: 'test',
        DB_NAME: 'DATN_QLNS_ChamCong_FaceRec',
        DB_TEST_NAME: 'DATN_QLNS_ChamCong_FaceRec_test',
      },
      connectDB: async () => {},
      sequelize: {
        async transaction(fn) {
          const out = await fn({ id: 'mock-txn' });
          committed = true;
          return out;
        },
        async query(sql, opts) {
          if (sql.includes('SELECT DB_NAME()')) return [{ active_db: 'DATN_QLNS_ChamCong_FaceRec_test' }];
          if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [];
          assert.equal(opts?.transaction?.id, 'mock-txn');
          executedBatches += 1;
          return [];
        },
        close: async () => {},
      },
    });

    assert.equal(committed, true);
    assert.equal(rolledBack, false);
    assert.equal(res.success, true);
    assert.equal(res.activeDb, 'DATN_QLNS_ChamCong_FaceRec_test');
    assert.ok(executedBatches >= 25);
  });
});

describe('4. Teardown NhatKyKiemToan bảo toàn chuỗi băm SHA-256', () => {
  it('xóa toàn bộ tail thuộc phiên test khi baseline rỗng hoặc có baseline mà giữ nguyên log cũ & chuỗi hash', () => {
    const t0 = new Date('2026-12-02T01:00:00.000Z');
    const pre1 = buildMockAuditLog({ id: 'p1', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-admin' });
    const l1 = buildMockAuditLog({
      id: 'l1',
      prevHash: pre1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      user_agent: 'NTU-IntegrationTest/test-session-1',
    });
    const l2 = buildMockAuditLog({
      id: 'l2',
      prevHash: l1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 20),
      nguoi_thuc_hien_id: 'u-test-1',
    });

    const allLogs = [pre1, l1, l2];
    const chainBefore = verifyInMemoryChain(allLogs, GENESIS_HASH);
    assert.equal(chainBefore.isValid, true);

    const matcher = createTestAuditOwnershipMatcher({
      testSessionId: 'test-session-1',
      userIds: ['u-test-1'],
      targetIds: [],
    });

    const plan = evaluateSafeAuditTailCleanup({
      baseline: pre1,
      tailLogs: [l1, l2],
      isOwnedByTestSession: matcher,
      chainIntegrityBefore: chainBefore,
    });

    assert.equal(plan.action, 'DELETE_FULL_TEST_TAIL');
    assert.deepEqual(plan.deleteIds, ['l1', 'l2']);
    assert.deepEqual(plan.keptLogs, []);

    const remaining = allLogs.filter((r) => !plan.deleteIds.includes(r.id));
    assert.equal(remaining.length, 1);
    assert.equal(verifyInMemoryChain(remaining, GENESIS_HASH).isValid, true);

    // Trường hợp baseline ban đầu rỗng (0 rely on Node clock)
    const emptyBaseL1 = buildMockAuditLog({
      id: 'e1',
      prevHash: GENESIS_HASH,
      thoi_diem: new Date('2026-12-02T01:05:00.000Z'),
      nguoi_thuc_hien_id: 'u-test-1',
    });
    const emptyPlan = evaluateSafeAuditTailCleanup({
      baseline: null,
      tailLogs: [emptyBaseL1],
      isOwnedByTestSession: matcher,
      chainIntegrityBefore: { isValid: true, brokenChainCount: 0 },
    });
    assert.equal(emptyPlan.action, 'DELETE_FULL_TEST_TAIL');
    assert.deepEqual(emptyPlan.deleteIds, ['e1']);
  });

  it('không bao giờ xóa nhảy cóc để sót log trung gian khi có bản ghi ngoài phiên test chen giữa', () => {
    const t0 = new Date('2026-12-02T02:00:00.000Z');
    const pre1 = buildMockAuditLog({ id: 'pre1', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-user' });
    const test1 = buildMockAuditLog({
      id: 'test1',
      prevHash: pre1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      nguoi_thuc_hien_id: 'u-test-1',
    });
    const foreignMid = buildMockAuditLog({
      id: 'foreign1',
      prevHash: test1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 20),
      nguoi_thuc_hien_id: 'external-user',
    });
    const test2 = buildMockAuditLog({
      id: 'test2',
      prevHash: foreignMid.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 30),
      nguoi_thuc_hien_id: 'u-test-1',
    });

    const matcher = createTestAuditOwnershipMatcher({
      testSessionId: 'test-session-x',
      userIds: ['u-test-1'],
      targetIds: [],
    });

    const allLogs = [pre1, test1, foreignMid, test2];
    const plan = evaluateSafeAuditTailCleanup({
      baseline: pre1,
      tailLogs: [test1, foreignMid, test2],
      isOwnedByTestSession: matcher,
      chainIntegrityBefore: verifyInMemoryChain(allLogs, GENESIS_HASH),
    });

    // Chỉ xóa test2 ở cuối chuỗi; giữ lại test1 + foreign1 để không đứt liên kết của foreign1
    assert.equal(plan.action, 'PARTIAL_SUFFIX_DELETE_KEPT_PREFIX');
    assert.deepEqual(plan.deleteIds, ['test2']);
    assert.deepEqual(plan.keptLogs.map((l) => l.id), ['test1', 'foreign1']);

    const remaining = allLogs.filter((r) => !plan.deleteIds.includes(r.id));
    assert.equal(verifyInMemoryChain(remaining, GENESIS_HASH).isValid, true);
  });

  it('không xóa nếu log cuối thuộc bên ngoài, chuỗi trước teardown hỏng, hoặc log null không có tag phiên test', () => {
    const t0 = new Date('2026-12-02T03:00:00.000Z');
    const pre1 = buildMockAuditLog({ id: 'p1', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-user' });
    const unownedNull = buildMockAuditLog({
      id: 'n1',
      prevHash: pre1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      nguoi_thuc_hien_id: null,
      user_agent: 'Mozilla/5.0',
    });

    const matcher = createTestAuditOwnershipMatcher({
      testSessionId: 'test-session-y',
      userIds: ['u-test-1'],
      targetIds: [],
    });

    assert.equal(matcher(unownedNull), false);

    const foreignEndPlan = evaluateSafeAuditTailCleanup({
      baseline: pre1,
      tailLogs: [unownedNull],
      isOwnedByTestSession: matcher,
      chainIntegrityBefore: verifyInMemoryChain([pre1, unownedNull], GENESIS_HASH),
    });
    assert.equal(foreignEndPlan.action, 'KEPT_FOREIGN_TAIL');
    assert.deepEqual(foreignEndPlan.deleteIds, []);

    const invalidBeforePlan = evaluateSafeAuditTailCleanup({
      baseline: pre1,
      tailLogs: [unownedNull],
      isOwnedByTestSession: () => true,
      chainIntegrityBefore: { isValid: false, brokenChainCount: 1 },
    });
    assert.equal(invalidBeforePlan.action, 'SKIPPED_INVALID_CHAIN_BEFORE');
    assert.deepEqual(invalidBeforePlan.deleteIds, []);
  });
});

describe('5. Truyền ngữ cảnh User-Agent tập trung (AsyncLocalStorage) & chờ audit bất đồng bộ', () => {
  it('truyền đúng NTU-IntegrationTest/<sessionId> xuyên Express middleware sang log bất đồng bộ và phân biệt với trình duyệt thường', async () => {
    const capturedUserAgents = [];
    const miniApp = express();
    miniApp.use(auditRequestContextMiddleware);
    miniApp.post('/mock-audit', (_req, res) => {
      // Giả lập ghi audit fire-and-forget không await sau khi trả response HTTP
      trackPendingAuditWrite(
        Promise.resolve().then(async () => {
          const store = require('../utils/nguCanhKiemToan').getAuditRequestContext();
          capturedUserAgents.push(store?.userAgent || null);
        })
      );
      res.status(200).json({ ok: true });
    });

    const invokeInMemory = (userAgent) =>
      new Promise((resolve, reject) => {
        const req = Readable.from([]);
        req.method = 'POST';
        req.url = '/mock-audit';
        req.originalUrl = '/mock-audit';
        req.headers = { 'user-agent': userAgent };
        req.connection = { remoteAddress: '127.0.0.1' };
        req.socket = req.connection;

        const headers = {};
        const res = {
          statusCode: 200,
          locals: {},
          setHeader(k, v) { headers[k.toLowerCase()] = v; },
          getHeader(k) { return headers[k.toLowerCase()]; },
          removeHeader(k) { delete headers[k.toLowerCase()]; },
          status(code) { this.statusCode = code; return this; },
          json(payload) { resolve({ status: this.statusCode, body: payload }); return this; },
          end() { resolve({ status: this.statusCode, body: null }); },
        };

        miniApp(req, res, (err) => {
          if (err) reject(err);
        });
      });

    const r1 = await invokeInMemory('NTU-IntegrationTest/test-session-async-1');
    assert.equal(r1.status, 200);

    const r2 = await invokeInMemory('Mozilla/5.0 (Windows NT 10.0)');
    assert.equal(r2.status, 200);

    await waitForPendingAuditWrites();

    assert.deepEqual(capturedUserAgents, [
      'NTU-IntegrationTest/test-session-async-1',
      'Mozilla/5.0 (Windows NT 10.0)',
    ]);

    const matcher = createTestAuditOwnershipMatcher({
      testSessionId: 'test-session-async-1',
      userIds: [],
      targetIds: [],
    });
    assert.equal(matcher({ id: 'a1', nguoi_thuc_hien_id: null, user_agent: capturedUserAgents[0] }), true);
    assert.equal(matcher({ id: 'a2', nguoi_thuc_hien_id: null, user_agent: capturedUserAgents[1] }), false);
  });

  it('gán user_agent từ ngữ cảnh AsyncLocalStorage khi gọi NhatKyKiemToan.save và đợi thao tác nền qua waitForPendingAuditWrites', async () => {
    const { NhatKyKiemToan } = require('../models');
    const origSuperSave = NhatKyKiemToan.sequelize.Sequelize.Model.prototype.save;
    const savedSnapshots = [];
    let markAsyncDone;
    const gate = new Promise((resolve) => {
      markAsyncDone = resolve;
    });

    NhatKyKiemToan.sequelize.Sequelize.Model.prototype.save = async function mockModelSave() {
      await gate;
      savedSnapshots.push({
        user_agent: this.user_agent,
        dia_chi_ip: this.dia_chi_ip,
      });
      return this;
    };

    try {
      runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/test-session-model', ip: '10.0.0.9' },
        () => {
          NhatKyKiemToan.build({
            hanh_dong: 'LOGIN_FAILED',
            loai_doi_tuong: 'nguoi_dung',
          }).save();
        }
      );

      // Mở cổng sau 15ms không dùng sleep bên trong production code, kiểm chứng waitForPendingAuditWrites đợi đúng promise nền
      setTimeout(markAsyncDone, 15);
      await waitForPendingAuditWrites();

      assert.equal(savedSnapshots.length, 1);
      assert.equal(savedSnapshots[0].user_agent, 'NTU-IntegrationTest/test-session-model');
      assert.equal(savedSnapshots[0].dia_chi_ip, '10.0.0.9');
    } finally {
      NhatKyKiemToan.sequelize.Sequelize.Model.prototype.save = origSuperSave;
    }
  });
});

describe('6. Kế hoạch cleanup phụ thuộc khóa ngoại khi giữ lại NguoiDung (AUD-03)', () => {
  it('giữ toàn bộ PhongBan tham chiếu từ NguoiDung/VaiTro/truong_don_vi và cây don_vi_cha_id, xóa đúng thứ tự lá->gốc', () => {
    const plan = buildTeardownDeletionPlan({
      keptLogs: [
        { id: 'log-1', nguoi_thuc_hien_id: 'user-retained' },
      ],
      userIds: ['user-retained', 'user-deletable'],
      deptIds: ['dept-root', 'dept-child-retained', 'dept-role-retained', 'dept-deletable-parent', 'dept-deletable-leaf'],
      trackedUsersMeta: [
        {
          id: 'user-retained',
          don_vi_chinh_id: 'dept-child-retained',
          danh_sach_vai_tro: [{ don_vi_id: 'dept-role-retained' }],
        },
        {
          id: 'user-deletable',
          don_vi_chinh_id: 'dept-deletable-leaf',
          danh_sach_vai_tro: [],
        },
      ],
      trackedDeptsMeta: [
        { id: 'dept-root', don_vi_cha_id: null, truong_don_vi_id: null },
        { id: 'dept-child-retained', don_vi_cha_id: 'dept-root', truong_don_vi_id: null },
        { id: 'dept-role-retained', don_vi_cha_id: null, truong_don_vi_id: 'user-retained' },
        { id: 'dept-deletable-parent', don_vi_cha_id: null, truong_don_vi_id: 'user-deletable' },
        { id: 'dept-deletable-leaf', don_vi_cha_id: 'dept-deletable-parent', truong_don_vi_id: null },
      ],
    });

    assert.deepEqual(plan.retainedUserIds, ['user-retained']);
    assert.deepEqual(plan.deletableUserIds, ['user-deletable']);
    assert.equal(plan.retainedDeptIds.includes('dept-child-retained'), true);
    assert.equal(plan.retainedDeptIds.includes('dept-role-retained'), true);
    assert.equal(plan.retainedDeptIds.includes('dept-root'), true);
    assert.equal(plan.retainedDeptIds.includes('dept-deletable-parent'), false);
    assert.equal(plan.retainedDeptIds.includes('dept-deletable-leaf'), false);
    assert.deepEqual(plan.orderedDeletableDeptIds, ['dept-deletable-leaf', 'dept-deletable-parent']);
  });
});
