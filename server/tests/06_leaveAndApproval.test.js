// Kiểm thử Luồng 6: Đơn nghỉ phép, Dạy bù, Đổi ca, Giải trình & Thẩm quyền duyệt đơn đa cấp
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const {
  UUIDS,
  createStubManager,
  makeUser,
  signAccessToken,
  stubAuthAndTx,
  createMountedApp,
  dispatchRequest,
} = require('./_helpers');

const { NguoiDung, PhongBan, VaiTroNguoiDung, DonNghiPhep } = require('../models');
const { calculateLeaveDays, getLeaveOccurrenceDates } = require('../services/donNghiPhep/tinhPhepNam.helper');
const { createLeaveRequestDomain } = require('../services/donNghiPhep/donNghiPhep.service');
const { validateLeaveApprovalPermission } = require('../services/donNghiPhep/pheDuyetDon.service');
const donNghiPhepRoutes = require('../routes/donNghiPhep.routes');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

describe('1. Tính ngày nghỉ phép & Liệt kê ngày giảng dạy trùng lịch', () => {
  it('loại trừ Chủ nhật và ngày nghỉ lễ khi tính ngày nghỉ; hỗ trợ nghỉ nửa ngày', () => {
    // 2026-11-30 là Thứ 2, 2026-12-06 là Chủ nhật -> 7 ngày lịch, 6 ngày công
    const daysWithSunday = calculateLeaveDays('2026-11-30', '2026-12-06', false, null);
    assert.equal(daysWithSunday, 6);

    // Có 1 ngày nghỉ lễ vào Thứ 4 (2026-12-02) -> còn 5 ngày
    const holidays = new Set(['2026-12-02']);
    const daysWithHoliday = calculateLeaveDays('2026-11-30', '2026-12-06', false, holidays);
    assert.equal(daysWithHoliday, 5);

    // Nghỉ nửa ngày vào ngày thường vs ngày Chủ nhật/Lễ
    assert.equal(calculateLeaveDays('2026-11-30', '2026-11-30', true, holidays), 0.5);
    assert.equal(calculateLeaveDays('2026-12-02', '2026-12-02', true, holidays), 0);
    assert.equal(calculateLeaveDays('2026-12-06', '2026-12-06', true, holidays), 0);
  });

  it('liệt kê chính xác các ngày diễn ra theo thứ trong tuần', () => {
    // Thứ 2 (weekday = 1) trong khoảng 2026-11-30 .. 2026-12-14 -> 3 ngày
    const dates = getLeaveOccurrenceDates('2026-11-30', '2026-12-14', 1);
    assert.deepEqual(dates, ['2026-11-30', '2026-12-07', '2026-12-14']);
  });
});

describe('2. Ràng buộc loại đơn & Kiểm tra quyền duyệt đơn đa cấp', () => {
  it('chặn Admin tạo đơn nghỉ phép (403) và từ chối biến thể loại đơn không chuẩn (400)', async () => {
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });
    await assert.rejects(
      () =>
        createLeaveRequestDomain({
          loai_don: 'nghi_phep',
          ly_do: 'Thử nghiệm',
          ngay_bat_dau: '2099-05-01',
          ngay_ket_thuc: '2099-05-02',
          currentUser: admin,
        }),
      (err) => err.statusCode === 403 && err.errorCode === 'ADMIN_CANNOT_CREATE_LEAVE'
    );

    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    await assert.rejects(
      () =>
        createLeaveRequestDomain({
          loai_don: 'COMPENSATORY', // Cấm biến thể tiếng Anh / viết hoa
          ly_do: 'Thử nghiệm loại đơn sai',
          ngay_bat_dau: '2099-05-01',
          ngay_ket_thuc: '2099-05-01',
          currentUser: gv,
        }),
      (err) => err.statusCode === 400
    );
  });

  it('chặn tự duyệt đơn của chính mình (CANNOT_APPROVE_OWN_REQUEST)', async () => {
    const tk = makeUser({ id: UUIDS.TRUONG_KHOA, vai_tro_chinh: 'truong_khoa' });
    const leaveReq = { id: UUIDS.LEAVE_1, nguoi_dung_id: UUIDS.TRUONG_KHOA, trang_thai: 'pending_dean' };

    const check = await validateLeaveApprovalPermission(tk, leaveReq);
    assert.equal(check.allowed, false);
    assert.equal(check.status, 403);
    assert.equal(check.errorCode, 'CANNOT_APPROVE_OWN_REQUEST');
  });

  it('chặn Trưởng khoa duyệt đơn ở cấp 2 (pending_bgh) hoặc đơn của Trưởng khoa khác', async () => {
    const tk = makeUser({ id: UUIDS.TRUONG_KHOA, vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: UUIDS.DEPT_CNTT });
    const bgh = makeUser({ id: UUIDS.BGH, vai_tro_chinh: 'bgh' });

    const reqLevel2 = { id: UUIDS.LEAVE_1, nguoi_dung_id: UUIDS.GIANG_VIEN, trang_thai: 'pending_bgh' };
    const tkCheck = await validateLeaveApprovalPermission(tk, reqLevel2);
    assert.equal(tkCheck.allowed, false);
    assert.equal(tkCheck.errorCode, 'BGH_APPROVAL_REQUIRED');

    const bghCheck = await validateLeaveApprovalPermission(bgh, reqLevel2);
    assert.equal(bghCheck.allowed, true);
    assert.equal(bghCheck.approverLevel, 2);

    // Trưởng khoa CNTT không được duyệt đơn của giảng viên Khoa khác
    const gvOther = makeUser({ id: UUIDS.NHAN_VIEN, vai_tro_chinh: 'giang_vien', don_vi_chinh_id: UUIDS.DEPT_KHAC });
    stub(NguoiDung, 'findByPk', async () => gvOther);
    stub(PhongBan, 'findAll', async () => []);
    stub(VaiTroNguoiDung, 'findAll', async () => []);

    const reqOtherDept = { id: UUIDS.LEAVE_1, nguoi_dung_id: gvOther.id, trang_thai: 'pending_dean' };
    const scopeCheck = await validateLeaveApprovalPermission(tk, reqOtherDept);
    assert.equal(scopeCheck.allowed, false);
    assert.equal(scopeCheck.status, 403);
  });
});

describe('3. Routes /api/don-nghi-phep', () => {
  it('chặn giảng viên phê duyệt đơn (403) và cho phép xem danh sách / hủy quyền theo RBAC', async () => {
    const app = createMountedApp('/api/don-nghi-phep', donNghiPhepRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(DonNghiPhep, 'findAll', async () => []);
    stub(DonNghiPhep, 'findAndCountAll', async () => ({ count: 0, rows: [] }));

    const approveBlocked = await dispatchRequest(app, {
      method: 'PUT',
      url: `/api/don-nghi-phep/${UUIDS.LEAVE_1}/phe-duyet`,
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(approveBlocked.status, 403);

    const listRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/don-nghi-phep',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.success, true);
  });
});
