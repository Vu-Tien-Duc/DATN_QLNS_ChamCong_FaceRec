// Kiểm thử tích hợp HTTP thật trên SQL Server test DB cho Đợt 2 — Nhân sự và Danh mục:
// CRUD, phân trang, phạm vi theo khoa (truong_khoa), xung đột lịch trình, ngày nghỉ lễ và nhập Excel nhân sự.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  if (ctx) {
    await ctx.teardown();
  }
});

describe('Đợt 2 — Runtime CRUD, Phân trang, Phân quyền Khoa, Xung đột Lịch trình & Nhập Excel', () => {
  it('1. Phòng ban: CRUD, danh sách cây (?cay=true), phân trang, chặn bộ môn thiếu khoa cha và RBAC', async () => {
    const tag = ctx.uniqueTag();
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien' });

    // Giảng viên không có quyền tạo đơn vị -> 403
    const forbiddenCreate = await ctx.requestJson('POST', '/api/phong-ban', {
      token: gvToken,
      body: { ten_phong_ban: `Khoa Cấm ${tag}`, loai_don_vi: 'khoa' },
    });
    assert.equal(forbiddenCreate.status, 403);

    // Bộ môn thiếu don_vi_cha_id -> 400
    const invalidBoMon = await ctx.requestJson('POST', '/api/phong-ban', {
      token: adminToken,
      body: { ten_phong_ban: `BM Lỗi ${tag}`, loai_don_vi: 'bo_mon' },
    });
    assert.equal(invalidBoMon.status, 400);

    // Tạo Khoa + Bộ môn trực thuộc
    const createKhoa = await ctx.requestJson('POST', '/api/phong-ban', {
      token: adminToken,
      body: { ten_phong_ban: `Khoa Dot2 ${tag}`, loai_don_vi: 'khoa' },
    });
    assert.equal(createKhoa.status, 201, JSON.stringify(createKhoa.body));
    const khoaId = createKhoa.body.data.id;
    ctx.trackId('deptIds', khoaId);

    const createBoMon = await ctx.requestJson('POST', '/api/phong-ban', {
      token: adminToken,
      body: { ten_phong_ban: `Bộ môn Dot2 ${tag}`, loai_don_vi: 'bo_mon', don_vi_cha_id: khoaId },
    });
    assert.equal(createBoMon.status, 201, JSON.stringify(createBoMon.body));
    const boMonId = createBoMon.body.data.id;
    ctx.trackId('deptIds', boMonId);

    // Chế độ cây (?cay=true) chứa Khoa với danh_sach_con có Bộ môn
    const treeRes = await ctx.requestJson('GET', '/api/phong-ban?cay=true', { token: adminToken });
    assert.equal(treeRes.status, 200);
    const khoaNode = (treeRes.body.data || []).find((d) => String(d.id) === String(khoaId));
    assert.ok(khoaNode, 'Cây đơn vị phải chứa Khoa vừa tạo');
    assert.ok(
      (khoaNode.danh_sach_con || []).some((c) => String(c.id) === String(boMonId)),
      'Khoa phải chứa Bộ môn con'
    );

    // Chế độ phân trang
    const pageRes = await ctx.requestJson('GET', '/api/phong-ban?trang=1&gioi_han=5', { token: adminToken });
    assert.equal(pageRes.status, 200);
    assert.ok(Array.isArray(pageRes.body.data.departments));
    assert.ok(pageRes.body.data.pagination.total >= 2);
    assert.equal(pageRes.body.data.pagination.limit, 5);

    // Cập nhật và xóa Bộ môn + Khoa
    const updateBm = await ctx.requestJson('PUT', `/api/phong-ban/${boMonId}`, {
      token: adminToken,
      body: { ten_phong_ban: `Bộ môn Đã Sửa ${tag}` },
    });
    assert.equal(updateBm.status, 200);
    assert.equal(updateBm.body.data.ten_phong_ban, `Bộ môn Đã Sửa ${tag}`);

    const delBm = await ctx.requestJson('DELETE', `/api/phong-ban/${boMonId}`, { token: adminToken });
    assert.equal(delBm.status, 200);
    const delKhoa = await ctx.requestJson('DELETE', `/api/phong-ban/${khoaId}`, { token: adminToken });
    assert.equal(delKhoa.status, 200);
  });

  it('2. Danh mục Môn học, Ca làm việc & Ngày nghỉ lễ: CRUD, phân trang, chặn trùng/ngày ảo và RBAC', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });
    const { token: gvToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });

    // --- Môn học ---
    const subCode = `MH${tag.slice(0, 6).toUpperCase()}`;
    const createSub = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: adminToken,
      body: {
        ma_mon: subCode,
        ten_mon: `Kỹ thuật Phần mềm ${tag}`,
        so_tin_chi: 3,
        phong_ban_id: khoa.id,
      },
    });
    assert.equal(createSub.status, 201, JSON.stringify(createSub.body));
    const subId = createSub.body.data.id;
    ctx.trackId('subjectIds', subId);

    // Trùng mã môn -> 409
    const dupSub = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: adminToken,
      body: {
        ma_mon: subCode,
        ten_mon: `Trùng ${tag}`,
        so_tin_chi: 3,
        phong_ban_id: khoa.id,
      },
    });
    assert.equal(dupSub.status, 409);

    // Giảng viên tạo môn -> 403
    const gvCreateSub = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: gvToken,
      body: { ma_mon: `GV${tag.slice(0, 5)}`, ten_mon: 'Cấm', so_tin_chi: 2, phong_ban_id: khoa.id },
    });
    assert.equal(gvCreateSub.status, 403);

    // Phân trang & lọc môn học theo phòng ban
    const listSub = await ctx.requestJson('GET', `/api/mon-hoc?trang=1&gioi_han=5&phong_ban_id=${khoa.id}`, {
      token: adminToken,
    });
    assert.equal(listSub.status, 200);
    assert.ok((listSub.body.data.subjects || []).some((s) => String(s.id) === String(subId)));

    const updateSub = await ctx.requestJson('PUT', `/api/mon-hoc/${subId}`, {
      token: adminToken,
      body: { so_tin_chi: 4 },
    });
    assert.equal(updateSub.status, 200);
    assert.equal(updateSub.body.data.so_tin_chi, 4);

    const delSub = await ctx.requestJson('DELETE', `/api/mon-hoc/${subId}`, { token: adminToken });
    assert.equal(delSub.status, 200);

    // --- Ca làm việc ---
    const shiftName = `Ca Dot2 ${tag} (Tiết 1-5)`;
    const createShift = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: adminToken,
      body: {
        ten_ca: shiftName,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '11:30',
        nguong_di_muon_phut: 15,
      },
    });
    assert.equal(createShift.status, 201, JSON.stringify(createShift.body));
    const shiftId = createShift.body.data.id;
    ctx.trackId('shiftIds', shiftId);

    const dupShift = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: adminToken,
      body: { ten_ca: shiftName, gio_bat_dau: '07:00', gio_ket_thuc: '11:30' },
    });
    assert.equal(dupShift.status, 409);

    const updateShift = await ctx.requestJson('PUT', `/api/ca-lam-viec/${shiftId}`, {
      token: adminToken,
      body: { nguong_di_muon_phut: 10 },
    });
    assert.equal(updateShift.status, 200);
    assert.equal(updateShift.body.data.nguong_di_muon_phut, 10);

    const delShift = await ctx.requestJson('DELETE', `/api/ca-lam-viec/${shiftId}`, { token: adminToken });
    assert.equal(delShift.status, 200);

    // --- Ngày nghỉ lễ ---
    const badDateHoliday = await ctx.requestJson('POST', '/api/ngay-nghi-le', {
      token: adminToken,
      body: { ten_ngay_le: `Ngày Ảo ${tag}`, ngay_bat_dau: '2026-02-30', ngay_ket_thuc: '2026-02-30' },
    });
    assert.equal(badDateHoliday.status, 400);
    assert.equal(badDateHoliday.body.errorCode, 'HOLIDAY_START_DATE_INVALID');

    const createHoliday = await ctx.requestJson('POST', '/api/ngay-nghi-le', {
      token: adminToken,
      body: {
        ten_ngay_le: `Lễ Dot2 ${tag}`,
        ngay_bat_dau: '2035-04-30',
        ngay_ket_thuc: '2035-05-01',
        huong_luong: true,
      },
    });
    assert.equal(createHoliday.status, 201, JSON.stringify(createHoliday.body));
    const holidayId = createHoliday.body.data.id;
    ctx.trackId('holidayIds', holidayId);

    // Trùng khoảng ngày nghỉ lễ -> 409
    const overlapHoliday = await ctx.requestJson('POST', '/api/ngay-nghi-le', {
      token: adminToken,
      body: { ten_ngay_le: `Lễ Trùng ${tag}`, ngay_bat_dau: '2035-05-01', ngay_ket_thuc: '2035-05-02' },
    });
    assert.equal(overlapHoliday.status, 409);
    assert.equal(overlapHoliday.body.errorCode, 'HOLIDAY_OVERLAP');

    const listHoliday = await ctx.requestJson('GET', '/api/ngay-nghi-le?nam=2035', { token: adminToken });
    assert.equal(listHoliday.status, 200);
    assert.ok((listHoliday.body.data || []).some((h) => String(h.id) === String(holidayId)));

    const delHoliday = await ctx.requestJson('DELETE', `/api/ngay-nghi-le/${holidayId}`, { token: adminToken });
    assert.equal(delHoliday.status, 200);
  });

  it('3. Người dùng: Phân trang, phạm vi theo khoa (truong_khoa) & Nhập Excel nguyên tử (thành công + rollback lỗi)', async () => {
    const tag = ctx.uniqueTag();
    const khoaA = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa A ${tag}` });
    const khoaB = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa B ${tag}` });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoaA.id });
    const { user: deanA, token: deanAToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: khoaA.id,
    });
    await ctx.models.PhongBan.update({ truong_don_vi_id: deanA.id }, { where: { id: khoaA.id } });

    const { user: gvA } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id });
    const { user: gvB } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaB.id });

    // Trưởng khoa A xem được nhân sự khoa A, bị chặn 403 khi xem nhân sự khoa B
    const viewInScope = await ctx.requestJson('GET', `/api/nguoi-dung/${gvA.id}`, { token: deanAToken });
    assert.equal(viewInScope.status, 200);
    assert.equal(String(viewInScope.body.data.id), String(gvA.id));

    const viewOutScope = await ctx.requestJson('GET', `/api/nguoi-dung/${gvB.id}`, { token: deanAToken });
    assert.equal(viewOutScope.status, 403);

    // Danh sách người dùng của Trưởng khoa A chỉ gồm nhân sự thuộc khoa A (không lọt gvB)
    const deanList = await ctx.requestJson('GET', '/api/nguoi-dung?trang=1&gioi_han=100', { token: deanAToken });
    assert.equal(deanList.status, 200);
    const deanListIds = (deanList.body.data.users || []).map((u) => String(u.id));
    assert.ok(deanListIds.includes(String(gvA.id)));
    assert.ok(!deanListIds.includes(String(gvB.id)));

    // Nhập Excel thành công (2 nhân sự tự động sinh mã cán bộ duy nhất)
    const excelEmail1 = `excel1_${tag}@test.local`;
    const excelEmail2 = `excel2_${tag}@test.local`;
    const importOk = await ctx.requestJson('POST', '/api/nguoi-dung/nhap-excel', {
      token: adminToken,
      body: {
        danh_sach: [
          { ho_ten: `GV Excel 1 ${tag}`, email: excelEmail1, vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id },
          { ho_ten: `GV Excel 2 ${tag}`, email: excelEmail2, vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id },
        ],
      },
    });
    assert.equal(importOk.status, 201, JSON.stringify(importOk.body));
    assert.equal(importOk.body.data.totalCreated, 2);
    for (const u of importOk.body.data.users || []) {
      ctx.trackId('userIds', u.id);
      assert.ok(u.ma_can_bo && u.ma_can_bo.startsWith('GV'));
    }

    // Nhập Excel lỗi (1 dòng hợp lệ + 1 dòng trùng email đã có) -> 400 EXCEL_IMPORT_VALIDATION_FAILED & KHÔNG ghi dòng hợp lệ
    const shouldNotExistEmail = `excel_rollback_${tag}@test.local`;
    const importFail = await ctx.requestJson('POST', '/api/nguoi-dung/nhap-excel', {
      token: adminToken,
      body: {
        danh_sach: [
          { ho_ten: `GV Không Ghi ${tag}`, email: shouldNotExistEmail, vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id },
          { ho_ten: `GV Trùng ${tag}`, email: excelEmail1, vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id },
        ],
      },
    });
    assert.equal(importFail.status, 400);
    assert.equal(importFail.body.errorCode, 'EXCEL_IMPORT_VALIDATION_FAILED');

    const leaked = await ctx.models.NguoiDung.findOne({ where: { email: shouldNotExistEmail } });
    assert.equal(leaked, null, 'Không được ghi một phần khi batch nhập Excel có dòng lỗi');
  });

  it('4. Lịch trình: CRUD, xung đột giảng viên/phòng/ngày lễ dạy bù, ngoại lệ và phạm vi khoa', async () => {
    const tag = ctx.uniqueTag();
    const khoaA = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa Lịch A ${tag}` });
    const khoaB = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa Lịch B ${tag}` });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoaA.id });
    const { user: deanA, token: deanAToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: khoaA.id,
    });
    await ctx.models.PhongBan.update({ truong_don_vi_id: deanA.id }, { where: { id: khoaA.id } });

    const { user: gvA1 } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id });
    const { user: gvA2 } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id });
    const { user: gvB1 } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaB.id });

    // Tạo ca giảng dạy (Tiết 1-5) & môn học
    const shiftRes = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: adminToken,
      body: {
        ten_ca: `Ca Sáng Lịch ${tag} (Tiết 1-5)`,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '11:30',
        nguong_di_muon_phut: 15,
      },
    });
    assert.equal(shiftRes.status, 201, JSON.stringify(shiftRes.body));
    const shiftId = shiftRes.body.data.id;
    ctx.trackId('shiftIds', shiftId);

    const subRes = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: adminToken,
      body: {
        ma_mon: `LT${tag.slice(0, 6).toUpperCase()}`,
        ten_mon: `Lập trình Web ${tag}`,
        so_tin_chi: 3,
        phong_ban_id: khoaA.id,
      },
    });
    assert.equal(subRes.status, 201, JSON.stringify(subRes.body));
    const subjectId = subRes.body.data.id;
    ctx.trackId('subjectIds', subjectId);

    const roomName = `Phòng T${tag.slice(0, 4).toUpperCase()}`;
    const basePayload = {
      nguoi_dung_id: gvA1.id,
      ca_id: shiftId,
      mon_hoc_id: subjectId,
      thu_trong_tuan: 1, // Thứ 2
      tiet_bat_dau: 1,
      so_tiet: 3,
      gio_bat_dau: '07:00',
      gio_ket_thuc: '09:30',
      phong_hoc: roomName,
      ten_lop: `K23-CNTT-${tag.slice(0, 4)}`,
      nam_hoc: '2026-2027',
      hoc_ky: 1,
      ngay_bat_dau: '2026-09-07',
      ngay_ket_thuc: '2026-10-26',
      lap_lai_hang_tuan: true,
    };

    // Trưởng khoa A không được xếp lịch cho giảng viên ngoài khoa (gvB1) -> 403
    const outOfScopeCreate = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: deanAToken,
      body: { ...basePayload, nguoi_dung_id: gvB1.id },
    });
    assert.equal(outOfScopeCreate.status, 403);

    // Trưởng khoa A không được tự xếp lịch cho chính mình -> 403 SCHEDULE_SELF_MODIFY_FORBIDDEN
    const selfModifyCreate = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: deanAToken,
      body: { ...basePayload, nguoi_dung_id: deanA.id },
    });
    assert.equal(selfModifyCreate.status, 403);
    assert.equal(selfModifyCreate.body.errorCode, 'SCHEDULE_SELF_MODIFY_FORBIDDEN');

    // Trưởng khoa A tạo lịch hợp lệ cho gvA1 -> 201
    const createSched = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: deanAToken,
      body: basePayload,
    });
    assert.equal(createSched.status, 201, JSON.stringify(createSched.body));
    const scheduleId = createSched.body.data.id;
    ctx.trackId('scheduleIds', scheduleId);

    // Xung đột trùng giảng viên (cùng gvA1, phòng khác, giờ giao nhau) -> 409
    const lecturerConflict = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: adminToken,
      body: { ...basePayload, phong_hoc: `Phòng Khác ${tag}`, gio_bat_dau: '08:00', gio_ket_thuc: '10:00' },
    });
    assert.equal(lecturerConflict.status, 409);

    // Xung đột trùng phòng học (khác giảng viên gvA2, tên phòng chuẩn hóa tương đương bỏ chữ "Phòng ") -> 409
    const roomConflict = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: adminToken,
      body: { ...basePayload, nguoi_dung_id: gvA2.id, phong_hoc: roomName.replace(/^Phòng\s+/i, '') },
    });
    assert.equal(roomConflict.status, 409);

    // Tạo ngày nghỉ lễ 2026-10-15 và kiểm tra chặn xếp lịch dạy bù vào ngày lễ -> 409 SCHEDULE_HOLIDAY_CONFLICT
    const holRes = await ctx.requestJson('POST', '/api/ngay-nghi-le', {
      token: adminToken,
      body: { ten_ngay_le: `Lễ Kiểm Thử ${tag}`, ngay_bat_dau: '2026-10-15', ngay_ket_thuc: '2026-10-15' },
    });
    assert.equal(holRes.status, 201, JSON.stringify(holRes.body));
    ctx.trackId('holidayIds', holRes.body.data.id);

    const makeupOnHoliday = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: adminToken,
      body: {
        ...basePayload,
        nguoi_dung_id: gvA2.id,
        phong_hoc: `Phòng Bù ${tag}`,
        loai_lich: 'day_bu',
        lap_lai_hang_tuan: false,
        ngay_day_bu: '2026-10-15',
        ngay_bat_dau: '2026-10-15',
        ngay_ket_thuc: '2026-10-15',
      },
    });
    assert.equal(makeupOnHoliday.status, 409);
    assert.equal(makeupOnHoliday.body.errorCode, 'SCHEDULE_HOLIDAY_CONFLICT');

    // Ngoại lệ buổi học: sai thứ (2026-09-08 là Thứ 3, lịch là Thứ 2) -> 400; đúng thứ 2026-09-14 -> 200
    const badEx = await ctx.requestJson('POST', `/api/lich-trinh/${scheduleId}/ngoai-le`, {
      token: adminToken,
      body: { ngay: '2026-09-08', trang_thai: 'nghi', ly_do: 'Sai thứ' },
    });
    assert.equal(badEx.status, 400);

    const okEx = await ctx.requestJson('POST', `/api/lich-trinh/${scheduleId}/ngoai-le`, {
      token: adminToken,
      body: { ngay: '2026-09-14', trang_thai: 'nghi', ly_do: 'Nghỉ báo trước hợp lệ' },
    });
    assert.equal(okEx.status, 200, JSON.stringify(okEx.body));

    // Xóa lịch trình vừa tạo
    const delSched = await ctx.requestJson('DELETE', `/api/lich-trinh/${scheduleId}`, { token: adminToken });
    assert.equal(delSched.status, 200);
  });

  it('5. Người dùng: Tạo, cập nhật hồ sơ/mật khẩu/vai trò, kiểm tra đồng thuận NĐ13 và khóa mềm (PUT/DELETE)', async () => {
    const tag = ctx.uniqueTag();
    const khoaA = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa CapNhat A ${tag}` });
    const khoaB = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa CapNhat B ${tag}` });

    const { user: adminUser, token: adminToken } = await ctx.createRealUser({
      vai_tro_chinh: 'admin',
      don_vi_chinh_id: khoaA.id,
    });
    const { user: bghUser } = await ctx.createRealUser({
      vai_tro_chinh: 'bgh',
      don_vi_chinh_id: null,
    });

    // POST /api/nguoi-dung tạo nhân sự mới
    const staffCode = `GVU${tag.slice(0, 5).toUpperCase()}`;
    const createRes = await ctx.requestJson('POST', '/api/nguoi-dung', {
      token: adminToken,
      body: {
        ho_ten: `TS. Nguyễn Cập Nhật ${tag}`,
        email: `update_user_${tag}@test.local`,
        mat_khau: 'Initial@123',
        ma_can_bo: staffCode,
        vai_tro_chinh: 'giang_vien',
        don_vi_chinh_id: khoaA.id,
        hoc_vi: 'thac_si',
        he_so_luong: 2.34,
      },
    });
    assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
    const userId = createRes.body.data.id;
    ctx.trackId('userIds', userId);

    const beforeDb = await ctx.models.NguoiDung.findByPk(userId);
    const initialTokenVer = Number(beforeDb.phien_ban_token || 1);

    // PUT /api/nguoi-dung/:id cập nhật hồ sơ + đổi mật khẩu + chuyển khoa
    const updateRes = await ctx.requestJson('PUT', `/api/nguoi-dung/${userId}`, {
      token: adminToken,
      body: {
        ho_ten: `PGS.TS. Nguyễn Đã Sửa ${tag}`,
        don_vi_chinh_id: khoaB.id,
        hoc_ham: 'pho_giao_su',
        hoc_vi: 'tien_si',
        he_so_luong: 4.4,
        so_dien_thoai: '0912345678',
        mat_khau: 'NewPass@456',
      },
    });
    assert.equal(updateRes.status, 200, JSON.stringify(updateRes.body));
    assert.equal(updateRes.body.data.ho_ten, `PGS.TS. Nguyễn Đã Sửa ${tag}`);
    assert.equal(String(updateRes.body.data.don_vi_chinh_id?.id || updateRes.body.data.don_vi_chinh_id), String(khoaB.id));

    const afterDb = await ctx.models.NguoiDung.findByPk(userId);
    assert.ok(Number(afterDb.phien_ban_token) > initialTokenVer, 'Đổi mật khẩu phải tăng phien_ban_token');

    // Kiểm tra quy tắc đồng thuận NĐ13 đã tách ra helper validation (thiếu dong_y_thu_thap -> 400 BIOMETRIC_CONSENT_REQUIRED_ND13)
    const noConsentFace = await ctx.requestJson('POST', `/api/nguoi-dung/${userId}/khuon-mat`, {
      token: adminToken,
      body: { dong_y_thu_thap: false },
    });
    assert.equal(noConsentFace.status, 400);
    assert.equal(noConsentFace.body.errorCode, 'BIOMETRIC_CONSENT_REQUIRED_ND13');

    // Chặn tự vô hiệu hóa chính mình -> 400
    const selfDel = await ctx.requestJson('DELETE', `/api/nguoi-dung/${adminUser.id}`, { token: adminToken });
    assert.equal(selfDel.status, 400);

    // Chặn Admin vô hiệu hóa tài khoản BGH -> 403
    const adminDelBgh = await ctx.requestJson('DELETE', `/api/nguoi-dung/${bghUser.id}`, { token: adminToken });
    assert.equal(adminDelBgh.status, 403);

    // DELETE /api/nguoi-dung/:id khóa mềm thành công
    const softDel = await ctx.requestJson('DELETE', `/api/nguoi-dung/${userId}`, { token: adminToken });
    assert.equal(softDel.status, 200, JSON.stringify(softDel.body));
    const lockedDb = await ctx.models.NguoiDung.findByPk(userId);
    assert.equal(lockedDb.kich_hoat, false);
    assert.equal(lockedDb.trang_thai_lam_viec, 'da_nghi_viec');
  });

  it('6. Lịch trình: GET /hom-nay, PUT cập nhật lịch và ngoại lệ day_bu / doi_ca (kể cả chặn hành chính dạy thay)', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa HomNay ${tag}` });
    const khoaKhac = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa Khac ${tag}` });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoa.id });
    const { user: gv1, token: gv1Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: gv2, token: gv2Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: nvHanhChinh } = await ctx.createRealUser({ vai_tro_chinh: 'nhan_vien', don_vi_chinh_id: khoa.id });
    const { user: gvKhac } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaKhac.id });

    const shiftRes = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: adminToken,
      body: { ten_ca: `Ca HomNay ${tag} (Tiết 1-5)`, gio_bat_dau: '07:00', gio_ket_thuc: '11:30', nguong_di_muon_phut: 15 },
    });
    assert.equal(shiftRes.status, 201);
    const shiftId = shiftRes.body.data.id;
    ctx.trackId('shiftIds', shiftId);

    const subRes = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: adminToken,
      body: { ma_mon: `HN${tag.slice(0, 6).toUpperCase()}`, ten_mon: `CSDL Nâng Cao ${tag}`, so_tin_chi: 3, phong_ban_id: khoa.id },
    });
    assert.equal(subRes.status, 201);
    const subjectId = subRes.body.data.id;
    ctx.trackId('subjectIds', subjectId);

    // Tạo lịch chính khóa Thứ 2 (2026-09-07 .. 2026-10-26)
    const createRes = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: adminToken,
      body: {
        nguoi_dung_id: gv1.id,
        ca_id: shiftId,
        mon_hoc_id: subjectId,
        thu_trong_tuan: 1,
        tiet_bat_dau: 1,
        so_tiet: 3,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        phong_hoc: `Phòng HN-${tag.slice(0, 4)}`,
        ten_lop: `K23-HN-${tag.slice(0, 4)}`,
        nam_hoc: '2026-2027',
        hoc_ky: 1,
        ngay_bat_dau: '2026-09-07',
        ngay_ket_thuc: '2026-10-26',
        lap_lai_hang_tuan: true,
      },
    });
    assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
    const scheduleId = createRes.body.data.id;
    ctx.trackId('scheduleIds', scheduleId);

    // PUT /api/lich-trinh/:id cập nhật phòng học
    const updateSched = await ctx.requestJson('PUT', `/api/lich-trinh/${scheduleId}`, {
      token: adminToken,
      body: { phong_hoc: `Phòng HN2-${tag.slice(0, 4)}` },
    });
    assert.equal(updateSched.status, 200, JSON.stringify(updateSched.body));
    assert.equal(updateSched.body.data.phong_hoc, `Phòng HN2-${tag.slice(0, 4)}`);

    // GET /api/lich-trinh/hom-nay ngày 2026-09-07 (Thứ 2) -> có lịch của gv1; gv1 xem lịch của gvKhac -> 403
    const todayOk = await ctx.requestJson('GET', '/api/lich-trinh/hom-nay?ngay=2026-09-07', { token: gv1Token });
    assert.equal(todayOk.status, 200);
    assert.ok((todayOk.body.data || []).some((s) => String(s.id) === String(scheduleId)));

    const todayForbidden = await ctx.requestJson(
      'GET',
      `/api/lich-trinh/hom-nay?ngay=2026-09-07&nguoi_dung_id=${gvKhac.id}`,
      { token: gv1Token }
    );
    assert.equal(todayForbidden.status, 403);

    // Ngoại lệ day_bu: dời buổi 2026-09-14 sang 2026-09-16
    const makeupEx = await ctx.requestJson('POST', `/api/lich-trinh/${scheduleId}/ngoai-le`, {
      token: adminToken,
      body: { ngay: '2026-09-14', trang_thai: 'day_bu', ngay_day_bu: '2026-09-16', ly_do: 'Hội thảo khoa' },
    });
    assert.equal(makeupEx.status, 200, JSON.stringify(makeupEx.body));

    const origDay = await ctx.requestJson('GET', '/api/lich-trinh/hom-nay?ngay=2026-09-14', { token: gv1Token });
    assert.equal(origDay.status, 200);
    assert.ok(!(origDay.body.data || []).some((s) => String(s.id) === String(scheduleId)), 'Ngày gốc đã báo dạy bù không còn hiện');

    const makeupDay = await ctx.requestJson('GET', '/api/lich-trinh/hom-nay?ngay=2026-09-16', { token: gv1Token });
    assert.equal(makeupDay.status, 200);
    assert.ok((makeupDay.body.data || []).some((s) => String(s.id) === String(scheduleId)), 'Ngày dạy bù phải hiện lịch');

    // Ngoại lệ doi_ca: chặn nhân viên hành chính dạy thay -> 400
    const badSubEx = await ctx.requestJson('POST', `/api/lich-trinh/${scheduleId}/ngoai-le`, {
      token: adminToken,
      body: { ngay: '2026-09-21', trang_thai: 'doi_ca', giang_vien_day_thay_id: nvHanhChinh.id, ly_do: 'Thử sai' },
    });
    assert.equal(badSubEx.status, 400);

    // Ngoại lệ doi_ca hợp lệ với gv2 -> gv2 xem được chi tiết lịch và thấy lịch ngày 2026-09-21
    const okSubEx = await ctx.requestJson('POST', `/api/lich-trinh/${scheduleId}/ngoai-le`, {
      token: adminToken,
      body: { ngay: '2026-09-21', trang_thai: 'doi_ca', giang_vien_day_thay_id: gv2.id, ly_do: 'Dạy thay hợp lệ' },
    });
    assert.equal(okSubEx.status, 200, JSON.stringify(okSubEx.body));

    const subDetail = await ctx.requestJson('GET', `/api/lich-trinh/${scheduleId}`, { token: gv2Token });
    assert.equal(subDetail.status, 200);

    // Giảng viên gốc (gv1) không còn lịch ngày 2026-09-21 do đã có ngoại lệ đổi ca sang gv2; gv2 thấy lịch trong danh sách lịch của mình
    const ownerSwapDay = await ctx.requestJson('GET', '/api/lich-trinh/hom-nay?ngay=2026-09-21', { token: gv1Token });
    assert.equal(ownerSwapDay.status, 200);
    assert.ok(!(ownerSwapDay.body.data || []).some((s) => String(s.id) === String(scheduleId)));

    const subList = await ctx.requestJson('GET', '/api/lich-trinh?gioi_han=50', { token: gv2Token });
    assert.equal(subList.status, 200);
    const subSchedules = Array.isArray(subList.body.data)
      ? subList.body.data
      : subList.body.data?.schedules || [];
    assert.ok(subSchedules.some((s) => String(s.id) === String(scheduleId)), 'Giảng viên dạy thay phải thấy lịch trong danh sách');
  });

  it('7. Danh bạ giảng viên công khai (/api/cong-khai/giang-vien): thống kê, lọc đệ quy theo khoa và chi tiết', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa CongKhai ${tag}` });
    const boMon = await ctx.createRealDept({
      loai_don_vi: 'bo_mon',
      don_vi_cha_id: khoa.id,
      ten_phong_ban: `BM CongKhai ${tag}`,
    });

    const { user: gvPub } = await ctx.createRealUser({
      ho_ten: `Nguyễn Công Khai ${tag}`,
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: boMon.id,
    });
    await ctx.models.HoSoCanBo.update(
      { hoc_ham: 'pho_giao_su', hoc_vi: 'tien_si', loai_nhan_su: 'giang_vien' },
      { where: { nguoi_dung_id: gvPub.id } }
    );

    const statsRes = await ctx.requestJson('GET', '/api/cong-khai/giang-vien/thong-ke');
    assert.equal(statsRes.status, 200, JSON.stringify(statsRes.body));
    assert.equal(statsRes.body.success, true);

    // Lọc theo Khoa cha phải tự mở rộng sang Bộ môn con và tìm thấy gvPub không cần đăng nhập
    const listRes = await ctx.requestJson(
      'GET',
      `/api/cong-khai/giang-vien?phong_ban_id=${khoa.id}&tim_kiem=${encodeURIComponent(tag)}&hoc_ham=pho_giao_su`
    );
    assert.equal(listRes.status, 200, JSON.stringify(listRes.body));
    const facultyArr = Array.isArray(listRes.body.data) ? listRes.body.data : [];
    const found = facultyArr.find((f) => String(f.id) === String(gvPub.id));
    assert.ok(found, 'Danh bạ công khai phải tìm thấy giảng viên thuộc Bộ môn con khi lọc theo Khoa cha');

    const detailRes = await ctx.requestJson('GET', `/api/cong-khai/giang-vien/${gvPub.id}`);
    assert.equal(detailRes.status, 200, JSON.stringify(detailRes.body));
    assert.equal(detailRes.body.data.danh_hieu, 'PGS.TS');

    const badUuidRes = await ctx.requestJson('GET', '/api/cong-khai/giang-vien/not-a-uuid');
    assert.equal(badUuidRes.status, 400);

    const notFoundRes = await ctx.requestJson(
      'GET',
      '/api/cong-khai/giang-vien/00000000-0000-4000-8000-000000000099'
    );
    assert.equal(notFoundRes.status, 404);
  });

  it('8. Phòng ban: Quy tắc bổ nhiệm & chuyển giao Trưởng đơn vị (đồng bộ vai trò & chặn người ngoài/hành chính)', async () => {
    const tag = ctx.uniqueTag();
    const khoaA = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa BoNhiem A ${tag}` });
    const khoaB = await ctx.createRealDept({ loai_don_vi: 'khoa', ten_phong_ban: `Khoa BoNhiem B ${tag}` });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin', don_vi_chinh_id: khoaA.id });
    const { user: gv1 } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id });
    const { user: gv2 } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id });
    const { user: gvOutside } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaB.id });
    const { user: nvInKhoa } = await ctx.createRealUser({ vai_tro_chinh: 'nhan_vien', don_vi_chinh_id: khoaA.id });

    // Chặn tạo Khoa mới có sẵn truong_don_vi_id -> 400
    const createWithMgr = await ctx.requestJson('POST', '/api/phong-ban', {
      token: adminToken,
      body: { ten_phong_ban: `Khoa Sai ${tag}`, loai_don_vi: 'khoa', truong_don_vi_id: gv1.id },
    });
    assert.equal(createWithMgr.status, 400);

    // Chặn bổ nhiệm giảng viên khoa ngoài -> 400
    const appointOutside = await ctx.requestJson('PUT', `/api/phong-ban/${khoaA.id}`, {
      token: adminToken,
      body: { truong_don_vi_id: gvOutside.id },
    });
    assert.equal(appointOutside.status, 400);

    // Chặn bổ nhiệm nhân viên hành chính làm Trưởng Khoa -> 400
    const appointStaff = await ctx.requestJson('PUT', `/api/phong-ban/${khoaA.id}`, {
      token: adminToken,
      body: { truong_don_vi_id: nvInKhoa.id },
    });
    assert.equal(appointStaff.status, 400);

    // Bổ nhiệm gv1 làm Trưởng Khoa A -> 200 và tự đồng bộ vai_tro_chinh = truong_khoa
    const appointGv1 = await ctx.requestJson('PUT', `/api/phong-ban/${khoaA.id}`, {
      token: adminToken,
      body: { truong_don_vi_id: gv1.id },
    });
    assert.equal(appointGv1.status, 200, JSON.stringify(appointGv1.body));
    const gv1After = await ctx.models.NguoiDung.findByPk(gv1.id);
    assert.equal(gv1After.vai_tro_chinh, 'truong_khoa');

    // Chuyển giao Trưởng Khoa A sang gv2 -> gv2 thành truong_khoa, gv1 hạ về giang_vien
    const appointGv2 = await ctx.requestJson('PUT', `/api/phong-ban/${khoaA.id}`, {
      token: adminToken,
      body: { truong_don_vi_id: gv2.id },
    });
    assert.equal(appointGv2.status, 200, JSON.stringify(appointGv2.body));
    const [gv1Demoted, gv2Promoted] = await Promise.all([
      ctx.models.NguoiDung.findByPk(gv1.id),
      ctx.models.NguoiDung.findByPk(gv2.id),
    ]);
    assert.equal(gv2Promoted.vai_tro_chinh, 'truong_khoa');
    assert.equal(gv1Demoted.vai_tro_chinh, 'giang_vien');
  });
});
