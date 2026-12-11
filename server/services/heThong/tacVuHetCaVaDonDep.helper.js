// Quét đánh vắng ca quá giờ, đánh dấu thiếu check-out và dọn dẹp dữ liệu hết hạn lưu trữ.
const { Op } = require('sequelize');
const {
  NhatKyChamCong,
  LuotQuetChamCong,
  NhatKyKiemToan,
  CaLamViec,
  NgayNghiLe,
} = require('../../models');
const systemConfigService = require('./cauHinhHeThong.service');
const { getVietnamTime, getVietnamDayRange, timeStringToMinutes } = require('../../utils/thoiGianChamCong.utils');
const {
  getTodayActiveSchedules,
  processScheduleAttendanceCheck,
  processAdminStaffDailyAttendance,
} = require('./quetVangDiemDanh.helper');

// Quét định kỳ các ca đã kết thúc hoàn toàn trong ngày (mỗi 5 phút) — không đánh vắng sớm giữa giờ để giữ luồng check-in muộn
const scanAndMarkExpiredShiftsAbsent = async (targetDate = new Date()) => {
  try {
    const vnTime = getVietnamTime(targetDate);
    const dayRange = getVietnamDayRange(targetDate);
    const currentMinutes = vnTime.getHours() * 60 + vnTime.getMinutes();

    const isMaintenance = await systemConfigService.getConfig('SYSTEM_MAINTENANCE_MODE', false);
    if (isMaintenance) return;

    const holiday = await NgayNghiLe.findOne({
      where: {
        ngay_bat_dau: { [Op.lte]: dayRange.dateStr },
        ngay_ket_thuc: { [Op.gte]: dayRange.dateStr },
      },
    });
    if (holiday) return;

    const activeSchedules = await getTodayActiveSchedules(targetDate);
    const createdResults = [];

    for (const schedule of activeSchedules) {
      try {
        const shift = schedule.ca;
        const effectiveStartTime = schedule.gio_bat_dau || shift?.gio_bat_dau;
        const effectiveEndTime = schedule.gio_ket_thuc || shift?.gio_ket_thuc;
        if (!effectiveStartTime || !effectiveEndTime) continue;

        const startMinutes = timeStringToMinutes(effectiveStartTime);
        const endMinutes = timeStringToMinutes(effectiveEndTime);
        const isOvernightShift = endMinutes < startMinutes;

        // Chỉ tự động đánh vắng sau khi ca thường trong ngày đã thực sự kết thúc (bỏ qua ca qua đêm sang ngày hôm sau)
        if (!isOvernightShift && currentMinutes > endMinutes) {
          const itemResult = await processScheduleAttendanceCheck(schedule, dayRange);
          if (itemResult?.action === 'CREATED') {
            createdResults.push(itemResult);
          }
        }
      } catch (itemErr) {
        console.error(`[Cron Service] Lỗi khi xử lý lịch ${schedule.id}:`, itemErr.message);
      }
    }

    // Quét bổ sung khối nhân sự hành chính (T2–T6) nếu Ca Hành chính trong ngày đã kết thúc
    const scheduledUserIds = new Set(activeSchedules.map((s) => String(s.giang_vien?.id || s.nguoi_dung_id)));
    const adminStaffResults = await processAdminStaffDailyAttendance(targetDate, dayRange, scheduledUserIds);
    for (const itemResult of adminStaffResults) {
      if (itemResult?.action === 'CREATED') {
        createdResults.push(itemResult);
      }
    }

    // Chỉ ghi nhật ký kiểm toán khi thực sự phát sinh ít nhất 1 bản ghi vắng mới (tránh spam log mỗi 5 phút)
    if (createdResults.length > 0) {
      try {
        const absentCount = createdResults.filter((r) => r.status === 'absent').length;
        const excusedCount = createdResults.filter((r) => r.status === 'excused_absence').length;
        await NhatKyKiemToan.create({
          nguoi_thuc_hien_id: null,
          loai_chu_the: 'system',
          hanh_dong: 'CRON_AUTO_ABSENT',
          doi_tuong_id: `CRON_SHIFT_${dayRange.dateStr}`,
          loai_doi_tuong: 'nhat_ky_cham_cong',
          dia_chi_ip: '127.0.0.1',
          chi_tiet: {
            source: 'scan_expired_shifts',
            scannedDate: dayRange.dateStr,
            absentCount,
            excusedCount,
            results: createdResults.map((r) => ({
              scheduleId: r.scheduleId,
              userId: r.userId,
              teacherName: r.teacherName,
              shiftName: r.shiftName,
              status: r.status,
              logId: r.logId,
              emailSent: r.emailSent || false,
            })),
          },
        });
      } catch (auditErr) {
        console.error('[Cron Service] Lỗi ghi audit log đánh vắng hết ca:', auditErr.message);
      }
    }
  } catch (error) {
    console.error('[Cron Service] Lỗi trong scanAndMarkExpiredShiftsAbsent:', error.message);
  }
};

// Đánh dấu thiếu check-out cho các lượt vào ca chưa ra ca (không tự gán giờ ra hay cộng số tiết; chờ giải trình và cấp trên duyệt)
const danhDauThieuCheckOut = async (referenceDate = new Date()) => {
  const { dateStr: todayStr } = getVietnamDayRange(referenceDate);
  const openLogs = await NhatKyChamCong.findAll({
    where: {
      ngay_cong: { [Op.lte]: todayStr },
      thoi_gian_vao: { [Op.ne]: null },
      thoi_gian_ra: null,
      da_chot: false,
      trang_thai: { [Op.ne]: 'thieu_check_out' },
    },
    include: [{ model: CaLamViec, as: 'ca' }],
  });

  let flaggedCount = 0;
  const flaggedItems = [];
  for (const log of openLogs) {
    try {
      const dayKey = String(log.ngay_cong).slice(0, 10);
      const startStr = log.ca?.gio_bat_dau ? String(log.ca.gio_bat_dau) : null;
      const endStr = log.ca?.gio_ket_thuc ? String(log.ca.gio_ket_thuc) : null;
      // Ca qua đêm của hôm nay vẫn đang diễn ra sau 23:59 nên chưa đánh dấu
      const isOvernightShift = Boolean(startStr && endStr && endStr < startStr);
      if (dayKey === todayStr && isOvernightShift) continue;

      log.trang_thai = 'thieu_check_out';
      log.thoi_luong_lam_viec_phut = 0;
      log.so_tiet_thuc_day = 0;
      log.ly_do_ghi_de = log.ly_do_ghi_de || 'Hệ thống đánh dấu thiếu Check-out cuối ngày, chờ giải trình và duyệt công';
      await log.save();
      flaggedCount += 1;
      flaggedItems.push({
        logId: log.id,
        userId: log.nguoi_dung_id,
        workDate: dayKey,
      });
    } catch (err) {
      console.error(`[Cron MissingCheckout] Không thể đánh dấu thiếu check-out log ${log.id}:`, err.message);
    }
  }

  if (flaggedCount > 0) {
    try {
      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: null,
        loai_chu_the: 'system',
        hanh_dong: 'CRON_MISSING_CHECKOUT',
        doi_tuong_id: `CRON_CHECKOUT_${todayStr}`,
        loai_doi_tuong: 'nhat_ky_cham_cong',
        dia_chi_ip: '127.0.0.1',
        chi_tiet: {
          scannedDate: todayStr,
          flaggedCount,
          items: flaggedItems,
        },
      });
    } catch (auditErr) {
      console.error('[Cron MissingCheckout] Lỗi ghi audit log thiếu check-out:', auditErr.message);
    }
  }

  return { flaggedCount };
};

// Dọn dẹp ảnh minh chứng và nhật ký chấm công hết hạn lưu trữ
const cleanupExpiredRetentionData = async (referenceDate = new Date()) => {
  const fs = require('fs');
  const path = require('path');
  const { removeAttendanceEvidence } = require('../../utils/anhMinhChungChamCong');

  const photoRetentionYears = Math.max(1, Number(await systemConfigService.getConfig('RETENTION_ANH_NAM', 1)) || 1);
  const metadataRetentionYears = Math.max(
    photoRetentionYears,
    Number(await systemConfigService.getConfig('RETENTION_METADATA_NAM', 5)) || 5
  );

  const photoCutoff = new Date(referenceDate);
  photoCutoff.setFullYear(photoCutoff.getFullYear() - photoRetentionYears);

  const expiredPunches = await LuotQuetChamCong.findAll({
    where: {
      thoi_gian_quet: { [Op.lt]: photoCutoff },
      anh_minh_chung: { [Op.ne]: null },
    },
    attributes: ['id', 'anh_minh_chung'],
    limit: 500,
  });

  const localRoots = [
    path.resolve(process.cwd(), 'uploads'),
    process.env.ATTENDANCE_EVIDENCE_DIR ? path.resolve(process.env.ATTENDANCE_EVIDENCE_DIR) : null,
    process.env.STORAGE_LOCAL_DIR ? path.resolve(process.env.STORAGE_LOCAL_DIR) : null,
  ].filter(Boolean);

  const clearedIds = [];

  for (const punch of expiredPunches) {
    const rawPath = String(punch.anh_minh_chung || '');
    const fileName = path.basename(rawPath.split('?')[0]);
    if (fileName && !rawPath.includes('..')) {
      await removeAttendanceEvidence(fileName).catch(() => {});
      for (const rootDir of localRoots) {
        for (const candidate of [
          path.join(rootDir, fileName),
          path.join(rootDir, 'evidence', fileName),
          path.join(rootDir, 'faces', fileName),
        ]) {
          if (candidate === rootDir || candidate.startsWith(rootDir + path.sep)) {
            await fs.promises.unlink(candidate).catch(() => {});
          }
        }
      }
    }
    clearedIds.push(punch.id);
  }

  let clearedPhotosCount = 0;
  if (clearedIds.length > 0) {
    await LuotQuetChamCong.update(
      { anh_minh_chung: null },
      { where: { id: { [Op.in]: clearedIds } } }
    );
    clearedPhotosCount = clearedIds.length;
  }

  if (clearedPhotosCount > 0) {
    try {
      const { dateStr } = getVietnamDayRange(referenceDate);
      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: null,
        loai_chu_the: 'system',
        hanh_dong: 'CRON_RETENTION_CLEANUP',
        doi_tuong_id: `CRON_RETENTION_${dateStr}`,
        loai_doi_tuong: 'nhat_ky_cham_cong',
        dia_chi_ip: '127.0.0.1',
        chi_tiet: {
          scannedDate: dateStr,
          clearedPhotosCount,
          photoRetentionYears,
          metadataRetentionYears,
        },
      });
    } catch (auditErr) {
      console.error('[Cron Retention] Lỗi ghi audit log dọn dữ liệu hết hạn:', auditErr.message);
    }
  }

  // Sổ cái kiểm toán NhatKyKiemToan được bảo toàn bất biến (chuỗi băm SHA-256), không xóa tự động.
  return {
    clearedPhotosCount,
    purgedAuditCount: 0,
    auditLedgerPreserved: true,
    photoRetentionYears,
    metadataRetentionYears,
  };
};


module.exports = {
  scanAndMarkExpiredShiftsAbsent,
  danhDauThieuCheckOut,
  cleanupExpiredRetentionData,
};
