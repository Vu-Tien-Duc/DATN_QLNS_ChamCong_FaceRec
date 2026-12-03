// Chạy các tác vụ định kỳ xử lý lịch dạy, đánh vắng tự động và gửi báo cáo chấm công.
const { Op } = require('sequelize');

let cron;
try {
  cron = require('node-cron');
} catch (err) {
  console.warn('[Cron Service] Thư viện node-cron chưa được tải:', err.message);
}

const {
  LichTrinh,
  NhatKyChamCong,
  LuotQuetChamCong,
  NhatKyKiemToan,
  NguoiDung,
  VaiTroNguoiDung,
  PhongBan,
  CaLamViec,
  MonHoc,
  NgayNghiLe,
} = require('../../models');
const systemConfigService = require('./cauHinhHeThong.service');
const { sendDailyAttendanceSummaryEmail } = require('./guiEmail.service');
const { getVietnamTime, getVietnamDayRange, timeStringToMinutes } = require('../../utils/thoiGianChamCong.utils');
const { withDistributedLock } = require('../../utils/khoaPhanTan');
const { hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const {
  isDeliverableEmail,
  isShiftEndedForTargetDate,
  getTodayActiveSchedules,
  processScheduleAttendanceCheck,
  processAdminStaffDailyAttendance,
} = require('./quetVangDiemDanh.helper');
const {
  scanAndMarkExpiredShiftsAbsent,
  danhDauThieuCheckOut,
  cleanupExpiredRetentionData,
} = require('./tacVuHetCaVaDonDep.helper');

const scheduledCronTasks = [];

// Quét và ghi nhận vắng mặt toàn trường vào cuối ngày (23:59)
const runDailyAbsentCheck = async (targetDate = new Date()) => {
  console.log('------------------------------------------------------------');
  console.log('[Cron Service] Bắt đầu tiến trình tự động quét điểm danh cuối ngày...');
  try {
    const dayRange = getVietnamDayRange(targetDate);
    const todayDateStr = getVietnamDayRange(new Date()).dateStr;
    if (dayRange.dateStr > todayDateStr) {
      return {
        checkedDate: dayRange.dateStr,
        totalSchedules: 0,
        adminStaffScanned: 0,
        absentCreatedCount: 0,
        excusedCreatedCount: 0,
        skippedCount: 0,
        details: [],
        message: `Ngày ${dayRange.dateStr} là ngày trong tương lai, không thực hiện quét vắng.`,
      };
    }

    // Bỏ qua nếu hệ thống đang bảo trì
    const isMaintenance = await systemConfigService.getConfig('SYSTEM_MAINTENANCE_MODE', false);
    if (isMaintenance) {
      console.log('[Cron Service] Hệ thống đang ở chế độ bảo trì (SYSTEM_MAINTENANCE_MODE). Bỏ qua tiến trình quét vắng mặt.');
      return {
        checkedDate: dayRange.dateStr,
        isMaintenance: true,
        action: 'MAINTENANCE_SKIPPED',
        message: 'Hệ thống đang ở chế độ bảo trì. Đã tạm dừng quét vắng mặt.',
      };
    }

    // Bỏ qua nếu là ngày nghỉ lễ
    const holiday = await NgayNghiLe.findOne({
      where: {
        ngay_bat_dau: { [Op.lte]: dayRange.dateStr },
        ngay_ket_thuc: { [Op.gte]: dayRange.dateStr },
      },
    });
    if (holiday) {
      console.log(`[Cron Service] Ngày ${dayRange.dateStr} là ngày nghỉ lễ: "${holiday.ten_ngay_le}". Tự động bỏ qua quét vắng mặt.`);
      try {
        const adminUser = await NguoiDung.findOne({ where: { vai_tro_chinh: 'admin' } });
        await NhatKyKiemToan.create({
          nguoi_thuc_hien_id: adminUser ? adminUser.id : null,
          loai_chu_the: 'system',
          hanh_dong: 'CRON_HOLIDAY_SKIPPED',
          doi_tuong_id: `HOLIDAY_${dayRange.dateStr}`,
          loai_doi_tuong: 'ngay_nghi_le',
          dia_chi_ip: '127.0.0.1',
          chi_tiet: {
            scannedDate: dayRange.dateStr,
            holidayName: holiday.ten_ngay_le,
            startDate: holiday.ngay_bat_dau,
            endDate: holiday.ngay_ket_thuc,
            reason: 'Ngày nghỉ lễ theo quy định - bỏ qua toàn bộ đánh vắng tự động',
          },
        });
      } catch (auditErr) {
        console.error('[Cron Service] Lỗi ghi audit log bỏ qua ngày lễ:', auditErr.message);
      }
      return {
        checkedDate: dayRange.dateStr,
        isHoliday: true,
        holidayName: holiday.ten_ngay_le,
        action: 'HOLIDAY_SKIPPED',
        message: `Ngày ${dayRange.dateStr} là ngày nghỉ lễ (${holiday.ten_ngay_le}). Đã tự động bỏ qua đánh vắng.`,
      };
    }

    const activeSchedules = await getTodayActiveSchedules(targetDate);
    console.log(`[Cron Service] Tổng số lịch cần rà soát điểm danh: ${activeSchedules.length}`);

    const results = [];
    let skippedCount = 0;
    let absentCreatedCount = 0;
    let excusedCreatedCount = 0;

    for (const schedule of activeSchedules) {
      try {
        const shiftCfg = {
          gio_bat_dau: schedule.gio_bat_dau || schedule.ca?.gio_bat_dau,
          gio_ket_thuc: schedule.gio_ket_thuc || schedule.ca?.gio_ket_thuc,
        };
        if (!isShiftEndedForTargetDate(shiftCfg, dayRange.dateStr)) {
          continue;
        }
        const itemResult = await processScheduleAttendanceCheck(schedule, dayRange);
        results.push(itemResult);
        if (itemResult.action === 'SKIPPED') {
          skippedCount++;
        } else if (itemResult.action === 'CREATED') {
          if (itemResult.status === 'absent') absentCreatedCount++;
          else if (itemResult.status === 'excused_absence') excusedCreatedCount++;
        }
      } catch (err) {
        console.error(`[Cron Service] Lỗi xử lý lịch ${schedule.id}:`, err);
        results.push({
          scheduleId: schedule.id,
          action: 'ERROR',
          error: err.message,
        });
      }
    }

    const scheduledUserIds = new Set(activeSchedules.map((s) => String(s.giang_vien?.id || s.nguoi_dung_id)));
    const adminStaffResults = await processAdminStaffDailyAttendance(targetDate, dayRange, scheduledUserIds);
    for (const itemResult of adminStaffResults) {
      results.push(itemResult);
      if (itemResult.action === 'SKIPPED') skippedCount++;
      else if (itemResult.action === 'CREATED') {
        if (itemResult.status === 'absent') absentCreatedCount++;
        else if (itemResult.status === 'excused_absence') excusedCreatedCount++;
      }
    }

    const summary = {
      checkedDate: dayRange.dateStr,
      totalSchedules: activeSchedules.length,
      adminStaffScanned: adminStaffResults.length,
      absentCreatedCount,
      excusedCreatedCount,
      skippedCount,
      message:
        results.length === 0
          ? `Không có ca làm việc hoặc lịch dạy nào đã kết thúc để quét vắng trong ngày ${dayRange.dateStr}.`
          : `Đã quét vắng ngày ${dayRange.dateStr}: ${absentCreatedCount} vắng không phép, ${excusedCreatedCount} nghỉ có phép, ${skippedCount} đã có công.`,
      details: results,
    };

    // Ghi nhật ký kiểm toán tự động
    try {
      const adminUser = await NguoiDung.findOne({ where: { vai_tro_chinh: 'admin' } });
      const actorId = adminUser ? adminUser.id : null;

      await NhatKyKiemToan.create({
        nguoi_thuc_hien_id: actorId,
        loai_chu_the: 'system',
        hanh_dong: 'CRON_AUTO_ABSENT',
        doi_tuong_id: `CRON_${dayRange.dateStr}`,
        loai_doi_tuong: 'nhat_ky_cham_cong',
        dia_chi_ip: '127.0.0.1',
        chi_tiet: {
          scannedDate: dayRange.dateStr,
          totalSchedules: activeSchedules.length,
          presentCount: skippedCount,
          excusedCount: excusedCreatedCount,
          absentCount: absentCreatedCount,
          results: results.map((r) => ({
            scheduleId: r.scheduleId,
            userId: r.userId,
            teacherName: r.teacherName,
            action: r.action,
            status: r.status,
            emailSent: r.emailSent || false,
          })),
        },
      });
      console.log('[Cron Service] [AUDIT LOG] Đã ghi nhận vết thao tác tự động CRON_AUTO_ABSENT vào CSDL.');
    } catch (auditErr) {
      console.error('[Cron Service] [LỖI AUDIT LOG] Không thể ghi audit log:', auditErr.message);
    }

    // Tổng hợp số liệu và gửi email báo cáo cuối ngày cho ban giám hiệu và quản trị viên
    try {
      const todayLogs = await NhatKyChamCong.findAll({
        where: {
          [Op.or]: [
            { ngay_cong: dayRange.dateStr },
            { thoi_gian_vao: { [Op.between]: [dayRange.startOfDay, dayRange.endOfDay] } },
            { tao_luc: { [Op.between]: [dayRange.startOfDay, dayRange.endOfDay] } },
          ],
        },
        include: [
          {
            model: NguoiDung,
            as: 'nguoi_dung',
            attributes: ['id', 'ho_ten', 'email', 'don_vi_chinh_id', 'vai_tro_chinh'],
            include: [{ model: PhongBan, as: 'don_vi_chinh', attributes: ['id', 'ten_phong_ban'] }],
          },
          { model: CaLamViec, as: 'ca', attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc', 'nguong_di_muon_phut'] },
          {
            model: LichTrinh,
            as: 'lich_trinh',
            attributes: ['id', 'phong_hoc', 'thu_trong_tuan', 'mon_hoc_id'],
            include: [{ model: MonHoc, as: 'mon_hoc', attributes: ['id', 'ten_mon', 'ma_mon'] }],
          },
          { model: LuotQuetChamCong, as: 'luot_quet', attributes: ['phuong_thuc'], limit: 1, separate: true },
        ],
      });

      const onTimeList = [];
      const lateList = [];
      const earlyList = [];
      const absentList = [];
      const excusedList = [];

      for (const log of todayLogs) {
        const u = log.nguoi_dung || {};
        const shift = log.ca || {};
        const sched = log.lich_trinh || {};
        const methodCode = log.luot_quet?.[0]?.phuong_thuc || 'thu_cong_admin';

        const checkInTimeStr = log.thoi_gian_vao
          ? new Date(log.thoi_gian_vao).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })
          : '--:--';
        const checkOutTimeStr = log.thoi_gian_ra
          ? new Date(log.thoi_gian_ra).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })
          : 'Chưa về';

        const item = {
          fullName: u.ho_ten || 'Nhân sự',
          departmentName: u.don_vi_chinh?.ten_phong_ban || '',
          shiftName: shift.ten_ca || 'Ca làm việc',
          roomId: sched.phong_hoc || '',
          checkInTimeStr,
          checkOutTimeStr,
          method: methodCode === 'face_ai' ? 'Face ID' : methodCode === 'qr_code' ? 'QR Code' : 'Thủ công',
          emailSent: true,
        };

        if (log.trang_thai === 'on_time') {
          onTimeList.push(item);
        } else if (log.trang_thai === 'late') {
          let lateMins = 0;
          if (log.thoi_gian_vao && shift.gio_bat_dau) {
            const vnDate = getVietnamTime(log.thoi_gian_vao);
            const currentMins = vnDate.getHours() * 60 + vnDate.getMinutes();
            const startMins = timeStringToMinutes(shift.gio_bat_dau);
            lateMins = Math.max(0, currentMins - startMins);
          }
          const lateHours = Math.floor(lateMins / 60);
          const remMins = lateMins % 60;
          item.lateMinutes = lateMins;
          item.lateTimeFormatted = lateHours > 0 ? `${lateHours}h ${remMins}p` : `${lateMins} phút`;
          lateList.push(item);
        } else if (log.trang_thai === 'early_leave') {
          let earlyMins = 0;
          if (log.thoi_gian_ra && shift.gio_ket_thuc) {
            const vnDate = getVietnamTime(log.thoi_gian_ra);
            const checkOutMins = vnDate.getHours() * 60 + vnDate.getMinutes();
            const endMins = timeStringToMinutes(shift.gio_ket_thuc);
            earlyMins = Math.max(0, endMins - checkOutMins);
          }
          const earlyHours = Math.floor(earlyMins / 60);
          const remMins = earlyMins % 60;
          item.earlyMinutes = earlyMins;
          item.earlyTimeFormatted = earlyHours > 0 ? `${earlyHours}h ${remMins}p` : `${earlyMins} phút`;
          earlyList.push(item);
        } else if (log.trang_thai === 'thieu_check_out') {
          item.lateMinutes = 0;
          item.lateTimeFormatted = 'Thiếu Check-out';
          lateList.push(item);
        } else if (log.trang_thai === 'absent') {
          absentList.push(item);
        } else if (log.trang_thai === 'excused_absence') {
          excusedList.push(item);
        }
      }

      const activeUsersForReport = await NguoiDung.findAll({
        where: { kich_hoat: true },
        attributes: ['id', 'email', 'vai_tro_chinh'],
        include: [
          {
            model: VaiTroNguoiDung,
            as: 'danh_sach_vai_tro',
            attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'],
          },
        ],
      });
      const recipientEmails = new Set();
      activeUsersForReport.forEach((u) => {
        if (hasAnyActiveRole(u, ['admin', 'bgh']) && isDeliverableEmail(u.email)) {
          recipientEmails.add(u.email.trim());
        }
      });
      if (isDeliverableEmail(process.env.EMAIL_USER)) recipientEmails.add(process.env.EMAIL_USER.trim());

      for (const email of recipientEmails) {
        await sendDailyAttendanceSummaryEmail({
          to: email,
          dateStr: dayRange.dateStr,
          totalSchedules: activeSchedules.length + adminStaffResults.length,
          stats: {
            onTimeCount: onTimeList.length,
            lateCount: lateList.length,
            earlyCount: earlyList.length,
            excusedCount: excusedList.length,
            absentCount: absentList.length,
          },
          absentList,
          lateList,
          earlyList,
          excusedList,
          presentList: onTimeList,
        }).catch((err) => console.error(`[Cron Service] Lỗi gửi báo cáo ngày tới ${email}:`, err.message));
      }
      console.log(`[Cron Service] [BÁO CÁO CUỐI NGÀY] Đã gửi email tổng kết chấm công tới ${recipientEmails.size} quản trị viên.`);
    } catch (reportErr) {
      console.error('[Cron Service] Lỗi khi tạo báo cáo email cuối ngày:', reportErr.message);
    }

    console.log(
      `[Cron Service] Kết thúc quét điểm danh: Tổng ${activeSchedules.length} lịch | Đánh vắng ABSENT: ${absentCreatedCount} | Nghỉ phép EXCUSED: ${excusedCreatedCount} | Bỏ qua (Đã có log): ${skippedCount}`
    );
    console.log('------------------------------------------------------------');
    return summary;
  } catch (error) {
    console.error('[Cron Service] Lỗi trong tiến trình quét điểm danh:', error);
    console.log('------------------------------------------------------------');
    throw error;
  }
};


// Khởi tạo toàn bộ tác vụ chạy định kỳ của hệ thống
const initCronJobs = () => {
  if (!cron) {
    console.warn('[Cron Service] Bỏ qua initCronJobs vì node-cron không khả dụng.');
    return;
  }

  setTimeout(async () => {
    try {
      await withDistributedLock(
        'cron_startup_scan',
        60,
        async () => {
          const todayStr = getVietnamDayRange().dateStr;
          const deletedCount = await NhatKyChamCong.destroy({
            where: {
              trang_thai: { [Op.in]: ['absent', 'excused_absence'] },
              thoi_gian_vao: null,
              don_tu_id: null,
              ngay_cong: { [Op.gt]: todayStr },
            },
          });
          if (deletedCount > 0) {
            console.log(
              `[Cron Service] Đã tự động dọn dẹp ${deletedCount} bản ghi vắng mặt tương lai bị tạo nhầm do lỗi lệch múi giờ.`
            );
          }

          console.log('[Cron Service] Tự động kích hoạt lượt quét kiểm tra ca quá hạn ngay sau khi khởi động máy chủ...');
          await scanAndMarkExpiredShiftsAbsent();

          const { retryPendingRagDeletions } = require('../ai/khoTriThucRag.service');
          await retryPendingRagDeletions().catch((ragErr) =>
            console.warn('[Cron Service] Lỗi dọn tài liệu RAG pending_delete lúc khởi động:', ragErr.message)
          );
        },
        { logPrefix: '[Cron Startup Lock]' }
      );
    } catch (e) {
      console.error('[Cron Service] Lỗi quét khởi động máy chủ:', e.message);
    }
  }, 25000);

  scheduledCronTasks.push(
    cron.schedule(
      '*/5 * * * *',
      async () => {
        await withDistributedLock(
          'cron_periodic_scan',
          240,
          async () => {
            await scanAndMarkExpiredShiftsAbsent();
            const { retryPendingRagDeletions } = require('../ai/khoTriThucRag.service');
            await retryPendingRagDeletions().catch((ragErr) =>
              console.warn('[Cron Job 5m] Lỗi dọn tài liệu RAG pending_delete/delete_failed:', ragErr.message)
            );
          },
          { logPrefix: '[Cron Job 5m Lock]' }
        );
      },
      { scheduled: true, timezone: 'Asia/Ho_Chi_Minh' }
    )
  );

  scheduledCronTasks.push(
    cron.schedule(
      '59 23 * * *',
      async () => {
        await withDistributedLock(
          'cron_daily_absent_check',
          600,
          async () => {
            console.log(`[Cron Job] Kích hoạt tác vụ quét vắng mặt tự động lúc 23:59 (${new Date().toISOString()})`);
            await danhDauThieuCheckOut();
            await runDailyAbsentCheck();
            await cleanupExpiredRetentionData();
            await systemConfigService
              .updateConfig('CRON_LAST_RUN', {
                thoi_gian_chay: new Date().toISOString(),
                trang_thai: 'thanh_cong',
              })
              .catch((err) => console.warn('[Cron Service] Không thể cập nhật CRON_LAST_RUN:', err.message));
          },
          { logPrefix: '[Cron Job 23:59 Lock]' }
        );
      },
      { scheduled: true, timezone: 'Asia/Ho_Chi_Minh' }
    )
  );

  console.log(
    '[Cron Service] Đã kích hoạt tiến trình nền kiểm tra vắng mặt tự động kèm Khóa Phân Tán (quét mỗi 5 phút & chốt 23:59 hàng ngày, Asia/Ho_Chi_Minh).'
  );
};

// Dừng toàn bộ tiến trình node-cron khi tắt máy chủ
const stopCronJobs = () => {
  for (const task of scheduledCronTasks) {
    try {
      task?.stop?.();
    } catch {}
  }
  scheduledCronTasks.length = 0;
};

module.exports = {
  getTodayActiveSchedules,
  processAdminStaffDailyAttendance,
  runDailyAbsentCheck,
  processScheduleAttendanceCheck,
  scanAndMarkExpiredShiftsAbsent,
  danhDauThieuCheckOut,
  cleanupExpiredRetentionData,
  initCronJobs,
  stopCronJobs,
};
