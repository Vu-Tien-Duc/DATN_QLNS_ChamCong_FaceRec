// Định tuyến API quản lý danh mục ca làm việc (/api/ca-lam-viec)
const express = require('express');
const router = express.Router();
const {
  getAllShiftConfigs,
  getShiftConfigById,
  createShiftConfig,
  updateShiftConfig,
  deleteShiftConfig,
} = require('../controllers/caLamViec.controller');
const { verifyToken, authorizeRoles } = require('../middlewares/xacThuc.middleware');

router.use(verifyToken);

// Tra cứu danh sách và chi tiết ca làm việc (mọi tài khoản đã đăng nhập)
router.get('/', getAllShiftConfigs);
router.get('/:id', getShiftConfigById);
// Thêm, sửa, xóa ca làm việc (chỉ Admin, BGH, Đào tạo)
router.post('/', authorizeRoles('admin', 'bgh', 'dao_tao'), createShiftConfig);
router.put('/:id', authorizeRoles('admin', 'bgh', 'dao_tao'), updateShiftConfig);
router.delete('/:id', authorizeRoles('admin', 'bgh', 'dao_tao'), deleteShiftConfig);

module.exports = router;
