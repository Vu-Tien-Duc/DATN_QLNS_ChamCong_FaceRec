// Tiện ích dùng chung cho bộ kiểm thử tích hợp HTTP thật trên Express app và CSDL SQL Server thật.
process.env.NODE_ENV = 'test';
require('dotenv').config({ quiet: true });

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

  const teardown = async () => {
    try {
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

      if (userIds.length > 0 || allTargetIds.length > 0) {
        const auditConditions = [];
        if (userIds.length > 0) auditConditions.push({ nguoi_thuc_hien_id: { [Op.in]: userIds } });
        if (allTargetIds.length > 0) auditConditions.push({ doi_tuong_id: { [Op.in]: allTargetIds } });
        if (auditConditions.length > 0) {
          await NhatKyKiemToan.destroy({ where: { [Op.or]: auditConditions }, hooks: false });
        }
      }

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
      if (subjectIds.length > 0 || deptIds.length > 0) {
        const subjWhere = [];
        if (subjectIds.length > 0) subjWhere.push({ id: { [Op.in]: subjectIds } });
        if (deptIds.length > 0) subjWhere.push({ phong_ban_id: { [Op.in]: deptIds } });
        await MonHoc.destroy({ where: { [Op.or]: subjWhere } });
      }
      if (shiftIds.length > 0) {
        await CaLamViec.destroy({ where: { id: { [Op.in]: shiftIds } } });
      }

      if (userIds.length > 0) {
        const userDocs = await TaiLieuRag.findAll({ where: { nguoi_tai_id: { [Op.in]: userIds } }, attributes: ['id'] });
        const docIds = userDocs.map((d) => d.id);
        if (docIds.length > 0) {
          await PhanDoanTaiLieu.destroy({ where: { tai_lieu_id: { [Op.in]: docIds } } });
          await TaiLieuRag.destroy({ where: { id: { [Op.in]: docIds } } });
        }
        await MauKhuonMat.destroy({ where: { nguoi_dung_id: { [Op.in]: userIds } } });
        await MaLamMoi.destroy({ where: { nguoi_dung_id: { [Op.in]: userIds } } });
        await XacThucOtp.destroy({ where: { nguoi_dung_id: { [Op.in]: userIds } } });
        await VaiTroNguoiDung.destroy({ where: { nguoi_dung_id: { [Op.in]: userIds } } });
        await HoSoCanBo.destroy({ where: { nguoi_dung_id: { [Op.in]: userIds } } });
      }

      if (deptIds.length > 0 || userIds.length > 0) {
        const deptClearWhere = [];
        if (deptIds.length > 0) deptClearWhere.push({ id: { [Op.in]: deptIds } });
        if (userIds.length > 0) deptClearWhere.push({ truong_don_vi_id: { [Op.in]: userIds } });
        await PhongBan.update({ truong_don_vi_id: null }, { where: { [Op.or]: deptClearWhere } });
      }

      if (userIds.length > 0) {
        await NguoiDung.destroy({ where: { id: { [Op.in]: userIds } } });
        for (const uid of userIds) invalidateAuthUserCache(uid);
      }

      if (deptIds.length > 0) {
        await PhongBan.destroy({
          where: { id: { [Op.in]: deptIds }, don_vi_cha_id: { [Op.ne]: null } },
        });
        await PhongBan.destroy({ where: { id: { [Op.in]: deptIds } } });
      }

      invalidateFaceCache();
    } finally {
      await new Promise((resolve) => server.close(resolve));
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
