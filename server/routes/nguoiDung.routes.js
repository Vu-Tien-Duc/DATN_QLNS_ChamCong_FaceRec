// Định tuyến API quản lý nhân sự, hồ sơ, khóa mềm và Face ID theo người dùng (/api/nguoi-dung)
const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  getUserById,
  createUser,
  importUsersExcel,
  updateUser,
  deleteUser,
  registerFaceDescriptor,
  deleteFaceDescriptor,
} = require('../controllers/nguoiDung.controller');
const { verifyToken, verifyRole } = require('../middlewares/xacThuc.middleware');
const { uploadFaceImages } = require('../middlewares/taiAnhKhuonMat.middleware');
const { UNIT_LEADER_ROLES } = require('../utils/vaiTro.utils');

// Toàn bộ các thao tác người dùng đều yêu cầu đăng nhập
router.use(verifyToken);

// Xem danh sách nhân sự (Admin, BGH, TCCB, Đào tạo, Kế toán và lãnh đạo đơn vị theo phạm vi quản lý)
router.get('/', verifyRole(['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan', ...UNIT_LEADER_ROLES]), getAllUsers);

// Thêm nhân sự mới và nhập hàng loạt từ Excel (chỉ Admin, BGH, TCCB)
router.post('/', verifyRole(['admin', 'bgh', 'tccb']), createUser);

// 2b. Thêm nhanh hàng loạt nhân sự từ Excel (Chỉ Admin / BGH / TCCB)
router.post('/nhap-excel', verifyRole(['admin', 'bgh', 'tccb']), importUsersExcel);

// Đăng ký và xóa dữ liệu Face ID theo người dùng
router.post('/:id/khuon-mat', verifyRole(['admin', 'bgh', 'tccb', ...UNIT_LEADER_ROLES]), uploadFaceImages, registerFaceDescriptor);
router.delete('/:id/khuon-mat', verifyRole(['admin', 'bgh', 'tccb', ...UNIT_LEADER_ROLES]), deleteFaceDescriptor);



// Trợ thủ phân quyền: Cho phép chính chủ người dùng xem/sửa hồ sơ cá nhân của mình, hoặc các vai trò quản trị
const allowSelfOrRoles = (allowedRoles = []) => {
  const roleMiddleware = verifyRole(allowedRoles);
  return (req, res, next) => {
    const currentUserId = req.user?.id?.toString();
    const targetUserId = req.params?.id?.toString();
    if (currentUserId && targetUserId && currentUserId === targetUserId) {
      return next();
    }
    return roleMiddleware(req, res, next);
  };
};

// Xem chi tiết hồ sơ nhân sự (chính chủ hoặc Admin, BGH, TCCB, lãnh đạo đơn vị)
router.get('/:id', allowSelfOrRoles(['admin', 'bgh', 'tccb', ...UNIT_LEADER_ROLES]), getUserById);

// Cập nhật thông tin nhân sự (chính chủ hoặc Admin, BGH, TCCB, lãnh đạo đơn vị)
router.put('/:id', allowSelfOrRoles(['admin', 'bgh', 'tccb', ...UNIT_LEADER_ROLES]), updateUser);

// Vô hiệu hóa tài khoản (kich_hoat = false, chỉ Admin / BGH)
router.delete('/:id', verifyRole(['admin', 'bgh']), deleteUser);

module.exports = router;
