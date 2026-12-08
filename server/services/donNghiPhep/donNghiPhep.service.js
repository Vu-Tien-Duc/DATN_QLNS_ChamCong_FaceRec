// Điều phối tạo đơn nghỉ phép / dạy bù / đổi ca / giải trình công và facade tương thích ngược cho phân hệ đơn từ.
const { DonNghiPhep, NguoiDung, HoSoCanBo, NhatKyKiemToan } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { isValidUuid } = require('../../utils/hoTroSequelize');
const { UNIT_LEADER_ROLES, hasAnyActiveRole } = require('../../utils/vaiTro.utils');
const { withDistributedLock } = require('../../utils/khoaPhanTan');
const {
  ServiceError,
  calculateLeaveDays,
  getHolidayDateSet,
  getLeaveStatsByYear,
  formatLeaveRequestDoc,
  leaveInclude,
} = require('./tinhPhepNam.helper');
const {
  SCHEDULE_CHANGE_TYPES,
  validateBaseLeaveDates,
  validateMissingCheckoutExplanation,
  validateScheduleChangeRule,
  validateSubstituteLecturerRule,
  resolveLeaveAttachment,
  assertNoOverlappingLeaveInTx,
  assertAnnualLeaveQuotaInTx,
  assertPureLecturerHasTeachingScheduleInRange,
} = require('./quyTacTaoDon.helper');
const truyVanDonService = require('./truyVanDonNghiPhep.service');
const pheDuyetDonService = require('./pheDuyetDon.service');

// Tạo mới đơn nghỉ phép, dạy bù, đổi ca hoặc giải trình công (khóa phân tán + transaction nguyên tử + audit/socket sau commit)
const createLeaveRequestDomain = async ({
  loai_don,
  ly_do,
  ngay_bat_dau,
  ngay_ket_thuc,
  so_tiet_nghi,
  ca_thay_the_id,
  giang_vien_day_thay_id,
  tep_dinh_kem,
  file,
  lich_trinh_id,
  ngay_day_bu,
  isHalfDay,
  nhat_ky_id,
  currentUser,
}) => {
  const userId = currentUser?.id;
  const lockKey = `leave_submit:${userId}`;

  try {
    return await withDistributedLock(
      lockKey,
      20,
      async () => {
        if (hasAnyActiveRole(currentUser, ['admin'])) {
          throw new ServiceError(
            'Quản trị viên (Admin) phụ trách quản trị và xét duyệt đơn toàn trường, không áp dụng nộp đơn xin nghỉ phép cá nhân.',
            403,
            'ADMIN_CANNOT_CREATE_LEAVE'
          );
        }

        const {
          canonicalType,
          start,
          end,
          startKey,
          endKey,
          todayKey,
          minPastKey,
          normalizedReason,
          isTimeOffLeaveType,
        } = validateBaseLeaveDates({
          loai_don,
          ly_do,
          ngay_bat_dau,
          ngay_ket_thuc,
          isHalfDay,
        });

        let matchedMissingCheckoutLog = null;
        if (canonicalType === 'giai_trinh_thieu_check_out') {
          matchedMissingCheckoutLog = await validateMissingCheckoutExplanation({
            userId,
            nhat_ky_id,
            minPastKey,
            todayKey,
          });
        }

        let validScheduleId = lich_trinh_id && isValidUuid(String(lich_trinh_id)) ? String(lich_trinh_id) : null;
        if (canonicalType === 'giai_trinh_thieu_check_out' && matchedMissingCheckoutLog?.lich_trinh_id && !validScheduleId) {
          validScheduleId = String(matchedMissingCheckoutLog.lich_trinh_id);
        }
        const validSubstituteShiftId =
          ca_thay_the_id && isValidUuid(String(ca_thay_the_id)) ? String(ca_thay_the_id) : null;
        const validSubstituteLecturerId =
          giang_vien_day_thay_id && isValidUuid(String(giang_vien_day_thay_id))
            ? String(giang_vien_day_thay_id)
            : null;
        const parsedLeavePeriods = Math.max(0, parseInt(so_tiet_nghi, 10) || 0);

        let makeupDateStr = null;
        if (SCHEDULE_CHANGE_TYPES.includes(canonicalType)) {
          const scheduleCheck = await validateScheduleChangeRule({
            canonicalType,
            userId,
            validScheduleId,
            validSubstituteShiftId,
            validSubstituteLecturerId,
            ngay_day_bu,
            startKey,
            todayKey,
          });
          makeupDateStr = scheduleCheck.makeupDateStr;
        } else {
          await validateSubstituteLecturerRule({ userId, validSubstituteLecturerId });
        }

        const finalAttachmentUrl = await resolveLeaveAttachment({ file, tep_dinh_kem, userId });

        const holidaySet = await getHolidayDateSet(start, end);
        const serverCalculatedDays = calculateLeaveDays(start, end, Boolean(isHalfDay), holidaySet);
        if (isTimeOffLeaveType && serverCalculatedDays <= 0) {
          throw new ServiceError(
            'Khoảng thời gian xin nghỉ chỉ rơi vào Chủ nhật hoặc ngày nghỉ lễ (0 ngày làm việc).',
            400,
            'ZERO_LEAVE_DAYS'
          );
        }

        const isLeadership = hasAnyActiveRole(currentUser, UNIT_LEADER_ROLES);
        const initialStatus = isLeadership ? 'pending_bgh' : 'pending';

        let applicantInfo = null;
        const leaveRequest = await runInTransaction(async (transaction) => {
          const user = await NguoiDung.findByPk(userId, {
            include: [{ model: HoSoCanBo, as: 'ho_so', attributes: ['han_muc_phep_nam', 'loai_nhan_su'] }],
            transaction,
          });
          if (!user) {
            throw new ServiceError('Không tìm thấy người dùng gửi đơn.', 404);
          }
          applicantInfo = {
            don_vi_chinh_id: user.don_vi_chinh_id,
            ho_ten: user.ho_ten,
          };

          await assertNoOverlappingLeaveInTx({
            userId,
            canonicalType,
            isTimeOffLeaveType,
            validScheduleId,
            startKey,
            endKey,
            transaction,
          });

          if (isTimeOffLeaveType) {
            await assertPureLecturerHasTeachingScheduleInRange({
              userId,
              userRole: user.vai_tro_chinh,
              loaiNhanSu: user.ho_so?.loai_nhan_su,
              startKey,
              endKey,
              holidaySet,
              transaction,
            });
          }

          if (canonicalType === 'nghi_phep') {
            const quota = user.ho_so?.han_muc_phep_nam !== undefined ? Number(user.ho_so.han_muc_phep_nam) : 12;
            await assertAnnualLeaveQuotaInTx({
              userId,
              quota,
              start,
              end,
              startKey,
              endKey,
              isHalfDay,
              holidaySet,
              transaction,
            });
          }

          return DonNghiPhep.create(
            {
              nguoi_dung_id: userId,
              loai_don: canonicalType,
              ly_do: normalizedReason,
              ngay_bat_dau: startKey,
              ngay_ket_thuc: endKey,
              so_ngay: serverCalculatedDays,
              so_tiet_nghi: parsedLeavePeriods,
              lich_trinh_id: validScheduleId,
              ca_thay_the_id: validSubstituteShiftId,
              giang_vien_day_thay_id: validSubstituteLecturerId,
              ngay_day_bu: makeupDateStr,
              tep_dinh_kem: finalAttachmentUrl,
              trang_thai: initialStatus,
              nhat_ky_id:
                canonicalType === 'giai_trinh_thieu_check_out' && nhat_ky_id && isValidUuid(String(nhat_ky_id))
                  ? String(nhat_ky_id)
                  : null,
            },
            { transaction }
          );
        });

        const persistedRequest = await DonNghiPhep.findByPk(leaveRequest.id, { include: leaveInclude });
        const createdDoc = formatLeaveRequestDoc(persistedRequest || leaveRequest);

        NhatKyKiemToan?.create?.({
          nguoi_thuc_hien_id: userId,
          loai_chu_the: 'user',
          hanh_dong: 'CREATE_LEAVE_REQUEST',
          doi_tuong_id: String(leaveRequest.id),
          loai_doi_tuong: 'don_nghi_phep',
          chi_tiet: {
            loai_don: canonicalType,
            ngay_bat_dau: startKey,
            ngay_ket_thuc: endKey,
            so_ngay: serverCalculatedDays,
            trang_thai: initialStatus,
          },
        })?.catch?.((err) => console.error('[AuditLog Error CREATE_LEAVE_REQUEST]:', err.message));

        try {
          const { emitLeaveRequestUpdate } = require('../../config/socket');
          emitLeaveRequestUpdate({
            ...createdDoc,
            nguoi_dung_id: userId,
            don_vi_chinh_id: applicantInfo?.don_vi_chinh_id || null,
            ho_ten_nguoi_tao: applicantInfo?.ho_ten || null,
          });
        } catch {}

        return createdDoc;
      },
      { throwOnBusy: true, logPrefix: '[LeaveSubmit]' }
    );
  } catch (error) {
    if (error?.code === 'DISTRIBUTED_LOCK_BUSY') {
      throw new ServiceError(
        'Yêu cầu nộp đơn xin nghỉ của bạn đang được xử lý. Vui lòng không nhấn nút gửi liên tục.',
        429,
        'CONCURRENT_SUBMISSION_BLOCKED'
      );
    }
    if (error instanceof ServiceError) throw error;
    if (
      error.name === 'SequelizeUniqueConstraintError' ||
      error?.parent?.number === 2627 ||
      error?.parent?.number === 2601
    ) {
      throw new ServiceError(
        'Bạn đã có một đơn nghỉ trùng lặp thời gian đang chờ duyệt hoặc đã duyệt trong hệ thống.',
        409,
        'DUPLICATE_LEAVE_REQUEST'
      );
    }
    throw error;
  }
};

module.exports = {
  ServiceError,
  calculateLeaveDays,
  getLeaveStatsByYear,
  createLeaveRequestDomain,
  ...truyVanDonService,
  ...pheDuyetDonService,
};
