// Hoàn tác nhật ký chấm công và dọn ngoại lệ lịch trình khi hủy đơn nghỉ phép hoặc giải trình.
const { Op } = require('sequelize');
const { LuotQuetChamCong, NgoaiLeLichTrinh, CaLamViec, LichTrinh } = require('../../models');
const {
  calculateCheckOutStatus,
  calculateActualTeachingPeriods,
  getVietnamTime,
  timeStringToMinutes,
} = require('../../utils/thoiGianChamCong.utils');
const { layKhoiTheoLichTrinh } = require('../chamCong/khoiCaDay.service');
const { getVietnamDateKey, assertAttendanceLogUnlocked } = require('./tinhPhepNam.helper');

// Khôi phục lại nhật ký chấm công về trạng thái gốc (hoặc tính lại từ lượt quét thực tế) khi hủy đơn
const restoreAttendanceLogOnCancel = async (log, request, transaction) => {
  assertAttendanceLogUnlocked(log, log.ngay_cong);

  if (request.loai_don === 'giai_trinh_thieu_check_out') {
    log.trang_thai = 'thieu_check_out';
    log.thoi_gian_ra = null;
    log.so_tiet_thuc_day = 0;
    log.thoi_luong_lam_viec_phut = 0;
    log.don_tu_id = null;
    log.ly_do_ghi_de = 'Đơn giải trình thiếu check-out đã bị hủy (Hoàn tác công)';
    await log.save({ transaction });
    return;
  }

  const punches = await LuotQuetChamCong.findAll({
    where: { cham_cong_id: log.id },
    order: [['thoi_gian_quet', 'ASC']],
    transaction,
  });

  if (punches.length === 0) {
    const isCreatedSolelyByApproval =
      (log.ly_do_ghi_de === 'Nghỉ phép có đơn được duyệt (Tạo mới hồi tố)' ||
        (request.loai_don === 'giai_trinh_cong' &&
          String(log.ly_do_ghi_de || '').startsWith(`Duyệt đơn giải trình công #${request.id}`))) &&
      !log.thoi_gian_vao &&
      !log.thoi_gian_ra &&
      (request.loai_don === 'giai_trinh_cong' || !log.nguoi_ghi_de_id);
    if (isCreatedSolelyByApproval) {
      await log.destroy({ transaction });
      return;
    }
    log.trang_thai = 'absent';
    log.don_tu_id = null;
    log.nguoi_ghi_de_id = null;
    log.so_tiet_thuc_day = 0;
    log.thoi_luong_lam_viec_phut = 0;
    log.di_muon_phut = 0;
    log.ve_som_phut = 0;
    log.ly_do_ghi_de =
      request.loai_don === 'giai_trinh_cong'
        ? 'Đơn giải trình công đã bị hủy (Khôi phục trạng thái vắng)'
        : 'Đơn nghỉ phép đã bị hủy (Khôi phục trạng thái vắng)';
    await log.save({ transaction });
    return;
  }

  const firstInPunch = punches.find((p) => p.loai_quet === 'check_in');
  const lastOutPunch = [...punches].reverse().find((p) => p.loai_quet === 'check_out');
  const restoredIn = log.thoi_gian_vao || firstInPunch?.thoi_gian_quet || null;
  const restoredOut = log.thoi_gian_ra || lastOutPunch?.thoi_gian_quet || null;

  log.thoi_gian_vao = restoredIn;
  log.thoi_gian_ra = restoredOut;

  const khoi = log.lich_trinh_id
    ? await layKhoiTheoLichTrinh(log.nguoi_dung_id, log.lich_trinh_id, log.ngay_cong).catch(() => null)
    : null;
  const shift = log.ca_id ? await CaLamViec.findByPk(log.ca_id, { transaction }) : null;
  const timeCfg = khoi
    ? { gio_bat_dau: khoi.gio_bat_dau, gio_ket_thuc: khoi.gio_ket_thuc }
    : shift
      ? { gio_bat_dau: shift.gio_bat_dau, gio_ket_thuc: shift.gio_ket_thuc }
      : null;

  let recalculatedLateMins = Number(log.di_muon_phut || 0);
  if (restoredIn && timeCfg?.gio_bat_dau) {
    const vnIn = getVietnamTime(restoredIn);
    const inMins = vnIn.getHours() * 60 + vnIn.getMinutes();
    recalculatedLateMins = Math.max(0, inMins - timeStringToMinutes(timeCfg.gio_bat_dau));
  }
  log.di_muon_phut = recalculatedLateMins;
  const baseStatus = recalculatedLateMins > 0 ? 'late' : 'on_time';

  if (restoredIn && restoredOut) {
    const workingMins = Math.max(0, Math.round((new Date(restoredOut).getTime() - new Date(restoredIn).getTime()) / 60000));
    log.thoi_luong_lam_viec_phut = workingMins;
    const outStatus = timeCfg
      ? calculateCheckOutStatus(restoredOut, timeCfg, baseStatus)
      : { finalStatus: baseStatus, earlyMinutes: 0 };
    log.trang_thai = outStatus.finalStatus;
    log.ve_som_phut = outStatus.earlyMinutes || 0;
    if (log.lich_trinh_id || (Array.isArray(log.ds_lich_trinh_id) && log.ds_lich_trinh_id.length > 0)) {
      log.so_tiet_thuc_day = await calculateActualTeachingPeriods(
        {
          lich_trinh_id: log.lich_trinh_id,
          ds_lich_trinh_id: log.ds_lich_trinh_id,
          workingMinutes: workingMins,
          earlyMinutes: log.ve_som_phut,
          lateMinutes: recalculatedLateMins,
        },
        LichTrinh
      );
    }
  } else {
    log.trang_thai = restoredIn ? 'thieu_check_out' : baseStatus;
    log.thoi_luong_lam_viec_phut = 0;
    log.so_tiet_thuc_day = 0;
    log.ve_som_phut = 0;
  }

  log.don_tu_id = null;
  log.nguoi_ghi_de_id = null;
  log.ly_do_ghi_de = 'Phục hồi tính công từ lượt quẹt thực tế sau khi hủy đơn';
  await log.save({ transaction });
};

// Xóa ngoại lệ lịch trình gắn với đơn dạy bù / đổi ca khi đơn bị hủy
const cleanupScheduleExceptionsOnCancel = async (request, transaction) => {
  if (!request.lich_trinh_id) return;

  if (request.loai_don === 'day_bu' && request.ngay_day_bu) {
    await NgoaiLeLichTrinh.destroy({
      where: {
        lich_trinh_id: request.lich_trinh_id,
        ngay: request.ngay_day_bu,
        trang_thai: 'day_bu',
        ly_do: { [Op.like]: `%#${request.id}%` },
      },
      transaction,
    });
    return;
  }

  if (request.loai_don === 'doi_ca') {
    const shiftDateKey = getVietnamDateKey(request.ngay_bat_dau);
    await NgoaiLeLichTrinh.destroy({
      where: {
        lich_trinh_id: request.lich_trinh_id,
        ngay: shiftDateKey,
        trang_thai: { [Op.in]: ['nghi', 'doi_ca'] },
        ly_do: { [Op.like]: `%#${request.id}%` },
      },
      transaction,
    });
    if (request.ngay_day_bu) {
      await NgoaiLeLichTrinh.destroy({
        where: {
          lich_trinh_id: request.lich_trinh_id,
          ngay: request.ngay_day_bu,
          trang_thai: 'day_bu',
          ly_do: { [Op.like]: `%#${request.id}%` },
        },
        transaction,
      });
    }
  }
};



module.exports = {
  restoreAttendanceLogOnCancel,
  cleanupScheduleExceptionsOnCancel,
};
