// Đặc tả các endpoint và schema cho OpenAPI 3.0 (Swagger UI) — tổng hợp từ các module theo nhóm chức năng
const { swaggerComponents, swaggerTags } = require('./swagger/componentsAndTags');
const authAndOrgPaths = require('./swagger/authAndOrgPaths');
const phongBanVaCongKhaiPaths = require('./swagger/phongBanVaCongKhaiPaths');
const caLamViecVaLichTrinhPaths = require('./swagger/caLamViecVaLichTrinhPaths');
const donNghiPhepVaMonHocPaths = require('./swagger/donNghiPhepVaMonHocPaths');
const attendanceAndFacePaths = require('./swagger/attendanceAndFacePaths');
const khuonMatVaTaiTepPaths = require('./swagger/khuonMatVaTaiTepPaths');
const baoCaoThongBaoKiemToanPaths = require('./swagger/baoCaoThongBaoKiemToanPaths');
const phieuLuongVaAiPaths = require('./swagger/phieuLuongVaAiPaths');

const swaggerPaths = {
  ...authAndOrgPaths,
  ...phongBanVaCongKhaiPaths,
  ...caLamViecVaLichTrinhPaths,
  ...donNghiPhepVaMonHocPaths,
  ...attendanceAndFacePaths,
  ...khuonMatVaTaiTepPaths,
  ...baoCaoThongBaoKiemToanPaths,
  ...phieuLuongVaAiPaths,
};

module.exports = {
  swaggerPaths,
  swaggerComponents,
  swaggerTags,
};
