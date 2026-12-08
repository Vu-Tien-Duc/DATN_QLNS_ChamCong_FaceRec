// Quy tắc đầu vào, đặc thù theo từng loại đơn (nghỉ phép, dạy bù, đổi ca, giải trình), tệp đính kèm và kiểm tra trùng/hạn mức.
const path = require('path');
const crypto = require('crypto');
const { Op } = require('sequelize');
const minioStorage = require('../../config/minio');
const { DonNghiPhep, NguoiDung, LichTrinh, NhatKyChamCong } = require('../../models');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { UNIT_LEADER_ROLES, normalizeRole } = require('../../utils/vaiTro.utils');
const {
  ServiceError,
  PENDING_LEAVE_STATUSES,
  getVietnamDateKey,
  calculateLeaveDays,
  getHolidayDateSet,
  getLeaveStatsByYear,
  isValidAttachmentUrl,
  validateLeaveScheduleConflict,
} = require('./tinhPhepNam.helper');

const VALID_LEAVE_TYPES = Object.freeze([
  'nghi_phep',
  'day_bu',
  'doi_ca',
  'nghi_om',
  'viec_rieng',
  'giai_trinh_cong',
  'giai_trinh_thieu_check_out',
]);

const TIME_OFF_LEAVE_TYPES = Object.freeze(['nghi_phep', 'nghi_om', 'viec_rieng']);
const SCHEDULE_CHANGE_TYPES = Object.freeze(['day_bu', 'doi_ca']);

// Kiểm tra loại đơn chuẩn, khoảng ngày hợp lệ và khung thời gian cho đơn nghỉ / giải trình
const validateBaseLeaveDates = ({ loai_don, ly_do, ngay_bat_dau, ngay_ket_thuc, isHalfDay = false, now = new Date() }) => {
  if (!loai_don || typeof loai_don !== 'string' || !ly_do || typeof ly_do !== 'string' || !ngay_bat_dau || !ngay_ket_thuc) {
    throw new ServiceError('Vui lòng cung cấp loại đơn (loai_don), lý do (ly_do), ngày bắt đầu và kết thúc hợp lệ.', 400);
  }

  const canonicalType = loai_don.trim().toLowerCase();
  if (!VALID_LEAVE_TYPES.includes(canonicalType)) {
    throw new ServiceError(
      'Loại đơn không hợp lệ. Chỉ chấp nhận: nghi_phep, day_bu, doi_ca, nghi_om, viec_rieng, giai_trinh_cong, giai_trinh_thieu_check_out.',
      400
    );
  }

  const start = new Date(ngay_bat_dau);
  const end = isHalfDay ? new Date(ngay_bat_dau) : new Date(ngay_ket_thuc);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new ServiceError('Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.', 400);
  }
  if (end < start) {
    throw new ServiceError('Ngày kết thúc không thể trước ngày bắt đầu.', 400);
  }

  const startKey = getVietnamDateKey(start);
  const endKey = getVietnamDateKey(end);
  if (endKey < startKey) {
    throw new ServiceError('Ngày kết thúc không thể trước ngày bắt đầu.', 400);
  }

  const todayKey = getVietnamDateKey(now);
  const isGiaiTrinhLoai = canonicalType === 'giai_trinh_cong' || canonicalType === 'giai_trinh_thieu_check_out';
  if (!isGiaiTrinhLoai && startKey < todayKey) {
    throw new ServiceError('Không thể nộp đơn xin nghỉ lùi về các ngày trong quá khứ.', 400);
  }

  const minPastKey = getVietnamDateKey(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
  if (canonicalType === 'giai_trinh_cong') {
    if (startKey < minPastKey) {
      throw new ServiceError('Đơn giải trình chấm công chỉ được áp dụng cho các ca làm việc trong vòng 30 ngày gần nhất.', 400);
    }
    if (startKey > todayKey) {
      throw new ServiceError('Không thể giải trình chấm công cho ca làm việc trong tương lai.', 400);
    }
  }

  if (canonicalType === 'giai_trinh_thieu_check_out') {
    if (startKey < minPastKey) {
      throw new ServiceError('Đơn giải trình thiếu check-out chỉ áp dụng cho bản ghi trong vòng 30 ngày gần nhất.', 400);
    }
    if (startKey > todayKey) {
      throw new ServiceError('Không thể giải trình thiếu check-out cho ca trong tương lai.', 400);
    }
  }

  const normalizedReason = ly_do.trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) {
    throw new ServiceError('Lý do phải có từ 5 đến 500 ký tự.', 400);
  }

  return {
    canonicalType,
    start,
    end,
    startKey,
    endKey,
    todayKey,
    minPastKey,
    normalizedReason,
    isTimeOffLeaveType: TIME_OFF_LEAVE_TYPES.includes(canonicalType),
  };
};

// Kiểm tra bản ghi nhật ký thiếu check-out hợp lệ (cùng chủ sở hữu, chưa khóa sổ, chưa có đơn giải trình)
const validateMissingCheckoutExplanation = async ({ userId, nhat_ky_id, minPastKey, todayKey }) => {
  const validNhatKyId = nhat_ky_id && isValidUuid(String(nhat_ky_id)) ? String(nhat_ky_id) : null;
  if (!validNhatKyId) {
    throw new ServiceError(
      'Đơn giải trình thiếu check-out bắt buộc phải chỉ định bản ghi nhật ký (nhat_ky_id).',
      400,
      'MISSING_LOG_ID'
    );
  }

  const logRecord = await NhatKyChamCong.findOne({
    where: { id: validNhatKyId, nguoi_dung_id: userId, trang_thai: 'thieu_check_out' },
  });
  if (!logRecord) {
    throw new ServiceError('Không tìm thấy bản ghi nhật ký thiếu check-out hợp lệ cho bạn.', 404, 'LOG_NOT_FOUND');
  }
  if (logRecord.da_chot) {
    throw new ServiceError(
      `Không thể gửi giải trình cho ngày ${String(logRecord.ngay_cong).slice(0, 10)} vì kỳ công đã bị khóa sổ.`,
      409,
      'ATTENDANCE_LOCKED'
    );
  }

  const logDateKey = String(logRecord.ngay_cong || '').slice(0, 10);
  if (!logDateKey || logDateKey < minPastKey || logDateKey > todayKey) {
    throw new ServiceError(
      'Bản ghi nhật ký thiếu check-out nằm ngoài phạm vi 30 ngày gần nhất.',
      400,
      'LOG_DATE_OUT_OF_RANGE'
    );
  }

  const existingExplanation = await DonNghiPhep.findOne({
    where: { nhat_ky_id: validNhatKyId, trang_thai: { [Op.in]: [...PENDING_LEAVE_STATUSES, 'approved'] } },
  });
  if (existingExplanation) {
    throw new ServiceError(
      'Bản ghi nhật ký này đã có đơn giải trình đang xử lý hoặc đã được duyệt.',
      409,
      'EXPLANATION_ALREADY_EXISTS'
    );
  }

  return logRecord;
};

// Kiểm tra quy tắc ngày dạy bù, sở hữu lịch trình và xung đột lịch cho đơn day_bu / doi_ca
const validateScheduleChangeRule = async ({
  canonicalType,
  userId,
  validScheduleId,
  validSubstituteShiftId,
  validSubstituteLecturerId,
  ngay_day_bu,
  startKey,
  todayKey,
}) => {
  let makeupDateStr = null;
  if (ngay_day_bu) {
    const parsedMakeupDate = new Date(ngay_day_bu);
    if (Number.isNaN(parsedMakeupDate.getTime())) {
      throw new ServiceError('Ngày dạy bù không hợp lệ.', 400);
    }
    makeupDateStr = getVietnamDateKey(parsedMakeupDate);
    if (makeupDateStr < todayKey) {
      throw new ServiceError('Ngày dạy bù không thể nằm trong quá khứ.', 400, 'PAST_MAKEUP_DATE');
    }
    const [my, mm, md] = makeupDateStr.split('-').map(Number);
    const makeupUtc = new Date(Date.UTC(my, mm - 1, md));
    const makeupHolidays = await getHolidayDateSet(makeupDateStr, makeupDateStr);
    if (makeupUtc.getUTCDay() === 0 || makeupHolidays.has(makeupDateStr)) {
      throw new ServiceError('Ngày dạy bù không thể rơi vào Chủ nhật hoặc ngày nghỉ lễ.', 400, 'INVALID_MAKEUP_DATE');
    }
  }

  if (canonicalType === 'doi_ca' && !validScheduleId) {
    throw new ServiceError('Đơn xin đổi ca bắt buộc phải chọn lịch trình giảng dạy (lich_trinh_id).', 400);
  }

  if (canonicalType === 'day_bu' && (!validScheduleId || !ngay_day_bu || !makeupDateStr)) {
    throw new ServiceError(
      !validScheduleId
        ? 'Đơn đăng ký dạy bù bắt buộc phải chọn lịch trình giảng dạy (lich_trinh_id).'
        : 'Đơn đăng ký dạy bù bắt buộc phải chọn ngày dạy bù (ngay_day_bu).',
      400
    );
  }

  // Kiểm tra sở hữu lịch trình trước khi tra cứu/kiểm tra trùng lịch của đồng nghiệp (chống lộ thông tin)
  const targetSchedule = await LichTrinh.findByPk(validScheduleId);
  if (!targetSchedule) {
    throw new ServiceError('Không tìm thấy lịch trình giảng dạy được chọn.', 404);
  }
  if (String(targetSchedule.nguoi_dung_id) !== String(userId)) {
    throw new ServiceError(
      'Bạn chỉ được phép tạo đơn dạy bù / đổi ca cho lịch giảng dạy của chính mình.',
      403,
      'SCHEDULE_NOT_OWNED'
    );
  }

  await validateLeaveScheduleConflict({
    targetSchedule,
    ca_thay_the_id: validSubstituteShiftId,
    giang_vien_day_thay_id: validSubstituteLecturerId,
    conflictDateStr: makeupDateStr || startKey,
    nguoi_dung_id: userId,
  });

  return { makeupDateStr, targetSchedule };
};

// Kiểm tra giảng viên dạy thay hợp lệ khi đính kèm trên đơn nghỉ thông thường
const validateSubstituteLecturerRule = async ({ userId, validSubstituteLecturerId }) => {
  if (!validSubstituteLecturerId) return;
  if (String(validSubstituteLecturerId) === String(userId)) {
    throw new ServiceError('Không thể tự chỉ định chính mình làm giảng viên dạy thay.', 400);
  }
  const subUser = await NguoiDung.findByPk(validSubstituteLecturerId, {
    attributes: ['id', 'ho_ten', 'kich_hoat'],
  });
  if (!subUser || subUser.kich_hoat === false) {
    throw new ServiceError('Giảng viên dạy thay không tồn tại hoặc đang bị khóa.', 404);
  }
};

// Xử lý tải lên tệp minh chứng lên MinIO hoặc xác thực đường dẫn đính kèm
const resolveLeaveAttachment = async ({ file, tep_dinh_kem, userId }, deps = {}) => {
  const storage = deps.minioStorage || minioStorage;
  if (file) {
    if (file.buffer && file.buffer.length > 0) {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
      const filename = `leave-${crypto.randomUUID()}${ext}`;
      const objectKey = `tep_dinh_kem/${filename}`;
      await storage.putObject(objectKey, file.buffer, file.mimetype || 'image/png', {
        originalName: encodeURIComponent(file.originalname || 'minh-chung'),
        uploadedBy: String(userId),
      });
      return `/api/tai-tep/tep/${filename}`;
    }
    if (file.filename) {
      return `/api/tai-tep/tep/${file.filename}`;
    }
    return null;
  }

  if (typeof tep_dinh_kem === 'string' && tep_dinh_kem.trim()) {
    if (!isValidAttachmentUrl(tep_dinh_kem)) {
      throw new ServiceError(
        'Đường dẫn tệp đính kèm không hợp lệ (chỉ chấp nhận URL http/https hoặc tệp tải lên hệ thống).',
        400,
        'INVALID_ATTACHMENT_URL'
      );
    }
    return tep_dinh_kem.trim();
  }

  return null;
};

// Chặn trùng đơn trong cùng transaction (đơn nghỉ trùng khoảng ngày hoặc đơn dạy bù/đổi ca trùng cùng lớp)
const assertNoOverlappingLeaveInTx = async ({
  userId,
  canonicalType,
  isTimeOffLeaveType,
  validScheduleId,
  startKey,
  endKey,
  transaction,
}) => {
  if (isTimeOffLeaveType) {
    const overlappingLeave = await DonNghiPhep.findOne({
      where: {
        nguoi_dung_id: userId,
        loai_don: { [Op.in]: TIME_OFF_LEAVE_TYPES },
        trang_thai: { [Op.in]: [...PENDING_LEAVE_STATUSES, 'approved'] },
        ngay_bat_dau: { [Op.lte]: endKey },
        ngay_ket_thuc: { [Op.gte]: startKey },
      },
      transaction,
    });

    if (overlappingLeave) {
      const statusDesc = overlappingLeave.trang_thai === 'approved' ? 'đã được phê duyệt' : 'đang chờ xét duyệt';
      const startFormatted = new Date(overlappingLeave.ngay_bat_dau).toLocaleDateString('vi-VN');
      const endFormatted = new Date(overlappingLeave.ngay_ket_thuc).toLocaleDateString('vi-VN');
      throw new ServiceError(
        `Bạn đã có một đơn nghỉ (${statusDesc}) từ ngày ${startFormatted} đến ngày ${endFormatted} trùng với thời gian này.`,
        409,
        'OVERLAPPING_LEAVE_REQUEST'
      );
    }
    return;
  }

  if (SCHEDULE_CHANGE_TYPES.includes(canonicalType)) {
    const overlappingScheduleChange = await DonNghiPhep.findOne({
      where: {
        nguoi_dung_id: userId,
        loai_don: canonicalType,
        lich_trinh_id: validScheduleId,
        trang_thai: { [Op.in]: [...PENDING_LEAVE_STATUSES, 'approved'] },
        ngay_bat_dau: { [Op.lte]: endKey },
        ngay_ket_thuc: { [Op.gte]: startKey },
      },
      transaction,
    });

    if (overlappingScheduleChange) {
      const statusDesc = overlappingScheduleChange.trang_thai === 'approved' ? 'đã được phê duyệt' : 'đang chờ xét duyệt';
      throw new ServiceError(
        `Lớp học này đã có đơn ${canonicalType === 'day_bu' ? 'dạy bù' : 'đổi ca'} (${statusDesc}) trong khoảng thời gian này.`,
        409,
        'OVERLAPPING_LEAVE_REQUEST'
      );
    }
  }
};

// Kiểm tra hạn mức phép năm theo từng năm dương lịch trong khoảng xin nghỉ (tính cả đơn chờ duyệt)
const assertAnnualLeaveQuotaInTx = async ({
  userId,
  quota,
  start,
  end,
  startKey,
  endKey,
  isHalfDay,
  holidaySet,
  transaction,
}) => {
  const startYear = Number(startKey.slice(0, 4));
  const endYear = Number(endKey.slice(0, 4));

  for (let targetYear = startYear; targetYear <= endYear; targetYear += 1) {
    const yearStart = new Date(`${targetYear}-01-01T00:00:00+07:00`);
    const yearEnd = new Date(`${targetYear}-12-31T23:59:59.999+07:00`);
    const targetYearLeavesStart = new Date(Math.max(start.getTime(), yearStart.getTime()));
    const targetYearLeavesEnd = new Date(Math.min(end.getTime(), yearEnd.getTime()));
    const requestedDaysInYear = calculateLeaveDays(targetYearLeavesStart, targetYearLeavesEnd, Boolean(isHalfDay), holidaySet);
    if (requestedDaysInYear <= 0) continue;

    const { daysUsed, pendingAnnualLeaveDays } = await getLeaveStatsByYear(userId, targetYear, { transaction });
    const availableDays = Math.max(0, quota - daysUsed - pendingAnnualLeaveDays);

    if (availableDays <= 0) {
      throw new ServiceError(
        `Bạn đã sử dụng hoặc đang có đơn chờ duyệt hết ${quota} ngày phép của năm ${targetYear}. Vui lòng chọn loại đơn "Đăng ký dạy bù" hoặc "Xin đổi ca dạy".`,
        400,
        'LEAVE_QUOTA_EXHAUSTED'
      );
    }
    if (requestedDaysInYear > availableDays) {
      throw new ServiceError(
        `Số ngày xin nghỉ thuộc năm ${targetYear} (${requestedDaysInYear} ngày) vượt quá số ngày phép khả dụng (${availableDays} ngày, đã bao gồm các đơn đang chờ duyệt).`,
        400,
        'LEAVE_QUOTA_EXCEEDED'
      );
    }
  }
};

// Chặn giảng viên thuần tạo đơn xin nghỉ vào khoảng thời gian không có bất kỳ lịch giảng dạy nào (tránh trừ oan ngày phép năm)
const assertPureLecturerHasTeachingScheduleInRange = async ({
  userId,
  userRole,
  loaiNhanSu,
  startKey,
  endKey,
  holidaySet,
  transaction,
}) => {
  const ownerRole = normalizeRole(userRole);
  const normalizedLoai = String(loaiNhanSu || '').toLowerCase();
  const isPureLecturer =
    ownerRole === 'giang_vien' || (normalizedLoai === 'giang_vien' && !UNIT_LEADER_ROLES.includes(ownerRole));
  if (!isPureLecturer) return;

  const schedules = await LichTrinh.findAll({
    where: {
      nguoi_dung_id: userId,
      ngay_bat_dau: { [Op.lte]: endKey },
      ngay_ket_thuc: { [Op.gte]: startKey },
    },
    attributes: ['id', 'thu_trong_tuan', 'ngay_bat_dau', 'ngay_ket_thuc'],
    transaction,
  });

  let hasTeachingDay = false;
  if (schedules.length > 0) {
    const cur = new Date(`${startKey}T00:00:00Z`);
    const endCur = new Date(`${endKey}T00:00:00Z`);
    while (cur <= endCur) {
      const dayOfWeek = cur.getUTCDay();
      const workDateStr = cur.toISOString().slice(0, 10);
      if (dayOfWeek !== 0 && !holidaySet.has(workDateStr)) {
        const matched = schedules.some((sch) => {
          const sStart = getVietnamDateKey(sch.ngay_bat_dau);
          const sEnd = getVietnamDateKey(sch.ngay_ket_thuc);
          return Number(sch.thu_trong_tuan) === dayOfWeek && workDateStr >= sStart && workDateStr <= sEnd;
        });
        if (matched) {
          hasTeachingDay = true;
          break;
        }
      }
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  }

  if (!hasTeachingDay) {
    throw new ServiceError(
      'Bạn không có lịch giảng dạy nào trong khoảng thời gian này nên không cần tạo đơn xin nghỉ (tránh bị trừ oan ngày phép năm).',
      400,
      'NO_TEACHING_SCHEDULE_IN_RANGE'
    );
  }
};

module.exports = {
  VALID_LEAVE_TYPES,
  TIME_OFF_LEAVE_TYPES,
  SCHEDULE_CHANGE_TYPES,
  validateBaseLeaveDates,
  validateMissingCheckoutExplanation,
  validateScheduleChangeRule,
  validateSubstituteLecturerRule,
  resolveLeaveAttachment,
  assertNoOverlappingLeaveInTx,
  assertAnnualLeaveQuotaInTx,
  assertPureLecturerHasTeachingScheduleInRange,
};
