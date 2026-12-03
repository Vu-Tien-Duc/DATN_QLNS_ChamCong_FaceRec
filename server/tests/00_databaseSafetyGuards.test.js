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
  sliceAuditTailAfterBaseline,
  evaluateSafeAuditTailCleanup,
  buildTeardownDeletionPlan,
} = require('./auditTeardown.helper');
const {
  AuditFlushTimeoutError,
  auditRequestContextMiddleware,
  runWithAuditRequestContext,
  trackPendingAuditWrite,
  waitForPendingAuditWrites,
  getPendingAuditWriteCount,
  clearPendingAuditWritesForTest,
} = require('../utils/nguCanhKiemToan');
const { BullMqDrainError } = require('../queues/hangDoiChamCong');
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
      user_agent: 'NTU-IntegrationTest/test-session-1',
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
      user_agent: 'NTU-IntegrationTest/test-session-1',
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

  it('không bao giờ xóa nhảy cóc khi có log phiên A xen giữa log phiên B', () => {
    const t0 = new Date('2026-12-02T02:00:00.000Z');
    const pre1 = buildMockAuditLog({ id: 'pre1', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-user' });
    const testB1 = buildMockAuditLog({
      id: 'test-b1',
      prevHash: pre1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      nguoi_thuc_hien_id: 'u-test-b',
      user_agent: 'NTU-IntegrationTest/session-B',
    });
    const sessionAMid = buildMockAuditLog({
      id: 'session-a-mid',
      prevHash: testB1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 20),
      nguoi_thuc_hien_id: 'u-test-a',
      user_agent: 'NTU-IntegrationTest/session-A',
    });
    const testB2 = buildMockAuditLog({
      id: 'test-b2',
      prevHash: sessionAMid.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 30),
      nguoi_thuc_hien_id: 'u-test-b',
      user_agent: 'NTU-IntegrationTest/session-B',
    });

    const matcher = createTestAuditOwnershipMatcher({
      testSessionId: 'session-B',
      userIds: ['u-test-b'],
      targetIds: ['session-a-mid'],
    });

    const allLogs = [pre1, testB1, sessionAMid, testB2];
    const plan = evaluateSafeAuditTailCleanup({
      baseline: pre1,
      tailLogs: [testB1, sessionAMid, testB2],
      isOwnedByTestSession: matcher,
      chainIntegrityBefore: verifyInMemoryChain(allLogs, GENESIS_HASH),
    });

    // Chỉ xóa test-b2 ở cuối chuỗi; giữ lại test-b1 + session-a-mid để không đứt liên kết SHA-256
    assert.equal(plan.action, 'PARTIAL_SUFFIX_DELETE_KEPT_PREFIX');
    assert.deepEqual(plan.deleteIds, ['test-b2']);
    assert.deepEqual(plan.keptLogs.map((l) => l.id), ['test-b1', 'session-a-mid']);

    const remaining = allLogs.filter((r) => !plan.deleteIds.includes(r.id));
    assert.equal(verifyInMemoryChain(remaining, GENESIS_HASH).isValid, true);
  });

  it('bảo vệ tuyệt đối log system trùng targetId, log người dùng thật trùng userId, log không có user_agent và tránh trùng prefix session', () => {
    const matcher = createTestAuditOwnershipMatcher({
      testSessionId: 'session-B',
      userIds: ['u-shared-1'],
      targetIds: ['target-shared-1'],
    });

    // 1. Log system trùng cả targetId lẫn userId nhưng không có session tag -> GIỮ LẠI
    assert.equal(
      matcher({
        id: 'sys-1',
        loai_chu_the: 'system',
        nguoi_thuc_hien_id: 'u-shared-1',
        doi_tuong_id: 'target-shared-1',
        user_agent: null,
      }),
      false
    );

    // 2. Log người dùng thật trùng userId & targetId (Mozilla/5.0, không có session tag) -> GIỮ LẠI
    assert.equal(
      matcher({
        id: 'real-user-1',
        loai_chu_the: 'user',
        nguoi_thuc_hien_id: 'u-shared-1',
        doi_tuong_id: 'target-shared-1',
        user_agent: 'Mozilla/5.0 (Windows NT 10.0)',
      }),
      false
    );

    // 3. Log không có user_agent -> GIỮ LẠI
    assert.equal(
      matcher({
        id: 'no-ua-1',
        loai_chu_the: 'user',
        nguoi_thuc_hien_id: 'u-shared-1',
        doi_tuong_id: 'target-shared-1',
        user_agent: null,
      }),
      false
    );

    // 4. Log khác session có prefix giống ('session-B-10' vs 'session-B') -> GIỮ LẠI
    assert.equal(
      matcher({
        id: 'other-session-prefix',
        loai_chu_the: 'user',
        nguoi_thuc_hien_id: 'u-shared-1',
        doi_tuong_id: 'target-shared-1',
        user_agent: 'NTU-IntegrationTest/session-B-10',
      }),
      false
    );

    // 5. Log đúng session B -> XÓA HỢP LỆ
    assert.equal(
      matcher({
        id: 'ok-session-b',
        loai_chu_the: 'user',
        nguoi_thuc_hien_id: null,
        doi_tuong_id: 'unrelated',
        user_agent: 'NTU-IntegrationTest/session-B',
      }),
      true
    );

    const t0 = new Date('2026-12-02T03:00:00.000Z');
    const pre1 = buildMockAuditLog({ id: 'p1', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-user' });
    const unownedNull = buildMockAuditLog({
      id: 'n1',
      prevHash: pre1.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      nguoi_thuc_hien_id: 'u-shared-1',
      doi_tuong_id: 'target-shared-1',
      user_agent: 'Mozilla/5.0',
    });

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

  it('sliceAuditTailAfterBaseline cắt đúng ranh giới khi SQL Server DATETIME2(7) bị cắt lẻ mili-giây trên JS Date', () => {
    const baseMs = new Date('2026-12-02T03:10:00.123Z').getTime();
    // Giả lập baseline trên SQL Server có .1234567 -> query >= (baseMs - 1000) trả về cả baseline lẫn bản ghi cùng mili-giây
    const baselineRow = buildMockAuditLog({
      id: '0000-baseline',
      prevHash: GENESIS_HASH,
      thoi_diem: new Date(baseMs),
      nguoi_thuc_hien_id: 'seed-admin',
    });
    const afterSameMs = buildMockAuditLog({
      id: '0001-after-same-ms',
      prevHash: baselineRow.ma_bam_hien_tai,
      thoi_diem: new Date(baseMs),
      user_agent: 'NTU-IntegrationTest/s-dt2',
    });
    const afterNextMs = buildMockAuditLog({
      id: '0002-after-next-ms',
      prevHash: afterSameMs.ma_bam_hien_tai,
      thoi_diem: new Date(baseMs + 1),
      user_agent: 'NTU-IntegrationTest/s-dt2',
    });

    const sliced = sliceAuditTailAfterBaseline([baselineRow, afterSameMs, afterNextMs], baselineRow);
    assert.deepEqual(sliced.map((r) => r.id), ['0001-after-same-ms', '0002-after-next-ms']);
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

  it('waitForPendingAuditWrites xử lý hoàn tất, promise reject kể cả khi batch sau timeout, task mới phát sinh và timeout cô lập theo phiên', async () => {
    clearPendingAuditWritesForTest();

    // 1. Hoàn tất bình thường + task mới phát sinh trong khi đang flush
    let chainedCompleted = false;
    trackPendingAuditWrite(
      Promise.resolve().then(() => {
        trackPendingAuditWrite(
          new Promise((resolve) => setTimeout(resolve, 10)).then(() => {
            chainedCompleted = true;
          }),
          { sessionId: 'flush-s1' }
        );
      }),
      { sessionId: 'flush-s1' }
    );
    const okFlush = await waitForPendingAuditWrites({ timeoutMs: 200, sessionId: 'flush-s1' });
    assert.equal(okFlush.completedCount, 2);
    assert.equal(okFlush.failedCount, 0);
    assert.equal(chainedCompleted, true);

    // 2. Promise reject -> ghi nhận failedCount & errors, không nuốt lỗi hay treo vòng lặp
    const origConsoleError = console.error;
    console.error = () => {};
    try {
      trackPendingAuditWrite(Promise.reject(new Error('MOCK_AUDIT_INSERT_FAILED')), { sessionId: 'flush-err' });
      const errFlush = await waitForPendingAuditWrites({ timeoutMs: 200, sessionId: 'flush-err' });
      assert.equal(errFlush.failedCount, 1);
      assert.ok(errFlush.errors[0].includes('MOCK_AUDIT_INSERT_FAILED'));

      // 3. Batch 1 có reject VÀ phát sinh batch 2 bị treo -> AuditFlushTimeoutError vẫn bảo toàn lỗi reject trước đó
      trackPendingAuditWrite(
        Promise.reject(new Error('BATCH1_REJECT_PRESERVED')).catch((e) => {
          trackPendingAuditWrite(new Promise(() => {}), { sessionId: 'flush-mixed' });
          throw e;
        }),
        { sessionId: 'flush-mixed' }
      );
      await assert.rejects(
        () => waitForPendingAuditWrites({ timeoutMs: 40, sessionId: 'flush-mixed' }),
        (err) =>
          err instanceof AuditFlushTimeoutError &&
          err.code === 'AUDIT_FLUSH_TIMEOUT' &&
          err.failedCount === 1 &&
          err.errors.some((m) => m.includes('BATCH1_REJECT_PRESERVED'))
      );

      // 4. Promise treo ở phiên A KHÔNG làm phiên B bị timeout theo (không xóa promise còn đang chạy của A)
      assert.equal(getPendingAuditWriteCount({ sessionId: 'flush-mixed' }), 1);
      let s2Done = false;
      trackPendingAuditWrite(
        new Promise((resolve) => setTimeout(resolve, 10)).then(() => {
          s2Done = true;
        }),
        { sessionId: 'flush-s2' }
      );
      const s2Flush = await waitForPendingAuditWrites({ timeoutMs: 100, sessionId: 'flush-s2' });
      assert.equal(s2Flush.completedCount, 1);
      assert.equal(s2Done, true);
      assert.equal(getPendingAuditWriteCount({ sessionId: 'flush-mixed' }), 1);
    } finally {
      console.error = origConsoleError;
      clearPendingAuditWritesForTest();
    }
  });

  it('thực thi hook create/save/bulkCreate/beforeCreate của NhatKyKiemToan đồng thời bằng Promise.all giữ nguyên thứ tự chuỗi SHA-256', async () => {
    const { NhatKyKiemToan } = require('../models');
    const qi = NhatKyKiemToan.sequelize.getQueryInterface();
    const origFindOne = NhatKyKiemToan.findOne;
    const origInsert = qi.insert;
    const origBulkInsert = qi.bulkInsert;
    const baseTime = new Date('2026-12-02T05:00:00.000Z');
    const genesisPrevHash = 'a'.repeat(64);
    const persistedRows = [];

    // findOne trả về bản ghi cuối cùng thực tế đã insert (giả lập trạng thái bảng tăng dần)
    NhatKyKiemToan.findOne = async () => {
      if (persistedRows.length === 0) {
        return { ma_bam_hien_tai: genesisPrevHash, thoi_diem: baseTime };
      }
      const last = persistedRows[persistedRows.length - 1];
      return { ma_bam_hien_tai: last.ma_bam_hien_tai, thoi_diem: last.thoi_diem };
    };
    qi.insert = async (instance) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      persistedRows.push({ ...instance.dataValues });
      return [instance, true];
    };
    qi.bulkInsert = async (_table, records) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      for (const rec of records) persistedRows.push({ ...rec });
      return records;
    };

    try {
      await runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/test-session-hook', ip: '10.0.0.9' },
        async () => {
          await Promise.all([
            NhatKyKiemToan.create({ hanh_dong: 'CONCURRENT_1', loai_doi_tuong: 'nguoi_dung' }),
            NhatKyKiemToan.build({ hanh_dong: 'CONCURRENT_2', loai_doi_tuong: 'nguoi_dung' }).save(),
            NhatKyKiemToan.bulkCreate([
              { hanh_dong: 'BULK_A', loai_doi_tuong: 'phieu_luong' },
              { hanh_dong: 'BULK_B', loai_doi_tuong: 'phieu_luong' },
            ]),
          ]);
        }
      );

      await waitForPendingAuditWrites({ timeoutMs: 300, sessionId: 'test-session-hook' });
      assert.equal(persistedRows.length, 4);
      for (const row of persistedRows) {
        assert.equal(row.user_agent, 'NTU-IntegrationTest/test-session-hook');
        assert.equal(row.dia_chi_ip, '10.0.0.9');
      }
      assert.equal(verifyInMemoryChain(persistedRows, genesisPrevHash).isValid, true);
    } finally {
      NhatKyKiemToan.findOne = origFindOne;
      qi.insert = origInsert;
      qi.bulkInsert = origBulkInsert;
    }
  });

  it('BullMQ giả lập Queue/Worker (waiting/active/delayed): chờ drain đúng phiên, giữ nguyên queue dùng chung và chặn khi job kẹt/chạy muộn (không đại diện Redis thật)', async () => {
    const queueMod = require('../queues/hangDoiChamCong');
    const thucThiMod = require('../services/chamCong/thucThiQuetChamCong.service');
    const origPrepare = thucThiMod.preparePunchContext;
    const origPersist = thucThiMod.executePunchPersistence;
    const capturedContexts = [];

    thucThiMod.preparePunchContext = async () => ({ ok: true });
    thucThiMod.executePunchPersistence = async ({ nguoi_dung_id }) => {
      const store = require('../utils/nguCanhKiemToan').getAuditRequestContext();
      capturedContexts.push({ nguoi_dung_id, store });
      return {
        actionType: 'CHECK_IN',
        attendanceRecord: { id: 'att-worker-1' },
        geoCheck: { isFraud: false },
      };
    };

    // Fake Queue mô phỏng đầy đủ waiting, active, delayed, completed, failed & giữ nguyên các phiên khác
    const createFakeQueue = () => {
      let seq = 0;
      let closed = false;
      const jobs = new Map();
      const wrapJob = (entry) => ({
        id: entry.id,
        data: entry.data,
        getState: async () => entry.state,
        remove: async () => {
          jobs.delete(entry.id);
        },
      });
      return {
        get isClosed() {
          return closed;
        },
        close: async () => {
          closed = true;
        },
        add: async (_name, data) => {
          seq += 1;
          const id = `fake-job-${seq}`;
          const entry = { id, data, state: 'waiting' };
          jobs.set(id, entry);
          return wrapJob(entry);
        },
        setState: (id, state) => {
          const item = jobs.get(id);
          if (item) item.state = state;
        },
        runWorkerFor: async (id) => {
          const item = jobs.get(id);
          if (!item) return;
          item.state = 'active';
          try {
            await queueMod.processPunchJobData(item.data);
            item.state = 'completed';
          } catch (err) {
            item.state = 'failed';
            throw err;
          }
        },
        getJob: async (id) => {
          const item = jobs.get(String(id));
          return item ? wrapJob(item) : null;
        },
        getJobs: async (states = []) => {
          const allowed = new Set(states);
          return Array.from(jobs.values())
            .filter((j) => allowed.has(j.state))
            .map(wrapJob);
        },
      };
    };

    const fakeQueue = createFakeQueue();

    try {
      // 1. Có job của phiên khác ('other-session') đang waiting + job của 's-drain-ok' chuyển waiting -> delayed -> active -> completed
      await runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/other-session', ip: '127.0.0.9' },
        async () => {
          await queueMod.addPunchJob({ nguoi_dung_id: 'u-other', type: 'face_ai' }, { queue: fakeQueue });
        }
      );

      let targetJobId;
      await runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/s-drain-ok', ip: '127.0.0.2' },
        async () => {
          const res = await queueMod.addPunchJob({ nguoi_dung_id: 'u-worker-1', type: 'face_ai' }, { queue: fakeQueue });
          assert.equal(res.queued, true);
          targetJobId = res.jobId;
        }
      );

      // Giả lập retry delayed rồi worker mới chạy xong sau 35ms
      fakeQueue.setState(targetJobId, 'delayed');
      setTimeout(() => {
        fakeQueue.runWorkerFor(targetJobId).catch(() => {});
      }, 35);

      const drainOk = await queueMod.waitForSessionPunchJobs({
        testSessionId: 's-drain-ok',
        timeoutMs: 400,
        pollIntervalMs: 15,
        queue: fakeQueue,
      });
      assert.equal(drainOk.verified, true);
      assert.equal(drainOk.completedCount, 1);
      assert.equal(fakeQueue.isClosed, false);
      assert.equal(capturedContexts[0].store.userAgent, 'NTU-IntegrationTest/s-drain-ok');
      assert.equal(capturedContexts[0].store.sessionId, 's-drain-ok');
      // Job của 'other-session' vẫn còn nguyên trạng thái waiting (không bị xóa/đóng nhầm)
      const otherJobs = await fakeQueue.getJobs(['waiting']);
      assert.equal(otherJobs.length, 1);
      assert.equal(otherJobs[0].data.auditMeta.testSessionId, 'other-session');

      // 2. Job thuộc 's-drain-timeout' bị kẹt active/delayed quá timeout -> ném BullMqDrainError và KHÔNG đóng queue dùng chung
      await runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/s-drain-timeout', ip: '127.0.0.3' },
        async () => {
          const res = await queueMod.addPunchJob({ nguoi_dung_id: 'u-stuck', type: 'face_ai' }, { queue: fakeQueue });
          fakeQueue.setState(res.jobId, 'active');
        }
      );
      await assert.rejects(
        () =>
          queueMod.waitForSessionPunchJobs({
            testSessionId: 's-drain-timeout',
            timeoutMs: 45,
            pollIntervalMs: 15,
            queue: fakeQueue,
          }),
        (err) => err instanceof BullMqDrainError && err.code === 'BULLMQ_DRAIN_TIMEOUT'
      );
      assert.equal(fakeQueue.isClosed, false);

      // 3. Worker nền không có auditMeta -> userAgent = null, sessionId = null
      await queueMod.processPunchJobData({ nguoi_dung_id: 'u-worker-bg', type: 'face_ai' });
      assert.equal(capturedContexts[1].store.userAgent, null);
      assert.equal(capturedContexts[1].store.sessionId, null);
      assert.equal(capturedContexts[1].store.auditSource, 'background_worker');
    } finally {
      queueMod.clearBullMqSessionTrackingForTest?.();
      thucThiMod.preparePunchContext = origPrepare;
      thucThiMod.executePunchPersistence = origPersist;
    }
  });
});

describe('6. Kế hoạch cleanup phụ thuộc & chạy teardown() thực tế trong hoTroKiemThu.js (AUD3-03 + AUD2-01)', () => {
  const loadTestHarness = () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevTestDb = process.env.DB_TEST_NAME;
    process.env.NODE_ENV = 'test';
    process.env.DB_TEST_NAME = 'DATN_QLNS_ChamCong_FaceRec_test';
    const harnessPath = require.resolve('./hoTroKiemThu');
    delete require.cache[harnessPath];
    const mod = require('./hoTroKiemThu');
    return {
      mod,
      restoreEnv: () => {
        delete require.cache[harnessPath];
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
        if (prevTestDb === undefined) delete process.env.DB_TEST_NAME;
        else process.env.DB_TEST_NAME = prevTestDb;
      },
    };
  };

  it('teardown() ctx1 timeout cô lập: không xóa dữ liệu, không đóng Sequelize, và không làm ctx2 timeout theo khi tác vụ cũ xong muộn', async () => {
    clearPendingAuditWritesForTest();
    const { mod, restoreEnv } = loadTestHarness();
    let sequelizeClosedCount = 0;
    let destroyCalledByCtx1 = false;
    const noopDestroy = async () => {
      destroyCalledByCtx1 = true;
      return 0;
    };

    const t0 = new Date('2026-12-02T04:00:00.000Z');
    const preLog = buildMockAuditLog({ id: 'pre-iso', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-admin' });
    const auditRows = [preLog];

    const createSharedModels = () =>
      new Proxy(
        {
          NhatKyKiemToan: {
            findAll: async () => auditRows.filter((r) => r.id !== 'pre-iso'),
            destroy: async ({ where } = {}) => {
              const ids = where?.id?.[require('sequelize').Op.in] || [];
              let deleted = 0;
              for (let i = auditRows.length - 1; i >= 0; i -= 1) {
                if (ids.includes(auditRows[i].id)) {
                  auditRows.splice(i, 1);
                  deleted += 1;
                }
              }
              return deleted;
            },
            xacMinhChuoi: async () => verifyInMemoryChain(auditRows, GENESIS_HASH),
          },
        },
        {
          get(target, prop) {
            if (prop in target) return target[prop];
            return { findAll: async () => [], destroy: noopDestroy, update: noopDestroy };
          },
        }
      );

    const origConsoleError = console.error;
    const origConsoleWarn = console.warn;
    console.error = () => {};
    console.warn = () => {};

    let resolveLateCtx1;
    const lateCtx1Promise = new Promise((resolve) => {
      resolveLateCtx1 = resolve;
    });

    try {
      const sharedSequelize = {
        config: { database: 'DATN_QLNS_ChamCong_FaceRec_test' },
        close: async () => {
          sequelizeClosedCount += 1;
        },
      };

      const ctx1 = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: preLog,
        testSessionId: 'ctx-timeout-1',
        auditFlushTimeoutMs: 25,
        sequelize: sharedSequelize,
        models: createSharedModels(),
      });

      // Giả lập 1 tác vụ audit của ctx1 bị treo vượt timeout
      trackPendingAuditWrite(lateCtx1Promise, { sessionId: 'ctx-timeout-1' });

      await assert.rejects(
        () => ctx1.teardown(),
        (err) => err instanceof AuditFlushTimeoutError && err.code === 'AUDIT_FLUSH_TIMEOUT'
      );
      assert.equal(destroyCalledByCtx1, false);
      assert.equal(sequelizeClosedCount, 0);

      // ctx2 chạy ngay sau đó KHÔNG cần clear thủ công: vẫn flush & hoàn tất,
      // nhưng vẫn giữ Sequelize mở vì lateCtx1Promise của ctx1 vẫn đang chạy toàn cục
      const ctx2 = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: preLog,
        testSessionId: 'ctx-ok-2',
        auditFlushTimeoutMs: 100,
        sequelize: sharedSequelize,
        models: createSharedModels(),
      });
      const logCtx2 = buildMockAuditLog({
        id: 'log-ctx2',
        prevHash: preLog.ma_bam_hien_tai,
        thoi_diem: new Date(t0.getTime() + 10),
        user_agent: 'NTU-IntegrationTest/ctx-ok-2',
      });
      auditRows.push(logCtx2);

      await ctx2.teardown();
      assert.deepEqual(auditRows.map((r) => r.id), ['pre-iso']);
      assert.equal(sequelizeClosedCount, 0);

      // Tác vụ cũ của ctx1 hoàn tất muộn và ghi log mang session ctx-timeout-1
      const lateLogCtx1 = buildMockAuditLog({
        id: 'late-log-ctx1',
        prevHash: preLog.ma_bam_hien_tai,
        thoi_diem: new Date(t0.getTime() + 20),
        user_agent: 'NTU-IntegrationTest/ctx-timeout-1',
      });
      auditRows.push(lateLogCtx1);
      resolveLateCtx1();
      await lateCtx1Promise;
      await new Promise((resolve) => setTimeout(resolve, 10));
      assert.equal(getPendingAuditWriteCount(), 0);

      // ctx3 chạy sau: không xóa nhầm lateLogCtx1 của ctx1, chỉ xóa phần đuôi của ctx3 và lúc này mới đóng Sequelize
      const ctx3 = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: lateLogCtx1,
        testSessionId: 'ctx-ok-3',
        auditFlushTimeoutMs: 100,
        sequelize: sharedSequelize,
        models: createSharedModels(),
      });
      const logCtx3 = buildMockAuditLog({
        id: 'log-ctx3',
        prevHash: lateLogCtx1.ma_bam_hien_tai,
        thoi_diem: new Date(t0.getTime() + 30),
        user_agent: 'NTU-IntegrationTest/ctx-ok-3',
      });
      auditRows.push(logCtx3);

      await ctx3.teardown();
      assert.deepEqual(auditRows.map((r) => r.id), ['pre-iso', 'late-log-ctx1']);
      assert.equal(sequelizeClosedCount, 1);
    } finally {
      resolveLateCtx1?.();
      console.error = origConsoleError;
      console.warn = origConsoleWarn;
      clearPendingAuditWritesForTest();
      restoreEnv();
    }
  });

  it('teardown() qua mô phỏng SQL có kiểm tra FK ON DELETE NO ACTION, NOT NULL, CASCADE & đầy đủ cross-user FK (AUD3-03)', async () => {
    clearPendingAuditWritesForTest();
    const { mod, restoreEnv } = loadTestHarness();
    const { Op } = require('sequelize');

    const t0 = new Date('2026-12-02T04:00:00.000Z');
    const preLog = buildMockAuditLog({ id: 'pre-0', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-admin' });
    const keptRetainedLog = buildMockAuditLog({
      id: 'log-kept',
      prevHash: preLog.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      nguoi_thuc_hien_id: 'u-ret',
      user_agent: 'Mozilla/5.0',
    });
    const foreignEndLog = buildMockAuditLog({
      id: 'log-foreign-end',
      prevHash: keptRetainedLog.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 20),
      nguoi_thuc_hien_id: null,
      user_agent: 'ExternalService/1.0',
    });

    // Mô phỏng DB có kiểm tra ràng buộc FK ON DELETE NO ACTION, NOT NULL và ON DELETE CASCADE theo docs/schema_3nf_test_safe.sql
    const dbState = {
      auditLogs: [preLog, keptRetainedLog, foreignEndLog],
      payrolls: [
        // Cross-FK: u-del-payroll-actor là nguoi_lap_id (NOT NULL) & nguoi_duyet_id của phiếu lương thuộc u-ret
        { id: 'pr-ret', nguoi_dung_id: 'u-ret', nguoi_lap_id: 'u-del-payroll-actor', nguoi_duyet_id: 'u-del-payroll-actor' },
        { id: 'pr-pure-del', nguoi_dung_id: 'u-pure-del', nguoi_lap_id: 'u-pure-del', nguoi_duyet_id: null },
      ],
      allowances: [
        { id: 'al-ret', phieu_luong_id: 'pr-ret' },
        { id: 'al-del', phieu_luong_id: 'pr-pure-del' },
      ],
      deductions: [
        { id: 'dd-ret', phieu_luong_id: 'pr-ret' },
        { id: 'dd-del', phieu_luong_id: 'pr-pure-del' },
      ],
      leaves: [
        // Cross-FK: u-del-leave-approver duyệt đơn, u-del-substitute dạy thay trên đơn của u-ret
        {
          id: 'lv-ret',
          nguoi_dung_id: 'u-ret',
          nguoi_duyet_id: 'u-del-leave-approver',
          giang_vien_day_thay_id: 'u-del-substitute',
          lich_trinh_id: 'sc-ret',
          nhat_ky_id: 'at-ret',
          ca_thay_the_id: 'sh-ret',
        },
        {
          id: 'lv-pure-del',
          nguoi_dung_id: 'u-pure-del',
          nguoi_duyet_id: 'u-pure-del',
          giang_vien_day_thay_id: null,
          lich_trinh_id: 'sc-pure-del',
          nhat_ky_id: 'at-pure-del',
          ca_thay_the_id: 'sh-pure-del',
        },
      ],
      leaveHistories: [
        // NOT NULL nguoi_duyet_id trên lịch sử duyệt của đơn được giữ lại
        { id: 'lh-ret', don_nghi_phep_id: 'lv-ret', nguoi_duyet_id: 'u-del-history-approver' },
        { id: 'lh-del', don_nghi_phep_id: 'lv-pure-del', nguoi_duyet_id: 'u-pure-del' },
      ],
      schedules: [
        // sc-ret dùng sub-on-deletable-dept nằm trong dept-sub-retained (nếu xóa nhầm môn/phòng -> crash FK!)
        { id: 'sc-ret', nguoi_dung_id: 'u-ret', ca_id: 'sh-ret', mon_hoc_id: 'sub-on-ret-dept' },
        // Cross-table FK: NhatKyChamCong của u-ret trỏ tới sc-owned-by-del-user -> phải bảo toàn sc-owned-by-del-user & chủ lịch
        { id: 'sc-linked-by-ret-att', nguoi_dung_id: 'u-del-sched-owner', ca_id: 'sh-ret', mon_hoc_id: 'sub-ret' },
        { id: 'sc-pure-del', nguoi_dung_id: 'u-pure-del', ca_id: 'sh-pure-del', mon_hoc_id: 'sub-pure-del' },
      ],
      exceptions: [
        // Cross-FK trên NgoaiLeLichTrinh: giang_vien_day_thay_id & ca_thay_the_id phải được bảo vệ
        { id: 'ex-ret', lich_trinh_id: 'sc-ret', giang_vien_day_thay_id: 'u-del-ex-sub', ca_thay_the_id: 'sh-ex-ret' },
        { id: 'ex-del', lich_trinh_id: 'sc-pure-del', giang_vien_day_thay_id: null, ca_thay_the_id: null },
      ],
      attendances: [
        // Cross-FK: nguoi_ghi_de_id = u-del-att-overrider và lich_trinh_id = sc-linked-by-ret-att
        {
          id: 'at-ret',
          nguoi_dung_id: 'u-ret',
          ca_id: 'sh-ret',
          lich_trinh_id: 'sc-linked-by-ret-att',
          don_tu_id: 'lv-ret',
          nguoi_ghi_de_id: 'u-del-att-overrider',
        },
        {
          id: 'at-pure-del',
          nguoi_dung_id: 'u-pure-del',
          ca_id: 'sh-pure-del',
          lich_trinh_id: 'sc-pure-del',
          don_tu_id: 'lv-pure-del',
          nguoi_ghi_de_id: null,
        },
      ],
      punches: [
        { id: 'pn-ret', nguoi_dung_id: 'u-ret', cham_cong_id: 'at-ret' },
        { id: 'pn-del', nguoi_dung_id: 'u-pure-del', cham_cong_id: 'at-pure-del' },
      ],
      profiles: [
        { id: 'pf-ret', nguoi_dung_id: 'u-ret' },
        { id: 'pf-pure-del', nguoi_dung_id: 'u-pure-del' },
      ],
      roles: [
        { id: 'rl-ret', nguoi_dung_id: 'u-ret', don_vi_id: 'dept-ret' },
        { id: 'rl-pure-del', nguoi_dung_id: 'u-pure-del', don_vi_id: 'dept-pure-leaf' },
      ],
      users: [
        { id: 'u-ret', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [{ don_vi_id: 'dept-ret' }] },
        { id: 'u-del-payroll-actor', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-leave-approver', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-substitute', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-history-approver', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-att-overrider', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-sched-owner', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-ex-sub', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-del-seed-head', don_vi_chinh_id: 'dept-ret', danh_sach_vai_tro: [] },
        { id: 'u-pure-del', don_vi_chinh_id: 'dept-pure-leaf', danh_sach_vai_tro: [] },
        { id: 'u-api-untracked', don_vi_chinh_id: 'dept-api', danh_sach_vai_tro: [] },
      ],
      depts: [
        { id: 'dept-root', don_vi_cha_id: null, truong_don_vi_id: null },
        { id: 'dept-ret', don_vi_cha_id: 'dept-root', truong_don_vi_id: 'u-ret' },
        { id: 'dept-sub-retained', don_vi_cha_id: 'dept-root', truong_don_vi_id: null },
        { id: 'dept-api', don_vi_cha_id: null, truong_don_vi_id: null },
        // Phòng ban ngoài cleanup (seed dept) có trưởng đơn vị là user nằm trong cleanup -> không được mutating truong_don_vi_id = null
        { id: 'dept-seed-outside', don_vi_cha_id: null, truong_don_vi_id: 'u-del-seed-head' },
        { id: 'dept-pure-parent', don_vi_cha_id: null, truong_don_vi_id: 'u-pure-del' },
        { id: 'dept-pure-leaf', don_vi_cha_id: 'dept-pure-parent', truong_don_vi_id: null },
      ],
      shifts: [{ id: 'sh-ret' }, { id: 'sh-ex-ret' }, { id: 'sh-pure-del' }],
      subjects: [
        { id: 'sub-ret', ten_mon: 'Môn Giữ', phong_ban_id: 'dept-ret' },
        { id: 'sub-on-ret-dept', ten_mon: 'Môn Thuộc Phòng Giữ', phong_ban_id: 'dept-sub-retained' },
        { id: 'sub-pure-del', ten_mon: 'Môn Xóa', phong_ban_id: 'dept-pure-leaf' },
      ],
    };

    const deptDestroyOrder = [];
    let sequelizeClosed = false;

    const matchesWhere = (row, where) => {
      if (!where) return true;
      if (where[Op.or]) return where[Op.or].some((sub) => matchesWhere(row, sub));
      return Object.entries(where).every(([k, v]) => {
        if (v && typeof v === 'object') {
          if (v[Op.in]) return v[Op.in].map(String).includes(String(row[k]));
          if (v[Op.notIn]) return !v[Op.notIn].map(String).includes(String(row[k]));
          if (v[Op.gte] !== undefined) return new Date(row[k]).getTime() >= new Date(v[Op.gte]).getTime();
          if (v[Op.gt] !== undefined) return new Date(row[k]).getTime() > new Date(v[Op.gt]).getTime();
          if (v[Op.ne] !== undefined) return row[k] !== v[Op.ne];
        }
        return String(row[k]) === String(v);
      });
    };

    const notNullCols = {
      payrolls: new Set(['nguoi_dung_id', 'nguoi_lap_id']),
      leaveHistories: new Set(['don_nghi_phep_id', 'nguoi_duyet_id']),
      schedules: new Set(['nguoi_dung_id']),
      attendances: new Set(['nguoi_dung_id', 'ca_id']),
      leaves: new Set(['nguoi_dung_id']),
    };

    const assertNoActionFkAndCascade = (bucket, deletedIds) => {
      const idSet = new Set(deletedIds.map(String));
      if (idSet.size === 0) return;

      const checkNoAction = (childBucket, fkCol, fkName) => {
        const hit = dbState[childBucket].find((r) => r[fkCol] && idSet.has(String(r[fkCol])));
        if (hit) {
          throw new Error(`SQL_FK_VIOLATION [${fkName}]: Cannot delete ${bucket} while ${childBucket}.${fkCol} references ${hit[fkCol]}`);
        }
      };

      if (bucket === 'depts') {
        checkNoAction('depts', 'don_vi_cha_id', 'FK_phong_ban_cha');
        checkNoAction('users', 'don_vi_chinh_id', 'FK_nguoi_dung_don_vi');
        checkNoAction('roles', 'don_vi_id', 'FK_vai_tro_don_vi');
        checkNoAction('subjects', 'phong_ban_id', 'FK_mon_hoc_phong_ban');
      } else if (bucket === 'users') {
        checkNoAction('depts', 'truong_don_vi_id', 'FK_phong_ban_truong');
        checkNoAction('schedules', 'nguoi_dung_id', 'FK_lich_trinh_user');
        checkNoAction('exceptions', 'giang_vien_day_thay_id', 'FK_ngoai_le_gv_day_thay');
        checkNoAction('attendances', 'nguoi_dung_id', 'FK_nhat_ky_user');
        checkNoAction('attendances', 'nguoi_ghi_de_id', 'FK_nhat_ky_ghi_de');
        checkNoAction('punches', 'nguoi_dung_id', 'FK_luot_quet_user');
        checkNoAction('leaves', 'nguoi_dung_id', 'FK_don_nghi_phep_user');
        checkNoAction('leaves', 'nguoi_duyet_id', 'FK_don_nghi_phep_duyet');
        checkNoAction('leaves', 'giang_vien_day_thay_id', 'FK_don_nghi_phep_day_thay');
        checkNoAction('leaveHistories', 'nguoi_duyet_id', 'FK_lich_su_nguoi_duyet');
        checkNoAction('payrolls', 'nguoi_dung_id', 'FK_phieu_luong_user');
        checkNoAction('payrolls', 'nguoi_lap_id', 'FK_phieu_luong_lap');
        checkNoAction('payrolls', 'nguoi_duyet_id', 'FK_phieu_luong_duyet');
        // ON DELETE CASCADE theo schema_3nf_test_safe.sql
        dbState.profiles = dbState.profiles.filter((r) => !idSet.has(String(r.nguoi_dung_id)));
        dbState.roles = dbState.roles.filter((r) => !idSet.has(String(r.nguoi_dung_id)));
      } else if (bucket === 'subjects') {
        checkNoAction('schedules', 'mon_hoc_id', 'FK_lich_trinh_mon');
      } else if (bucket === 'shifts') {
        checkNoAction('schedules', 'ca_id', 'FK_lich_trinh_ca');
        checkNoAction('exceptions', 'ca_thay_the_id', 'FK_ngoai_le_ca_thay_the');
        checkNoAction('attendances', 'ca_id', 'FK_nhat_ky_ca');
        checkNoAction('leaves', 'ca_thay_the_id', 'FK_don_nghi_phep_ca_thay');
      } else if (bucket === 'schedules') {
        checkNoAction('attendances', 'lich_trinh_id', 'FK_nhat_ky_lich');
        checkNoAction('leaves', 'lich_trinh_id', 'FK_don_nghi_phep_lich');
        dbState.exceptions = dbState.exceptions.filter((r) => !idSet.has(String(r.lich_trinh_id)));
      } else if (bucket === 'attendances') {
        checkNoAction('punches', 'cham_cong_id', 'FK_luot_quet_cham_cong');
        checkNoAction('leaves', 'nhat_ky_id', 'FK_don_nghi_phep_nhat_ky');
      } else if (bucket === 'leaves') {
        checkNoAction('attendances', 'don_tu_id', 'FK_nhat_ky_don_tu');
        dbState.leaveHistories = dbState.leaveHistories.filter((r) => !idSet.has(String(r.don_nghi_phep_id)));
      } else if (bucket === 'payrolls') {
        dbState.allowances = dbState.allowances.filter((r) => !idSet.has(String(r.phieu_luong_id)));
        dbState.deductions = dbState.deductions.filter((r) => !idSet.has(String(r.phieu_luong_id)));
      }
    };

    const makeFkModel = (bucket, onDestroy) => ({
      findAll: async ({ where } = {}) => dbState[bucket].filter((r) => matchesWhere(r, where)),
      update: async (vals, { where } = {}) => {
        for (const [col, val] of Object.entries(vals || {})) {
          if (val === null && notNullCols[bucket]?.has(col)) {
            throw new Error(`SQL_NOT_NULL_VIOLATION: Cannot set ${bucket}.${col} = NULL`);
          }
        }
        let count = 0;
        for (const r of dbState[bucket]) {
          if (matchesWhere(r, where)) {
            Object.assign(r, vals);
            count += 1;
          }
        }
        return [count];
      },
      destroy: async ({ where } = {}) => {
        if (onDestroy) onDestroy(where);
        const toDelete = dbState[bucket].filter((r) => matchesWhere(r, where));
        const deletedIds = toDelete.map((r) => r.id);
        assertNoActionFkAndCascade(bucket, deletedIds);
        const idSet = new Set(deletedIds.map(String));
        dbState[bucket] = dbState[bucket].filter((r) => !idSet.has(String(r.id)));
        return deletedIds.length;
      },
    });

    const mockModels = {
      NhatKyKiemToan: {
        findAll: async ({ where } = {}) => dbState.auditLogs.filter((r) => matchesWhere(r, where)),
        destroy: async ({ where } = {}) => {
          const before = dbState.auditLogs.length;
          dbState.auditLogs = dbState.auditLogs.filter((r) => !matchesWhere(r, where));
          return before - dbState.auditLogs.length;
        },
        xacMinhChuoi: async () => verifyInMemoryChain(dbState.auditLogs, GENESIS_HASH),
      },
      PhieuLuong: makeFkModel('payrolls'),
      PhuCapLuong: makeFkModel('allowances'),
      GiamTruLuong: makeFkModel('deductions'),
      DonNghiPhep: makeFkModel('leaves'),
      LichSuDuyetDon: makeFkModel('leaveHistories'),
      LichTrinh: makeFkModel('schedules'),
      NgoaiLeLichTrinh: makeFkModel('exceptions'),
      NhatKyChamCong: makeFkModel('attendances'),
      LuotQuetChamCong: makeFkModel('punches'),
      HoSoCanBo: makeFkModel('profiles'),
      VaiTroNguoiDung: makeFkModel('roles'),
      NguoiDung: makeFkModel('users'),
      PhongBan: makeFkModel('depts', (where) => {
        if (where?.id && typeof where.id === 'string') deptDestroyOrder.push(where.id);
      }),
      CaLamViec: makeFkModel('shifts'),
      MonHoc: makeFkModel('subjects'),
      NgayNghiLe: { destroy: async () => 0 },
      TaiLieuRag: { findAll: async () => [], destroy: async () => 0 },
      PhanDoanTaiLieu: { destroy: async () => 0 },
      MauKhuonMat: { destroy: async () => 0 },
      MaLamMoi: { destroy: async () => 0 },
      XacThucOtp: { destroy: async () => 0 },
    };

    const origConsoleWarn = console.warn;
    console.warn = () => {};
    try {
      const ctx = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: preLog,
        testSessionId: 'session-real-td',
        sequelize: {
          config: { database: 'DATN_QLNS_ChamCong_FaceRec_test' },
          close: async () => {
            sequelizeClosed = true;
          },
        },
        models: mockModels,
      });

      ctx.trackId('userIds', 'u-ret');
      ctx.trackId('userIds', 'u-del-payroll-actor');
      ctx.trackId('userIds', 'u-del-leave-approver');
      ctx.trackId('userIds', 'u-del-substitute');
      ctx.trackId('userIds', 'u-del-history-approver');
      ctx.trackId('userIds', 'u-del-att-overrider');
      ctx.trackId('userIds', 'u-del-sched-owner');
      ctx.trackId('userIds', 'u-del-ex-sub');
      ctx.trackId('userIds', 'u-del-seed-head');
      ctx.trackId('userIds', 'u-pure-del');
      ctx.trackId('deptIds', 'dept-root');
      ctx.trackId('deptIds', 'dept-ret');
      ctx.trackId('deptIds', 'dept-sub-retained');
      ctx.trackId('deptIds', 'dept-api');
      ctx.trackId('deptIds', 'dept-pure-parent');
      ctx.trackId('deptIds', 'dept-pure-leaf');
      ctx.trackId('payrollIds', 'pr-ret');
      ctx.trackId('payrollIds', 'pr-pure-del');
      ctx.trackId('leaveIds', 'lv-ret');
      ctx.trackId('leaveIds', 'lv-pure-del');
      ctx.trackId('scheduleIds', 'sc-ret');
      ctx.trackId('scheduleIds', 'sc-linked-by-ret-att');
      ctx.trackId('scheduleIds', 'sc-pure-del');
      ctx.trackId('shiftIds', 'sh-ret');
      ctx.trackId('shiftIds', 'sh-ex-ret');
      ctx.trackId('shiftIds', 'sh-pure-del');
      ctx.trackId('subjectIds', 'sub-ret');
      ctx.trackId('subjectIds', 'sub-on-ret-dept');
      ctx.trackId('subjectIds', 'sub-pure-del');

      await ctx.teardown();

      // Toàn bộ user giữ lại, cross-user FK và user ngoài cleanup được bảo toàn 100%, không lỗi FK nào
      const remainingUsers = dbState.users.map((u) => u.id).sort();
      assert.deepEqual(
        remainingUsers,
        [
          'u-api-untracked',
          'u-del-att-overrider',
          'u-del-ex-sub',
          'u-del-history-approver',
          'u-del-leave-approver',
          'u-del-payroll-actor',
          'u-del-sched-owner',
          'u-del-seed-head',
          'u-del-substitute',
          'u-ret',
        ].sort()
      );
      assert.deepEqual(dbState.profiles.map((p) => p.id), ['pf-ret']);
      assert.deepEqual(dbState.roles.map((r) => r.id), ['rl-ret']);
      assert.deepEqual(dbState.payrolls.map((p) => p.id), ['pr-ret']);
      assert.deepEqual(dbState.allowances.map((a) => a.id), ['al-ret']);
      assert.deepEqual(dbState.deductions.map((d) => d.id), ['dd-ret']);
      assert.deepEqual(dbState.leaves.map((l) => l.id), ['lv-ret']);
      assert.deepEqual(dbState.leaveHistories.map((h) => h.id), ['lh-ret']);
      assert.deepEqual(dbState.schedules.map((s) => s.id).sort(), ['sc-linked-by-ret-att', 'sc-ret']);
      assert.deepEqual(dbState.exceptions.map((e) => e.id), ['ex-ret']);
      assert.deepEqual(dbState.attendances.map((a) => a.id), ['at-ret']);
      assert.deepEqual(dbState.punches.map((p) => p.id), ['pn-ret']);
      assert.deepEqual(dbState.shifts.map((s) => s.id).sort(), ['sh-ex-ret', 'sh-ret']);
      assert.deepEqual(dbState.subjects.map((s) => s.id).sort(), ['sub-on-ret-dept', 'sub-ret']);
      assert.deepEqual(
        dbState.depts.map((d) => d.id).sort(),
        ['dept-api', 'dept-ret', 'dept-root', 'dept-seed-outside', 'dept-sub-retained']
      );
      // Không được âm thầm sửa truong_don_vi_id = null trên đơn vị ngoài cleanup
      const seedDept = dbState.depts.find((d) => d.id === 'dept-seed-outside');
      assert.equal(seedDept.truong_don_vi_id, 'u-del-seed-head');
      assert.deepEqual(deptDestroyOrder, ['dept-pure-leaf', 'dept-pure-parent']);
      assert.equal(sequelizeClosed, true);
    } finally {
      console.warn = origConsoleWarn;
      clearPendingAuditWritesForTest();
      restoreEnv();
    }
  });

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

  it('sliceAuditTailAfterBaseline xử lý đúng nhiều bản ghi trùng mili-giây có UUIDv4 đảo thứ tự & UUID khác hoa/thường (V6)', () => {
    const baseMs = new Date('2026-12-02T05:00:00.123Z').getTime();
    const baselineRow = buildMockAuditLog({
      id: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
      prevHash: GENESIS_HASH,
      thoi_diem: new Date(baseMs),
      nguoi_thuc_hien_id: 'seed-admin',
    });
    const afterSameMsSmallerUuid = buildMockAuditLog({
      id: '00000001-0000-4000-8000-000000000001',
      prevHash: baselineRow.ma_bam_hien_tai,
      thoi_diem: new Date(baseMs),
      user_agent: 'NTU-IntegrationTest/s-v6-uuid',
    });
    const afterNextMs = buildMockAuditLog({
      id: '00000002-0000-4000-8000-000000000002',
      prevHash: afterSameMsSmallerUuid.ma_bam_hien_tai,
      thoi_diem: new Date(baseMs + 1),
      user_agent: 'NTU-IntegrationTest/s-v6-uuid',
    });

    // Mô phỏng SQL ORDER BY thoi_diem ASC, id ASC xếp UUID nhỏ đứng TRƯỚC baseline và chữ thường khi tìm
    const sqlOrdered = [afterSameMsSmallerUuid, baselineRow, afterNextMs];
    const baselineLowerRef = { ...baselineRow, id: baselineRow.id.toLowerCase() };
    const sliced = sliceAuditTailAfterBaseline(sqlOrdered, baselineLowerRef);
    assert.deepEqual(
      sliced.map((r) => r.id),
      [afterSameMsSmallerUuid.id, afterNextMs.id]
    );
  });

  it('bảo vệ truong_don_vi_id trong chu trình PhongBan và bảo toàn LuotQuetChamCong / MonHoc API có FK chéo (V6)', () => {
    const plan = buildTeardownDeletionPlan({
      keptLogs: [],
      userIds: ['u-cycle-head', 'u-punch-owner', 'u-pure-del'],
      deptIds: ['dept-cyc-1', 'dept-cyc-2', 'dept-del-has-api-sub'],
      attendanceIds: ['att-ext-kept'],
      trackedUsersMeta: [
        { id: 'u-cycle-head', don_vi_chinh_id: null, danh_sach_vai_tro: [] },
        { id: 'u-punch-owner', don_vi_chinh_id: null, danh_sach_vai_tro: [] },
        { id: 'u-pure-del', don_vi_chinh_id: null, danh_sach_vai_tro: [] },
      ],
      trackedDeptsMeta: [
        { id: 'dept-cyc-1', don_vi_cha_id: 'dept-cyc-2', truong_don_vi_id: 'u-cycle-head' },
        { id: 'dept-cyc-2', don_vi_cha_id: 'dept-cyc-1', truong_don_vi_id: null },
        { id: 'dept-del-has-api-sub', don_vi_cha_id: null, truong_don_vi_id: null },
      ],
      candidateSubjects: [
        { id: 'sub-api-in-del-dept', phong_ban_id: 'dept-del-has-api-sub' },
      ],
      candidateSchedules: [
        { id: 'sc-ext-user-uses-api-sub', nguoi_dung_id: 'u-external-api', ca_id: 'sh-1', mon_hoc_id: 'sub-api-in-del-dept' },
      ],
      candidateAttendances: [
        { id: 'att-ext-kept', nguoi_dung_id: 'u-external-api', ca_id: 'sh-1', lich_trinh_id: 'sc-ext-user-uses-api-sub' },
      ],
      candidatePunches: [
        { id: 'pn-kept-by-att', nguoi_dung_id: 'u-punch-owner', cham_cong_id: 'att-ext-kept' },
        { id: 'pn-pure-del', nguoi_dung_id: 'u-pure-del', cham_cong_id: null },
      ],
    });

    // Chu trình PhongBan bị giữ lại -> u-cycle-head làm truong_don_vi_id cũng phải được giữ lại
    assert.equal(plan.retainedDeptIds.includes('dept-cyc-1'), true);
    assert.equal(plan.retainedDeptIds.includes('dept-cyc-2'), true);
    assert.equal(plan.retainedUserIds.includes('u-cycle-head'), true);
    // LichTrinh của u-external-api dùng MonHoc tạo qua API ở dept-del-has-api-sub -> bảo vệ MonHoc và cả dept đó
    assert.equal(plan.retainedSets.subjectSet.has('sub-api-in-del-dept'), true);
    assert.equal(plan.retainedDeptIds.includes('dept-del-has-api-sub'), true);
    // LuotQuetChamCong trỏ vào att-ext-kept -> bảo vệ lượt quét và u-punch-owner
    assert.equal(plan.retainedSets.punchSet.has('pn-kept-by-att'), true);
    assert.equal(plan.retainedUserIds.includes('u-punch-owner'), true);
    assert.deepEqual(plan.deletablePunchIds, ['pn-pure-del']);
    assert.deepEqual(plan.deletableUserIds, ['u-pure-del']);
  });

  it('teardown() chạy trong transaction & rollback toàn bộ audit + nghiệp vụ nếu lỗi FK hoặc gãy chuỗi giữa chừng (V6)', async () => {
    clearPendingAuditWritesForTest();
    const { clearBullMqSessionTrackingForTest } = require('../queues/hangDoiChamCong');
    clearBullMqSessionTrackingForTest();
    const { mod, restoreEnv } = loadTestHarness();
    const { Op } = require('sequelize');

    const t0 = new Date('2026-12-02T06:00:00.000Z');
    const preLog = buildMockAuditLog({ id: 'pre-tx', prevHash: GENESIS_HASH, thoi_diem: t0, nguoi_thuc_hien_id: 'seed-admin' });
    const testLog = buildMockAuditLog({
      id: 'log-tx-1',
      prevHash: preLog.ma_bam_hien_tai,
      thoi_diem: new Date(t0.getTime() + 10),
      user_agent: 'NTU-IntegrationTest/session-tx-rollback',
    });

    let committedAudit = [preLog, testLog];
    let committedPayrolls = [{ id: 'pr-tx-1', nguoi_dung_id: 'u-tx-1', nguoi_lap_id: 'u-tx-1' }];
    let rollbackCount = 0;
    let activeSnapshot = null;

    const getStore = (tx) => (tx ? tx.working : { audit: committedAudit, payrolls: committedPayrolls });

    const mockSequelize = {
      config: { database: 'DATN_QLNS_ChamCong_FaceRec_test' },
      close: async () => {},
      transaction: async (fn) => {
        activeSnapshot = {
          audit: [...committedAudit],
          payrolls: committedPayrolls.map((r) => ({ ...r })),
        };
        const tx = { working: activeSnapshot };
        try {
          const result = await fn(tx);
          committedAudit = tx.working.audit;
          committedPayrolls = tx.working.payrolls;
          return result;
        } catch (err) {
          rollbackCount += 1;
          throw err;
        } finally {
          activeSnapshot = null;
        }
      },
    };

    const modelsWithMidError = new Proxy(
      {
        NhatKyKiemToan: {
          findAll: async ({ transaction } = {}) => getStore(transaction).audit.filter((r) => r.id !== 'pre-tx'),
          destroy: async ({ where, transaction } = {}) => {
            const store = getStore(transaction);
            const ids = where?.id?.[Op.in] || [];
            store.audit = store.audit.filter((r) => !ids.includes(r.id));
            return ids.length;
          },
          xacMinhChuoi: async ({ transaction } = {}) => verifyInMemoryChain(getStore(transaction).audit, GENESIS_HASH),
        },
        PhieuLuong: {
          findAll: async ({ transaction } = {}) => getStore(transaction).payrolls,
          destroy: async ({ where, transaction } = {}) => {
            const store = getStore(transaction);
            const ids = where?.id?.[Op.in] || [];
            store.payrolls = store.payrolls.filter((r) => !ids.includes(r.id));
            return ids.length;
          },
        },
        NguoiDung: {
          findAll: async () => [{ id: 'u-tx-1', don_vi_chinh_id: null, danh_sach_vai_tro: [] }],
          destroy: async () => {
            throw new Error('SQL_FK_VIOLATION_SIMULATED_AT_END');
          },
        },
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          return { findAll: async () => [], destroy: async () => 0, update: async () => [0] };
        },
      }
    );

    try {
      const ctx = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: preLog,
        testSessionId: 'session-tx-rollback',
        sequelize: mockSequelize,
        models: modelsWithMidError,
      });
      ctx.trackId('userIds', 'u-tx-1');
      ctx.trackId('payrollIds', 'pr-tx-1');

      await assert.rejects(() => ctx.teardown(), /SQL_FK_VIOLATION_SIMULATED_AT_END/);
      assert.equal(rollbackCount, 1);
      // Cả NhatKyKiemToan lẫn PhieuLuong đều được rollback nguyên vẹn
      assert.deepEqual(committedAudit.map((r) => r.id), ['pre-tx', 'log-tx-1']);
      assert.deepEqual(committedPayrolls.map((p) => p.id), ['pr-tx-1']);
    } finally {
      clearBullMqSessionTrackingForTest();
      clearPendingAuditWritesForTest();
      restoreEnv();
    }
  });

  it('tự động đóng Sequelize khi context cuối bị timeout xong muộn & chặn đóng sớm trong lúc BullMQ timeout ở ctx trước chưa xong (V6)', async () => {
    clearPendingAuditWritesForTest();
    const queueMod = require('../queues/hangDoiChamCong');
    queueMod.clearBullMqSessionTrackingForTest();
    const { mod, restoreEnv } = loadTestHarness();

    let closedCount = 0;
    const sharedSequelize = {
      config: { database: 'DATN_QLNS_ChamCong_FaceRec_test' },
      close: async () => {
        closedCount += 1;
      },
    };
    const emptyModels = new Proxy(
      {
        NhatKyKiemToan: {
          findAll: async () => [],
          destroy: async () => 0,
          xacMinhChuoi: async () => ({ isValid: true, brokenChainCount: 0 }),
        },
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          return { findAll: async () => [], destroy: async () => 0, update: async () => [0] };
        },
      }
    );

    const origErr = console.error;
    const origWarn = console.warn;
    console.error = () => {};
    console.warn = () => {};

    let resolveLateAudit;
    const lateAuditPromise = new Promise((r) => {
      resolveLateAudit = r;
    });

    try {
      // Case A: ctx cuối cùng timeout pendingAudit -> không có ctx sau, khi tác vụ trễ xong tự động đóng pool đúng 1 lần
      const ctxLast = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: null,
        testSessionId: 'ctx-last-timeout',
        auditFlushTimeoutMs: 20,
        sequelize: sharedSequelize,
        models: emptyModels,
      });
      trackPendingAuditWrite(lateAuditPromise, { sessionId: 'ctx-last-timeout' });
      await assert.rejects(() => ctxLast.teardown(), (e) => e.code === 'AUDIT_FLUSH_TIMEOUT');
      assert.equal(closedCount, 0);

      resolveLateAudit();
      await lateAuditPromise;
      await new Promise((r) => setTimeout(r, 60));
      assert.equal(closedCount, 1);

      // Case B: ctxBull1 timeout BullMQ -> ctxBull2 OK không được đóng pool khi job ctxBull1 còn active; xong job mới đóng
      closedCount = 0;
      const jobs = new Map();
      const fakeQueue = {
        add: async (_name, data) => {
          const entry = { id: 'bull-v6-job-1', data, state: 'active' };
          jobs.set(entry.id, entry);
          return { id: entry.id, data, getState: async () => entry.state, remove: async () => jobs.delete(entry.id) };
        },
        getJob: async (id) => {
          const entry = jobs.get(String(id));
          return entry ? { id: entry.id, data: entry.data, getState: async () => entry.state } : null;
        },
        getJobs: async (states = []) => {
          const allowed = new Set(states);
          return Array.from(jobs.values())
            .filter((e) => allowed.has(e.state))
            .map((e) => ({ id: e.id, data: e.data, getState: async () => e.state }));
        },
      };

      const ctxBull1 = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: null,
        testSessionId: 'ctx-bull-timeout',
        bullmqDrainTimeoutMs: 25,
        punchQueue: fakeQueue,
        sequelize: sharedSequelize,
        models: emptyModels,
      });

      await runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/ctx-bull-timeout', ip: '127.0.0.1' },
        () => queueMod.addPunchJob({ nguoi_dung_id: 'u-b1', type: 'face_ai' }, { queue: fakeQueue })
      );

      await assert.rejects(() => ctxBull1.teardown(), (e) => e.code === 'BULLMQ_DRAIN_TIMEOUT');
      assert.equal(closedCount, 0);

      const ctxBull2 = await mod.createRealTestContext({
        connectDB: async () => {},
        verifyLiveConnection: async () => 'DATN_QLNS_ChamCong_FaceRec_test',
        httpServer: { close: (cb) => cb() },
        auditBaseline: null,
        testSessionId: 'ctx-bull-ok',
        punchQueue: fakeQueue,
        sequelize: sharedSequelize,
        models: emptyModels,
      });
      await ctxBull2.teardown();
      // Job của ctxBull1 vẫn active -> ctxBull2 KHÔNG được đóng Sequelize
      assert.equal(closedCount, 0);

      // Khi job của ctxBull1 chuyển completed -> watcher nền drain xong & tự đóng pool đúng 1 lần
      jobs.get('bull-v6-job-1').state = 'completed';
      await new Promise((r) => setTimeout(r, 140));
      assert.equal(closedCount, 1);

      // Case C: addPunchJob đang in-flight (queue.add chưa resolve) -> waitForSessionPunchJobs không kết luận sớm BULLMQ_DRAINED
      let releaseAdd;
      const inFlightQueue = {
        add: () =>
          new Promise((resolve) => {
            releaseAdd = () => {
              const entry = { id: 'inflight-job-1', data: { auditMeta: { testSessionId: 's-inflight' } }, state: 'completed' };
              resolve({ id: entry.id, data: entry.data, getState: async () => entry.state });
            };
          }),
        getJob: async () => ({ id: 'inflight-job-1', data: { auditMeta: { testSessionId: 's-inflight' } }, getState: async () => 'completed' }),
        getJobs: async () => [],
      };
      const addPromise = runWithAuditRequestContext(
        { userAgent: 'NTU-IntegrationTest/s-inflight', ip: '127.0.0.1' },
        () => queueMod.addPunchJob({ nguoi_dung_id: 'u-inf', type: 'face_ai' }, { queue: inFlightQueue })
      );
      await assert.rejects(
        () =>
          queueMod.waitForSessionPunchJobs({
            testSessionId: 's-inflight',
            timeoutMs: 35,
            pollIntervalMs: 10,
            queue: inFlightQueue,
          }),
        (e) => e instanceof BullMqDrainError && e.code === 'BULLMQ_DRAIN_TIMEOUT'
      );
      releaseAdd();
      await addPromise;
      const drainedAfterInf = await queueMod.waitForSessionPunchJobs({
        testSessionId: 's-inflight',
        timeoutMs: 200,
        pollIntervalMs: 10,
        queue: inFlightQueue,
      });
      assert.equal(drainedAfterInf.verified, true);
      assert.equal(drainedAfterInf.mode, 'BULLMQ_DRAINED');
    } finally {
      resolveLateAudit?.();
      console.error = origErr;
      console.warn = origWarn;
      queueMod.clearBullMqSessionTrackingForTest();
      clearPendingAuditWritesForTest();
      restoreEnv();
    }
  });
});
