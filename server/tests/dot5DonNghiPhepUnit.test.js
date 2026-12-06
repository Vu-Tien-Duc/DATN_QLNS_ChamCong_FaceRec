// Kiểm thử đơn vị (Pure Unit & Seam Tests) cho Đợt 5 — Quy tắc tạo đơn, tệp đính kèm, Optimistic Locking và phân quyền duyệt đa cấp.
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  VALID_LEAVE_TYPES,
  validateBaseLeaveDates,
  resolveLeaveAttachment,
} = require('../services/donNghiPhep/quyTacTaoDon.helper');
const {
  validateLeaveApprovalPermission,
  assertExpectedVersion,
} = require('../services/donNghiPhep/quyenVaPhienBanDon.helper');
const {
  calculateLeaveDays,
  isValidAttachmentUrl,
} = require('../services/donNghiPhep/tinhPhepNam.helper');
const { PERMISSIONS } = require('../config/permissions');

test('Đợt 5 — validateBaseLeaveDates: chuẩn hóa loại đơn snake_case, chặn lùi quá khứ và kiểm tra khung 30 ngày giải trình', () => {
  assert.deepEqual(VALID_LEAVE_TYPES, [
    'nghi_phep',
    'day_bu',
    'doi_ca',
    'nghi_om',
    'viec_rieng',
    'giai_trinh_cong',
    'giai_trinh_thieu_check_out',
  ]);

  const fixedNow = new Date('2026-12-06T09:00:00+07:00');

  // Hợp lệ: nghi_phep trong tương lai
  const ok = validateBaseLeaveDates({
    loai_don: 'nghi_phep',
    ly_do: 'Xin nghỉ phép giải quyết việc gia đình',
    ngay_bat_dau: '2026-12-10',
    ngay_ket_thuc: '2026-12-12',
    now: fixedNow,
  });
  assert.equal(ok.canonicalType, 'nghi_phep');
  assert.equal(ok.startKey, '2026-12-10');
  assert.equal(ok.endKey, '2026-12-12');
  assert.equal(ok.isTimeOffLeaveType, true);

  // Chặn loại đơn không hợp lệ (biến thể sai chuẩn)
  assert.throws(
    () =>
      validateBaseLeaveDates({
        loai_don: 'DAYBU',
        ly_do: 'Xin đăng ký dạy bù học phần',
        ngay_bat_dau: '2026-12-10',
        ngay_ket_thuc: '2026-12-10',
        now: fixedNow,
      }),
    (err) => err.statusCode === 400
  );

  // Chặn đơn nghỉ lùi quá khứ
  assert.throws(
    () =>
      validateBaseLeaveDates({
        loai_don: 'nghi_phep',
        ly_do: 'Xin nghỉ lùi ngày hôm qua',
        ngay_bat_dau: '2026-12-05',
        ngay_ket_thuc: '2026-12-05',
        now: fixedNow,
      }),
    (err) => err.statusCode === 400
  );

  // Đơn giải trình công trong vòng 30 ngày -> hợp lệ; quá 30 ngày hoặc tương lai -> 400
  const okExplain = validateBaseLeaveDates({
    loai_don: 'giai_trinh_cong',
    ly_do: 'Quên quét khuôn mặt khi giảng dạy',
    ngay_bat_dau: '2026-12-01',
    ngay_ket_thuc: '2026-12-01',
    now: fixedNow,
  });
  assert.equal(okExplain.canonicalType, 'giai_trinh_cong');

  assert.throws(
    () =>
      validateBaseLeaveDates({
        loai_don: 'giai_trinh_cong',
        ly_do: 'Giải trình quá hạn hơn 30 ngày',
        ngay_bat_dau: '2026-10-01',
        ngay_ket_thuc: '2026-10-01',
        now: fixedNow,
      }),
    (err) => err.statusCode === 400
  );

  assert.throws(
    () =>
      validateBaseLeaveDates({
        loai_don: 'giai_trinh_thieu_check_out',
        ly_do: 'Giải trình cho ngày tương lai',
        ngay_bat_dau: '2026-12-08',
        ngay_ket_thuc: '2026-12-08',
        now: fixedNow,
      }),
    (err) => err.statusCode === 400
  );

  // Lý do quá ngắn -> 400
  assert.throws(
    () =>
      validateBaseLeaveDates({
        loai_don: 'nghi_phep',
        ly_do: 'abc',
        ngay_bat_dau: '2026-12-10',
        ngay_ket_thuc: '2026-12-10',
        now: fixedNow,
      }),
    (err) => err.statusCode === 400
  );
});

test('Đợt 5 — calculateLeaveDays: trừ Chủ nhật, trừ ngày nghỉ lễ và hỗ trợ nửa ngày (0.5)', () => {
  // 2026-12-07 (Thứ 2) -> 2026-12-13 (Chủ nhật) = 6 ngày làm việc (trừ CN 2026-12-13)
  const weekDays = calculateLeaveDays(new Date('2026-12-07'), new Date('2026-12-13'), false, new Set());
  assert.equal(weekDays, 6);

  // Nếu có 1 ngày lễ vào 2026-12-09 -> còn 5 ngày
  const withHoliday = calculateLeaveDays(
    new Date('2026-12-07'),
    new Date('2026-12-13'),
    false,
    new Set(['2026-12-09'])
  );
  assert.equal(withHoliday, 5);

  // Chỉ rơi vào Chủ nhật (2026-12-13) -> 0 ngày
  const sundayOnly = calculateLeaveDays(new Date('2026-12-13'), new Date('2026-12-13'), false, new Set());
  assert.equal(sundayOnly, 0);

  // Nghỉ nửa ngày vào ngày làm việc -> 0.5
  const halfDay = calculateLeaveDays(new Date('2026-12-08'), new Date('2026-12-08'), true, new Set());
  assert.equal(halfDay, 0.5);
});

test('Đợt 5 — resolveLeaveAttachment & isValidAttachmentUrl: tải MinIO qua seam, chặn URL độc hại / path traversal', async () => {
  assert.equal(isValidAttachmentUrl('/api/tai-tep/tep/leave-123.pdf'), true);
  assert.equal(isValidAttachmentUrl('https://storage.example.edu.vn/minh-chung.png'), true);
  assert.equal(isValidAttachmentUrl('javascript:alert(1)'), false);
  assert.equal(isValidAttachmentUrl('/api/tai-tep/tep/../../etc/passwd'), false);

  const uploadedCalls = [];
  const fakeMinio = {
    putObject: async (key, buffer, mimeType, meta) => {
      uploadedCalls.push({ key, size: buffer.length, mimeType, meta });
    },
  };

  const url = await resolveLeaveAttachment(
    {
      file: { buffer: Buffer.from('pdf-bytes'), originalname: 'giay-kham.pdf', mimetype: 'application/pdf' },
      userId: 'u-1',
    },
    { minioStorage: fakeMinio }
  );
  assert.match(url, /^\/api\/tai-tep\/tep\/leave-[0-9a-f-]+\.pdf$/i);
  assert.equal(uploadedCalls.length, 1);
  assert.equal(uploadedCalls[0].mimeType, 'application/pdf');

  // Chặn URL không hợp lệ
  await assert.rejects(
    () => resolveLeaveAttachment({ tep_dinh_kem: 'javascript:alert(1)', userId: 'u-1' }),
    (err) => err.statusCode === 400 && err.errorCode === 'INVALID_ATTACHMENT_URL'
  );
});

test('Đợt 5 — assertExpectedVersion & validateLeaveApprovalPermission: chống xung đột phiên bản và kiểm tra phân quyền duyệt đa cấp', async () => {
  const updatedAt = new Date('2026-12-06T03:00:00.000Z');
  const reqDoc = { cap_nhat_luc: updatedAt };

  // Khớp timestamp số và chuỗi ISO
  assert.doesNotThrow(() => assertExpectedVersion(reqDoc, updatedAt.getTime()));
  assert.doesNotThrow(() => assertExpectedVersion(reqDoc, updatedAt.toISOString()));
  assert.doesNotThrow(() => assertExpectedVersion(reqDoc, undefined));

  // Lệch version hoặc chuỗi rác -> 409 OPTIMISTIC_LOCK_CONFLICT
  assert.throws(
    () => assertExpectedVersion(reqDoc, updatedAt.getTime() - 1000),
    (err) => err.statusCode === 409 && err.errorCode === 'OPTIMISTIC_LOCK_CONFLICT'
  );
  assert.throws(
    () => assertExpectedVersion(reqDoc, 'not-a-timestamp'),
    (err) => err.statusCode === 409 && err.errorCode === 'OPTIMISTIC_LOCK_CONFLICT'
  );

  // 1. Chặn tự duyệt đơn của chính mình
  const selfCheck = await validateLeaveApprovalPermission(
    { id: 'u-1', vai_tro_chinh: 'truong_khoa' },
    { nguoi_dung_id: 'u-1', trang_thai: 'pending' }
  );
  assert.equal(selfCheck.allowed, false);
  assert.equal(selfCheck.errorCode, 'CANNOT_APPROVE_OWN_REQUEST');

  // 2. Đơn pending_bgh: Trưởng khoa bị từ chối, BGH được duyệt cấp 2
  const deanOnBgh = await validateLeaveApprovalPermission(
    { id: 'u-dean', vai_tro_chinh: 'truong_khoa' },
    { nguoi_dung_id: 'u-gv', trang_thai: 'pending_bgh' }
  );
  assert.equal(deanOnBgh.allowed, false);
  assert.equal(deanOnBgh.errorCode, 'BGH_APPROVAL_REQUIRED');

  const bghOnBgh = await validateLeaveApprovalPermission(
    { id: 'u-bgh', vai_tro_chinh: 'bgh' },
    { nguoi_dung_id: 'u-gv', trang_thai: 'pending_bgh' }
  );
  assert.equal(bghOnBgh.allowed, true);
  assert.equal(bghOnBgh.approverLevel, 2);

  // 3. Trưởng khoa duyệt đơn cấp 1 của giảng viên cùng khoa -> allowed; ngoài khoa -> OUT_OF_DEPARTMENT_SCOPE
  const deanSameDept = await validateLeaveApprovalPermission(
    { id: 'u-dean', vai_tro_chinh: 'truong_khoa', quyen_hieu_luc: [PERMISSIONS.DON_TU_DUYET_CAP_1] },
    { nguoi_dung_id: 'u-gv', trang_thai: 'pending' },
    {
      findApplicant: async () => ({ id: 'u-gv', vai_tro_chinh: 'giang_vien', danh_sach_vai_tro: [] }),
      isUserInDeanScope: async () => true,
    }
  );
  assert.equal(deanSameDept.allowed, true);
  assert.equal(deanSameDept.approverLevel, 1);

  const deanOutOfScope = await validateLeaveApprovalPermission(
    { id: 'u-dean', vai_tro_chinh: 'truong_khoa', quyen_hieu_luc: [PERMISSIONS.DON_TU_DUYET_CAP_1] },
    { nguoi_dung_id: 'u-gv-other', trang_thai: 'pending' },
    {
      findApplicant: async () => ({ id: 'u-gv-other', vai_tro_chinh: 'giang_vien', danh_sach_vai_tro: [] }),
      isUserInDeanScope: async () => false,
    }
  );
  assert.equal(deanOutOfScope.allowed, false);
  assert.equal(deanOutOfScope.errorCode, 'OUT_OF_DEPARTMENT_SCOPE');

  // 4. Trưởng khoa không thể duyệt đơn của Trưởng khoa khác
  const deanOnDean = await validateLeaveApprovalPermission(
    { id: 'u-dean-1', vai_tro_chinh: 'truong_khoa' },
    { nguoi_dung_id: 'u-dean-2', trang_thai: 'pending' },
    {
      findApplicant: async () => ({ id: 'u-dean-2', vai_tro_chinh: 'truong_khoa', danh_sach_vai_tro: [] }),
      isUserInDeanScope: async () => true,
    }
  );
  assert.equal(deanOnDean.allowed, false);
  assert.equal(deanOnDean.errorCode, 'DEAN_LEAVE_REQUIRES_BGH');
});
