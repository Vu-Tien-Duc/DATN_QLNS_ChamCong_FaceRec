// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Ca làm việc, Ngày nghỉ lễ, Lịch trình & Xung đột lịch
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const { gomKhoiCaDay, LOAI_GIANG_DAY, LOAI_HANH_CHINH } = require('../utils/gomKhoiCaDay.utils');
const { timeStringToMinutes } = require('../utils/thoiGianChamCong.utils');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Gom khối ca dạy liên tiếp (gomKhoiCaDay)', () => {
  it('gộp hai ca giảng dạy liên tiếp cùng cơ sở cách <= 15 phút và tách khi khác cơ sở', () => {
    const lich1 = {
      id: 'l1',
      loai: LOAI_GIANG_DAY,
      ca_id: 's1',
      gio_bat_dau: '07:00',
      gio_ket_thuc: '09:30',
      co_so: 'Gia Lâm',
      phong_hoc: 'A101',
      so_tiet: 3,
    };
    const lich2 = {
      id: 'l2',
      loai: LOAI_GIANG_DAY,
      ca_id: 's2',
      gio_bat_dau: '09:40',
      gio_ket_thuc: '11:30',
      co_so: 'Gia Lâm',
      phong_hoc: 'A101',
      so_tiet: 2,
    };

    const groupedSame = gomKhoiCaDay([lich1, lich2]);
    assert.equal(groupedSame.length, 1);
    assert.equal(groupedSame[0].so_tiet, 5);
    assert.equal(groupedSame[0].so_ca, 2);

    const lichKhacCoSo = { ...lich2, id: 'l3', co_so: 'Cơ sở 2' };
    const groupedDiff = gomKhoiCaDay([lich1, lichKhacCoSo]);
    assert.equal(groupedDiff.length, 2);
  });

  it('không gộp ca hành chính với ca giảng dạy dù liền kề', () => {
    const lichHc = {
      id: 'lh1',
      loai: LOAI_HANH_CHINH,
      ca_id: 's-hc',
      gio_bat_dau: '08:00',
      gio_ket_thuc: '12:00',
      co_so: 'Gia Lâm',
    };
    const lichDay = {
      id: 'ld1',
      loai: LOAI_GIANG_DAY,
      ca_id: 's-c',
      gio_bat_dau: '12:10',
      gio_ket_thuc: '15:00',
      co_so: 'Gia Lâm',
    };
    assert.equal(gomKhoiCaDay([lichHc, lichDay]).length, 2);
  });
});

describe('2. CRUD thật Ca làm việc, Ngày nghỉ lễ & Lịch trình trên SQL Server', () => {
  it('tạo Ca, Ngày nghỉ lễ, Lịch trình; phát hiện trùng lịch (409) & ghi nhận ngoại lệ day_bu', async () => {
    const tag = ctx.uniqueTag();
    const khoa = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { user: daoTao, token: daoTaoToken } = await ctx.createRealUser({ vai_tro_chinh: 'dao_tao' });
    const { user: gv1, token: gv1Token } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });
    const { user: gv2 } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoa.id });

    // Giảng viên bị chặn 403 CRUD ca làm việc & ngày nghỉ lễ
    const gvCreateShift = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: gv1Token,
      body: { ten_ca: `Ca Test ${tag}`, gio_bat_dau: '07:00', gio_ket_thuc: '11:30' },
    });
    assert.equal(gvCreateShift.status, 403);

    // Đào tạo tạo Ca làm việc thật
    const shiftRes = await ctx.requestJson('POST', '/api/ca-lam-viec', {
      token: daoTaoToken,
      body: {
        ten_ca: `Ca Sáng Test ${tag}`,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '11:30',
        nguong_di_muon_phut: 15,
      },
    });
    assert.equal(shiftRes.status, 201);
    const shiftId = shiftRes.body.data.id;
    ctx.trackId('shiftIds', shiftId);

    // Admin tạo Môn học & Ngày nghỉ lễ thật
    const subjRes = await ctx.requestJson('POST', '/api/mon-hoc', {
      token: adminToken,
      body: {
        ten_mon: `Kiến trúc PM ${tag}`,
        ma_mon: `KTPM${tag.toUpperCase()}`,
        so_tin_chi: 3,
        phong_ban_id: khoa.id,
      },
    });
    assert.equal(subjRes.status, 201);
    const subjectId = subjRes.body.data.id;
    ctx.trackId('subjectIds', subjectId);

    const holRes = await ctx.requestJson('POST', '/api/ngay-nghi-le', {
      token: adminToken,
      body: {
        ten_ngay_le: `Lễ Test ${tag}`,
        ngay_bat_dau: '2099-05-01',
        ngay_ket_thuc: '2099-05-02',
        huong_luong: true,
      },
    });
    assert.equal(holRes.status, 201);
    ctx.trackId('holidayIds', holRes.body.data.id);

    // Chặn người xếp lịch tự tạo lịch cho chính mình (403)
    const selfSched = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: daoTaoToken,
      body: {
        nguoi_dung_id: daoTao.id,
        ca_id: shiftId,
        mon_hoc_id: subjectId,
        phong_hoc: `P101-${tag}`,
        thu_trong_tuan: 1,
        tiet_bat_dau: 1,
        so_tiet: 3,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        ngay_bat_dau: '2098-09-01',
        ngay_ket_thuc: '2098-12-30',
        lap_lai_hang_tuan: true,
      },
    });
    assert.equal(selfSched.status, 403);

    // Tạo lịch hợp lệ cho Giảng viên 1 -> 201
    const sched1 = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: daoTaoToken,
      body: {
        nguoi_dung_id: gv1.id,
        ca_id: shiftId,
        mon_hoc_id: subjectId,
        phong_hoc: `P101-${tag}`,
        co_so: 'Gia Lâm',
        thu_trong_tuan: 1,
        tiet_bat_dau: 1,
        so_tiet: 3,
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        ngay_bat_dau: '2098-09-01',
        ngay_ket_thuc: '2098-12-30',
        lap_lai_hang_tuan: true,
        loai_lich: 'chinh_khoa',
      },
    });
    assert.equal(sched1.status, 201);
    const sched1Id = sched1.body.data.id;
    ctx.trackId('scheduleIds', sched1Id);

    // Xếp lịch trùng phòng cho Giảng viên 2 cùng thứ/tiết -> 409 Conflict
    const conflictRoom = await ctx.requestJson('POST', '/api/lich-trinh', {
      token: daoTaoToken,
      body: {
        nguoi_dung_id: gv2.id,
        ca_id: shiftId,
        mon_hoc_id: subjectId,
        phong_hoc: `P101-${tag}`,
        co_so: 'Gia Lâm',
        thu_trong_tuan: 1,
        tiet_bat_dau: 2,
        so_tiet: 2,
        gio_bat_dau: '07:50',
        gio_ket_thuc: '09:30',
        ngay_bat_dau: '2098-09-01',
        ngay_ket_thuc: '2098-12-30',
        lap_lai_hang_tuan: true,
      },
    });
    assert.equal(conflictRoom.status, 409);

    // Ghi nhận ngoại lệ day_bu vào ngày không phải ngày lễ -> 200
    const excRes = await ctx.requestJson('POST', `/api/lich-trinh/${sched1Id}/ngoai-le`, {
      token: daoTaoToken,
      body: {
        ngay: '2098-09-08',
        trang_thai: 'day_bu',
        ngay_day_bu: '2098-09-12',
        ly_do: 'Bù lịch kiểm thử tích hợp',
      },
    });
    assert.equal(excRes.status, 200);

    // Giảng viên 1 xem lịch hôm nay -> 200
    const todayRes = await ctx.requestJson('GET', '/api/lich-trinh/hom-nay', { token: gv1Token });
    assert.equal(todayRes.status, 200);
    assert.equal(timeStringToMinutes('07:30'), 450);
  });
});
