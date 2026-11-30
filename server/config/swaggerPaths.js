// Đặc tả các endpoint và schema cho OpenAPI 3.0 (Swagger UI) — tổng hợp từ các module theo nhóm chức năng
const { swaggerComponents, swaggerTags } = require('./swagger/componentsAndTags');
const authAndOrgPaths = require('./swagger/authAndOrgPaths');
const scheduleAndLeavePaths = require('./swagger/scheduleAndLeavePaths');
const attendanceAndFacePaths = require('./swagger/attendanceAndFacePaths');
const payrollReportAiPaths = require('./swagger/payrollReportAiPaths');

const swaggerPaths = {
  ...authAndOrgPaths,
  ...scheduleAndLeavePaths,
  ...attendanceAndFacePaths,
  ...payrollReportAiPaths,
};

module.exports = {
  swaggerPaths,
  swaggerComponents,
  swaggerTags,
};
