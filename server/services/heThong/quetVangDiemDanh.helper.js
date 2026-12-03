// Kiểm tra lịch dạy, khối hành chính và đánh vắng tự động theo ca/lịch trong ngày.
const { Op } = require('sequelize');
const {
  LichTrinh,
  NgoaiLeLichTrinh,
  NhatKyChamCong,
  DonNghiPhep,
  NguoiDung,
  VaiTroNguoiDung,
  CaLamViec,
  MonHoc,
  HoSoCanBo,
  NgayNghiLe,
} = require('../../models');
const { sendAbsentWarningEmail } = require('./guiEmail.service');
const { getVietnamTime, getVietnamDayRange, timeStringToMinutes } = require('../../utils/thoiGianChamCong.utils');
const { isScheduleActiveOnDate } = require('../../utils/ngayLichTrinh.utils');
const { hasAnyActiveRole } = require('../../utils/vaiTro.utils');

// Chỉ cho phép đánh vắng khi ngày quét là quá khứ, hoặc là hôm nay nhưng ca đã kết thúc giờ
const isShiftEndedForTargetDate = (shiftOrTimes, targetDateStr, now = new Date()) => {
  const todayStr = getVietnamDayRange(now).dateStr;
  if (targetDateStr > todayStr) return false;
  if (targetDateStr < todayStr) return true;

  const endStr = shiftOrTimes?.gio_ket_thuc;
  if (!endStr) return false;
  const endMinutes = timeStringToMinutes(endStr);
  const startMinutes = shiftOrTimes?.gio_bat_dau ? timeStringToMinutes(shiftOrTimes.gio_bat_dau) : null;
  if (!Number.isFinite(endMinutes)) return false;

  const isOvernightShift = Number.isFinite(startMinutes) && endMinutes < startMinutes;
  const vnNow = getVietnamTime(now);
  const currentMinutes = vnNow.getHours() * 60 + vnNow.getMinutes();
  return !isOvernightShift && currentMinutes > endMinutes;
};

const isDeliverableEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const lower = email.toLowerCase().trim();
  if (lower.endsWith('@university.edu.vn') || lower.endsWith('@example.com')) return false;
  return lower.includes('@') && lower.includes('.');
};

// Lấy toàn bộ lịch giảng dạy có hiệu lực trong ngày
const getTodayActiveSchedules = async (targetDate = new Date()) => {
  try {
    const vnTime = getVietnamTime(targetDate);
    const currentWeekday = vnTime.getDay();
    const { dateStr } = getVietnamDayRange(targetDate);

    const scheduleIncludes = [
      { model: NguoiDung, as: 'giang_vien', attributes: ['id', 'ho_ten', 'email', 'vai_tro_chinh', 'don_vi_chinh_id'] },
      { model: CaLamViec, as: 'ca', attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc', 'nguong_di_muon_phut'] },
      { model: MonHoc, as: 'mon_hoc', attributes: ['id', 'ten_mon', 'ma_mon', 'so_tin_chi', 'phong_ban_id'] },
      { model: NgoaiLeLichTrinh, as: 'ngoai_le' },
    ];

    const [schedules, makeupAndSwapExceptions] = await Promise.all([
      LichTrinh.findAll({
        where: {
          thu_trong_tuan: currentWeekday,
          ngay_bat_dau: { [Op.lte]: dateStr },
          ngay_ket_thuc: { [Op.gte]: dateStr },
        },
        include: scheduleIncludes,
        order: [[{ model: CaLamViec, as: 'ca' }, 'gio_bat_dau', 'ASC']],
      }),
      NgoaiLeLichTrinh.findAll({
        where: {
          trang_thai: { [Op.in]: ['day_bu', 'doi_ca'] },
          [Op.or]: [{ ngay_day_bu: dateStr }, { ngay: dateStr }],
        },
        include: [
          {
            model: LichTrinh,
            as: 'lich_trinh',
            required: true,
            include: scheduleIncludes,
          },
          {
            model: NguoiDung,
            as: 'giang_vien_day_thay',
            attributes: ['id', 'ho_ten', 'email', 'vai_tro_chinh', 'don_vi_chinh_id'],
          },
          {
            model: CaLamViec,
            as: 'ca_thay_the',
            attributes: ['id', 'ten_ca', 'gio_bat_dau', 'gio_ket_thuc', 'nguong_di_muon_phut'],
          },
        ],
      }),
    ]);

    const applyExceptionOverride = (ex) => {
      const overridePlain = typeof ex.lich_trinh.toJSON === 'function' ? ex.lich_trinh.toJSON() : { ...ex.lich_trinh };
      overridePlain._isSubstituteOverride = true;
      if (ex.giang_vien_day_thay) {
        overridePlain.nguoi_dung_id = ex.giang_vien_day_thay.id;
        overridePlain.giang_vien =
          typeof ex.giang_vien_day_thay.toJSON === 'function' ? ex.giang_vien_day_thay.toJSON() : ex.giang_vien_day_thay;
      }
      if (ex.ca_thay_the) {
        overridePlain.ca_id = ex.ca_thay_the.id;
        overridePlain.ca = typeof ex.ca_thay_the.toJSON === 'function' ? ex.ca_thay_the.toJSON() : ex.ca_thay_the;
        overridePlain.gio_bat_dau = overridePlain.ca.gio_bat_dau;
        overridePlain.gio_ket_thuc = overridePlain.ca.gio_ket_thuc;
      }
      return overridePlain;
    };

    const seenIds = new Set(schedules.map((s) => String(s.id)));
    const combined = [...schedules];
    for (const ex of makeupAndSwapExceptions) {
      if (!ex.lich_trinh) continue;
      if (ex.trang_thai === 'doi_ca') {
        const isSwapTargetDate = String(ex.ngay_day_bu || ex.ngay).slice(0, 10) === dateStr;
        if (isSwapTargetDate && (ex.giang_vien_day_thay || ex.ca_thay_the)) {
          const overridePlain = applyExceptionOverride(ex);
          const existingIndex = combined.findIndex((s) => String(s.id) === String(ex.lich_trinh.id));
          if (existingIndex >= 0) {
            combined[existingIndex] = overridePlain;
          } else {
            seenIds.add(String(ex.lich_trinh.id));
            combined.push(overridePlain);
          }
        }
      } else if (!seenIds.has(String(ex.lich_trinh.id))) {
        seenIds.add(String(ex.lich_trinh.id));
        combined.push(ex.giang_vien_day_thay || ex.ca_thay_the ? applyExceptionOverride(ex) : ex.lich_trinh);
      }
    }

    return combined.filter((sch) => isScheduleActiveOnDate(sch, targetDate));
  } catch (error) {
    console.error('[Cron Service] Lỗi khi truy vấn getTodayActiveSchedules:', error);
    throw error;
  }
};

// Đối chiếu điểm danh và ghi nhận vắng mặt nếu chưa chấm công
const processScheduleAttendanceCheck = async (schedule, dayRange) => {
  const { startOfDay, endOfDay, dateStr } = dayRange;
  const userId = schedule.giang_vien?.id || schedule.nguoi_dung_id;
  const shiftId = schedule.ca?.id || schedule.ca_id;
  const teacherName = schedule.giang_vien?.ho_ten || userId;
  const shiftName = schedule.ca?.ten_ca || shiftId;

  const holiday = await NgayNghiLe.findOne({
    where: {
      ngay_bat_dau: { [Op.lte]: dateStr },
      ngay_ket_thuc: { [Op.gte]: dateStr },
    },
    attributes: ['id', 'ten_ngay_le'],
  });
  if (holiday) {
    return {
      scheduleId: schedule.id,
      userId,
      teacherName,
      shiftName,
      action: 'SKIPPED_HOLIDAY',
      status: 'holiday',
      reason: `Ngày nghỉ lễ: ${holiday.ten_ngay_le}`,
    };
  }

  // Kiểm tra xem giảng viên đã có bản ghi chấm công cho lịch/khối ca này chưa (kể cả đã gộp trong ds_lich_trinh_id)
  const dayLogs = await NhatKyChamCong.findAll({
    where: {
      nguoi_dung_id: userId,
      [Op.or]: [
        { ngay_cong: dateStr },
        { thoi_gian_vao: { [Op.between]: [startOfDay, endOfDay] } },
        { tao_luc: { [Op.between]: [startOfDay, endOfDay] } },
      ],
    },
  });

  const scheduleIdStr = String(schedule.id);
  const existingLog = dayLogs.find((log) => {
    if (log.lich_trinh_id && String(log.lich_trinh_id) === scheduleIdStr) return true;
    if (Array.isArray(log.ds_lich_trinh_id) && log.ds_lich_trinh_id.map(String).includes(scheduleIdStr)) return true;
    if (!log.lich_trinh_id && shiftId && String(log.ca_id) === String(shiftId)) return true;
    return false;
  }) || null;

  if (existingLog) {
    console.log(
      `[Cron Service] [BỎ QUA] Giảng viên ${teacherName} (${shiftName}): Đã có bản ghi chấm công với trạng thái '${existingLog.trang_thai}' (Log ID: ${existingLog.id}).`
    );
    return {
      scheduleId: schedule.id,
      userId,
      teacherName,
      shiftName,
      action: 'SKIPPED',
      status: existingLog.trang_thai,
      logId: existingLog.id,
      reason: `Đã có bản ghi chấm công với trạng thái ${existingLog.trang_thai}`,
    };
  }

  // Kiểm tra đơn xin nghỉ phép đã được duyệt trong ngày
  const approvedLeave = await DonNghiPhep.findOne({
    where: {
      nguoi_dung_id: userId,
      trang_thai: 'approved',
      ngay_bat_dau: { [Op.lte]: dateStr },
      ngay_ket_thuc: { [Op.gte]: dateStr },
    },
  });

  const finalStatus = approvedLeave ? 'excused_absence' : 'absent';
  const leaveRequestId = approvedLeave ? approvedLeave.id : null;

  // Tạo bản ghi chấm công (bỏ qua nếu đã tồn tại do trùng khóa)
  let newLog;
  try {
    newLog = await NhatKyChamCong.create({
      nguoi_dung_id: userId,
      ca_id: shiftId,
      lich_trinh_id: schedule.id,
      trang_thai: finalStatus,
      thoi_gian_vao: null,
      thoi_gian_ra: null,
      ngay_cong: dateStr,
      don_tu_id: leaveRequestId,
    });
  } catch (err) {
    if (
      err.name === 'SequelizeUniqueConstraintError' ||
      err?.parent?.number === 2627 ||
      err?.parent?.number === 2601
    ) {
      console.log(
        `[Cron Service] [BỎ QUA] Giảng viên ${teacherName} (${shiftName}): Đã tồn tại bản ghi trong CSDL (duplicate key).`
      );
      return {
        scheduleId: schedule.id,
        userId,
        teacherName,
        shiftName,
        action: 'SKIPPED',
        status: finalStatus,
        reason: 'Đã có bản ghi chấm công (duplicate key)',
      };
    }
    throw err;
  }

  console.log(
    `[Cron Service] [ĐÁNH VẮNG] Tự động ghi nhận '${finalStatus}' cho Giảng viên ${teacherName} (${shiftName}) - Log ID: ${newLog.id}`
  );

  // Gửi email cảnh báo vắng mặt không phép
  let emailSent = false;
  if (finalStatus === 'absent' && schedule.giang_vien?.email) {
    if (isDeliverableEmail(schedule.giang_vien.email)) {
      try {
        await sendAbsentWarningEmail({
          to: schedule.giang_vien.email,
          fullName: teacherName,
          shiftName,
          date: dateStr,
        });
        emailSent = true;
        console.log(
          `[Cron Service] [GỬI MAIL] Đã gửi email cảnh báo vắng mặt thành công tới: ${schedule.giang_vien.email}`
        );
      } catch (emailErr) {
        console.error(
          `[Cron Service] [LỖI GỬI MAIL] Không thể gửi mail cảnh báo tới ${schedule.giang_vien.email}:`,
          emailErr.message
        );
      }
    } else {
      console.log(
        `[Cron Service] Bỏ qua gửi email ra Internet tới địa chỉ giả định của mẫu: ${schedule.giang_vien.email}`
      );
    }
  }

  return {
    scheduleId: schedule.id,
    userId,
    teacherName,
    shiftName,
    action: 'CREATED',
    status: finalStatus,
    logId: newLog.id,
    leaveRequestId,
    emailSent,
    reason: approvedLeave
      ? 'Đã có đơn nghỉ phép được duyệt hợp lệ (EXCUSED_ABSENCE)'
      : 'Không phát sinh lượt check-in nào trong ngày (ABSENT)',
  };
};

// Kiểm tra điểm danh cuối ngày cho khối nhân sự hành chính (làm việc Thứ 2 - Thứ 6)
const ADMIN_STAFF_EXCLUDED_ROLES = [
  'admin',
  'bgh',
  'giang_vien',
  'truong_khoa',
  'pho_khoa',
  'truong_bo_mon',
  'pho_bo_mon',
];

const processAdminStaffDailyAttendance = async (targetDate, dayRange, scheduledUserIds = new Set()) => {
  const vnTime = getVietnamTime(targetDate);
  const weekday = vnTime.getDay();
  // Khối hành chính làm việc từ Thứ 2 đến Thứ 6
  if (weekday < 1 || weekday > 5) {
    return [];
  }

  const activeShifts = await CaLamViec.findAll({
    where: { kich_hoat: true },
    order: [['gio_bat_dau', 'ASC']],
  });
  const defaultShift =
    activeShifts.find((s) => /hành\s*chính|hanh\s*chinh|văn\s*phòng|van\s*phong|ca\s*ngày/i.test(String(s.ten_ca || ''))) || null;


  if (!defaultShift) return [];
  if (!isShiftEndedForTargetDate(defaultShift, dayRange.dateStr)) return [];

  const staffUsers = await NguoiDung.findAll({
    where: {
      kich_hoat: true,
      trang_thai_lam_viec: 'dang_lam_viec',
      vai_tro_chinh: {
        [Op.notIn]: ADMIN_STAFF_EXCLUDED_ROLES,
      },
    },
    attributes: ['id', 'ho_ten', 'email', 'vai_tro_chinh'],
    include: [
      { model: HoSoCanBo, as: 'ho_so', attributes: ['loai_nhan_su'] },
      {
        model: VaiTroNguoiDung,
        as: 'danh_sach_vai_tro',
        attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'],
      },
    ],
  });

  const results = [];
  for (const staff of staffUsers) {
    if (scheduledUserIds.has(String(staff.id))) continue;
    if (hasAnyActiveRole(staff, ADMIN_STAFF_EXCLUDED_ROLES)) continue;
    if ((staff.ho_so?.loai_nhan_su || '').toLowerCase() === 'giang_vien') continue;

    const existingLog = await NhatKyChamCong.findOne({
      where: {
        nguoi_dung_id: staff.id,
        [Op.or]: [
          { ngay_cong: dayRange.dateStr },
          { thoi_gian_vao: { [Op.between]: [dayRange.startOfDay, dayRange.endOfDay] } },
        ],
      },
    });
    if (existingLog) {
      results.push({
        scheduleId: null,
        userId: staff.id,
        teacherName: staff.ho_ten,
        shiftName: defaultShift.ten_ca,
        action: 'SKIPPED',
        status: existingLog.trang_thai,
        logId: existingLog.id,
      });
      continue;
    }

    const approvedLeave = await DonNghiPhep.findOne({
      where: {
        nguoi_dung_id: staff.id,
        trang_thai: 'approved',
        ngay_bat_dau: { [Op.lte]: dayRange.dateStr },
        ngay_ket_thuc: { [Op.gte]: dayRange.dateStr },
      },
    });
    const finalStatus = approvedLeave ? 'excused_absence' : 'absent';

    try {
      const created = await NhatKyChamCong.create({
        nguoi_dung_id: staff.id,
        ca_id: defaultShift.id,
        lich_trinh_id: null,
        trang_thai: finalStatus,
        thoi_gian_vao: null,
        thoi_gian_ra: null,
        ngay_cong: dayRange.dateStr,
        don_tu_id: approvedLeave ? approvedLeave.id : null,
      });
      results.push({
        scheduleId: null,
        userId: staff.id,
        teacherName: staff.ho_ten,
        shiftName: defaultShift.ten_ca,
        action: 'CREATED',
        status: finalStatus,
        logId: created.id,
      });
    } catch (err) {
      if (err.name !== 'SequelizeUniqueConstraintError') {
        console.error(`[Cron Service] Lỗi đánh vắng khối hành chính (${staff.ho_ten}):`, err.message);
      }
    }
  }
  return results;
};

module.exports = {
  isDeliverableEmail,
  isShiftEndedForTargetDate,
  getTodayActiveSchedules,
  processScheduleAttendanceCheck,
  ADMIN_STAFF_EXCLUDED_ROLES,
  processAdminStaffDailyAttendance,
};
