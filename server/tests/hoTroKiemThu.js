// Tiện ích dùng chung cho bộ kiểm thử tích hợp HTTP thật trên Express app và CSDL SQL Server thật.
process.env.NODE_ENV = 'test';
require('dotenv').config({ quiet: true });

const {
  resolveSafeTestDbConfig,
  verifyLiveTestConnection,
} = require('../config/testDbSafety');
const {
  createTestAuditOwnershipMatcher,
  evaluateSafeAuditTailCleanup,
  buildTeardownDeletionPlan,
} = require('./auditTeardown.helper');
const { waitForPendingAuditWrites } = require('../utils/nguCanhKiemToan');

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

const {
  sequelize,
  PhongBan,
  NguoiDung,
  HoSoCanBo,
  VaiTroNguoiDung,
  XacThucOtp,
  MauKhuonMat,
  MaLamMoi,
  MonHoc,
  CaLamViec,
  LichTrinh,
  NgoaiLeLichTrinh,
  NgayNghiLe,
  NhatKyChamCong,
  LuotQuetChamCong,
  DonNghiPhep,
  LichSuDuyetDon,
  PhieuLuong,
  PhuCapLuong,
  GiamTruLuong,
  NhatKyKiemToan,
  TaiLieuRag,
  PhanDoanTaiLieu,
} = models;

const uniqueTag = () => crypto.randomUUID().slice(0, 8);

const createRealTestContext = async () => {
  await connectDB();
  await verifyLiveTestConnection(sequelize, configuredTestDbName, forbiddenTestDbNames, '[Test Safety Guard]');

  const testSessionId = `test-session-${crypto.randomUUID()}`;
  const auditBaseline = await NhatKyKiemToan.findOne({
    order: [['thoi_diem', 'DESC'], ['id', 'DESC']],
    attributes: ['id', 'thoi_diem', 'ma_bam_hien_tai'],
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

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
    const dept = await PhongBan.create({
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
    await sequelize.transaction(async (transaction) => {
      createdUser = await NguoiDung.create(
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

      await HoSoCanBo.create(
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

      await VaiTroNguoiDung.bulkCreate(rolesToCreate, { transaction });
    });

    trackId('userIds', createdUser.id);

    const fullUser = await NguoiDung.findByPk(createdUser.id, {
      include: [
        { model: VaiTroNguoiDung, as: 'danh_sach_vai_tro' },
        { model: HoSoCanBo, as: 'ho_so' },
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

  const teardown = async () => {
    try {
      const currentDbConfigName = String(sequelize.config?.database || '').trim();
      if (
        !currentDbConfigName ||
        currentDbConfigName.toLowerCase() !== configuredTestDbName.toLowerCase() ||
        forbiddenTestDbNames.has(currentDbConfigName.toLowerCase())
      ) {
        throw new Error(`[Test Safety Guard] Từ chối dọn dữ liệu trên DB "${currentDbConfigName}".`);
      }

      // Ngừng nhận request mới và đợi toàn bộ thao tác ghi NhatKyKiemToan bất đồng bộ hoàn tất trước khi chốt tailLogs
      await closeHttpServer();
      await waitForPendingAuditWrites();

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

      const allTargetIds = [
        ...deptIds,
        ...userIds,
        ...shiftIds,
        ...subjectIds,
        ...scheduleIds,
        ...holidayIds,
        ...attendanceIds,
        ...leaveIds,
        ...payrollIds,
      ];

      // Thẩm định tính toàn vẹn chuỗi SHA-256 và chỉ xóa hậu tố liên tục thuộc phiên test hiện tại (không xóa log trước baseline hoặc xen giữa)
      const tailWhere = auditBaseline?.thoi_diem
        ? { thoi_diem: { [Op.gt]: auditBaseline.thoi_diem } }
        : {};
      const tailLogs = await NhatKyKiemToan.findAll({
        where: tailWhere,
        order: [['thoi_diem', 'ASC'], ['id', 'ASC']],
        attributes: ['id', 'nguoi_thuc_hien_id', 'doi_tuong_id', 'user_agent', 'ma_bam_truoc', 'ma_bam_hien_tai', 'thoi_diem'],
      });
      const verifyLimit = Math.max(1000, tailLogs.length + 50);
      const chainIntegrityBefore = await NhatKyKiemToan.xacMinhChuoi({ limit: verifyLimit });
      const isOwnedByTestSession = createTestAuditOwnershipMatcher({
        testSessionId,
        userIds,
        targetIds: allTargetIds,
      });
      const auditCleanupPlan = evaluateSafeAuditTailCleanup({
        baseline: auditBaseline,
        tailLogs,
        isOwnedByTestSession,
        chainIntegrityBefore,
      });

      if (auditCleanupPlan.deleteIds.length > 0) {
        await NhatKyKiemToan.destroy({
          where: { id: { [Op.in]: auditCleanupPlan.deleteIds } },
          hooks: false,
        });
        const chainIntegrityAfter = await NhatKyKiemToan.xacMinhChuoi({ limit: verifyLimit });
        if (!chainIntegrityAfter.isValid) {
          throw new Error(
            `[Audit Teardown Guard] Chuỗi SHA-256 mất toàn vẹn sau teardown (${chainIntegrityAfter.tamperedCount} bản ghi lỗi).`
          );
        }
      } else if (auditCleanupPlan.keptLogs.length > 0) {
        console.warn(`[Audit Teardown Guard] ${auditCleanupPlan.reason}`);
      }

      const trackedUsersMeta = userIds.length > 0
        ? await NguoiDung.findAll({
            where: { id: { [Op.in]: userIds } },
            attributes: ['id', 'don_vi_chinh_id'],
            include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['don_vi_id'] }],
          })
        : [];
      const trackedDeptsMeta = deptIds.length > 0
        ? await PhongBan.findAll({
            where: { id: { [Op.in]: deptIds } },
            attributes: ['id', 'don_vi_cha_id', 'truong_don_vi_id'],
          })
        : [];

      const {
        retainedUserIds,
        deletableUserIds,
        retainedDeptIds,
        deletableDeptIds,
        orderedDeletableDeptIds,
      } = buildTeardownDeletionPlan({
        keptLogs: auditCleanupPlan.keptLogs,
        userIds,
        deptIds,
        trackedUsersMeta,
        trackedDeptsMeta,
      });

      const payrollWhere = [];
      if (payrollIds.length > 0) payrollWhere.push({ id: { [Op.in]: payrollIds } });
      if (userIds.length > 0) {
        payrollWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
        payrollWhere.push({ nguoi_lap_id: { [Op.in]: userIds } });
        payrollWhere.push({ nguoi_duyet_id: { [Op.in]: userIds } });
      }
      if (payrollWhere.length > 0) {
        const matchedPayrolls = await PhieuLuong.findAll({
          where: { [Op.or]: payrollWhere },
          attributes: ['id'],
        });
        const matchedPayrollIds = matchedPayrolls.map((p) => p.id);
        if (matchedPayrollIds.length > 0) {
          await PhuCapLuong.destroy({ where: { phieu_luong_id: { [Op.in]: matchedPayrollIds } } });
          await GiamTruLuong.destroy({ where: { phieu_luong_id: { [Op.in]: matchedPayrollIds } } });
          await PhieuLuong.destroy({ where: { id: { [Op.in]: matchedPayrollIds } } });
        }
      }

      const attWhere = [];
      if (attendanceIds.length > 0) attWhere.push({ id: { [Op.in]: attendanceIds } });
      if (userIds.length > 0) {
        attWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
        attWhere.push({ nguoi_ghi_de_id: { [Op.in]: userIds } });
      }
      if (scheduleIds.length > 0) attWhere.push({ lich_trinh_id: { [Op.in]: scheduleIds } });
      if (shiftIds.length > 0) attWhere.push({ ca_id: { [Op.in]: shiftIds } });
      let matchedAttIds = [...attendanceIds];
      if (attWhere.length > 0) {
        const matchedAtts = await NhatKyChamCong.findAll({ where: { [Op.or]: attWhere }, attributes: ['id'] });
        matchedAttIds = Array.from(new Set([...matchedAttIds, ...matchedAtts.map((a) => a.id)]));
      }

      if (userIds.length > 0 || matchedAttIds.length > 0) {
        const punchWhere = [];
        if (userIds.length > 0) punchWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
        if (matchedAttIds.length > 0) punchWhere.push({ cham_cong_id: { [Op.in]: matchedAttIds } });
        await LuotQuetChamCong.destroy({ where: { [Op.or]: punchWhere } });
      }

      if (attWhere.length > 0) {
        await NhatKyChamCong.update({ don_tu_id: null }, { where: { [Op.or]: attWhere } });
      }

      const leaveWhere = [];
      if (leaveIds.length > 0) leaveWhere.push({ id: { [Op.in]: leaveIds } });
      if (userIds.length > 0) {
        leaveWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
        leaveWhere.push({ nguoi_duyet_id: { [Op.in]: userIds } });
        leaveWhere.push({ giang_vien_day_thay_id: { [Op.in]: userIds } });
      }
      if (scheduleIds.length > 0) leaveWhere.push({ lich_trinh_id: { [Op.in]: scheduleIds } });
      if (shiftIds.length > 0) leaveWhere.push({ ca_thay_the_id: { [Op.in]: shiftIds } });
      if (leaveWhere.length > 0) {
        await DonNghiPhep.update({ nhat_ky_id: null }, { where: { [Op.or]: leaveWhere } });
        const matchingLeaves = await DonNghiPhep.findAll({
          where: { [Op.or]: leaveWhere },
          attributes: ['id'],
        });
        const resolvedLeaveIds = matchingLeaves.map((l) => l.id);
        if (resolvedLeaveIds.length > 0) {
          await LichSuDuyetDon.destroy({ where: { don_nghi_phep_id: { [Op.in]: resolvedLeaveIds } } });
          await DonNghiPhep.destroy({ where: { id: { [Op.in]: resolvedLeaveIds } } });
        }
      }
      if (userIds.length > 0) {
        await LichSuDuyetDon.destroy({ where: { nguoi_duyet_id: { [Op.in]: userIds } } });
      }

      if (attWhere.length > 0) {
        await NhatKyChamCong.destroy({ where: { [Op.or]: attWhere } });
      }

      const schedWhere = [];
      if (scheduleIds.length > 0) schedWhere.push({ id: { [Op.in]: scheduleIds } });
      if (userIds.length > 0) schedWhere.push({ nguoi_dung_id: { [Op.in]: userIds } });
      if (shiftIds.length > 0) schedWhere.push({ ca_id: { [Op.in]: shiftIds } });
      if (subjectIds.length > 0) schedWhere.push({ mon_hoc_id: { [Op.in]: subjectIds } });
      if (schedWhere.length > 0) {
        const matchedSchedules = await LichTrinh.findAll({ where: { [Op.or]: schedWhere }, attributes: ['id'] });
        const matchedScheduleIds = matchedSchedules.map((s) => s.id);
        const exWhere = [];
        if (matchedScheduleIds.length > 0) exWhere.push({ lich_trinh_id: { [Op.in]: matchedScheduleIds } });
        if (userIds.length > 0) exWhere.push({ giang_vien_day_thay_id: { [Op.in]: userIds } });
        if (shiftIds.length > 0) exWhere.push({ ca_thay_the_id: { [Op.in]: shiftIds } });
        if (exWhere.length > 0) {
          await NgoaiLeLichTrinh.destroy({ where: { [Op.or]: exWhere } });
        }
        if (matchedScheduleIds.length > 0) {
          await LichTrinh.destroy({ where: { id: { [Op.in]: matchedScheduleIds } } });
        }
      }

      if (holidayIds.length > 0) {
        await NgayNghiLe.destroy({ where: { id: { [Op.in]: holidayIds } } });
      }
      if (subjectIds.length > 0 || deletableDeptIds.length > 0) {
        const subjWhere = [];
        if (subjectIds.length > 0) subjWhere.push({ id: { [Op.in]: subjectIds } });
        if (deletableDeptIds.length > 0) subjWhere.push({ phong_ban_id: { [Op.in]: deletableDeptIds } });
        await MonHoc.destroy({ where: { [Op.or]: subjWhere } });
      }
      if (shiftIds.length > 0) {
        await CaLamViec.destroy({ where: { id: { [Op.in]: shiftIds } } });
      }

      if (deletableUserIds.length > 0) {
        const userDocs = await TaiLieuRag.findAll({ where: { nguoi_tai_id: { [Op.in]: deletableUserIds } }, attributes: ['id'] });
        const docIds = userDocs.map((d) => d.id);
        if (docIds.length > 0) {
          await PhanDoanTaiLieu.destroy({ where: { tai_lieu_id: { [Op.in]: docIds } } });
          await TaiLieuRag.destroy({ where: { id: { [Op.in]: docIds } } });
        }
        await MauKhuonMat.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } } });
        await MaLamMoi.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } } });
        await XacThucOtp.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } } });
        await VaiTroNguoiDung.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } } });
        await HoSoCanBo.destroy({ where: { nguoi_dung_id: { [Op.in]: deletableUserIds } } });
      }

      if (deletableDeptIds.length > 0 || deletableUserIds.length > 0) {
        const deptClearWhere = [];
        if (deletableDeptIds.length > 0) deptClearWhere.push({ id: { [Op.in]: deletableDeptIds } });
        if (deletableUserIds.length > 0) deptClearWhere.push({ truong_don_vi_id: { [Op.in]: deletableUserIds } });
        await PhongBan.update({ truong_don_vi_id: null }, { where: { [Op.or]: deptClearWhere } });
      }

      if (deletableUserIds.length > 0) {
        await NguoiDung.destroy({ where: { id: { [Op.in]: deletableUserIds } } });
      }
      if (retainedUserIds.length > 0 || retainedDeptIds.length > 0) {
        console.warn(
          `[Audit Teardown Guard] Bảo toàn ${retainedUserIds.length} user và ${retainedDeptIds.length} đơn vị liên quan để giữ toàn vẹn nhật ký kiểm toán & khóa ngoại.`
        );
      }
      for (const uid of userIds) invalidateAuthUserCache(uid);

      for (const deptId of orderedDeletableDeptIds) {
        await PhongBan.destroy({ where: { id: deptId } });
      }

      invalidateFaceCache();
    } finally {
      await closeHttpServer();
      await sequelize.close().catch(() => {});
    }
  };

  return {
    baseUrl,
    server,
    models,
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
