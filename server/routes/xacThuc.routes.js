// Định tuyến API xác thực đăng nhập, làm mới token, đăng xuất, đổi mật khẩu và khôi phục bằng OTP (/api/xac-thuc)
const express = require('express');
const router = express.Router();
const {
  login,
  refreshToken,
  logout,
  getMe,
  changePassword,
  updateAvatar,
  forgotPassword,
  resetPassword,
} = require('../controllers/xacThuc.controller');
const { verifyToken, attachOptionalUser } = require('../middlewares/xacThuc.middleware');
const { upload, verifyUploadedFileMagicBytes } = require('../middlewares/taiTep.middleware');
const { loginLimiter, passwordResetLimiter, uploadRateLimit } = require('../middlewares/gioiHanTruyCap.middleware');

// Middleware hỗ trợ upload ảnh (nếu client gửi multipart/form-data) hoặc bỏ qua nếu là JSON
const handleAvatarUpload = (req, res, next) => {
  upload.any()(req, res, function (err) {
    if (err) {
      return next(err);
    }
    next();
  });
};

// Đăng nhập tài khoản (áp dụng Rate Limit tối đa 5 lần / 15 phút chống Brute-force)
router.post('/dang-nhap', loginLimiter, login);

// Làm mới Access Token theo cơ chế Token Rotation và đăng xuất thu hồi phiên
router.post('/lam-moi-token', refreshToken);
router.post('/dang-xuat', attachOptionalUser, logout);

// Lấy hồ sơ người dùng đang đăng nhập và đổi mật khẩu cá nhân
router.get('/ho-so', verifyToken, getMe);
router.put('/doi-mat-khau', verifyToken, passwordResetLimiter, changePassword);

// Cập nhật ảnh đại diện cá nhân (có kiểm tra Rate Limit và Magic Bytes tệp ảnh)
router.put('/anh-dai-dien', verifyToken, uploadRateLimit, handleAvatarUpload, verifyUploadedFileMagicBytes, updateAvatar);

// Gửi OTP quên mật khẩu qua email và đặt lại mật khẩu (công khai, có Rate Limit)
router.post('/quen-mat-khau', passwordResetLimiter, forgotPassword);
router.post('/dat-lai-mat-khau', passwordResetLimiter, resetPassword);

module.exports = router;
