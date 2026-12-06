// Tiện ích dùng chung cho bộ kiểm thử tích hợp HTTP thật trên Express app và CSDL SQL Server thật.
process.env.NODE_ENV = 'test';
require('dotenv').config({ quiet: true });

const {
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
} = require('../config/testDbSafety');
const {
  canonicalKey,
  createTestAuditOwnershipMatcher,
  sliceAuditTailAfterBaseline,
  evaluateSafeAuditTailCleanup,
  buildTeardownDeletionPlan,
} = require('./auditTeardown.helper');
const {
  DEFAULT_AUDIT_FLUSH_TIMEOUT_MS,
  AuditFlushTimeoutError,
  waitForPendingAuditWrites,
  getPendingAuditWriteCount,
  onPendingAuditDrained,
} = require('../utils/nguCanhKiemToan');
const {
  DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS,
  waitForSessionPunchJobs,
  getPendingBullMqWorkCount,
} = require('../queues/hangDoiChamCong');
const {
  runWithAuditChainLock: defaultAuditChainLock,
} = require('../models/nhatKyKiemToan.model');

const {
  testDbName: configuredTestDbName,
  forbiddenNames: forbiddenTestDbNames,
} = resolveSafeTestDbConfig(process.env, '[Test Safety Guard]');

const http = require('node:http');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');

const connectDB = require('../config/db');
const app = require('../app');
const models = require('../models');
const { generateAccessToken } = require('../services/heThong/xacThuc.service');
const { invalidateAuthUserCache } = require('../middlewares/xacThuc.middleware');
const { invalidateFaceCache } = require('../utils/hoTroKhuonMat');

const { sequelize } = models;

const uniqueTag = () => crypto.randomUUID().slice(0, 8);

const activeContextsBySequelize = new WeakMap();
const closedSequelizeSet = new WeakSet();
const deferredWatchersBySequelize = new WeakMap();
const deferredCloseTimersBySequelize = new WeakMap();

const adjustActiveContextCount = (seq, delta) => {
  if (!seq || typeof seq !== 'object') return 0;
  const next = Math.max(0, (activeContextsBySequelize.get(seq) || 0) + delta);
  activeContextsBySequelize.set(seq, next);
  if (delta > 0) {
    closedSequelizeSet.delete(seq);
    const pendingTimer = deferredCloseTimersBySequelize.get(seq);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      deferredCloseTimersBySequelize.delete(seq);
    }
  }
  return next;
};

const safeCloseSequelizeOnce = async (seq) => {
  if (!seq || typeof seq.close !== 'function' || closedSequelizeSet.has(seq)) {
    return false;
  }
  closedSequelizeSet.add(seq);
  const pendingTimer = deferredCloseTimersBySequelize.get(seq);
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    deferredCloseTimersBySequelize.delete(seq);
  }
  await seq.close().catch(() => {});
  return true;
};

const getDeferredState = (seq) => {
  if (!deferredWatchersBySequelize.has(seq)) {
    deferredWatchersBySequelize.set(seq, {
      auditSubscribed: false,
      activeBullMqWatches: new Set(),
    });
  }
  return deferredWatchersBySequelize.get(seq);
};

const tryScheduleDeferredClose = (seq) => {
  if (!seq || closedSequelizeSet.has(seq)) return;
  const activeCount = activeContextsBySequelize.get(seq) || 0;
  const state = getDeferredState(seq);
  if (
    activeCount > 0 ||
    state.activeBullMqWatches.size > 0 ||
    getPendingAuditWriteCount() > 0 ||
    getPendingBullMqWorkCount() > 0
  ) {
    return;
  }
  if (deferredCloseTimersBySequelize.has(seq)) return;

  const timer = setTimeout(() => {
    deferredCloseTimersBySequelize.delete(seq);
    const stillIdle =
      (activeContextsBySequelize.get(seq) || 0) === 0 &&
      getStateActiveBullMqCount(seq) === 0 &&
      getPendingAuditWriteCount() === 0 &&
      getPendingBullMqWorkCount() === 0;
    if (stillIdle) {
      safeCloseSequelizeOnce(seq).catch(() => {});
    }
  }, 25);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  deferredCloseTimersBySequelize.set(seq, timer);
};

const getStateActiveBullMqCount = (seq) => {
  const st = deferredWatchersBySequelize.get(seq);
  return st ? st.activeBullMqWatches.size : 0;
};

const scheduleDeferredCloseWhenIdle = (seq, deferredBullMqWatch = null) => {
  if (!seq || closedSequelizeSet.has(seq)) return;
  const state = getDeferredState(seq);

  if (deferredBullMqWatch?.testSessionId && !state.activeBullMqWatches.has(deferredBullMqWatch.testSessionId)) {
    const sid = deferredBullMqWatch.testSessionId;
    state.activeBullMqWatches.add(sid);
    waitForSessionPunchJobs({
      testSessionId: sid,
      queue: deferredBullMqWatch.queue || null,
      timeoutMs: 30000,
      unrefTimers: true,
    })
      .catch(() => {})
      .finally(() => {
        state.activeBullMqWatches.delete(sid);
        tryScheduleDeferredClose(seq);
      });
  }

  if (getPendingAuditWriteCount() > 0 && !state.auditSubscribed) {
    state.auditSubscribed = true;
    onPendingAuditDrained(() => {
      state.auditSubscribed = false;
      if (getPendingAuditWriteCount() > 0) {
        scheduleDeferredCloseWhenIdle(seq, null);
        return;
      }
      tryScheduleDeferredClose(seq);
    });
  }

  tryScheduleDeferredClose(seq);
};

const createRealTestContext = async (deps = {}) => {
  const connectFn = deps.connectDB || connectDB;
  const activeModels = deps.models || models;
  const activeSequelize = deps.sequelize || activeModels.sequelize || sequelize;
  const verifyConnectionFn =
    deps.verifyLiveConnection ||
    ((seq, expectedDb, forbidden) =>
      verifyLiveTestConnection(seq, expectedDb, forbidden, '[Test Safety Guard]'));
  const auditFlushTimeoutMs = deps.auditFlushTimeoutMs ?? DEFAULT_AUDIT_FLUSH_TIMEOUT_MS;
  const bullmqDrainTimeoutMs = deps.bullmqDrainTimeoutMs ?? DEFAULT_BULLMQ_DRAIN_TIMEOUT_MS;

  await connectFn();
  await verifyConnectionFn(activeSequelize, configuredTestDbName, forbiddenTestDbNames);
  adjustActiveContextCount(activeSequelize, 1);
  let contextReleased = false;

  const testSessionId = deps.testSessionId || `test-session-${crypto.randomUUID()}`;
  const auditBaseline = deps.hasOwnProperty('auditBaseline')
    ? deps.auditBaseline
    : await activeModels.NhatKyKiemToan.findOne({
        order: [['thoi_diem', 'DESC'], ['id', 'DESC']],
        attributes: ['id', 'thoi_diem', 'ma_bam_hien_tai'],
      });

  let server;
  let baseUrl = '';
  if (deps.httpServer) {
    server = deps.httpServer;
    baseUrl = deps.baseUrl || 'http://127.0.0.1:0';
  } else {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  }

  const cleanup = {
    deptIds: [],
    userIds: [],
    shiftIds: [],
    subjectIds: [],
    scheduleIds: [],
    holidayIds: [],
    attendanceIds: [],
    leaveIds: [],
    payrollIds: [],
  };

  const trackId = (bucket, id) => {
    if (id && !cleanup[bucket].includes(String(id))) {
      cleanup[bucket].push(String(id));
    }
  };

  const requestJson = async (method, reqPath, { token = null, cookie = null, body = null, headers = {} } = {}) => {
    const mergedHeaders = { ...headers };
    if (token) mergedHeaders.Authorization = `Bearer ${token}`;
    if (cookie) mergedHeaders.Cookie = cookie;
    if (!Object.keys(mergedHeaders).some((k) => k.toLowerCase() === 'user-agent')) {
      mergedHeaders['User-Agent'] = `NTU-IntegrationTest/${testSessionId}`;
    }

    const options = { method, headers: mergedHeaders };
    if (body !== null && body !== undefined && method !== 'GET' && method !== 'HEAD') {
      if (!mergedHeaders['Content-Type']) {
        mergedHeaders['Content-Type'] = 'application/json';
      }
      options.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${reqPath}`, options);
    const rawText = await res.text();
    let parsedBody = rawText;
    try {
      parsedBody = JSON.parse(rawText);
    } catch {}

    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];

    return {
      status: res.status,
      body: parsedBody,
      headers: res.headers,
      setCookies,
    };
  };

  const createRealDept = async (overrides = {}) => {
    const tag = uniqueTag();
    const dept = await activeModels.PhongBan.create({
      ten_phong_ban: overrides.ten_phong_ban || `Đơn vị Test ${tag}`,
      loai_don_vi: overrides.loai_don_vi || 'khoa',
      don_vi_cha_id: overrides.don_vi_cha_id || null,
      truong_don_vi_id: overrides.truong_don_vi_id || null,
      mo_ta: overrides.mo_ta || 'Dữ liệu kiểm thử tích hợp tự động',
      vi_do: overrides.vi_do ?? 20.965483,
      kinh_do: overrides.kinh_do ?? 105.729905,
      ban_kinh_met: overrides.ban_kinh_met ?? 500,
    });
    trackId('deptIds', dept.id);
    return dept;
  };

  const createRealUser = async ({
    vai_tro_chinh = 'giang_vien',
    don_vi_chinh_id = null,
    passwordPlain = 'Test@123456',
    loai_nhan_su = null,
    loai_hop_dong = 'toan_thoi_gian',
    duoc_uy_quyen = false,
    extraRoles = [],
    ...overrides
  } = {}) => {
    const tag = uniqueTag();
    const hashed = await bcrypt.hash(passwordPlain, 4);
    const resolvedStaffType =
      loai_nhan_su ||
      (['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(vai_tro_chinh)
        ? 'giang_vien'
        : vai_tro_chinh === 'nhan_vien'
          ? 'nhan_vien'
          : 'can_bo_quan_ly');

    let createdUser = null;
    await activeSequelize.transaction(async (transaction) => {
      createdUser = await activeModels.NguoiDung.create(
        {
          ho_ten: overrides.ho_ten || `Người Dùng Test ${tag}`,
          email: overrides.email || `test_${vai_tro_chinh}_${tag}@ntu-test.local`,
          mat_khau_ma_hoa: hashed,
          ma_can_bo: overrides.ma_can_bo || `TST${tag.toUpperCase()}`,
          vai_tro_chinh,
          don_vi_chinh_id,
          kich_hoat: overrides.kich_hoat ?? true,
          trang_thai_lam_viec: overrides.trang_thai_lam_viec || 'dang_lam_viec',
          phien_ban_token: overrides.phien_ban_token ?? 1,
          so_dien_thoai: overrides.so_dien_thoai || '0987654321',
          gioi_tinh: overrides.gioi_tinh || 'nam',
          da_dang_ky_face: overrides.da_dang_ky_face ?? false,
        },
        { transaction }
      );

      await activeModels.HoSoCanBo.create(
        {
          nguoi_dung_id: createdUser.id,
          loai_nhan_su: resolvedStaffType,
          loai_hop_dong,
          he_so_luong: overrides.he_so_luong ?? 3.0,
          han_muc_phep_nam: overrides.han_muc_phep_nam ?? 12,
          so_nguoi_phu_thuoc: overrides.so_nguoi_phu_thuoc ?? 0,
        },
        { transaction }
      );

      const defaultScope =
        ['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan'].includes(vai_tro_chinh)
          ? 'toan_truong'
          : vai_tro_chinh.includes('bo_mon')
            ? 'bo_mon'
            : vai_tro_chinh.includes('phong')
              ? 'phong_ban'
              : 'khoa';

      const rolesToCreate = [
        {
          nguoi_dung_id: createdUser.id,
          ma_vai_tro: vai_tro_chinh,
          pham_vi: defaultScope,
          don_vi_id: defaultScope === 'toan_truong' ? null : don_vi_chinh_id,
          duoc_uy_quyen: Boolean(duoc_uy_quyen),
          tu_ngay: '2020-01-01',
          den_ngay: null,
        },
        ...extraRoles.map((r) => ({
          nguoi_dung_id: createdUser.id,
          ma_vai_tro: r.ma_vai_tro,
          pham_vi: r.pham_vi || 'toan_truong',
          don_vi_id: r.don_vi_id ?? null,
          duoc_uy_quyen: Boolean(r.duoc_uy_quyen),
          tu_ngay: r.tu_ngay || '2020-01-01',
          den_ngay: r.den_ngay ?? null,
        })),
      ];

      await activeModels.VaiTroNguoiDung.bulkCreate(rolesToCreate, { transaction });
    });

    trackId('userIds', createdUser.id);

    const fullUser = await activeModels.NguoiDung.findByPk(createdUser.id, {
      include: [
        { model: activeModels.VaiTroNguoiDung, as: 'danh_sach_vai_tro' },
        { model: activeModels.HoSoCanBo, as: 'ho_so' },
      ],
    });
    const token = generateAccessToken(fullUser);
    return { user: fullUser, token, passwordPlain };
  };

  let serverClosed = false;
  const closeHttpServer = async () => {
    if (serverClosed) return;
    serverClosed = true;
    await new Promise((resolve) => server.close(() => resolve()));
  };

  const {
    PhongBan: MPhongBan,
    NguoiDung: MNguoiDung,
    HoSoCanBo: MHoSoCanBo,
    VaiTroNguoiDung: MVaiTroNguoiDung,
    XacThucOtp: MXacThucOtp,
    MauKhuonMat: MMauKhuonMat,
    MaLamMoi: MMaLamMoi,
    MonHoc: MMonHoc,
    CaLamViec: MCaLamViec,
    LichTrinh: MLichTrinh,
    NgoaiLeLichTrinh: MNgoaiLeLichTrinh,
    NgayNghiLe: MNgayNghiLe,
    NhatKyChamCong: MNhatKyChamCong,
    LuotQuetChamCong: MLuotQuetChamCong,
    DonNghiPhep: MDonNghiPhep,
    LichSuDuyetDon: MLichSuDuyetDon,
    PhieuLuong: MPhieuLuong,
    PhuCapLuong: MPhuCapLuong,
    GiamTruLuong: MGiamTruLuong,
    NhatKyKiemToan: MNhatKyKiemToan,
    TaiLieuRag: MTaiLieuRag,
    PhanDoanTaiLieu: MPhanDoanTaiLieu,
  } = activeModels;

  const safeFindAll = async (model, query, txOpt = {}) => {
    if (!model || typeof model.findAll !== 'function') return [];
    return await model.findAll({ ...query, ...txOpt });
  };

  const uniqueStr = (arr) => Array.from(new Set((arr || []).filter(Boolean).map(String)));

  const mergeRowsByKey = (map, rows) => {
    let added = 0;
    for (const row of rows || []) {
      if (!row?.id) continue;
      const key = canonicalKey(row.id);
      if (!map.has(key)) {
        map.set(key, row);
        added += 1;
      }
    }
    return added;
  };

  const teardown = async () => {
    let holdSequelizeOpen = false;
    let deferredBullMqWatch = null;
    try {
      const currentDbConfigName = String(activeSequelize.config?.database || '').trim();
      if (
        !currentDbConfigName ||
        currentDbConfigName.toLowerCase() !== configuredTestDbName.toLowerCase() ||
        forbiddenTestDbNames.has(currentDbConfigName.toLowerCase())
      ) {
        throw new Error(`[Test Safety Guard] Từ chối dọn dữ liệu trên DB "${currentDbConfigName}".`);
      }

      // 1. Ngừng nhận request mới và đợi BullMQ job thuộc phiên hoàn tất (không đóng Queue/Worker dùng chung)
      await closeHttpServer();
      try {
        await waitForSessionPunchJobs({
          testSessionId,
          timeoutMs: bullmqDrainTimeoutMs,
          queue: deps.punchQueue || null,
        });
      } catch (bullmqErr) {
        holdSequelizeOpen = true;
        deferredBullMqWatch = { testSessionId, queue: deps.punchQueue || null };
        console.error(`[BullMQ Teardown Guard] ${bullmqErr.message} Dừng teardown trước bước xóa dữ liệu.`);
        throw bullmqErr;
      }

      // 2. Đợi toàn bộ thao tác ghi NhatKyKiemToan bất đồng bộ của phiên hiện tại hoàn tất có timeout bảo vệ
      let flushResult;
      try {
        flushResult = await waitForPendingAuditWrites({
          timeoutMs: auditFlushTimeoutMs,
          sessionId: testSessionId,
        });
      } catch (flushErr) {
        if (flushErr instanceof AuditFlushTimeoutError || flushErr?.code === 'AUDIT_FLUSH_TIMEOUT') {
          holdSequelizeOpen = true;
          console.error(`[Audit Teardown Guard] ${flushErr.message} Dừng teardown trước bước xóa dữ liệu.`);
        }
        throw flushErr;
      }
      if (getPendingAuditWriteCount({ sessionId: testSessionId }) > 0) {
        holdSequelizeOpen = true;
        throw new Error('[Audit Teardown Guard] Vẫn còn thao tác ghi audit của phiên đang chạy; dừng teardown trước bước xóa dữ liệu.');
      }
      if (flushResult.failedCount > 0) {
        throw new Error(
          `[Audit Teardown Guard] Có ${flushResult.failedCount} thao tác ghi NhatKyKiemToan bị lỗi (${flushResult.errors.join('; ')}); dừng teardown để bảo toàn nhật ký.`
        );
      }

      const {
        deptIds,
        userIds,
        shiftIds,
        subjectIds,
        scheduleIds,
        holidayIds,
        attendanceIds,
        leaveIds,
        payrollIds,
      } = cleanup;

      const lockFn =
        typeof MNhatKyKiemToan?.runWithAuditChainLock === 'function'
          ? MNhatKyKiemToan.runWithAuditChainLock
          : defaultAuditChainLock;

      const runLockedCleanup = async (tx) => {
        const txOpt = tx ? { transaction: tx } : {};

        // 3. Thẩm định tính toàn vẹn chuỗi SHA-256 và xóa hậu tố liên tục thuộc phiên test trong cùng lock + transaction
        const tailWhere = auditBaseline?.thoi_diem
          ? { thoi_diem: { [Op.gte]: new Date(new Date(auditBaseline.thoi_diem).getTime() - 1000) } }
          : {};
        const rawTailRows = await MNhatKyKiemToan.findAll({
          where: tailWhere,
          order: [['thoi_diem', 'ASC'], ['id', 'ASC']],
          attributes: [
            'id',
            'nguoi_thuc_hien_id',
            'loai_chu_the',
            'doi_tuong_id',
            'chi_tiet',
            'user_agent',
            'ma_bam_truoc',
            'ma_bam_hien_tai',
            'thoi_diem',
          ],
          ...txOpt,
        });
        const tailLogs = sliceAuditTailAfterBaseline(rawTailRows, auditBaseline);
        const verifyLimit = Math.max(1000, tailLogs.length + 50);
        const chainIntegrityBefore = await MNhatKyKiemToan.xacMinhChuoi({ limit: verifyLimit, ...txOpt });
        const isOwnedByTestSession = createTestAuditOwnershipMatcher({ testSessionId });
        const auditCleanupPlan = evaluateSafeAuditTailCleanup({
          baseline: auditBaseline,
          tailLogs,
          isOwnedByTestSession,
          chainIntegrityBefore,
        });

        if (auditCleanupPlan.deleteIds.length > 0) {
          await MNhatKyKiemToan.destroy({
            where: { id: { [Op.in]: auditCleanupPlan.deleteIds } },
            hooks: false,
            ...txOpt,
          });
          const chainIntegrityAfter = await MNhatKyKiemToan.xacMinhChuoi({ limit: verifyLimit, ...txOpt });
          if (!chainIntegrityAfter.isValid) {
            throw new Error(
              `[Audit Teardown Guard] Chuỗi SHA-256 mất toàn vẹn sau teardown (${chainIntegrityAfter.tamperedCount} bản ghi lỗi).`
            );
          }
        } else if (auditCleanupPlan.keptLogs.length > 0) {
          console.warn(`[Audit Teardown Guard] ${auditCleanupPlan.reason}`);
        }

        // 4. Thu thập đầy đủ đồ thị dữ liệu ứng viên & mọi cạnh liên kết FK (gồm bản ghi tạo qua API ngoài cleanup)
        const trackedUserIdSet = new Set(uniqueStr(userIds).map(canonicalKey));
        const trackedDeptSet = new Set(uniqueStr(deptIds).map(canonicalKey));
        const trackedSubjectSet = new Set(uniqueStr(subjectIds).map(canonicalKey));
        const keptLogActorIds = new Set(
          auditCleanupPlan.keptLogs.map((l) => l.nguoi_thuc_hien_id).filter(Boolean).map(canonicalKey)
        );

        const externalReferencedDeptIds = [];
        const candidateExternalUsersMap = new Map();
        const registerExternalUser = (u) => {
          if (!u?.id) return;
          const uid = canonicalKey(u.id);
          if (!trackedUserIdSet.has(uid) && !candidateExternalUsersMap.has(uid)) {
            candidateExternalUsersMap.set(uid, u);
          }
        };

        if (deptIds.length > 0) {
          const deptUsers = await safeFindAll(
            MNguoiDung,
            {
              where: { don_vi_chinh_id: { [Op.in]: deptIds } },
              attributes: ['id', 'don_vi_chinh_id'],
            },
            txOpt
          );
          for (const u of deptUsers) {
            const uid = canonicalKey(u.id);
            if (!trackedUserIdSet.has(uid) || keptLogActorIds.has(uid)) {
              externalReferencedDeptIds.push(u.don_vi_chinh_id);
            }
            registerExternalUser(u);
          }
          const deptRoles = await safeFindAll(
            MVaiTroNguoiDung,
            {
              where: { don_vi_id: { [Op.in]: deptIds } },
              attributes: ['nguoi_dung_id', 'don_vi_id'],
            },
            txOpt
          );
          for (const r of deptRoles) {
            const uid = canonicalKey(r.nguoi_dung_id);
            if (!trackedUserIdSet.has(uid) || keptLogActorIds.has(uid)) {
              externalReferencedDeptIds.push(r.don_vi_id);
            }
            if (!trackedUserIdSet.has(uid)) {
              const existing = candidateExternalUsersMap.get(uid) || { id: r.nguoi_dung_id, danh_sach_vai_tro: [] };
              existing.danh_sach_vai_tro = [...(existing.danh_sach_vai_tro || []), { don_vi_id: r.don_vi_id }];
              candidateExternalUsersMap.set(uid, existing);
            }
          }
          const childDepts = await safeFindAll(
            MPhongBan,
            {
              where: { don_vi_cha_id: { [Op.in]: deptIds } },
              attributes: ['id', 'don_vi_cha_id'],
            },
            txOpt
          );
          for (const cd of childDepts) {
            if (!trackedDeptSet.has(canonicalKey(cd.id))) {
              externalReferencedDeptIds.push(cd.don_vi_cha_id);
            }
          }
        }

        const trackedUsersMeta = userIds.length > 0
          ? await safeFindAll(
              MNguoiDung,
              {
                where: { id: { [Op.in]: userIds } },
                attributes: ['id', 'don_vi_chinh_id'],
                include: [{ model: MVaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['don_vi_id'] }],
              },
              txOpt
            )
          : [];

        const deptMetaWhere = [];
        if (deptIds.length > 0) {
          deptMetaWhere.push({ id: { [Op.in]: deptIds } });
          deptMetaWhere.push({ don_vi_cha_id: { [Op.in]: deptIds } });
        }
        if (userIds.length > 0) {
          deptMetaWhere.push({ truong_don_vi_id: { [Op.in]: userIds } });
        }
        const trackedDeptsMeta = deptMetaWhere.length > 0
          ? await safeFindAll(
              MPhongBan,
              {
                where: { [Op.or]: deptMetaWhere },
                attributes: ['id', 'don_vi_cha_id', 'truong_don_vi_id'],
              },
              txOpt
            )
          : [];

        // 4.1 MonHoc ứng viên trước để đưa vào schedWhere
        const subjWhere = [];
        if (subjectIds.length > 0) subjWhere.push({ id: { [Op.in]: subjectIds } });
        if (deptIds.length > 0) subjWhere.push({ phong_ban_id: { [Op.in]: deptIds } });
        const candidateSubjects = subjWhere.length > 0
          ? await safeFindAll(
              MMonHoc,
              {
                where: { [Op.or]: subjWhere },
                attributes: ['id', 'phong_ban_id'],
              },
              txOpt
            )
          : [];
        const candidateSubjectIds = uniqueStr([...subjectIds, ...candidateSubjects.map((s) => s.id)]);

        // 4.2 LichTrinh ứng viên (dùng đầy đủ candidateSubjectIds để bảo vệ cả MonHoc API ngoài cleanup)
        const schedWhere = [];
        if (scheduleIds.length > 0) schedWhere.push({ id: { [Op.in]: scheduleIds } });
        if (userIds.length > 0) schedWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
        if (shiftIds.length > 0) schedWhere.push({ ca_id: { [Op.in]: shiftIds } });
        if (candidateSubjectIds.length > 0) schedWhere.push({ mon_hoc_id: { [Op.in]: candidateSubjectIds } });
        const candidateSchedules = schedWhere.length > 0
          ? await safeFindAll(
              MLichTrinh,
              {
                where: { [Op.or]: schedWhere },
                attributes: ['id', 'nguoi_dung_id', 'ca_id', 'mon_hoc_id'],
              },
              txOpt
            )
          : [];
        const candidateScheduleIds = uniqueStr([...scheduleIds, ...candidateSchedules.map((s) => s.id)]);

        // 4.3 PhieuLuong ứng viên
        const payrollWhere = [];
        if (payrollIds.length > 0) payrollWhere.push({ id: { [Op.in]: payrollIds } });
        if (userIds.length > 0) {
          payrollWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
          payrollWhere.push({ nguoi_lap_id: { [Op.in]: userIds } });
          payrollWhere.push({ nguoi_duyet_id: { [Op.in]: userIds } });
        }
        const candidatePayrolls = payrollWhere.length > 0
          ? await safeFindAll(
              MPhieuLuong,
              {
                where: { [Op.or]: payrollWhere },
                attributes: ['id', 'nguoi_dung_id', 'nguoi_lap_id', 'nguoi_duyet_id'],
              },
              txOpt
            )
          : [];

        // 4.4 Mở rộng khép kín ứng viên NhatKyChamCong <-> DonNghiPhep qua candidateScheduleIds & tham chiếu chéo
        const attMap = new Map();
        const leaveMap = new Map();
        for (let round = 0; round < 5; round += 1) {
          const curLeaveIds = uniqueStr([...leaveIds, ...Array.from(leaveMap.values()).map((l) => l.id)]);
          const curAttIds = uniqueStr([...attendanceIds, ...Array.from(attMap.values()).map((a) => a.id)]);

          let roundAdded = 0;

          const attWhere = [];
          if (curAttIds.length > 0) attWhere.push({ id: { [Op.in]: curAttIds } });
          if (userIds.length > 0) {
            attWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
            attWhere.push({ nguoi_ghi_de_id: { [Op.in]: userIds } });
          }
          if (candidateScheduleIds.length > 0) attWhere.push({ lich_trinh_id: { [Op.in]: candidateScheduleIds } });
          if (shiftIds.length > 0) attWhere.push({ ca_id: { [Op.in]: shiftIds } });
          if (curLeaveIds.length > 0) attWhere.push({ don_tu_id: { [Op.in]: curLeaveIds } });
          if (attWhere.length > 0) {
            const foundAtts = await safeFindAll(
              MNhatKyChamCong,
              {
                where: { [Op.or]: attWhere },
                attributes: ['id', 'nguoi_dung_id', 'ca_id', 'lich_trinh_id', 'don_tu_id', 'nguoi_ghi_de_id'],
              },
              txOpt
            );
            roundAdded += mergeRowsByKey(attMap, foundAtts);
          }

          const expandedAttIds = uniqueStr([...attendanceIds, ...Array.from(attMap.values()).map((a) => a.id)]);
          const leaveWhere = [];
          if (curLeaveIds.length > 0) leaveWhere.push({ id: { [Op.in]: curLeaveIds } });
          if (userIds.length > 0) {
            leaveWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
            leaveWhere.push({ nguoi_duyet_id: { [Op.in]: userIds } });
            leaveWhere.push({ giang_vien_day_thay_id: { [Op.in]: userIds } });
          }
          if (candidateScheduleIds.length > 0) leaveWhere.push({ lich_trinh_id: { [Op.in]: candidateScheduleIds } });
          if (expandedAttIds.length > 0) leaveWhere.push({ nhat_ky_id: { [Op.in]: expandedAttIds } });
          if (shiftIds.length > 0) leaveWhere.push({ ca_thay_the_id: { [Op.in]: shiftIds } });
          if (leaveWhere.length > 0) {
            const foundLeaves = await safeFindAll(
              MDonNghiPhep,
              {
                where: { [Op.or]: leaveWhere },
                attributes: [
                  'id',
                  'nguoi_dung_id',
                  'nguoi_duyet_id',
                  'giang_vien_day_thay_id',
                  'lich_trinh_id',
                  'nhat_ky_id',
                  'ca_thay_the_id',
                ],
              },
              txOpt
            );
            roundAdded += mergeRowsByKey(leaveMap, foundLeaves);
          }

          if (roundAdded === 0) break;
        }

        const candidateAttendances = Array.from(attMap.values());
        const candidateLeaves = Array.from(leaveMap.values());
        const candidateAttendanceIds = uniqueStr([...attendanceIds, ...candidateAttendances.map((a) => a.id)]);
        const candidateLeaveIds = uniqueStr([...leaveIds, ...candidateLeaves.map((l) => l.id)]);

        const historyWhere = [];
        if (candidateLeaveIds.length > 0) historyWhere.push({ don_nghi_phep_id: { [Op.in]: candidateLeaveIds } });
        if (userIds.length > 0) historyWhere.push({ nguoi_duyet_id: { [Op.in]: userIds } });
        const candidateLeaveHistories = historyWhere.length > 0
          ? await safeFindAll(
              MLichSuDuyetDon,
              {
                where: { [Op.or]: historyWhere },
                attributes: ['id', 'don_nghi_phep_id', 'nguoi_duyet_id'],
              },
              txOpt
            )
          : [];

        const exWhere = [];
        if (candidateScheduleIds.length > 0) exWhere.push({ lich_trinh_id: { [Op.in]: candidateScheduleIds } });
        if (userIds.length > 0) exWhere.push({ giang_vien_day_thay_id: { [Op.in]: userIds } });
        if (shiftIds.length > 0) exWhere.push({ ca_thay_the_id: { [Op.in]: shiftIds } });
        const candidateExceptions = exWhere.length > 0
          ? await safeFindAll(
              MNgoaiLeLichTrinh,
              {
                where: { [Op.or]: exWhere },
                attributes: ['id', 'lich_trinh_id', 'giang_vien_day_thay_id', 'ca_thay_the_id'],
              },
              txOpt
            )
          : [];

        // 4.5 LuotQuetChamCong ứng viên (đưa vào đồ thị để không xóa nhầm lượt quét thuộc user/NhatKyChamCong được giữ)
        const punchCandidateWhere = [];
        if (userIds.length > 0) punchCandidateWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
        if (candidateAttendanceIds.length > 0) punchCandidateWhere.push({ cham_cong_id: { [Op.in]: candidateAttendanceIds } });
        const candidatePunches = punchCandidateWhere.length > 0
          ? await safeFindAll(
              MLuotQuetChamCong,
              {
                where: { [Op.or]: punchCandidateWhere },
                attributes: ['id', 'nguoi_dung_id', 'cham_cong_id'],
              },
              txOpt
            )
          : [];

        // Bổ sung thông tin nếu có cross-FK trỏ sang user chưa có trong danh sách ứng viên (chống đứt tầng phụ thuộc)
        const knownUserMetaIds = new Set([
          ...trackedUsersMeta.map((u) => canonicalKey(u.id)),
          ...Array.from(candidateExternalUsersMap.keys()),
        ]);
        const extraRetainedUserIds = uniqueStr([
          ...keptLogActorIds,
          ...candidatePayrolls.flatMap((p) => [p.nguoi_dung_id, p.nguoi_lap_id, p.nguoi_duyet_id]),
          ...candidateLeaves.flatMap((l) => [l.nguoi_dung_id, l.nguoi_duyet_id, l.giang_vien_day_thay_id]),
          ...candidateLeaveHistories.map((h) => h.nguoi_duyet_id),
          ...candidateAttendances.flatMap((a) => [a.nguoi_dung_id, a.nguoi_ghi_de_id]),
          ...candidateSchedules.map((s) => s.nguoi_dung_id),
          ...candidateExceptions.map((ex) => ex.giang_vien_day_thay_id),
          ...candidatePunches.map((pn) => pn.nguoi_dung_id),
        ]).filter((uid) => {
          const key = canonicalKey(uid);
          return !trackedUserIdSet.has(key) && !knownUserMetaIds.has(key);
        });

        if (extraRetainedUserIds.length > 0) {
          const extraUsers = await safeFindAll(
            MNguoiDung,
            {
              where: { id: { [Op.in]: extraRetainedUserIds } },
              attributes: ['id', 'don_vi_chinh_id'],
              include: [{ model: MVaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['don_vi_id'] }],
            },
            txOpt
          );
          for (const u of extraUsers) {
            registerExternalUser(u);
          }
        }

        const plan = buildTeardownDeletionPlan({
          keptLogs: auditCleanupPlan.keptLogs,
          userIds,
          deptIds,
          shiftIds,
          subjectIds,
          scheduleIds,
          attendanceIds,
          leaveIds,
          payrollIds,
          trackedUsersMeta,
          trackedDeptsMeta,
          externalReferencedDeptIds,
          candidatePayrolls,
          candidateLeaves,
          candidateLeaveHistories,
          candidateAttendances,
          candidateSchedules,
          candidateExceptions,
          candidateSubjects,
          candidatePunches,
          candidateExternalUsers: Array.from(candidateExternalUsersMap.values()),
        });

        const {
          retainedUserIds,
          deletableUserIds,
          retainedDeptIds,
          orderedDeletableDeptIds,
          deletableShiftIds,
          deletablePunchIds,
          retainedSets,
        } = plan;

        const deletableUserSet = new Set(deletableUserIds.map(canonicalKey));
        const deletableDeptSet = new Set(orderedDeletableDeptIds.map(canonicalKey));

        // 5. Thực thi xóa theo đúng thứ tự an toàn khóa ngoại trong transaction
        const deletablePayrollIds = uniqueStr([
          ...payrollIds.filter((id) => !retainedSets.payrollSet.has(canonicalKey(id))),
          ...candidatePayrolls
            .filter(
              (p) =>
                !retainedSets.payrollSet.has(canonicalKey(p.id)) &&
                (!p.nguoi_dung_id || deletableUserSet.has(canonicalKey(p.nguoi_dung_id)))
            )
            .map((p) => p.id),
        ]);
        if (deletablePayrollIds.length > 0) {
          await MPhuCapLuong.destroy({ where: { phieu_luong_id: { [Op.in]: deletablePayrollIds } }, ...txOpt });
          await MGiamTruLuong.destroy({ where: { phieu_luong_id: { [Op.in]: deletablePayrollIds } }, ...txOpt });
          await MPhieuLuong.destroy({ where: { id: { [Op.in]: deletablePayrollIds } }, ...txOpt });
        }

        const deletableAttIds = uniqueStr([
          ...attendanceIds.filter((id) => !retainedSets.attSet.has(canonicalKey(id))),
          ...candidateAttendances
            .filter(
              (a) =>
                !retainedSets.attSet.has(canonicalKey(a.id)) &&
                (!a.nguoi_dung_id || deletableUserSet.has(canonicalKey(a.nguoi_dung_id)))
            )
            .map((a) => a.id),
        ]);

        const deletableLeaveIds = uniqueStr([
          ...leaveIds.filter((id) => !retainedSets.leaveSet.has(canonicalKey(id))),
          ...candidateLeaves
            .filter(
              (l) =>
                !retainedSets.leaveSet.has(canonicalKey(l.id)) &&
                (!l.nguoi_dung_id || deletableUserSet.has(canonicalKey(l.nguoi_dung_id)))
            )
            .map((l) => l.id),
        ]);

        if (deletablePunchIds.length > 0) {
          await MLuotQuetChamCong.destroy({ where: { id: { [Op.in]: deletablePunchIds } }, ...txOpt });
        }

        if (deletableAttIds.length > 0) {
          await MNhatKyChamCong.update(
            { don_tu_id: null },
            { where: { id: { [Op.in]: deletableAttIds } }, validate: false, ...txOpt }
          );
        }

        if (deletableLeaveIds.length > 0) {
          await MDonNghiPhep.update({ nhat_ky_id: null }, { where: { id: { [Op.in]: deletableLeaveIds } }, ...txOpt });
          await MLichSuDuyetDon.destroy({ where: { don_nghi_phep_id: { [Op.in]: deletableLeaveIds } }, ...txOpt });
          await MDonNghiPhep.destroy({ where: { id: { [Op.in]: deletableLeaveIds } }, ...txOpt });
        }

        if (deletableAttIds.length > 0) {
          await MNhatKyChamCong.destroy({ where: { id: { [Op.in]: deletableAttIds } }, ...txOpt });
        }

        const deletableScheduleIds = uniqueStr([
          ...scheduleIds.filter((id) => !retainedSets.scheduleSet.has(canonicalKey(id))),
          ...candidateSchedules
            .filter(
              (s) =>
                !retainedSets.scheduleSet.has(canonicalKey(s.id)) &&
                (!s.nguoi_dung_id || deletableUserSet.has(canonicalKey(s.nguoi_dung_id)))
            )
            .map((s) => s.id),
        ]);
        if (deletableScheduleIds.length > 0) {
          await MNgoaiLeLichTrinh.destroy({ where: { lich_trinh_id: { [Op.in]: deletableScheduleIds } }, ...txOpt });
          await MLichTrinh.destroy({ where: { id: { [Op.in]: deletableScheduleIds } }, ...txOpt });
        }

        if (holidayIds.length > 0) {
          await MNgayNghiLe.destroy({ where: { id: { [Op.in]: holidayIds } }, ...txOpt });
        }

        const deletableSubjectIds = uniqueStr([
          ...plan.deletableSubjectIds,
          ...candidateSubjects
            .filter(
              (sub) =>
                !retainedSets.subjectSet.has(canonicalKey(sub.id)) &&
                (trackedSubjectSet.has(canonicalKey(sub.id)) ||
                  (sub.phong_ban_id && deletableDeptSet.has(canonicalKey(sub.phong_ban_id))))
            )
            .map((sub) => sub.id),
        ]).filter((id) => !retainedSets.subjectSet.has(canonicalKey(id)));

        if (deletableSubjectIds.length > 0) {
          await MMonHoc.destroy({ where: { id: { [Op.in]: deletableSubjectIds } }, ...txOpt });
        }

        if (deletableShiftIds.length > 0) {
          await MCaLamViec.destroy({ where: { id: { [Op.in]: deletableShiftIds } }, ...txOpt });
        }

        if (deletableUserIds.length > 0) {
          const userDocs = await safeFindAll(
            MTaiLieuRag,
            {
              where: { nguoi_tai_id: { [Op.in]: deletableUserIds } },
              attributes: ['id'],
            },
            txOpt
          );
          const docIds = userDocs.map((d) => d.id);
          if (docIds.length > 0) {
            await MPhanDoanTaiLieu.destroy({ where: { tai_lieu_id: { [Op.in]: docIds } }, ...txOpt });
            await MTaiLieuRag.destroy({ where: { id: { [Op.in]: docIds } }, ...txOpt });
          }
          await MMauKhuonMat.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } }, ...txOpt });
          await MMaLamMoi.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } }, ...txOpt });
          await MXacThucOtp.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } }, ...txOpt });
          await MVaiTroNguoiDung.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } }, ...txOpt });
          await MHoSoCanBo.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } }, ...txOpt });
        }

        // Chỉ xóa liên kết truong_don_vi_id trên những PhongBan thực sự nằm trong orderedDeletableDeptIds (tuyệt đối không sửa đơn vị được giữ hoặc đơn vị thật)
        if (orderedDeletableDeptIds.length > 0) {
          await MPhongBan.update(
            { truong_don_vi_id: null },
            { where: { id: { [Op.in]: orderedDeletableDeptIds } }, ...txOpt }
          );
        }

        if (deletableUserIds.length > 0) {
          await MNguoiDung.destroy({ where: { id: { [Op.in]: deletableUserIds } }, ...txOpt });
        }
        if (retainedUserIds.length > 0 || retainedDeptIds.length > 0) {
          console.warn(
            `[Audit Teardown Guard] Bảo toàn ${retainedUserIds.length} user và ${retainedDeptIds.length} đơn vị liên quan (bao gồm cross-FK và tham chiếu ngoài cleanup) để giữ toàn vẹn nhật ký kiểm toán & khóa ngoại.`
          );
        }

        for (const deptId of orderedDeletableDeptIds) {
          await MPhongBan.destroy({ where: { id: deptId }, ...txOpt });
        }

        return { deletableUserIds };
      };

      const runInOptionalTransaction = async () => {
        if (typeof activeSequelize?.transaction === 'function') {
          return activeSequelize.transaction((tx) => runLockedCleanup(tx));
        }
        return runLockedCleanup(null);
      };

      const { deletableUserIds: committedDeletedUsers } = lockFn
        ? await lockFn(runInOptionalTransaction, { ttlSeconds: 15 })
        : await runInOptionalTransaction();

      for (const uid of committedDeletedUsers || []) invalidateAuthUserCache(uid);
      invalidateFaceCache();
    } finally {
      await closeHttpServer();
      if (!contextReleased) {
        contextReleased = true;
        adjustActiveContextCount(activeSequelize, -1);
      }
      if (!holdSequelizeOpen && getPendingAuditWriteCount() === 0 && getPendingBullMqWorkCount() === 0) {
        await safeCloseSequelizeOnce(activeSequelize);
      } else {
        console.warn('[Audit Teardown Guard] Giữ nguyên kết nối Sequelize vì vẫn còn thao tác ghi audit/job chưa hoàn tất hoặc quá hạn.');
        scheduleDeferredCloseWhenIdle(activeSequelize, deferredBullMqWatch);
      }
    }
  };

  return {
    baseUrl,
    server,
    models: activeModels,
    uniqueTag,
    trackId,
    requestJson,
    createRealDept,
    createRealUser,
    teardown,
  };
};

module.exports = {
  createRealTestContext,
  uniqueTag,
};
