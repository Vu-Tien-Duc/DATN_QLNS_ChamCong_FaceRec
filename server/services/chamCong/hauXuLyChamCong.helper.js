// Điều phối hậu xử lý SAU KHI SQL transaction đã commit (phát sự kiện realtime, ghi nhật ký kiểm toán, gửi email).
// Nguyên tắc: lỗi ở socket / audit / email không bao giờ làm hỏng kết quả chấm công đã lưu thành công.
const { NguoiDung, NhatKyKiemToan } = require('../../models');

const getDefaultSocketEmitter = () => {
  try {
    return require('../../config/socket');
  } catch {
    return {};
  }
};

const createAttendancePostProcessor = (deps = {}) => {
  const userModel = deps.NguoiDung || NguoiDung;
  const auditModel = deps.NhatKyKiemToan || NhatKyKiemToan;
  const getEmitter = deps.getSocketEmitter || getDefaultSocketEmitter;
  const logger = deps.logger || console;

  const resolveOwnerInfo = async (nguoi_dung_id, currentUser = null) => {
    if (currentUser && currentUser.don_vi_chinh_id !== undefined) {
      return currentUser;
    }
    try {
      return await userModel.findByPk(nguoi_dung_id, {
        attributes: ['id', 'ho_ten', 'ma_can_bo', 'email', 'anh_dai_dien', 'don_vi_chinh_id'],
        raw: true,
      });
    } catch {
      return currentUser || null;
    }
  };

  // Phát sự kiện realtime, cảnh báo gian lận, ghi audit và gửi email thông báo sau khi commit DB
  const publishAttendanceSideEffects = async ({
    attendanceRecord,
    nguoi_dung_id,
    currentUser = null,
    actionType = null,
    method = null,
    punchTime = new Date(),
    aiResult = null,
    evidenceRef = null,
    isFraud = false,
    fraudReason = null,
    fraudAlertType = null,
    fraudAlertDefaultMessage = 'Cảnh báo vị trí chấm công ngoài phạm vi trường.',
    emitNewPunchEvent = false,
    auditAction = null,
    auditActorId = null,
    dia_chi_ip = null,
    auditDetail = {},
    sendNotificationEmail = null,
  }) => {
    const ownerDoc = await resolveOwnerInfo(nguoi_dung_id, currentUser);

    if (typeof sendNotificationEmail === 'function' && ownerDoc?.email) {
      Promise.resolve()
        .then(() => sendNotificationEmail(ownerDoc))
        .catch(() => {});
    }

    try {
      const emitter = getEmitter() || {};
      const recordPlain = attendanceRecord?.toJSON ? attendanceRecord.toJSON() : { ...attendanceRecord };

      if (emitNewPunchEvent && typeof emitter.emitNewPunch === 'function') {
        emitter.emitNewPunch({
          id: recordPlain.id,
          nguoi_dung_id,
          ho_ten: ownerDoc?.ho_ten || 'Cán bộ',
          ma_can_bo: ownerDoc?.ma_can_bo || null,
          anh_dai_dien: ownerDoc?.anh_dai_dien || null,
          don_vi_chinh_id: ownerDoc?.don_vi_chinh_id || null,
          loai_quet: actionType,
          phuong_thuc: method,
          thoi_gian_quet: punchTime,
          trang_thai: recordPlain.trang_thai,
          do_tin_cay_ai: aiResult?.similarity ?? 1.0,
          co_gian_lan: Boolean(isFraud),
          ly_do_gian_lan: fraudReason || null,
          anh_minh_chung: evidenceRef || null,
        });
      }

      if (typeof emitter.emitAttendanceUpdate === 'function') {
        emitter.emitAttendanceUpdate({
          ...recordPlain,
          don_vi_chinh_id: ownerDoc?.don_vi_chinh_id || null,
        });
      }

      if (isFraud && fraudAlertType && typeof emitter.emitFraudAlert === 'function') {
        emitter.emitFraudAlert({
          type: fraudAlertType,
          message: fraudReason || fraudAlertDefaultMessage,
          departmentId: ownerDoc?.don_vi_chinh_id || null,
          details: { userId: nguoi_dung_id, attendanceId: recordPlain.id },
        });
      }
    } catch {}

    if (auditAction && typeof auditModel?.create === 'function') {
      Promise.resolve(
        auditModel.create({
          nguoi_thuc_hien_id: auditActorId || nguoi_dung_id,
          loai_chu_the: 'user',
          hanh_dong: auditAction,
          doi_tuong_id: String(attendanceRecord?.id || ''),
          loai_doi_tuong: 'nhat_ky_cham_cong',
          ...(dia_chi_ip ? { dia_chi_ip } : {}),
          chi_tiet: auditDetail,
        })
      ).catch((err) => logger.error(`[AuditLog Error ${auditAction}]:`, err?.message || err));
    }

    return { ownerDoc };
  };

  // Ghi vết kiểm toán khi chấm công bị chặn cứng do vượt quá ngưỡng Geofence tối đa (d > R_max)
  const recordBlockedGeofenceAudit = ({
    nguoi_dung_id,
    actionType = 'check_in',
    method = 'face_ai',
    geofenceResult = null,
    location = null,
    dia_chi_ip = null,
  }) => {
    if (!nguoi_dung_id || typeof auditModel?.create !== 'function') return;
    Promise.resolve(
      auditModel.create({
        nguoi_thuc_hien_id: nguoi_dung_id,
        loai_chu_the: 'user',
        hanh_dong: 'ATTENDANCE_OUTSIDE_GEOFENCE_BLOCKED',
        doi_tuong_id: String(nguoi_dung_id),
        loai_doi_tuong: 'nhat_ky_cham_cong',
        ...(dia_chi_ip ? { dia_chi_ip } : {}),
        chi_tiet: {
          loai_quet: actionType,
          phuong_thuc: method,
          khoang_cach_met: Number.isFinite(geofenceResult?.distance) ? Math.round(geofenceResult.distance) : null,
          ban_kinh_cho_phep_met: geofenceResult?.allowedRadius ?? null,
          nguong_chan_cung_met: geofenceResult?.hardBlockRadius ?? null,
          he_so_chan_cung: geofenceResult?.hardBlockMultiplier ?? null,
          muc_tieu: geofenceResult?.target?.name || null,
          vi_do: location?.lat ?? null,
          kinh_do: location?.lng ?? null,
          ly_do: geofenceResult?.fraudReason || null,
        },
      })
    ).catch((err) => logger.error('[AuditLog Error ATTENDANCE_OUTSIDE_GEOFENCE_BLOCKED]:', err?.message || err));
  };

  return {
    publishAttendanceSideEffects,
    recordBlockedGeofenceAudit,
  };
};

const defaultPostProcessor = createAttendancePostProcessor();

module.exports = {
  createAttendancePostProcessor,
  publishAttendanceSideEffects: defaultPostProcessor.publishAttendanceSideEffects,
  recordBlockedGeofenceAudit: defaultPostProcessor.recordBlockedGeofenceAudit,
};
