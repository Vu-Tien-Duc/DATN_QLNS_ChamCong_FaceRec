// Kiểm tra thẩm quyền duyệt đơn và đồng bộ / hoàn tác nhật ký chấm công, ngoại lệ lịch trình.
const { Op } = require('sequelize');
const {
  DonNghiPhep,
  NguoiDung,
  NhatKyChamCong,
  LichTrinh,
  NgoaiLeLichTrinh,
  CaLamViec,
  HoSoCanBo,
  VaiTroNguoiDung,
} = require('../../models');
const { isScheduleActiveOnDate } = require('../../utils/ngayLichTrinh.utils');
const { isUserInDeanScope } = require('../../utils/phamViTruongKhoa');
const { normalizeRole, hasAnyActiveRole, UNIT_LEADER_ROLES } = require('../../utils/vaiTro.utils');
const { getEffectivePermissions, PERMISSIONS } = require('../../config/permissions');
const {
  timeStringToMinutes,
} = require('../../utils/thoiGianChamCong.utils');
const { restoreAttendanceLogOnCancel, cleanupScheduleExceptionsOnCancel } = require('./hoanTacChamCongDonTu.helper');
const {
  ServiceError,
  assertAttendanceLogUnlocked,
  getVietnamDateKey,
  getLeaveOccurrenceDates,
  calculateLeaveDays,
  getHolidayDateSet,
  getLeaveStatsByYear,
  formatLeaveRequestDoc,
} = require('./tinhPhepNam.helper');

// Kiểm tra thẩm quyền duyệt đơn đa cấp (chặn tự duyệt, kiểm tra phạm vi đơn vị và ủy quyền phó khoa)
const validateLeaveApprovalPermission = async (currentUser, leaveRequest) => {
  const applicantId = String(leaveRequest.nguoi_dung_id);
  const currentUserId = String(currentUser.id);

  if (applicantId === currentUserId) {
    return {
      allowed: false,
      message: 'Bạn không thể tự xử lý đơn xin nghỉ của chính mình. Đơn của bạn phải do cấp trên phê duyệt.',
      status: 403,
      errorCode: 'CANNOT_APPROVE_OWN_REQUEST',
    };
  }

  const status = leaveRequest.trang_thai;
  const currentLevel = status === 'pending_bgh' ? 2 : 1;

  if (hasAnyActiveRole(currentUser, ['admin', 'bgh', 'tccb'])) {
    const isAdminOrBgh = hasAnyActiveRole(currentUser, ['admin', 'bgh']);
    if (!isAdminOrBgh && hasAnyActiveRole(currentUser, ['tccb'])) {
      const applicant = await NguoiDung.findByPk(applicantId, {
        attributes: ['id', 'vai_tro_chinh'],
        include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'] }],
      });
      if (hasAnyActiveRole(applicant, ['admin', 'bgh'])) {
        return {
          allowed: false,
          message: 'Chỉ Ban Giám Hiệu hoặc Quản trị viên mới có quyền duyệt đơn của Ban Giám Hiệu / Quản trị viên.',
          status: 403,
          errorCode: 'BGH_APPROVAL_REQUIRED',
        };
      }
    }
    return { allowed: true, approverLevel: currentLevel };
  }

  if (status === 'pending_bgh') {
    return {
      allowed: false,
      message: 'Đơn này đang ở Cấp 2, chỉ Ban Giám Hiệu hoặc Quản trị viên mới có quyền phê duyệt.',
      status: 403,
      errorCode: 'BGH_APPROVAL_REQUIRED',
    };
  }

  if (hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES)) {
    const applicant = await NguoiDung.findByPk(applicantId, {
      attributes: ['id', 'vai_tro_chinh', 'don_vi_chinh_id'],
      include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro', attributes: ['ma_vai_tro', 'tu_ngay', 'den_ngay'] }],
    });
    if (!applicant) {
      return { allowed: false, message: 'Người nộp đơn không tồn tại trên hệ thống.', status: 404 };
    }

    if (hasAnyActiveRole(applicant, ['truong_khoa', 'admin', 'bgh'])) {
      return {
        allowed: false,
        message: 'Chỉ Ban Giám Hiệu mới có quyền phê duyệt đơn của Trưởng khoa.',
        status: 403,
        errorCode: 'DEAN_LEAVE_REQUIRES_BGH',
      };
    }

    const effectivePerms = getEffectivePermissions(currentUser);
    const hasDelegation = effectivePerms.has(PERMISSIONS.DON_TU_DUYET_CAP_1);
    const isViceLeaderOnly =
      hasAnyActiveRole(currentUser, ['pho_khoa', 'pho_bo_mon', 'pho_phong']) &&
      !hasAnyActiveRole(currentUser, ['truong_khoa', 'truong_bo_mon', 'truong_phong']);
    if (isViceLeaderOnly && !hasDelegation) {
      return {
        allowed: false,
        message: 'Phó đơn vị chưa được ủy quyền không có quyền phê duyệt đơn cấp đơn vị.',
        status: 403,
        errorCode: 'UNAUTHORIZED_VICE_DEAN',
      };
    }

    const inScope = await isUserInDeanScope(currentUser, applicant.id);
    if (!inScope) {
      return {
        allowed: false,
        message: 'Bạn chỉ có quyền phê duyệt đơn của nhân sự thuộc đơn vị của mình.',
        status: 403,
        errorCode: 'OUT_OF_DEPARTMENT_SCOPE',
      };
    }

    return { allowed: true, approverLevel: 1 };
  }

  return { allowed: false, message: 'Bạn không có quyền thực hiện hành động này.', status: 403 };
};

// Kiểm tra phiên bản bản ghi để chống ghi đè đồng thời (Optimistic Locking)
const assertExpectedVersion = (request, expectedVersion) => {
  if (expectedVersion === undefined || !request?.cap_nhat_luc) {
    return;
  }

  let expectedMs = NaN;
  if (typeof expectedVersion === 'number') {
    expectedMs = expectedVersion;
  } else if (typeof expectedVersion === 'string') {
    const trimmed = expectedVersion.trim();
    if (trimmed !== '') {
      expectedMs = /^\d+$/.test(trimmed) ? Number(trimmed) : new Date(trimmed).getTime();
    }
  }

  const actualMs = new Date(request.cap_nhat_luc).getTime();
  if (!Number.isFinite(expectedMs) || expectedMs !== actualMs) {
    throw new ServiceError(
      'Xung đột phiên bản (Optimistic Locking): Đơn từ đã được cập nhật bởi phiên khác hoặc phiên bản không hợp lệ. Vui lòng tải lại trang.',
      409,
      'OPTIMISTIC_LOCK_CONFLICT'
    );
  }
};

// Chặn chỉnh sửa nếu bản ghi chấm công của ngày đó đã khóa sổ lương

// Phát sự kiện Socket.IO khi trạng thái đơn thay đổi (approve / reject / cancel)
const formatAndEmitLeaveUpdate = (updatedRequest, applicantId) => {
  const formatted = formatLeaveRequestDoc(updatedRequest);
  try {
    const { emitLeaveRequestUpdate } = require('../../config/socket');
    emitLeaveRequestUpdate({
      ...formatted,
      nguoi_dung_id: applicantId,
      don_vi_chinh_id: updatedRequest?.nguoi_dung?.don_vi_chinh_id,
      ho_ten_nguoi_tao: updatedRequest?.nguoi_dung?.ho_ten,
    });
  } catch {}
  return formatted;
};

// Kiểm tra quỹ phép năm khả dụng trước khi chốt duyệt đơn nghỉ phép
const assertSufficientAnnualLeaveQuota = async (request, transaction) => {
  if (request.loai_don !== 'nghi_phep') return;
  const startDate = new Date(request.ngay_bat_dau);
  const endDate = new Date(request.ngay_ket_thuc);
  const startYear = Number(getVietnamDateKey(startDate).slice(0, 4));
  const endYear = Number(getVietnamDateKey(endDate).slice(0, 4));
  const isHalfDay = Number(request.so_ngay) === 0.5;
  const holidaySet = await getHolidayDateSet(startDate, endDate, { transaction });

  const applicantUser = await NguoiDung.findByPk(request.nguoi_dung_id, {
    include: [{ model: HoSoCanBo, as: 'ho_so', attributes: ['han_muc_phep_nam'] }],
    transaction,
  });
  const quota = applicantUser?.ho_so?.han_muc_phep_nam !== undefined ? Number(applicantUser.ho_so.han_muc_phep_nam) : 12;

  for (let targetYear = startYear; targetYear <= endYear; targetYear += 1) {
    const yearStart = new Date(`${targetYear}-01-01T00:00:00+07:00`);
    const yearEnd = new Date(`${targetYear}-12-31T23:59:59.999+07:00`);
    const targetYearLeavesStart = new Date(Math.max(startDate.getTime(), yearStart.getTime()));
    const targetYearLeavesEnd = new Date(Math.min(endDate.getTime(), yearEnd.getTime()));
    const requestedDays = isHalfDay
      ? 0.5
      : calculateLeaveDays(targetYearLeavesStart, targetYearLeavesEnd, false, holidaySet);
    if (requestedDays <= 0) continue;

    const { daysUsed } = await getLeaveStatsByYear(request.nguoi_dung_id, targetYear, { transaction });
    const remainingDays = Math.max(0, quota - daysUsed);
    if (requestedDays > remainingDays) {
      throw new ServiceError(
        `Không thể phê duyệt đơn: Cán bộ/giảng viên chỉ còn ${remainingDays} ngày phép khả dụng, đơn này xin nghỉ ${requestedDays} ngày trong năm ${targetYear}.`,
        400,
        'INSUFFICIENT_LEAVE_DAYS'
      );
    }
  }
};

// Xử lý chốt công giải trình thiếu check-out khi duyệt cuối
const applyMissingCheckOutApproval = async (request, { nguoi_thuc_hien_id, so_tiet_xac_nhan, transaction }) => {
  if (request.loai_don !== 'giai_trinh_thieu_check_out' || !request.nhat_ky_id) return;

  const logRecord = await NhatKyChamCong.findByPk(request.nhat_ky_id, { transaction });
  if (!logRecord) {
    throw new ServiceError('Bản ghi nhật ký chấm công liên kết không còn tồn tại.', 404, 'LOG_NOT_FOUND');
  }
  assertAttendanceLogUnlocked(logRecord, String(logRecord.ngay_cong));
  if (logRecord.trang_thai !== 'thieu_check_out') {
    throw new ServiceError(
      `Bản ghi nhật ký này không còn ở trạng thái thiếu check-out (hiện: ${logRecord.trang_thai}).`,
      409,
      'LOG_STATUS_CHANGED'
    );
  }

  const rawPeriods =
    so_tiet_xac_nhan !== undefined
      ? so_tiet_xac_nhan
      : (request.so_tiet_xac_nhan ?? (request.so_tiet_nghi > 0 ? request.so_tiet_nghi : null));
  const parsedPeriods = rawPeriods !== null && rawPeriods !== undefined ? Number(rawPeriods) : NaN;
  if (logRecord.lich_trinh_id && (!Number.isInteger(parsedPeriods) || parsedPeriods < 1 || parsedPeriods > 15)) {
    throw new ServiceError(
      'Vui lòng nhập số tiết xác nhận hợp lệ (số nguyên từ 1 đến 15) khi phê duyệt giải trình thiếu check-out.',
      400,
      'INVALID_CONFIRMED_PERIODS'
    );
  }

  const confirmedPeriods = Number.isInteger(parsedPeriods) && parsedPeriods >= 1 ? parsedPeriods : 1;
  const checkInTime = logRecord.thoi_gian_vao ? new Date(logRecord.thoi_gian_vao) : null;
  let estimatedCheckOut = checkInTime
    ? new Date(checkInTime.getTime() + confirmedPeriods * 50 * 60 * 1000)
    : null;

  if (!logRecord.lich_trinh_id && rawPeriods === null && logRecord.ca_id && checkInTime) {
    const adminShift = await CaLamViec.findByPk(logRecord.ca_id, {
      attributes: ['gio_bat_dau', 'gio_ket_thuc'],
      transaction,
    });
    if (adminShift?.gio_ket_thuc) {
      const [endH, endM] = String(adminShift.gio_ket_thuc).split(':').map(Number);
      const candidateOut = new Date(
        `${String(logRecord.ngay_cong).slice(0, 10)}T${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}:00+07:00`
      );
      const isOvernightShift = Boolean(adminShift.gio_bat_dau && adminShift.gio_ket_thuc < adminShift.gio_bat_dau);
      if (!Number.isNaN(candidateOut.getTime()) && isOvernightShift && candidateOut <= checkInTime) {
        candidateOut.setTime(candidateOut.getTime() + 24 * 60 * 60 * 1000);
      }
      if (!Number.isNaN(candidateOut.getTime()) && candidateOut > checkInTime) {
        estimatedCheckOut = candidateOut;
      }
    }
  }

  const durationMinutes =
    estimatedCheckOut && checkInTime
      ? Math.round((estimatedCheckOut.getTime() - checkInTime.getTime()) / 60000)
      : 0;

  logRecord.trang_thai = Number(logRecord.di_muon_phut || 0) > 0 ? 'late' : 'on_time';
  logRecord.thoi_gian_ra = estimatedCheckOut;
  logRecord.thoi_luong_lam_viec_phut = durationMinutes;
  logRecord.so_tiet_thuc_day = logRecord.lich_trinh_id ? confirmedPeriods : 0;
  logRecord.don_tu_id = request.id;
  logRecord.nguoi_ghi_de_id = nguoi_thuc_hien_id;
  logRecord.ly_do_ghi_de = `Duyệt đơn giải trình thiếu check-out #${request.id}`;
  await logRecord.save({ transaction });

  if (logRecord.lich_trinh_id || (Number.isInteger(parsedPeriods) && parsedPeriods >= 1)) {
    await DonNghiPhep.update({ so_tiet_xac_nhan: confirmedPeriods }, { where: { id: request.id }, transaction });
  }
};

// Tạo/cập nhật ngoại lệ dạy bù / đổi ca khi duyệt cuối (kiểm tra xung đột đã chạy trước transaction để tránh SQL Server self-deadlock)
const syncScheduleExceptionsOnApproval = async (request, transaction) => {
  if (!['day_bu', 'doi_ca'].includes(request.loai_don) || !request.lich_trinh_id) return;

  const upsertLeaveException = async (lichTrinhId, ngay, payload) => {
    const [ex, created] = await NgoaiLeLichTrinh.findOrCreate({
      where: { lich_trinh_id: lichTrinhId, ngay },
      defaults: payload,
      transaction,
    });
    if (!created) {
      const existingReason = String(ex.ly_do || '');
      if (!existingReason.includes(`#${request.id}`)) {
        throw new ServiceError(
          `Ngày ${ngay} đã có ngoại lệ lịch trình khác tồn tại (${existingReason || ex.trang_thai}).`,
          409,
          'SCHEDULE_EXCEPTION_CONFLICT'
        );
      }
      await ex.update(payload, { transaction });
    }
  };

  if (request.loai_don === 'day_bu' && request.ngay_day_bu) {
    await upsertLeaveException(request.lich_trinh_id, request.ngay_day_bu, {
      ly_do: `Dạy bù theo đơn nghỉ phép #${request.id}`,
      trang_thai: 'day_bu',
      ngay_day_bu: request.ngay_day_bu,
      giang_vien_day_thay_id: request.giang_vien_day_thay_id || null,
      ca_thay_the_id: request.ca_thay_the_id || null,
    });
    return;
  }

  if (request.loai_don === 'doi_ca') {
    const shiftDateKey = getVietnamDateKey(request.ngay_bat_dau);
    const hasSubstituteOrShiftSwap = Boolean(request.giang_vien_day_thay_id || request.ca_thay_the_id);
    await upsertLeaveException(request.lich_trinh_id, shiftDateKey, {
      ly_do: `Đổi ca theo đơn #${request.id}`,
      trang_thai: hasSubstituteOrShiftSwap ? 'doi_ca' : 'nghi',
      ngay_day_bu: request.ngay_day_bu || null,
      giang_vien_day_thay_id: request.giang_vien_day_thay_id || null,
      ca_thay_the_id: request.ca_thay_the_id || null,
    });
    if (request.ngay_day_bu && request.ngay_day_bu !== shiftDateKey) {
      await upsertLeaveException(request.lich_trinh_id, request.ngay_day_bu, {
        ly_do: `Lịch dạy thay thế (đổi ca) theo đơn #${request.id}`,
        trang_thai: 'day_bu',
        ngay_day_bu: request.ngay_day_bu,
        giang_vien_day_thay_id: request.giang_vien_day_thay_id || null,
        ca_thay_the_id: request.ca_thay_the_id || null,
      });
    }
  }
};

const calcShiftDurationMinutes = (startHm, endHm, fallbackMinutes = 480) => {
  if (!startHm || !endHm) return fallbackMinutes;
  const s = timeStringToMinutes(startHm);
  const e = timeStringToMinutes(endHm);
  const diff = e >= s ? e - s : e + 1440 - s;
  return diff > 0 ? diff : fallbackMinutes;
};

// Hồi tố bảng chấm công cho lịch giảng dạy và ca hành chính khi duyệt đơn nghỉ/giải trình công
const retroactiveSyncAttendanceOnApproval = async (request, nguoi_thuc_hien_id, transaction) => {
  if (['day_bu', 'doi_ca', 'giai_trinh_thieu_check_out'].includes(request.loai_don)) return;

  const isHalfDayLeave = Number(request.so_ngay) === 0.5;
  const isExplanationReq = request.loai_don === 'giai_trinh_cong';
  const schedules = await LichTrinh.findAll({
    where: {
      nguoi_dung_id: request.nguoi_dung_id,
      ngay_bat_dau: { [Op.lte]: request.ngay_ket_thuc },
      ngay_ket_thuc: { [Op.gte]: request.ngay_bat_dau },
      ...(request.lich_trinh_id ? { id: request.lich_trinh_id } : {}),
    },
    include: [{ model: NgoaiLeLichTrinh, as: 'ngoai_le' }],
    order: [['gio_bat_dau', 'ASC']],
    transaction,
  });
  const holidayDates = await getHolidayDateSet(request.ngay_bat_dau, request.ngay_ket_thuc, { transaction });

  const handledTeachingDates = new Set();
  const halfDayHandledDates = new Set();

  for (const sch of schedules) {
    const plainSchedule = typeof sch.toJSON === 'function' ? sch.toJSON() : { ...sch };
    const occurrenceStart = new Date(Math.max(new Date(request.ngay_bat_dau).getTime(), new Date(sch.ngay_bat_dau).getTime()));
    const occurrenceEnd = new Date(Math.min(new Date(request.ngay_ket_thuc).getTime(), new Date(sch.ngay_ket_thuc).getTime()));
    const occurrenceDates = getLeaveOccurrenceDates(occurrenceStart, occurrenceEnd, sch.thu_trong_tuan);

    for (const workDateStr of occurrenceDates) {
      if (holidayDates.has(workDateStr) || !isScheduleActiveOnDate(plainSchedule, workDateStr)) continue;
      handledTeachingDates.add(workDateStr);
      if (isHalfDayLeave && !request.lich_trinh_id && halfDayHandledDates.has(workDateStr)) continue;

      let existing = await NhatKyChamCong.findOne({
        where: { nguoi_dung_id: request.nguoi_dung_id, ngay_cong: workDateStr, lich_trinh_id: sch.id },
        transaction,
      });
      if (!existing) {
        existing = await NhatKyChamCong.findOne({
          where: {
            nguoi_dung_id: request.nguoi_dung_id,
            ngay_cong: workDateStr,
            ds_lich_trinh_id: { [Op.like]: `%${sch.id}%` },
          },
          transaction,
        });
      }
      if (isHalfDayLeave && !isExplanationReq && existing?.thoi_gian_vao) continue;

      if (isExplanationReq) {
        const shiftPeriods = Number(sch.so_tiet || 3);
        const workDurationMins = calcShiftDurationMinutes(sch.gio_bat_dau, sch.gio_ket_thuc, shiftPeriods * 50);
        if (existing) {
          assertAttendanceLogUnlocked(existing, workDateStr);
          existing.trang_thai = 'on_time';
          existing.di_muon_phut = 0;
          existing.ve_som_phut = 0;
          existing.thoi_luong_lam_viec_phut = Math.max(Number(existing.thoi_luong_lam_viec_phut || 0), workDurationMins);
          existing.so_tiet_thuc_day = shiftPeriods;
          existing.don_tu_id = request.id;
          existing.nguoi_ghi_de_id = nguoi_thuc_hien_id;
          existing.ly_do_ghi_de = `Duyệt đơn giải trình công #${request.id}`;
          await existing.save({ transaction });
        } else {
          await NhatKyChamCong.create(
            {
              nguoi_dung_id: request.nguoi_dung_id,
              ca_id: sch.ca_id,
              lich_trinh_id: sch.id,
              ngay_cong: workDateStr,
              trang_thai: 'on_time',
              di_muon_phut: 0,
              ve_som_phut: 0,
              thoi_luong_lam_viec_phut: workDurationMins,
              so_tiet_thuc_day: shiftPeriods,
              don_tu_id: request.id,
              nguoi_ghi_de_id: nguoi_thuc_hien_id,
              ly_do_ghi_de: `Duyệt đơn giải trình công #${request.id}`,
            },
            { transaction }
          );
        }
      } else if (existing) {
        assertAttendanceLogUnlocked(existing, workDateStr);
        const wasAbsent = existing.trang_thai === 'absent' && !existing.thoi_gian_vao;
        existing.trang_thai = 'excused_absence';
        existing.don_tu_id = request.id;
        existing.thoi_gian_vao = null;
        existing.thoi_gian_ra = null;
        existing.thoi_luong_lam_viec_phut = 0;
        existing.di_muon_phut = 0;
        existing.ve_som_phut = 0;
        existing.so_tiet_thuc_day = 0;
        existing.ly_do_ghi_de = wasAbsent
          ? 'Nghỉ phép có đơn được duyệt (Hồi tố từ vắng)'
          : 'Nghỉ phép có đơn được duyệt (Hồi tố)';
        await existing.save({ transaction });
      } else {
        await NhatKyChamCong.create(
          {
            nguoi_dung_id: request.nguoi_dung_id,
            ca_id: sch.ca_id,
            lich_trinh_id: sch.id,
            ngay_cong: workDateStr,
            trang_thai: 'excused_absence',
            don_tu_id: request.id,
            ly_do_ghi_de: 'Nghỉ phép có đơn được duyệt (Tạo mới hồi tố)',
          },
          { transaction }
        );
      }

      if (isHalfDayLeave) halfDayHandledDates.add(workDateStr);
    }
  }

  // Hồi tố ca hành chính cho nhân viên hành chính hoặc ngày không có lịch giảng dạy của cán bộ kiêm nhiệm
  const applicantRoleOwner = await NguoiDung.findByPk(request.nguoi_dung_id, {
    attributes: ['id', 'vai_tro_chinh'],
    include: [{ model: HoSoCanBo, as: 'ho_so', attributes: ['loai_nhan_su'] }],
    transaction,
  });
  const ownerRole = normalizeRole(applicantRoleOwner?.vai_tro_chinh);
  const loaiNhanSu = String(applicantRoleOwner?.ho_so?.loai_nhan_su || '').toLowerCase();
  const isPureLecturer = ownerRole === 'giang_vien' || (loaiNhanSu === 'giang_vien' && !UNIT_LEADER_ROLES.includes(ownerRole));
  const shouldRetroAdminDays = (!isPureLecturer || schedules.length === 0) && !(isExplanationReq && request.lich_trinh_id);
  if (!shouldRetroAdminDays) return;

  const fallbackShift =
    (request.ca_thay_the_id ? await CaLamViec.findByPk(request.ca_thay_the_id, { transaction }) : null) ||
    (await CaLamViec.findOne({ where: { kich_hoat: true }, transaction }));
  if (!fallbackShift) return;

  const targetStatus = isExplanationReq ? 'on_time' : 'excused_absence';
  const adminDurationMins = isExplanationReq
    ? calcShiftDurationMinutes(fallbackShift.gio_bat_dau, fallbackShift.gio_ket_thuc, 480)
    : 0;

  const cur = new Date(`${getVietnamDateKey(request.ngay_bat_dau)}T00:00:00Z`);
  const endCur = new Date(`${getVietnamDateKey(request.ngay_ket_thuc)}T00:00:00Z`);
  while (cur <= endCur) {
    const workDateStr = cur.toISOString().slice(0, 10);
    if (cur.getUTCDay() !== 0 && !holidayDates.has(workDateStr) && !handledTeachingDates.has(workDateStr)) {
      const existing = await NhatKyChamCong.findOne({
        where: {
          nguoi_dung_id: request.nguoi_dung_id,
          ngay_cong: workDateStr,
          ca_id: fallbackShift.id,
          lich_trinh_id: null,
        },
        transaction,
      });
      if (!(isHalfDayLeave && !isExplanationReq && existing?.thoi_gian_vao)) {
        if (existing) {
          assertAttendanceLogUnlocked(existing, workDateStr);
          const wasAbsent = existing.trang_thai === 'absent' && !existing.thoi_gian_vao;
          existing.trang_thai = targetStatus;
          existing.don_tu_id = request.id;
          existing.di_muon_phut = 0;
          existing.ve_som_phut = 0;
          if (isExplanationReq) {
            existing.nguoi_ghi_de_id = nguoi_thuc_hien_id;
            existing.thoi_luong_lam_viec_phut = Math.max(Number(existing.thoi_luong_lam_viec_phut || 0), adminDurationMins);
            existing.ly_do_ghi_de = `Duyệt đơn giải trình công #${request.id}`;
          } else {
            existing.thoi_gian_vao = null;
            existing.thoi_gian_ra = null;
            existing.thoi_luong_lam_viec_phut = 0;
            existing.so_tiet_thuc_day = 0;
            existing.ly_do_ghi_de = wasAbsent
              ? 'Nghỉ phép có đơn được duyệt (Hồi tố từ vắng)'
              : 'Nghỉ phép có đơn được duyệt (Hồi tố)';
          }
          await existing.save({ transaction });
        } else {
          await NhatKyChamCong.create(
            {
              nguoi_dung_id: request.nguoi_dung_id,
              ca_id: fallbackShift.id,
              ngay_cong: workDateStr,
              trang_thai: targetStatus,
              don_tu_id: request.id,
              di_muon_phut: 0,
              ve_som_phut: 0,
              thoi_luong_lam_viec_phut: adminDurationMins,
              ...(isExplanationReq ? { nguoi_ghi_de_id: nguoi_thuc_hien_id } : {}),
              ly_do_ghi_de: isExplanationReq
                ? `Duyệt đơn giải trình công #${request.id}`
                : 'Nghỉ phép có đơn được duyệt (Tạo mới hồi tố)',
            },
            { transaction }
          );
        }
      }
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
};

module.exports = {
  validateLeaveApprovalPermission,
  assertExpectedVersion,
  assertAttendanceLogUnlocked,
  formatAndEmitLeaveUpdate,
  assertSufficientAnnualLeaveQuota,
  applyMissingCheckOutApproval,
  syncScheduleExceptionsOnApproval,
  retroactiveSyncAttendanceOnApproval,
  restoreAttendanceLogOnCancel,
  cleanupScheduleExceptionsOnCancel,
};
