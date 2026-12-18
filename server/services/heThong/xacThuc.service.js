// Xử lý đăng nhập, xoay vòng Refresh Token, đăng xuất, đổi mật khẩu, ảnh đại diện và OTP quên mật khẩu.
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const { Op } = require('sequelize');
const {
  NguoiDung,
  HoSoCanBo,
  PhongBan,
  VaiTroNguoiDung,
  MauKhuonMat,
  MaLamMoi,
  NhatKyKiemToan,
} = require('../../models');
const { revokeToken } = require('../../utils/thuHoiToken');
const { runInTransaction } = require('../../utils/giaoDichDb');
const minioStorage = require('../../config/minio');
const { getGraceToken, setGraceToken, deleteGraceToken } = require('../../config/redis');
const { disconnectUserSockets } = require('../../config/socket');
const { invalidateAuthUserCache } = require('../../middlewares/xacThuc.middleware');
const { normalizeSafeAvatarUrl } = require('./taiTep.service');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  hashToken,
  DUMMY_BCRYPT_HASH,
  MAX_AVATAR_BYTES,
  getJwtSecret,
  detectImageSignature,
  loginFailureMap,
  otpCooldownMap,
  checkUserLoginLockout,
  recordUserLoginFailure,
  clearUserLoginFailures,
  rotationGraceCache,
  revokeUserGraceTokens,
  isGraceItemRevoked,
  generateAccessToken,
  generateRefreshToken,
  formatUserResponse,
} = require('./phienVaKhoaXacThuc.helper');
const { forgotPassword, resetPassword } = require('./khoiPhucMatKhau.helper');

// Đăng nhập hệ thống
const login = async ({ email, password, ip, userAgent }) => {
  if (!email || !password) {
    throw new ServiceError('Vui lòng nhập đầy đủ email và mật khẩu.', 400);
  }

  const inputStr = email.trim();
  const normalizedEmail = inputStr.toLowerCase();

  const user = await NguoiDung.scope('withPassword').findOne({
    where: {
      [Op.or]: [
        { email: normalizedEmail },
        { ma_can_bo: inputStr.toUpperCase() },
      ],
    },
    include: [
      {
        model: PhongBan,
        as: 'don_vi_chinh',
        attributes: ['id', 'ten_phong_ban', 'loai_don_vi', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      },
      {
        model: HoSoCanBo,
        as: 'ho_so',
      },
      {
        model: VaiTroNguoiDung,
        as: 'danh_sach_vai_tro',
        attributes: ['id', 'ma_vai_tro', 'don_vi_id', 'pham_vi', 'duoc_uy_quyen', 'tu_ngay', 'den_ngay'],
        include: [{ model: PhongBan, as: 'don_vi', attributes: ['id', 'ten_phong_ban', 'loai_don_vi'] }],
      },
    ],
  });

  if (!user) {
    // So khớp bcrypt giả khi không có user để đồng nhất thời gian phản hồi, chống Timing Attack dò email
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new ServiceError('Tài khoản hoặc mật khẩu không chính xác.', 401);
  }

  if (await checkUserLoginLockout(user.id)) {
    throw new ServiceError(
      'Tài khoản này đã đăng nhập sai quá số lần quy định (5 lần). Vui lòng thử lại sau 15 phút để đảm bảo an toàn.',
      429,
      'AUTH_RATE_LIMIT_EXCEEDED'
    );
  }

  // So khớp mật khẩu trước khi báo trạng thái khóa/nghỉ việc để chống dò tài khoản (enumeration)
  const isMatch = user.mat_khau_ma_hoa
    ? await bcrypt.compare(password, user.mat_khau_ma_hoa)
    : await bcrypt.compare(password, DUMMY_BCRYPT_HASH).then(() => false);
  if (!isMatch) {
    await recordUserLoginFailure(user.id);
    throw new ServiceError('Tài khoản hoặc mật khẩu không chính xác.', 401);
  }

  const isUserActive = user.kich_hoat !== false && user.trang_thai_lam_viec !== 'da_nghi_viec';
  if (!isUserActive) {
    throw new ServiceError('Tài khoản của bạn đã bị vô hiệu hóa hoặc tạm khóa. Vui lòng liên hệ Ban Quản trị – Hành chính.', 403);
  }

  // Single Active Session (Phương án A): tăng phiên bản token & thu hồi toàn bộ phiên trên thiết bị cũ
  const nextTokenVersion = (Number(user.phien_ban_token) || 1) + 1;
  user.phien_ban_token = nextTokenVersion;

  const token = generateAccessToken(user);
  const { tokenString: refreshTokenString, tokenFamily } = generateRefreshToken(user);

  const expiresDays = parseInt(process.env.REFRESH_TOKEN_EXPIRES_DAYS || '7', 10);
  const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000);

  await runInTransaction(async (transaction) => {
    await MaLamMoi.destroy({ where: { nguoi_dung_id: user.id }, transaction });
    await NguoiDung.update(
      { lan_dang_nhap_cuoi: new Date(), phien_ban_token: nextTokenVersion },
      { where: { id: user.id }, transaction }
    );
    await MaLamMoi.create(
      {
        chuoi_token: hashToken(refreshTokenString),
        ma_nhom_token: tokenFamily,
        nguoi_dung_id: user.id,
        dia_chi_ip: ip || null,
        thiet_bi: userAgent || null,
        het_han_luc: expiresAt,
      },
      { transaction }
    );
  });

  const [, , faceTemplate] = await Promise.all([
    clearUserLoginFailures(user.id),
    revokeUserGraceTokens(user.id).catch(() => {}),
    MauKhuonMat.findOne({
      where: { nguoi_dung_id: user.id, mac_dinh: true },
      attributes: ['ngay_dang_ky', 'so_luong_mau', 'anh_dai_dien', 'mo_hinh_ai', 'so_chieu_vector', 'mac_dinh', 'trang_thai'],
    }).catch(() => null),
  ]);

  invalidateAuthUserCache(user.id);
  disconnectUserSockets(
    user.id,
    'Tài khoản của bạn vừa được đăng nhập từ thiết bị hoặc trình duyệt khác.'
  );

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: user.id,
    loai_chu_the: 'user',
    hanh_dong: 'LOGIN',
    doi_tuong_id: String(user.id),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip: ip || null,
    chi_tiet: { email: user.email, role: user.vai_tro_chinh },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return {
    token,
    refreshToken: refreshTokenString,
    user: formatUserResponse(user, faceTemplate),
  };
};

// Làm mới Access Token và xoay vòng Refresh Token (có grace period 15 giây)
const refreshToken = async ({ ma_lam_moi, ip, userAgent }) => {
  const incomingToken = ma_lam_moi;
  if (!incomingToken) {
    throw new ServiceError('Vui lòng cung cấp refreshToken qua Cookie hoặc Request Body.', 400);
  }

  const incomingHash = hashToken(incomingToken);

  const readGraceItem = async () => {
    let item = (await getGraceToken(incomingHash)) || (await getGraceToken(incomingToken));
    if (!item) {
      item = rotationGraceCache.get(incomingHash) || rotationGraceCache.get(incomingToken);
    }
    if (item && item.expiresAt > Date.now() && !(await isGraceItemRevoked(item))) {
      return item;
    }
    return null;
  };

  const initialGraceItem = await readGraceItem();
  if (initialGraceItem) {
    return {
      accessToken: initialGraceItem.newAccessToken,
      refreshToken: initialGraceItem.newRefreshTokenString,
    };
  }

  let graceStoredInTx = false;
  let txResult;
  try {
    txResult = await runInTransaction(async (transaction) => {
      // Khóa bi quan (SELECT FOR UPDATE) bản ghi Refresh Token trong Transaction để xoay vòng nguyên tử
      const tokenDoc = await MaLamMoi.findOne({
        where: { chuoi_token: incomingHash },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!tokenDoc) {
        throw new ServiceError('Refresh token không hợp lệ hoặc đã bị hủy.', 403);
      }

      const tokenFamily = tokenDoc.ma_nhom_token;
      const userId = tokenDoc.nguoi_dung_id;

      if (tokenDoc.da_su_dung) {
        const usedAtTime = tokenDoc.thoi_diem_su_dung;
        const elapsedMs = usedAtTime ? Date.now() - new Date(usedAtTime).getTime() : Infinity;
        // Đọc lại grace cache bên trong transaction sau khi giành khóa để tránh race condition đa request
        const txGraceItem = await readGraceItem();
        if (elapsedMs <= 15000 && txGraceItem) {
          return { outcome: 'grace', graceItem: txGraceItem };
        }
        return { outcome: 'replay', tokenFamily, userId };
      }

      if (tokenDoc.het_han_luc && new Date(tokenDoc.het_han_luc).getTime() < Date.now()) {
        throw new ServiceError('Refresh token đã hết hạn.', 403);
      }

      const user = await NguoiDung.findByPk(userId, {
        include: [
          {
            model: VaiTroNguoiDung,
            as: 'danh_sach_vai_tro',
            attributes: ['id', 'ma_vai_tro', 'don_vi_id', 'pham_vi', 'duoc_uy_quyen', 'tu_ngay', 'den_ngay'],
            include: [{ model: PhongBan, as: 'don_vi', attributes: ['id', 'ten_phong_ban', 'loai_don_vi'] }],
          },
        ],
        transaction,
      });
      if (!user || user.kich_hoat === false || user.trang_thai_lam_viec === 'da_nghi_viec') {
        throw new ServiceError('Tài khoản người dùng không còn tồn tại hoặc đã bị khóa.', 401);
      }

      tokenDoc.da_su_dung = true;
      tokenDoc.thoi_diem_su_dung = new Date();
      await tokenDoc.save({ transaction });

      const newAccessToken = generateAccessToken(user);
      const { tokenString: newRefreshTokenString } = generateRefreshToken(user, tokenFamily);

      const expiresDays = parseInt(process.env.REFRESH_TOKEN_EXPIRES_DAYS || '7', 10);
      const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000);

      await MaLamMoi.create(
        {
          chuoi_token: hashToken(newRefreshTokenString),
          ma_nhom_token: tokenFamily,
          nguoi_dung_id: user.id,
          dia_chi_ip: ip || null,
          thiet_bi: userAgent || null,
          het_han_luc: expiresAt,
        },
        { transaction }
      );

      const graceData = {
        userId: String(user.id),
        createdAt: Date.now(),
        newAccessToken,
        newRefreshTokenString,
        expiresAt: Date.now() + 15000,
      };
      rotationGraceCache.set(incomingHash, graceData);
      await setGraceToken(incomingHash, graceData, 15).catch(() => {});
      graceStoredInTx = true;

      return { outcome: 'rotated', newAccessToken, newRefreshTokenString };
    });
  } catch (err) {
    if (graceStoredInTx) {
      rotationGraceCache.delete(incomingHash);
      await deleteGraceToken(incomingHash).catch(() => {});
    }
    throw err;
  }

  if (txResult.outcome === 'grace') {
    return {
      accessToken: txResult.graceItem.newAccessToken,
      refreshToken: txResult.graceItem.newRefreshTokenString,
    };
  }

  // Phát hiện tái sử dụng Refresh Token (Replay Attack): thu hồi toàn bộ họ tokenFamily và ép đăng nhập lại
  if (txResult.outcome === 'replay') {
    const { tokenFamily, userId } = txResult;
    await revokeUserGraceTokens(userId, incomingToken);

    if (tokenFamily) {
      await MaLamMoi.destroy({ where: { ma_nhom_token: tokenFamily } });
    } else if (userId) {
      await MaLamMoi.destroy({ where: { nguoi_dung_id: userId } });
    }

    if (userId) {
      await NguoiDung.increment('phien_ban_token', { by: 1, where: { id: userId } });
    }

    NhatKyKiemToan.create({
      nguoi_thuc_hien_id: userId,
      loai_chu_the: 'user',
      hanh_dong: 'REPLAY_ATTACK_DETECTED',
      doi_tuong_id: String(userId),
      loai_doi_tuong: 'nguoi_dung',
      dia_chi_ip: ip || null,
      chi_tiet: { tokenFamily, warning: 'Phát hiện tái sử dụng Refresh Token! Toàn bộ phiên liên quan đã bị thu hồi.' },
    }).catch((err) => console.error('[AuditLog Error]:', err.message));

    throw new ServiceError(
      'Cảnh báo an ninh: Phát hiện Refresh Token đã qua sử dụng. Toàn bộ phiên đăng nhập đã bị vô hiệu hóa để bảo vệ an toàn danh tính.',
      403,
      'REFRESH_TOKEN_REUSE_DETECTED'
    );
  }

  return {
    accessToken: txResult.newAccessToken,
    refreshToken: txResult.newRefreshTokenString,
  };
};

// Đăng xuất và thu hồi token hiện tại
const logout = async ({ ma_lam_moi, accessToken, nguoi_dung_id }) => {
  let effectiveUserId = nguoi_dung_id || null;

  if (accessToken) {
    const decoded = jwt.decode(accessToken);
    const expiresAtMs = decoded && typeof decoded.exp === 'number' ? decoded.exp * 1000 : undefined;
    revokeToken(accessToken, expiresAtMs);

    if (!effectiveUserId) {
      try {
        const verified = jwt.verify(accessToken, getJwtSecret(), { ignoreExpiration: true });
        if (verified?.id) {
          effectiveUserId = verified.id;
        }
      } catch {}
    }
  }

  if (ma_lam_moi) {
    const tokenHash = hashToken(ma_lam_moi);
    const tokenDoc = await MaLamMoi.findOne({
      where: { chuoi_token: tokenHash },
      attributes: ['id', 'nguoi_dung_id', 'ma_nhom_token'],
    }).catch(() => null);
    if (!effectiveUserId && tokenDoc?.nguoi_dung_id) {
      effectiveUserId = tokenDoc.nguoi_dung_id;
    }
    // Xóa bản ghi refresh token khi đăng xuất chủ động để không gây nhầm lẫn Replay Attack
    if (tokenDoc?.ma_nhom_token) {
      await MaLamMoi.destroy({ where: { ma_nhom_token: tokenDoc.ma_nhom_token } });
    } else {
      await MaLamMoi.destroy({ where: { chuoi_token: tokenHash } });
    }
  }

  await revokeUserGraceTokens(effectiveUserId, ma_lam_moi);
  if (effectiveUserId) {
    disconnectUserSockets(effectiveUserId);
  }

  if (effectiveUserId) {
    NhatKyKiemToan.create({
      nguoi_thuc_hien_id: effectiveUserId,
      loai_chu_the: 'user',
      hanh_dong: 'LOGOUT',
      doi_tuong_id: String(effectiveUserId),
      loai_doi_tuong: 'nguoi_dung',
      chi_tiet: { message: 'Đăng xuất thành công, token đã bị thu hồi.' },
    }).catch((err) => console.error('[AuditLog Error]:', err.message));
  }

  return { message: 'Đăng xuất thành công.' };
};

// Lấy thông tin tài khoản hiện tại
const getMe = async (nguoi_dung_id) => {
  const user = await NguoiDung.findByPk(nguoi_dung_id, {
    include: [
      {
        model: PhongBan,
        as: 'don_vi_chinh',
        attributes: ['id', 'ten_phong_ban', 'loai_don_vi', 'vi_do', 'kinh_do', 'ban_kinh_met'],
      },
      {
        model: HoSoCanBo,
        as: 'ho_so',
      },
      {
        model: VaiTroNguoiDung,
        as: 'danh_sach_vai_tro',
        attributes: ['id', 'ma_vai_tro', 'don_vi_id', 'pham_vi', 'duoc_uy_quyen', 'tu_ngay', 'den_ngay'],
        include: [{ model: PhongBan, as: 'don_vi', attributes: ['id', 'ten_phong_ban', 'loai_don_vi'] }],
      },
    ],
  });

  if (!user) {
    throw new ServiceError('Không tìm thấy thông tin người dùng.', 404);
  }

  const template = await MauKhuonMat.findOne({
    where: { nguoi_dung_id: user.id, mac_dinh: true },
    attributes: ['ngay_dang_ky', 'so_luong_mau', 'anh_dai_dien', 'mo_hinh_ai', 'so_chieu_vector', 'mac_dinh', 'trang_thai'],
  });

  return formatUserResponse(user, template);
};

// Đổi mật khẩu tài khoản
const changePassword = async ({ nguoi_dung_id, currentPassword, newPassword, ip }) => {
  if (!currentPassword || !newPassword) {
    throw new ServiceError('Vui lòng cung cấp mật khẩu cũ và mật khẩu mới.', 400);
  }
  if (newPassword.length < 6) {
    throw new ServiceError('Mật khẩu mới phải có ít nhất 6 ký tự.', 400);
  }

  const user = await NguoiDung.scope('withPassword').findByPk(nguoi_dung_id);
  if (!user) {
    throw new ServiceError('Không tìm thấy người dùng.', 404);
  }

  const isMatch = user.mat_khau_ma_hoa ? await bcrypt.compare(currentPassword, user.mat_khau_ma_hoa) : false;
  if (!isMatch) {
    throw new ServiceError('Mật khẩu hiện tại không chính xác.', 400);
  }

  const isSameAsCurrent = user.mat_khau_ma_hoa ? await bcrypt.compare(newPassword, user.mat_khau_ma_hoa) : false;
  if (isSameAsCurrent) {
    throw new ServiceError('Mật khẩu mới không được trùng với mật khẩu hiện tại.', 400);
  }

  const salt = await bcrypt.genSalt(10);
  const hashedNewPassword = await bcrypt.hash(newPassword, salt);

  await runInTransaction(async (transaction) => {
    user.mat_khau_ma_hoa = hashedNewPassword;
    user.doi_mat_khau_luc = new Date();
    user.phien_ban_token = (user.phien_ban_token || 1) + 1;
    await user.save({ transaction });

    // Xóa toàn bộ refresh token cũ để không gây Replay Attack giả nếu thiết bị cũ gọi refresh
    await MaLamMoi.destroy({
      where: { nguoi_dung_id: user.id },
      transaction,
    });
  });

  await revokeUserGraceTokens(user.id);
  disconnectUserSockets(user.id);

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: user.id,
    loai_chu_the: 'user',
    hanh_dong: 'CHANGE_PASSWORD',
    doi_tuong_id: String(user.id),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip: ip || null,
    chi_tiet: { message: 'Đổi mật khẩu thành công. Đã thu hồi toàn bộ phiên đăng nhập cũ.' },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return { message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại trên các thiết bị khác.' };
};

// Cập nhật ảnh đại diện người dùng
const updateAvatar = async ({ nguoi_dung_id, anh_dai_dien, imageBuffer, file, ip }) => {
  const user = await NguoiDung.findByPk(nguoi_dung_id);
  if (!user) {
    throw new ServiceError('Không tìm thấy người dùng.', 404);
  }

  let finalAvatarPath = user.anh_dai_dien;
  let uploadedObjectKey = null;
  const bufferToSave = imageBuffer || (file && file.buffer ? file.buffer : null);

  if (bufferToSave) {
    if (!Buffer.isBuffer(bufferToSave) || bufferToSave.length === 0 || bufferToSave.length > MAX_AVATAR_BYTES) {
      throw new ServiceError('Ảnh đại diện vượt quá giới hạn dung lượng tối đa (5MB).', 400);
    }
    const signature = detectImageSignature(bufferToSave);
    if (!signature) {
      throw new ServiceError('Định dạng ảnh đại diện không hợp lệ. Chỉ chấp nhận tệp JPG, PNG hoặc WEBP.', 400);
    }
    const fileName = `avatar-${nguoi_dung_id}-${Date.now()}.${signature.ext}`;

    uploadedObjectKey = `avatars/${fileName}`;
    await minioStorage.putObject(uploadedObjectKey, bufferToSave, signature.mimeType, {
      nguoi_dung_id: String(nguoi_dung_id),
      category: 'avatar',
    });

    finalAvatarPath = `/api/tai-tep/tep/${fileName}`;
  } else if (file && file.filename) {
    finalAvatarPath = normalizeSafeAvatarUrl(`/api/tai-tep/tep/${path.basename(String(file.filename))}`);
  } else if (anh_dai_dien !== undefined) {
    finalAvatarPath = normalizeSafeAvatarUrl(anh_dai_dien);
  }

  user.anh_dai_dien = finalAvatarPath;
  try {
    await user.save();
  } catch (saveErr) {
    // Compensation: dọn object vừa tải lên MinIO nếu ghi SQL thất bại để tránh rác lưu trữ
    if (uploadedObjectKey && typeof minioStorage.removeObject === 'function') {
      await minioStorage.removeObject(uploadedObjectKey).catch(() => {});
    }
    throw saveErr;
  }

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: user.id,
    loai_chu_the: 'user',
    hanh_dong: 'UPDATE_AVATAR',
    doi_tuong_id: String(user.id),
    loai_doi_tuong: 'nguoi_dung',
    dia_chi_ip: ip || null,
    chi_tiet: { anh_dai_dien: finalAvatarPath },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  return {
    message: 'Cập nhật ảnh đại diện thành công.',
    anh_dai_dien: finalAvatarPath,
  };
};


module.exports = {
  ServiceError,
  login,
  refreshToken,
  logout,
  getMe,
  changePassword,
  updateAvatar,
  forgotPassword,
  resetPassword,
  generateAccessToken,
  generateRefreshToken,
  revokeUserGraceTokens,
  rotationGraceCache,
  loginFailureMap,
  otpCooldownMap,
};
