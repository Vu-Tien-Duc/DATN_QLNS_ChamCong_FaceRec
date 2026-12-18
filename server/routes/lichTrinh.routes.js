// Định tuyến API quản lý thời khóa biểu giảng dạy, lịch hôm nay và ngoại lệ buổi học (/api/lich-trinh)
const express = require('express');
const router = express.Router();
const {
  getSchedules,
  getTodaySchedules,
  getRegisteredRooms,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  addException,
} = require('../controllers/lichTrinh.controller');
const { verifyToken, requirePermission, requireAnyPermission } = require('../middlewares/xacThuc.middleware');
const { PERMISSIONS } = require('../config/permissions');

router.use(verifyToken);

// Tra cứu thời khóa biểu, lịch dạy hôm nay, danh sách phòng học GPS và chi tiết lịch trình
router.get('/', getSchedules);
router.get('/hom-nay', getTodaySchedules);
router.get('/phong-hoc', getRegisteredRooms);
router.get('/:id', getScheduleById);
// Tạo, cập nhật và xóa thời khóa biểu giảng dạy (yêu cầu quyền LICH_XEP_LICH)
router.post('/', requirePermission(PERMISSIONS.LICH_XEP_LICH), createSchedule);
router.put('/:id', requirePermission(PERMISSIONS.LICH_XEP_LICH), updateSchedule);
router.delete('/:id', requirePermission(PERMISSIONS.LICH_XEP_LICH), deleteSchedule);
// Khai báo ngoại lệ buổi học (báo nghỉ, đổi phòng, dạy bù hoặc dạy thay)
router.post(
  '/:id/ngoai-le',
  requireAnyPermission(
    PERMISSIONS.LICH_DAY_BU,
    PERMISSIONS.LICH_XEP_LICH,
    PERMISSIONS.LICH_XEM_BAN_THAN,
    PERMISSIONS.CONG_XEM_BAN_THAN
  ),
  addException
);

module.exports = router;
