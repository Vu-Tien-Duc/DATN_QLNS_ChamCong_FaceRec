// Nghiệp vụ duyệt, từ chối và hủy đơn 2 cấp (Khoa -> BGH) kết hợp Distributed Lock, Optimistic Locking và Transaction ACID.
const {
  DonNghiPhep,
  LichSuDuyetDon,
  NhatKyChamCong,
  LichTrinh,
  NguoiDung,
  NhatKyKiemToan,
} = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { withDistributedLock } = require('../../utils/khoaPhanTan');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { sendLeaveApprovedEmail, sendLeaveRejectedEmail } = require('../heThong/guiEmail.service');
const { resolveSmtpCredentials } = require('../../config/mailer');
const {
  ServiceError,
  PENDING_LEAVE_STATUSES,
  getVietnamDateKey,
  leaveInclude,
  validateLeaveScheduleConflict,
} = require('./tinhPhepNam.helper');
const {
  validateLeaveApprovalPermission,
  assertExpectedVersion,
  formatAndEmitLeaveUpdate,
  assertSufficientAnnualLeaveQuota,
} = require('./quyenVaPhienBanDon.helper');
const {
  applyMissingCheckOutApproval,
  syncScheduleExceptionsOnApproval,
  retroactiveSyncAttendanceOnApproval,
  restoreAttendanceLogOnCancel,
  cleanupScheduleExceptionsOnCancel,
} = require('./dongBoChamCongDonTu.helper');

const OPTIMISTIC_CONFLICT_MSG =
  'Xung đột phiên bản (Optimistic Locking): Đơn từ đã được chỉnh sửa hoặc xử lý bởi phiên làm việc khác. Vui lòng tải lại trang.';

// Khóa bi quan (Pessimistic Lock - SELECT FOR UPDATE) kết hợp kiểm tra Optimistic Lock trong Transaction ACID
const lockLeaveRequestForTransition = async (id, currentStatus, expectedVersion, transaction) => {
  const lockedRequest = await DonNghiPhep.findByPk(id, {
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
  if (!lockedRequest || lockedRequest.trang_thai !== currentStatus) {
    throw new ServiceError(OPTIMISTIC_CONFLICT_MSG, 409, 'OPTIMISTIC_LOCK_CONFLICT');
  }
  assertExpectedVersion(lockedRequest, expectedVersion);
  return lockedRequest;
};

// Nạp đơn, kiểm tra UUID, khóa lạc quan (Optimistic Lock), trạng thái chờ và thẩm quyền RBAC của người duyệt
const loadAndValidatePendingForApprover = async ({ id, expectedVersion, currentUser }) => {
  if (!id || !isValidUuid(String(id))) {
    throw new ServiceError('Mã đơn (id) không hợp lệ.', 400);
  }
  const request = await DonNghiPhep.findByPk(String(id));
  if (!request) {
    throw new ServiceError('Không tìm thấy đơn xin.', 404);
  }

  assertExpectedVersion(request, expectedVersion);

  const currentStatus = request.trang_thai;
  if (!PENDING_LEAVE_STATUSES.includes(currentStatus)) {
    throw new ServiceError(`Đơn đã được xử lý với trạng thái ${currentStatus}.`, 400, 'LEAVE_ALREADY_PROCESSED');
  }

  const permCheck = await validateLeaveApprovalPermission(currentUser, request);
  if (!permCheck.allowed) {
    throw new ServiceError(permCheck.message, permCheck.status || 403, permCheck.errorCode || null);
  }

  const isBghOrHrActor = hasAnyActiveRole(currentUser, ['admin', 'bgh', 'tccb']);
  const currentLevel = currentStatus === 'pending_bgh' ? 2 : 1;
  const approvalLevelLabel = isBghOrHrActor || currentLevel === 2 ? 'bgh' : 'khoa';

  return { request, currentStatus, isBghOrHrActor, currentLevel, approvalLevelLabel };
};

// Ghi nhật ký kiểm toán (Audit Log) bất đồng bộ sau khi SQL đã commit để không ảnh hưởng luồng phản hồi chính
const recordLeaveAudit = ({ nguoi_thuc_hien_id, hanh_dong, doi_tuong_id, loai_doi_tuong = 'don_nghi_phep', dia_chi_ip, chi_tiet }) => {
  NhatKyKiemToan.create({
    nguoi_thuc_hien_id,
    loai_chu_the: 'user',
    hanh_dong,
    doi_tuong_id: String(doi_tuong_id),
    loai_doi_tuong,
    dia_chi_ip: dia_chi_ip || null,
    ...(chi_tiet ? { chi_tiet } : {}),
  }).catch((err) => console.error('[AuditLog Error]:', err.message));
};

// Gửi email SMTP thông báo kết quả duyệt/từ chối đơn bất đồng bộ sau khi giao dịch SQL đã commit
const notifyApplicantLeaveEmail = async ({ updatedRequest, request, type, note }) => {
  const applicant =
    updatedRequest?.nguoi_dung?.email
      ? updatedRequest.nguoi_dung
      : await NguoiDung.findByPk(request.nguoi_dung_id, { attributes: ['id', 'email', 'ho_ten'] });
  const { user: mailUser, pass: mailPass } = resolveSmtpCredentials(String(process.env.EMAIL_HOST || 'smtp.gmail.com').trim());
  if (!applicant?.email || !mailUser || !mailPass) return;

  if (type === 'approved') {
    sendLeaveApprovedEmail({
      to: applicant.email,
      fullName: applicant.ho_ten || 'Thầy/Cô',
      fromDate: request.ngay_bat_dau,
      toDate: request.ngay_ket_thuc,
      approvalNote: note,
    }).catch((mailError) => console.error('Gửi email duyệt đơn thất bại:', mailError.message));
    return;
  }

  sendLeaveRejectedEmail({
    to: applicant.email,
    fullName: applicant.ho_ten || 'Thầy/Cô',
    fromDate: request.ngay_bat_dau,
    toDate: request.ngay_ket_thuc,
    rejectionReason: note,
  }).catch((mailError) => console.error('Gửi email từ chối đơn thất bại:', mailError.message));
};

// Phê duyệt đơn 2 cấp (Khoa -> BGH) trong Distributed Lock + Transaction ACID và đồng bộ bảng công/lịch dạy khi duyệt cuối
const approveLeaveRequestDomain = async ({ id, ghi_chu_duyet, expectedVersion, so_tiet_xac_nhan, currentUser, dia_chi_ip }) => {
  const { request, currentStatus, isBghOrHrActor, currentLevel, approvalLevelLabel } =
    await loadAndValidatePendingForApprover({ id, expectedVersion, currentUser });

  const cleanNote = typeof ghi_chu_duyet === 'string' ? ghi_chu_duyet.trim() : '';
  const currentUserId = currentUser.id;
  // Quy tắc duyệt 2 cấp: đơn nghỉ trên 3 ngày bắt buộc qua Cấp 1 (Khoa) rồi chuyển tiếp lên Cấp 2 (BGH)
  const requiredLevels = Number(request.so_ngay ?? 1) > 3 ? 2 : 1;
  const isFinalApproval = isBghOrHrActor || currentLevel >= requiredLevels;
  const nextStatus = isFinalApproval ? 'approved' : 'pending_bgh';

  // Kiểm tra xung đột lịch dạy bù/đổi ca trước khi mở Transaction để tránh deadlock khóa bảng trên SQL Server
  if (isFinalApproval && ['day_bu', 'doi_ca'].includes(request.loai_don) && request.lich_trinh_id) {
    const targetSchedule = await LichTrinh.findByPk(request.lich_trinh_id);
    if (targetSchedule) {
      await validateLeaveScheduleConflict({
        targetSchedule,
        ca_thay_the_id: request.ca_thay_the_id,
        giang_vien_day_thay_id: request.giang_vien_day_thay_id,
        conflictDateStr: request.ngay_day_bu || getVietnamDateKey(request.ngay_bat_dau),
        nguoi_dung_id: request.nguoi_dung_id,
      });
    }
  }

  const updatedRequest = await withDistributedLock(`leave_user_${request.nguoi_dung_id}`, 15, () =>
    runInTransaction(async (transaction) => {
    const lockedRequest = await lockLeaveRequestForTransition(request.id, currentStatus, expectedVersion, transaction);
    // Kiểm tra lại quỹ phép năm bên trong khóa phân tán + Transaction để chống duyệt song song vượt hạn mức
    await assertSufficientAnnualLeaveQuota(lockedRequest, transaction);

    const [affectedCount] = await DonNghiPhep.update(
      {
        trang_thai: nextStatus,
        nguoi_duyet_id: currentUserId,
        thoi_gian_duyet: new Date(),
        ly_do_tu_choi: null,
      },
      { where: { id: lockedRequest.id, trang_thai: currentStatus }, transaction }
    );
    if (affectedCount !== 1) {
      throw new ServiceError(OPTIMISTIC_CONFLICT_MSG, 409, 'OPTIMISTIC_LOCK_CONFLICT');
    }

    await LichSuDuyetDon.create(
      {
        don_nghi_phep_id: request.id,
        nguoi_duyet_id: currentUserId,
        cap_duyet: approvalLevelLabel,
        hanh_dong: 'approved',
        y_kien: cleanNote || null,
        thoi_diem: new Date(),
      },
      { transaction }
    );

    if (isFinalApproval) {
      await applyMissingCheckOutApproval(request, { nguoi_thuc_hien_id: currentUserId, so_tiet_xac_nhan, transaction });
      await syncScheduleExceptionsOnApproval(request, transaction);
      await retroactiveSyncAttendanceOnApproval(request, currentUserId, transaction);
    }

    return DonNghiPhep.findByPk(request.id, { include: leaveInclude, transaction });
    })
  );

  recordLeaveAudit({
    nguoi_thuc_hien_id: currentUserId,
    hanh_dong: isFinalApproval ? 'APPROVE_LEAVE_FINAL' : `APPROVE_LEAVE_LEVEL_${currentLevel}`,
    doi_tuong_id: request.id,
    dia_chi_ip,
  });

  if (isFinalApproval && request.giang_vien_day_thay_id) {
    recordLeaveAudit({
      nguoi_thuc_hien_id: currentUserId,
      hanh_dong: 'ASSIGN_SUBSTITUTE_LECTURER',
      doi_tuong_id: request.giang_vien_day_thay_id,
      loai_doi_tuong: 'nguoi_dung',
      dia_chi_ip,
      chi_tiet: {
        don_nghi_phep_id: request.id,
        giang_vien_goc_id: request.nguoi_dung_id,
        lich_trinh_id: request.lich_trinh_id,
        ca_thay_the_id: request.ca_thay_the_id,
        ngay_bat_dau: request.ngay_bat_dau,
        ngay_ket_thuc: request.ngay_ket_thuc,
      },
    });
  }

  if (isFinalApproval) {
    await notifyApplicantLeaveEmail({ updatedRequest, request, type: 'approved', note: cleanNote });
  }

  return formatAndEmitLeaveUpdate(updatedRequest, request.nguoi_dung_id);
};

// Từ chối đơn xin phép trong Distributed Lock + Transaction ACID và lưu lịch sử duyệt kèm lý do bắt buộc
const rejectLeaveRequestDomain = async ({ id, ly_do_tu_choi, expectedVersion, currentUser, dia_chi_ip }) => {
  if (!ly_do_tu_choi || typeof ly_do_tu_choi !== 'string' || !ly_do_tu_choi.trim()) {
    throw new ServiceError('Lý do từ chối (ly_do_tu_choi) là chuỗi bắt buộc khi từ chối đơn.', 400);
  }

  const { request, currentStatus, approvalLevelLabel } = await loadAndValidatePendingForApprover({
    id,
    expectedVersion,
    currentUser,
  });

  const currentUserId = currentUser.id;
  const cleanRejectReason = ly_do_tu_choi.trim();

  const updatedRequest = await withDistributedLock(`leave_user_${request.nguoi_dung_id}`, 15, () =>
    runInTransaction(async (transaction) => {
    const lockedRequest = await lockLeaveRequestForTransition(request.id, currentStatus, expectedVersion, transaction);
    const [affectedCount] = await DonNghiPhep.update(
      {
        trang_thai: 'rejected',
        nguoi_duyet_id: currentUserId,
        thoi_gian_duyet: new Date(),
        ly_do_tu_choi: cleanRejectReason,
      },
      { where: { id: lockedRequest.id, trang_thai: currentStatus }, transaction }
    );
    if (affectedCount !== 1) {
      throw new ServiceError(OPTIMISTIC_CONFLICT_MSG, 409, 'OPTIMISTIC_LOCK_CONFLICT');
    }

    await LichSuDuyetDon.create(
      {
        don_nghi_phep_id: request.id,
        nguoi_duyet_id: currentUserId,
        cap_duyet: approvalLevelLabel,
        hanh_dong: 'rejected',
        y_kien: cleanRejectReason,
        thoi_diem: new Date(),
      },
      { transaction }
    );

    return DonNghiPhep.findByPk(request.id, { include: leaveInclude, transaction });
    })
  );

  recordLeaveAudit({
    nguoi_thuc_hien_id: currentUserId,
    hanh_dong: `REJECT_LEAVE_LEVEL_${approvalLevelLabel === 'bgh' ? 2 : 1}`,
    doi_tuong_id: request.id,
    dia_chi_ip,
  });

  await notifyApplicantLeaveEmail({ updatedRequest, request, type: 'rejected', note: cleanRejectReason });

  return formatAndEmitLeaveUpdate(updatedRequest, request.nguoi_dung_id);
};

// Hủy đơn (chỉ chính chủ) và hoàn tác bản ghi chấm công cùng ngoại lệ lịch trình trong 1 Transaction ACID
const cancelLeaveRequestDomain = async ({ id, expectedVersion, currentUser, dia_chi_ip }) => {
  if (!id || !isValidUuid(String(id))) {
    throw new ServiceError('Mã đơn (id) không hợp lệ.', 400);
  }

  const request = await DonNghiPhep.findByPk(String(id));
  if (!request) {
    throw new ServiceError('Không tìm thấy đơn xin.', 404);
  }

  assertExpectedVersion(request, expectedVersion);

  const currentUserId = String(currentUser.id);
  const isApplicant = String(request.nguoi_dung_id) === currentUserId;
  if (!isApplicant) {
    throw new ServiceError(
      'Chỉ người tạo đơn mới có quyền hủy đơn của chính mình. Cấp trên vui lòng dùng chức năng Phê duyệt hoặc Từ chối.',
      403,
      'CANCEL_UNAUTHORIZED'
    );
  }

  const currentStatus = request.trang_thai;
  if (['cancelled', 'rejected'].includes(currentStatus)) {
    throw new ServiceError(`Đơn đã ở trạng thái ${currentStatus}, không thể hủy.`, 400);
  }
  if (currentStatus === 'approved' && getVietnamDateKey(request.ngay_bat_dau) <= getVietnamDateKey(new Date())) {
    throw new ServiceError(
      'Không thể hủy đơn đã phê duyệt khi đã đến hoặc qua ngày nghỉ.',
      400,
      'CANNOT_CANCEL_PAST_APPROVED_LEAVE'
    );
  }

  const updatedRequest = await withDistributedLock(`leave_user_${request.nguoi_dung_id}`, 15, () =>
    runInTransaction(async (transaction) => {
    const lockedRequest = await lockLeaveRequestForTransition(request.id, currentStatus, expectedVersion, transaction);
    const [affectedCount] = await DonNghiPhep.update(
      {
        trang_thai: 'cancelled',
        ...(lockedRequest.loai_don === 'giai_trinh_thieu_check_out' ? { so_tiet_xac_nhan: null } : {}),
      },
      { where: { id: lockedRequest.id, trang_thai: currentStatus }, transaction }
    );
    if (affectedCount !== 1) {
      throw new ServiceError('Xung đột phiên bản: Đơn từ đã được xử lý bởi phiên khác.', 409, 'OPTIMISTIC_LOCK_CONFLICT');
    }

    const affectedLogs = await NhatKyChamCong.findAll({ where: { don_tu_id: request.id }, transaction });
    for (const log of affectedLogs) {
      await restoreAttendanceLogOnCancel(log, request, transaction);
    }
    await cleanupScheduleExceptionsOnCancel(request, transaction);

    return DonNghiPhep.findByPk(request.id, { include: leaveInclude, transaction });
    })
  );

  recordLeaveAudit({
    nguoi_thuc_hien_id: currentUserId,
    hanh_dong: 'CANCEL_LEAVE_AND_ROLLBACK',
    doi_tuong_id: request.id,
    dia_chi_ip,
  });

  return formatAndEmitLeaveUpdate(updatedRequest, request.nguoi_dung_id);
};

module.exports = {
  assertExpectedVersion,
  validateLeaveApprovalPermission,
  approveLeaveRequestDomain,
  rejectLeaveRequestDomain,
  cancelLeaveRequestDomain,
};
