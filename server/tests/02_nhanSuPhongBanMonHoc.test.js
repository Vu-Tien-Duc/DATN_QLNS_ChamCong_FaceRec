// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Nhân sự, Phòng ban và Môn học
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const { validateProfileDatesAndContacts } = require('../services/nhanSu/nguoiDungValidation.helper');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Validation hồ sơ nhân sự (nguoiDungValidation.helper)', () => {
  it('kiểm tra SĐT, CCCD, mã số thuế và ngày tháng chuẩn YYYY-MM-DD', () => {
    assert.throws(
      () => validateProfileDatesAndContacts({ so_dien_thoai: '12345', todayVn: '2026-12-01' }),
      /Số điện thoại không hợp lệ/
    );
    assert.throws(
      () => validateProfileDatesAndContacts({ so_cccd: '1234', todayVn: '2026-12-01' }),
      /CCCD/
    );
    assert.throws(
      () => validateProfileDatesAndContacts({ ma_so_thue: '123', todayVn: '2026-12-01' }),
      /Mã số thuế/
    );
    assert.throws(
      () => validateProfileDatesAndContacts({ ngay_sinh: '2099-01-01', todayVn: '2026-12-01' }),
      /Ngày sinh/
    );

    const parsed = validateProfileDatesAndContacts({
      so_dien_thoai: '0987654321',
      so_cccd: '001099012345',
      ma_so_thue: '0123456789',
      ngay_sinh: '1992-05-15',
      ngay_vao_lam: '2020-09-01',
      todayVn: '2026-12-01',
    });
    assert.equal(parsed.normDob, '1992-05-15');
    assert.equal(parsed.normJoin, '2020-09-01');
  });
});

describe('2. CRUD thật Phòng ban (/api/phong-ban) & Nhân sự (/api/nguoi-dung)', () => {
  it('tạo Khoa -> Bộ môn trực thuộc, chặn xóa đơn vị có người và kiểm tra RBAC Nhân sự', async () => {
    const tag = ctx.uniqueTag();
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { token: tccbToken } = await ctx.createRealUser({ vai_tro_chinh: 'tccb' });

    // Tạo Khoa mới qua API
    const createKhoa = await ctx.requestJson('POST', '/api/phong-ban', {
      token: adminToken,
      body: { ten_phong_ban: `Khoa Test ${tag}`, loai_don_vi: 'khoa' },
    });
    assert.equal(createKhoa.status, 201);
    const khoaId = createKhoa.body.data.id;
    ctx.trackId('deptIds', khoaId);

    // Tạo Bộ môn con thuộc Khoa
    const createBoMon = await ctx.requestJson('POST', '/api/phong-ban', {
      token: adminToken,
      body: {
        ten_phong_ban: `Bộ môn Test ${tag}`,
        loai_don_vi: 'bo_mon',
        don_vi_cha_id: khoaId,
      },
    });
    assert.equal(createBoMon.status, 201);
    const boMonId = createBoMon.body.data.id;
    ctx.trackId('deptIds', boMonId);

    // TCCB tạo Giảng viên thuộc Khoa via API
    const createGv = await ctx.requestJson('POST', '/api/nguoi-dung', {
      token: tccbToken,
      body: {
        ho_ten: `Giảng viên Test ${tag}`,
        email: `gv_${tag}@ntu-test.local`,
        mat_khau: 'Test@123456',
        ma_can_bo: `GV${tag.toUpperCase()}`,
        vai_tro_chinh: 'giang_vien',
        don_vi_chinh_id: khoaId,
        loai_nhan_su: 'giang_vien',
      },
    });
    assert.equal(createGv.status, 201);
    const gvId = createGv.body.data.id;
    ctx.trackId('userIds', gvId);

    // Chặn xóa Khoa vì đang có nhân sự và bộ môn con
    const delKhoaBusy = await ctx.requestJson('DELETE', `/api/phong-ban/${khoaId}`, {
      token: adminToken,
    });
    assert.equal(delKhoaBusy.status, 400);

    // Bộ môn rỗng xóa được
    const delBoMon = await ctx.requestJson('DELETE', `/api/phong-ban/${boMonId}`, {
      token: adminToken,
    });
    assert.equal(delBoMon.status, 200);

    // Đăng nhập giảng viên -> bị chặn 403 khi xem danh sách hoặc xóa user
    const loginGv = await ctx.requestJson('POST', '/api/xac-thuc/dang-nhap', {
      body: { email: `gv_${tag}@ntu-test.local`, mat_khau: 'Test@123456' },
    });
    assert.equal(loginGv.status, 200);
    const gvToken = loginGv.body.data.token;

    const gvListUsers = await ctx.requestJson('GET', '/api/nguoi-dung', { token: gvToken });
    assert.equal(gvListUsers.status, 403);

    const gvDeleteUser = await ctx.requestJson('DELETE', `/api/nguoi-dung/${gvId}`, { token: gvToken });
    assert.equal(gvDeleteUser.status, 403);

    // TCCB xem danh sách và lọc được theo từ khóa
    const tccbList = await ctx.requestJson('GET', `/api/nguoi-dung?tim_kiem=GV${tag.toUpperCase()}`, {
      token: tccbToken,
    });
    assert.equal(tccbList.status, 200);
    assert.ok(tccbList.body.data.users.some((u) => u.id === gvId));
  });
});

describe('3. CRUD thật Môn học (/api/mon-hoc)', () => {
  it('tạo môn học hợp lệ, chặn số tín chỉ sai và chặn Giảng viên thao tác tạo/xóa', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const { token: daoTaoToken } = await ctx.createRealUser({ vai_tro_chinh: 'dao_tao' });
    const { token: gvToken } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoa.id,
    });

    const badCredits = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: daoTaoToken,
      body: {
        ten_mon: `Môn lỗi ${tag}`,
        ma_mon: `ERR${tag.toUpperCase()}`,
        so_tin_chi: 50,
        phong_ban_id: khoa.id,
      },
    });
    assert.equal(badCredits.status, 400);

    const gvCreate = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: gvToken,
      body: {
        ten_mon: `Môn GV ${tag}`,
        ma_mon: `GV${tag.toUpperCase()}`,
        so_tin_chi: 3,
        phong_ban_id: khoa.id,
      },
    });
    assert.equal(gvCreate.status, 403);

    const okCreate = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: daoTaoToken,
      body: {
        ten_mon: `Cơ sở dữ liệu ${tag}`,
        ma_mon: `CSDL${tag.toUpperCase()}`,
        so_tin_chi: 3,
        phong_ban_id: khoa.id,
      },
    });
    assert.equal(okCreate.status, 201);
    const subjectId = okCreate.body.data.id;
    ctx.trackId('subjectIds', subjectId);

    const getRes = await ctx.requestJson('GET', `/api/mon-hoc/${subjectId}`, { token: gvToken });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.so_tin_chi, 3);
  });
});
