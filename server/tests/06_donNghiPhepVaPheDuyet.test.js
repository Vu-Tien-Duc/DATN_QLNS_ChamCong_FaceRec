// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Đơn nghỉ phép, Quy trình duyệt đa cấp (Khoa -> BGH) & Hủy đơn
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const {
  calculateLeaveDays,
  getLeaveOccurrenceDates,
  formatLeaveRequestDoc,
} = require('../services/donNghiPhep/tinhPhepNam.helper');
const { assertExpectedVersion } = require('../services/donNghiPhep/dongBoChamCongDonTu.helper');

let ctx;

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Tính ngày nghỉ phép & Liệt kê ngày giảng dạy', () => {
  it('loại trừ Chủ nhật và ngày nghỉ lễ khi tính ngày nghỉ; hỗ trợ nửa ngày', () => {
    const holidays = new Set(['2026-12-02']);
    const days = calculateLeaveDays('2026-12-01', '2026-12-07', false, holidays);
    assert.equal(days, 5);

    const halfDay = calculateLeaveDays('2026-12-01', '2026-12-01', true, new Set());
    assert.equal(halfDay, 0.5);
  });

  it('liệt kê chính xác ngày diễn ra theo thứ trong tuần', () => {
    const dates = getLeaveOccurrenceDates('2026-11-30', '2026-12-14', 1);
    assert.deepEqual(dates, ['2026-11-30', '2026-12-07', '2026-12-14']);
  });

  it('xuất phien_ban từ cap_nhat_luc và kiểm tra Optimistic Locking chuẩn UTC ms', () => {
    const sampleDate = new Date('2026-12-02T08:00:00.123Z');
    const vnIso = '2026-12-02T15:00:00.123+07:00';
    const formatted = formatLeaveRequestDoc({ id: '1', cap_nhat_luc: sampleDate, so_ngay: 1, trang_thai: 'pending' });
    assert.equal(formatted.phien_ban, sampleDate.getTime());

    assert.doesNotThrow(() => assertExpectedVersion({ cap_nhat_luc: sampleDate }, sampleDate.getTime()));
    assert.doesNotThrow(() => assertExpectedVersion({ cap_nhat_luc: sampleDate }, vnIso));
    assert.doesNotThrow(() => assertExpectedVersion({ cap_nhat_luc: sampleDate }, undefined));

    assert.throws(
      () => assertExpectedVersion({ cap_nhat_luc: sampleDate }, null),
      (err) => err.statusCode === 409 && err.errorCode === 'OPTIMISTIC_LOCK_CONFLICT'
    );
    assert.throws(
      () => assertExpectedVersion({ cap_nhat_luc: sampleDate }, ''),
      (err) => err.statusCode === 409 && err.errorCode === 'OPTIMISTIC_LOCK_CONFLICT'
    );
    assert.throws(
      () => assertExpectedVersion({ cap_nhat_luc: sampleDate }, sampleDate.getTime() - 1),
      (err) => err.statusCode === 409 && err.errorCode === 'OPTIMISTIC_LOCK_CONFLICT'
    );
  });
});

describe('2. Luồng HTTP thật Tạo đơn -> Phê duyệt 2 cấp Khoa -> BGH & Hủy đơn trên SQL Server', () => {
  it('chặn Admin tạo đơn (403), từ chối biến thể sai (400), chặn tự duyệt và duyệt đủ 2 cấp thật', async () => {
    const khoaA = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const khoaB = await ctx.createRealDept({ loai_don_vi: 'khoa' });

    const { token: adminToken } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { token: bghToken } = await ctx.createRealUser({ vai_tro_chinh: 'bgh' });
    const { token: deanAToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: khoaA.id,
    });
    const { token: deanBToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: khoaB.id,
    });
    const { token: gvAToken } = await ctx.createRealUser({
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: khoaA.id,
    });

    // Admin nộp đơn -> 403
    const adminCreate = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: adminToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Admin thử tạo đơn',
        ngay_bat_dau: '2098-10-05',
        ngay_ket_thuc: '2098-10-05',
      },
    });
    assert.equal(adminCreate.status, 403);

    // Biến thể loại đơn sai chuẩn ('daybu') -> 400
    const badType = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gvAToken,
      body: {
        loai_don: 'daybu',
        ly_do: 'Sai chuẩn enum',
        ngay_bat_dau: '2098-10-05',
        ngay_ket_thuc: '2098-10-05',
      },
    });
    assert.equal(badType.status, 400);

    // Giảng viên Khoa A tạo đơn nghi_phep 5 ngày (> 3 ngày -> duyệt 2 cấp Khoa -> BGH) -> 201 (pending)
    const createRes = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gvAToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Nghỉ phép kiểm thử tích hợp đa cấp',
        ngay_bat_dau: '2098-10-05',
        ngay_ket_thuc: '2098-10-09',
      },
    });
    assert.equal(createRes.status, 201);
    const leaveId = createRes.body.data.id;
    const initialVersion = createRes.body.data.phien_ban;
    assert.equal(typeof initialVersion, 'number');
    assert.equal(initialVersion, new Date(createRes.body.data.cap_nhat_luc).getTime());
    ctx.trackId('leaveIds', leaveId);
    assert.equal(createRes.body.data.trang_thai, 'pending');

    // Gửi phien_ban: null hoặc rỗng -> bị chặn 409 (không cho bỏ qua optimistic locking)
    const nullVersionApprove = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanAToken,
      body: { phien_ban: null },
    });
    assert.equal(nullVersionApprove.status, 409);

    // Giảng viên tự duyệt đơn chính mình -> 403
    const selfApprove = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: gvAToken,
      body: { phien_ban: initialVersion },
    });
    assert.equal(selfApprove.status, 403);

    // Trưởng khoa B (khác khoa) duyệt đơn Khoa A -> 403
    const wrongDean = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanBToken,
      body: { phien_ban: initialVersion },
    });
    assert.equal(wrongDean.status, 403);

    // Trưởng khoa A duyệt cấp 1 với đúng phien_ban -> chuyển sang pending_bgh, cập nhật phien_ban mới
    const step1 = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanAToken,
      body: {
        ghi_chu_duyet: 'Trưởng khoa đồng ý cấp 1',
        phien_ban: initialVersion,
      },
    });
    assert.equal(step1.status, 200, JSON.stringify(step1.body));
    assert.equal(step1.body.data.trang_thai, 'pending_bgh');
    const step1Version = step1.body.data.phien_ban;
    assert.equal(typeof step1Version, 'number');
    assert.equal(step1Version, new Date(step1.body.data.cap_nhat_luc).getTime());

    // Trưởng khoa A cố duyệt tiếp cấp 2 -> 403
    const deanTryStep2 = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: deanAToken,
      body: { phien_ban: step1Version },
    });
    assert.equal(deanTryStep2.status, 403);

    // BGH duyệt cấp 2 bằng phien_ban cũ (initialVersion) -> 409 Optimistic Locking Conflict
    const staleBgh = await ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
      token: bghToken,
      body: { phien_ban: initialVersion },
    });
    assert.equal(staleBgh.status, 409);

    // Hai yêu cầu duyệt cấp 2 đồng thời với cùng phien_ban -> chỉ 1 request thành công (200), request còn lại 409
    const [concurrentA, concurrentB] = await Promise.all([
      ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
        token: bghToken,
        body: { ghi_chu_duyet: 'BGH phê duyệt cuối A', phien_ban: step1Version },
      }),
      ctx.requestJson('PUT', `/api/don-nghi-phep/${leaveId}/phe-duyet`, {
        token: bghToken,
        body: { ghi_chu_duyet: 'BGH phê duyệt cuối B', phien_ban: step1Version },
      }),
    ]);
    const concurrentStatuses = [concurrentA.status, concurrentB.status].sort((a, b) => a - b);
    assert.deepEqual(concurrentStatuses, [200, 409]);
    const winnerStep2 = concurrentA.status === 200 ? concurrentA : concurrentB;
    assert.equal(winnerStep2.body.data.trang_thai, 'approved');

    // Tạo thêm đơn thứ 2 rồi hủy (PUT /:id/huy) với đúng phien_ban -> cancelled
    const create2 = await ctx.requestJson('POST', '/api/don-nghi-phep', {
      token: gvAToken,
      body: {
        loai_don: 'nghi_phep',
        ly_do: 'Đơn thử hủy',
        ngay_bat_dau: '2098-10-15',
        ngay_ket_thuc: '2098-10-15',
      },
    });
    assert.equal(create2.status, 201);
    assert.equal(typeof create2.body.data.phien_ban, 'number');
    ctx.trackId('leaveIds', create2.body.data.id);

    const cancelRes = await ctx.requestJson('PUT', `/api/don-nghi-phep/${create2.body.data.id}/huy`, {
      token: gvAToken,
      body: { phien_ban: create2.body.data.phien_ban },
    });
    assert.equal(cancelRes.status, 200, JSON.stringify(cancelRes.body));
    assert.equal(cancelRes.body.data.trang_thai, 'cancelled');
  });
});
