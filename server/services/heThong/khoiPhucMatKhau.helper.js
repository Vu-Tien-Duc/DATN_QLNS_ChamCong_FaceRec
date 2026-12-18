// Xử lý gửi OTP quên mật khẩu và đặt lại mật khẩu tài khoản.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { NguoiDung, XacThucOtp, MaLamMoi, NhatKyKiemToan } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { redisDel } = require('../../config/redis');
const { transporter } = require('../../config/mailer');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  UNIFIED_OTP_ERROR_MESSAGE,
  hashToken,
  otpCooldownMap,
  OTP_COOLDOWN_PREFIX,
  revokeUserGraceTokens,
  escapeHtml,
  checkAndMarkOtpCooldown,
} = require('./phienVaKhoaXacThuc.helper');

// Gửi mã OTP đặt lại mật khẩu qua email
const forgotPassword = async ({ email, ip }) => {
  if (!email || !String(email).trim()) {
    throw new ServiceError('Email là bắt buộc.', 400);
  }

  const cleanEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new ServiceError('Định dạng email không hợp lệ.', 400, 'INVALID_EMAIL_FORMAT');
  }

  const user = await NguoiDung.findOne({ where: { email: cleanEmail } });
  if (!user) {
    throw new ServiceError('Email này không tồn tại trong hệ thống tài khoản.', 404, 'EMAIL_NOT_FOUND');
  }
  if (user.kich_hoat === false || user.trang_thai_lam_viec === 'da_nghi_viec') {
    throw new ServiceError('Tài khoản liên kết với email này đang bị khóa hoặc đã nghỉ việc.', 403, 'ACCOUNT_INACTIVE');
  }

  const emailHash = hashToken(cleanEmail);
  const waitSeconds = await checkAndMarkOtpCooldown(emailHash);
  if (waitSeconds > 0) {
    throw new ServiceError(`Vui lòng đợi ${waitSeconds} giây trước khi yêu cầu mã OTP mới.`, 429);
  }

  // Sinh mã OTP 6 chữ số ngẫu nhiên an toàn mật mã (CSPRNG) và chỉ lưu bản băm SHA-256 vào CSDL
  const rawOtp = crypto.randomInt(100000, 1000000).toString();
  const hashedOtp = hashToken(rawOtp);
  const safeFullName = escapeHtml(user.ho_ten || 'Giảng viên');
  const senderEmail = (process.env.EMAIL_USER || process.env.MAIL_USER || 'no-reply@uni.edu.vn').trim();

  const mailOptions = {
    from: process.env.EMAIL_FROM || `"QLNS & Chấm Công Đại Học" <${senderEmail}>`,
    to: user.email,
    subject: '[QLNS] Mã OTP xác thực đặt lại mật khẩu',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #2563eb; text-align: center;">Yêu Cầu Đặt Lại Mật Khẩu</h2>
        <p>Kính gửi Thầy/Cô <strong>${safeFullName}</strong>,</p>
        <p>Hệ thống nhận được yêu cầu đặt lại mật khẩu cho tài khoản liên kết với địa chỉ email này.</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #1e40af; background: #eff6ff; padding: 12px 24px; border-radius: 8px; border: 1px dashed #3b82f6;">${rawOtp}</span>
        </div>
        <p>Mã xác thực có hiệu lực trong vòng <strong>10 phút</strong>.</p>
      </div>
    `,
  };

  await runInTransaction(async (transaction) => {
    await XacThucOtp.update(
      { da_su_dung: true },
      { where: { nguoi_dung_id: user.id, loai_otp: 'forgot_password', da_su_dung: false }, transaction }
    );

    await XacThucOtp.create(
      {
        nguoi_dung_id: user.id,
        loai_otp: 'forgot_password',
        ma_otp: hashedOtp,
        het_han_luc: new Date(Date.now() + 10 * 60 * 1000),
        so_lan_thu: 0,
        da_su_dung: false,
        gui_luc: new Date(),
      },
      { transaction }
    );
  });

  // Gửi email OTP sau khi DB transaction đã commit để không giữ connection lock khi SMTP chậm
  try {
    await transporter.sendMail(mailOptions);
  } catch (err) {
    console.error('[Email OTP Error]:', err.message);
    otpCooldownMap.delete(emailHash);
    await redisDel(`${OTP_COOLDOWN_PREFIX}${emailHash}`).catch(() => {});
    await XacThucOtp.update(
      { da_su_dung: true },
      { where: { nguoi_dung_id: user.id, loai_otp: 'forgot_password', ma_otp: hashedOtp, da_su_dung: false } }
    ).catch(() => {});
    const devDetail =
      process.env.NODE_ENV === 'production'
        ? ''
        : ` (${err.message || 'Lỗi kết nối SMTP'})`;
    throw new ServiceError(
      `Không thể gửi email xác thực OTP lúc này${devDetail}. Vui lòng kiểm tra cấu hình SMTP hoặc thử lại sau.`,
      503,
      'EMAIL_OTP_SEND_FAILED'
    );
  }

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: user.id,
    loai_chu_the: 'user',
    hanh_dong: 'FORGOT_PASSWORD_OTP_SENT',
    doi_tuong_id: String(user.id),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip: ip || null,
    chi_tiet: { email: user.email },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return {
    success: true,
    message: 'Mã OTP khôi phục mật khẩu đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư (kể cả Spam/Thư rác).',
  };
};

// Xác thực OTP và đặt lại mật khẩu mới
const resetPassword = async ({ email, ma_otp, newPassword, ip }) => {
  if (!email || !String(email).trim()) {
    throw new ServiceError('Email là bắt buộc.', 400);
  }
  if (!ma_otp || !String(ma_otp).trim()) {
    throw new ServiceError('Mã OTP là bắt buộc.', 400);
  }
  if (!newPassword || String(newPassword).length < 6) {
    throw new ServiceError('Mật khẩu mới phải có ít nhất 6 ký tự.', 400);
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanOtp = String(ma_otp).trim();
  const MAX_ATTEMPTS = 5;

  const txResult = await runInTransaction(async (transaction) => {
    const user = await NguoiDung.scope('withPassword').findOne({
      where: { email: cleanEmail },
      transaction,
    });
    if (!user || user.kich_hoat === false || user.trang_thai_lam_viec === 'da_nghi_viec') {
      return { ok: false, statusCode: 400, message: UNIFIED_OTP_ERROR_MESSAGE };
    }

    const otpDoc = await XacThucOtp.findOne({
      where: { nguoi_dung_id: user.id, loai_otp: 'forgot_password', da_su_dung: false },
      order: [['tao_luc', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!otpDoc) {
      return { ok: false, statusCode: 400, message: UNIFIED_OTP_ERROR_MESSAGE };
    }

    if ((otpDoc.so_lan_thu || 0) >= MAX_ATTEMPTS) {
      otpDoc.da_su_dung = true;
      await otpDoc.save({ transaction });
      return { ok: false, statusCode: 400, message: UNIFIED_OTP_ERROR_MESSAGE };
    }

    if (!otpDoc.het_han_luc || new Date() > new Date(otpDoc.het_han_luc)) {
      otpDoc.da_su_dung = true;
      await otpDoc.save({ transaction });
      return { ok: false, statusCode: 400, message: UNIFIED_OTP_ERROR_MESSAGE };
    }

    // So khớp bản băm OTP bằng crypto.timingSafeEqual (chống Timing Attack) và tự hủy sau 5 lần nhập sai
    const hashedInputBuf = crypto.createHash('sha256').update(cleanOtp).digest();
    const storedOtpBuf = Buffer.from(String(otpDoc.ma_otp || ''), 'hex');
    const isOtpMatch =
      storedOtpBuf.length === hashedInputBuf.length &&
      crypto.timingSafeEqual(storedOtpBuf, hashedInputBuf);

    if (!isOtpMatch) {
      const nextAttempts = (otpDoc.so_lan_thu || 0) + 1;
      otpDoc.so_lan_thu = nextAttempts;
      if (nextAttempts >= MAX_ATTEMPTS) {
        otpDoc.da_su_dung = true;
      }
      await otpDoc.save({ transaction });
      return { ok: false, statusCode: 400, message: UNIFIED_OTP_ERROR_MESSAGE };
    }

    const isSameAsCurrent = user.mat_khau_ma_hoa ? await bcrypt.compare(newPassword, user.mat_khau_ma_hoa) : false;
    if (isSameAsCurrent) {
      return { ok: false, statusCode: 400, message: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.' };
    }

    const salt = await bcrypt.genSalt(10);
    user.mat_khau_ma_hoa = await bcrypt.hash(newPassword, salt);
    user.doi_mat_khau_luc = new Date();
    user.phien_ban_token = (user.phien_ban_token || 1) + 1;
    await user.save({ transaction });

    otpDoc.da_su_dung = true;
    await otpDoc.save({ transaction });

    await MaLamMoi.destroy({
      where: { nguoi_dung_id: user.id },
      transaction,
    });

    return { ok: true, userId: user.id, email: user.email };
  });

  if (!txResult.ok) {
    throw new ServiceError(txResult.message, txResult.statusCode);
  }

  await revokeUserGraceTokens(txResult.userId);

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: txResult.userId,
    loai_chu_the: 'user',
    hanh_dong: 'PASSWORD_RESET_SUCCESS',
    doi_tuong_id: String(txResult.userId),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip: ip || null,
    chi_tiet: { email: txResult.email },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return {
    message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
  };
};

module.exports = { forgotPassword, resetPassword };
