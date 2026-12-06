// Kiểm thử đơn vị (pure unit tests — không phụ thuộc CSDL) cho các quy tắc Đợt 2: Lịch trình, Nhập Excel nhân sự và Cây phòng ban.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  isValidCalendarDate,
  timeStringToMinutes,
  normalizeRoomKey,
  isSameRoom,
  checkPeriodOrTimeOverlap,
  hasCommonWeek,
  isAdminShiftName,
  extractPeriodRangeFromShiftName,
  isTeachingCapableUser,
  assertTeachingCapableTarget,
  assertSubjectRequiredIfLecturer,
  resolveNonRecurringSingleDate,
  getEffectiveCalendarDates,
  validateMakeupScheduleInput,
  validateScheduleTimeAndDates,
  validateAcademicYearAndSemester,
} = require('../services/nhanSu/lichTrinhValidation.helper');

const {
  MAX_EXCEL_IMPORT_ROWS,
  stripVietnameseAccents,
  resolveStaffCodePrefix,
  generateUniqueStaffCode,
  validateExcelImportBatchBounds,
  buildInitialUsedCodesSet,
  normalizeImportRow,
  collectExistingUserConflicts,
} = require('../services/nhanSu/nguoiDungNhapExcel.helper');

const { createExcelUserImporter } = require('../services/nhanSu/nguoiDungNhapExcel.service');
const { buildDepartmentTree } = require('../services/nhanSu/phongBanHoTro.helper');

describe('Đợt 2 — Pure Unit Tests: lichTrinhValidation.helper', () => {
  it('1. isValidCalendarDate nhận đúng ngày lịch dương và chặn ngày ảo', () => {
    assert.equal(isValidCalendarDate('2024-02-29'), true);
    assert.equal(isValidCalendarDate('2026-09-02'), true);
    assert.equal(isValidCalendarDate('2026-02-29'), false);
    assert.equal(isValidCalendarDate('2026-02-30'), false);
    assert.equal(isValidCalendarDate('2026-04-31'), false);
    assert.equal(isValidCalendarDate('2026/09/02'), false);
    assert.equal(isValidCalendarDate(''), false);
  });

  it('2. Chuẩn hóa tên phòng và kiểm tra giao nhau giờ/tiết/tuần chính xác', () => {
    assert.equal(timeStringToMinutes('07:30'), 450);
    assert.equal(normalizeRoomKey('  Phòng học A301  '), 'a301');
    assert.equal(isSameRoom('Phòng A301', 'a301'), true);
    assert.equal(isSameRoom('Giảng đường B2', 'B2'), true);
    assert.equal(isSameRoom('Phòng A301', 'Phòng A302'), false);

    assert.equal(
      checkPeriodOrTimeOverlap(
        { gio_bat_dau: '07:00', gio_ket_thuc: '09:30' },
        { gio_bat_dau: '09:00', gio_ket_thuc: '11:30' }
      ),
      true
    );
    assert.equal(
      checkPeriodOrTimeOverlap(
        { gio_bat_dau: '07:00', gio_ket_thuc: '09:30' },
        { gio_bat_dau: '09:30', gio_ket_thuc: '11:30' }
      ),
      false
    );
    assert.equal(
      checkPeriodOrTimeOverlap({ tiet_bat_dau: 1, so_tiet: 3 }, { tiet_bat_dau: 3, so_tiet: 2 }),
      true
    );
    assert.equal(
      checkPeriodOrTimeOverlap({ tiet_bat_dau: 1, so_tiet: 3 }, { tiet_bat_dau: 4, so_tiet: 2 }),
      false
    );

    assert.equal(hasCommonWeek([1, 2, 3], [3, 4]), true);
    assert.equal(hasCommonWeek([1, 2], [3, 4]), false);
    assert.equal(hasCommonWeek([], [3, 4]), true);
  });

  it('3. Nhận diện ca hành chính, dải tiết và đối tượng có chức năng giảng dạy', () => {
    assert.equal(isAdminShiftName('Ca Hành chính'), true);
    assert.equal(isAdminShiftName('Ca Sáng (Tiết 1-5)'), false);
    assert.deepEqual(extractPeriodRangeFromShiftName('Ca Sáng (Tiết 1-5)'), {
      startPeriod: 1,
      endPeriod: 5,
      maxPeriods: 5,
    });
    assert.equal(extractPeriodRangeFromShiftName('Ca Hành chính'), null);

    assert.equal(isTeachingCapableUser({ vai_tro_chinh: 'giang_vien' }), true);
    assert.equal(isTeachingCapableUser({ vai_tro_chinh: 'truong_khoa' }), true);
    assert.equal(isTeachingCapableUser({ vai_tro_chinh: 'nhan_vien', loai_nhan_su: 'nhan_vien' }), false);

    assert.throws(
      () => assertTeachingCapableTarget({ vai_tro_chinh: 'tccb', loai_nhan_su: 'can_bo_quan_ly' }),
      (err) => err.statusCode === 400 && err.errorCode === 'SCHEDULE_NON_TEACHING_STAFF_FORBIDDEN'
    );

    assert.throws(
      () =>
        assertSubjectRequiredIfLecturer({
          userDoc: { vai_tro_chinh: 'giang_vien' },
          shiftDoc: { ten_ca: 'Ca Sáng (Tiết 1-5)' },
          mon_hoc_id: null,
        }),
      (err) => err.statusCode === 400 && err.errorCode === 'SCHEDULE_SUBJECT_REQUIRED'
    );

    assert.doesNotThrow(() =>
      assertSubjectRequiredIfLecturer({
        userDoc: { vai_tro_chinh: 'giang_vien' },
        shiftDoc: { ten_ca: 'Ca Hành chính' },
        mon_hoc_id: null,
      })
    );
  });

  it('4. resolveNonRecurringSingleDate & getEffectiveCalendarDates tính đúng ngày lịch thực tế và loại trừ ngoại lệ', () => {
    // 2026-09-07 là Thứ 2 (weekday = 1), 2026-09-09 là Thứ 4 (weekday = 3)
    assert.equal(resolveNonRecurringSingleDate('2026-09-07', '2026-09-13', 3), '2026-09-09');
    assert.throws(
      () => resolveNonRecurringSingleDate('2026-09-07', '2026-09-08', 3),
      (err) => err.statusCode === 400 && err.errorCode === 'SCHEDULE_NON_RECURRING_WEEKDAY_MISMATCH'
    );

    const dates = getEffectiveCalendarDates({
      nguoi_dung_id: 'u1',
      ngay_bat_dau: '2026-09-07',
      ngay_ket_thuc: '2026-09-28',
      thu_trong_tuan: 1,
      lap_lai_hang_tuan: true,
      ngoai_le: [
        { ngay: '2026-09-14', trang_thai: 'nghi' },
        { ngay: '2026-09-21', trang_thai: 'doi_ca', giang_vien_day_thay_id: 'u2' },
      ],
    });
    assert.deepEqual([...dates], ['2026-09-07', '2026-09-28']);
  });

  it('5. validateMakeupScheduleInput, validateScheduleTimeAndDates & validateAcademicYearAndSemester chặn sai quy tắc', () => {
    assert.throws(
      () => validateMakeupScheduleInput({ ngay_day_bu: '2026-09-10', rawLapLaiHangTuan: true }),
      (err) => err.errorCode === 'SCHEDULE_MAKEUP_RECURRING_FORBIDDEN'
    );
    assert.throws(
      () =>
        validateMakeupScheduleInput({
          ngay_bat_dau: '2026-09-10',
          ngay_ket_thuc: '2026-09-12',
          rawLapLaiHangTuan: false,
        }),
      (err) => err.errorCode === 'SCHEDULE_MAKEUP_MULTI_DAY_FORBIDDEN'
    );
    assert.throws(
      () =>
        validateMakeupScheduleInput({
          ngay_day_bu: '2026-09-10',
          ngay_bat_dau: '2026-09-11',
          rawLapLaiHangTuan: false,
        }),
      (err) => err.errorCode === 'SCHEDULE_MAKEUP_DATE_MISMATCH'
    );

    const makeup = validateMakeupScheduleInput({
      ngay_day_bu: '2026-09-10',
      ngay_bat_dau: '2026-09-10',
      ngay_ket_thuc: '2026-09-10',
      rawLapLaiHangTuan: false,
    });
    assert.equal(makeup.ngay_bat_dau, '2026-09-10');
    assert.equal(makeup.ngay_ket_thuc, '2026-09-10');
    assert.equal(makeup.lap_lai_hang_tuan, false);

    assert.throws(
      () =>
        validateScheduleTimeAndDates({
          thu_trong_tuan: 1,
          tiet_bat_dau: 1,
          so_tiet: 3,
          gio_bat_dau: '06:30',
          gio_ket_thuc: '09:00',
          ngay_bat_dau: '2026-09-07',
          ngay_ket_thuc: '2026-12-01',
          shiftDoc: { ten_ca: 'Ca Sáng (Tiết 1-5)', gio_bat_dau: '07:00', gio_ket_thuc: '11:30' },
        }),
      (err) => err.errorCode === 'SCHEDULE_TIME_OUTSIDE_SHIFT'
    );

    assert.throws(
      () =>
        validateScheduleTimeAndDates({
          thu_trong_tuan: 1,
          tiet_bat_dau: 4,
          so_tiet: 3,
          gio_bat_dau: '08:00',
          gio_ket_thuc: '10:30',
          ngay_bat_dau: '2026-09-07',
          ngay_ket_thuc: '2026-12-01',
          shiftDoc: { ten_ca: 'Ca Sáng (Tiết 1-5)', gio_bat_dau: '07:00', gio_ket_thuc: '11:30' },
        }),
      (err) => err.errorCode === 'SCHEDULE_PERIOD_OUTSIDE_SHIFT'
    );

    assert.doesNotThrow(() =>
      validateAcademicYearAndSemester({
        nam_hoc: '2026-2027',
        hoc_ky: 1,
        ngay_bat_dau: '2026-09-07',
        ngay_ket_thuc: '2026-12-20',
      })
    );
    assert.throws(
      () =>
        validateAcademicYearAndSemester({
          nam_hoc: '2026-2028',
          hoc_ky: 1,
          ngay_bat_dau: '2026-09-07',
          ngay_ket_thuc: '2026-12-20',
        }),
      (err) => err.errorCode === 'SCHEDULE_ACADEMIC_YEAR_INVALID'
    );
    assert.throws(
      () =>
        validateAcademicYearAndSemester({
          nam_hoc: '2026-2027',
          hoc_ky: 2,
          ngay_bat_dau: '2026-09-07',
          ngay_ket_thuc: '2026-12-20',
        }),
      (err) => err.errorCode === 'SCHEDULE_SEMESTER_DATE_MISMATCH'
    );
  });
});

describe('Đợt 2 — Pure Unit Tests: nguoiDungNhapExcel.helper & createExcelUserImporter seam', () => {
  it('6. Chuẩn hóa dấu, sinh mã cán bộ duy nhất và kiểm tra giới hạn đợt nhập Excel', () => {
    assert.equal(stripVietnameseAccents('Phó Trưởng Khoa Đào tạo'), 'pho truong khoa dao tao');
    assert.equal(resolveStaffCodePrefix('giang_vien', 'Phó Trưởng Khoa'), 'PK');
    assert.equal(resolveStaffCodePrefix('truong_khoa', ''), 'TK');
    assert.equal(resolveStaffCodePrefix('giang_vien', ''), 'GV');

    const used = buildInitialUsedCodesSet([{ ma_can_bo: 'GV001' }], [{ ma_can_bo: 'gv002' }]);
    assert.equal(generateUniqueStaffCode('giang_vien', '', used), 'GV003');
    assert.equal(generateUniqueStaffCode('giang_vien', '', used), 'GV004');

    const row = normalizeImportRow({ ho_ten: 'Nguyễn A', email: 'a@test.vn' }, used);
    assert.equal(row.ma_can_bo, 'GV005');
    assert.equal(row.mat_khau, '123456');

    assert.throws(() => validateExcelImportBatchBounds([]), (err) => err.statusCode === 400);
    assert.throws(
      () => validateExcelImportBatchBounds(Array.from({ length: MAX_EXCEL_IMPORT_ROWS + 1 }, () => ({}))),
      (err) => err.statusCode === 400
    );

    const conflicts = collectExistingUserConflicts(
      [
        { rowNumber: 1, prepared: { userRecord: { email: 'dup@test.vn', ma_can_bo: 'GV100' } } },
        { rowNumber: 2, prepared: { userRecord: { email: 'ok@test.vn', ma_can_bo: 'GV001' } } },
      ],
      [{ email: 'dup@test.vn', ma_can_bo: 'GV001' }]
    );
    assert.equal(conflicts.length, 2);
  });

  it('7. createExcelUserImporter: chặn trùng trong file không mở giao dịch, và băm mật khẩu dùng lại hashCache khi hợp lệ', async () => {
    let txCount = 0;
    let hashCalls = 0;
    const persisted = [];
    const audits = [];

    const importer = createExcelUserImporter({
      NguoiDung: {
        findAll: async (opts) => {
          if (opts?.attributes?.length === 1 && opts.attributes[0] === 'ma_can_bo') {
            return [{ ma_can_bo: 'GV001' }];
          }
          if (opts?.where?.id) {
            return persisted.map((p, idx) => ({ id: `id-${idx + 1}`, ...p.userRecord }));
          }
          return [];
        },
      },
      NhatKyKiemToan: {
        create: async (entry) => {
          audits.push(entry);
          return entry;
        },
      },
      runInTransaction: async (fn) => {
        txCount += 1;
        return fn({ mockTx: true });
      },
      bcrypt: {
        genSalt: async () => 'salt',
        hash: async (pwd) => {
          hashCalls += 1;
          return `hashed:${pwd}`;
        },
      },
      prepareNewUserRecords: async (row) => ({
        userRecord: {
          ho_ten: row.ho_ten,
          email: String(row.email).trim().toLowerCase(),
          ma_can_bo: row.ma_can_bo,
          vai_tro_chinh: row.vai_tro_chinh || 'giang_vien',
        },
        rawPassword: row.mat_khau,
      }),
      persistPreparedUser: async (prepared, hashedPassword) => {
        persisted.push({ ...prepared, hashedPassword });
        return { id: `id-${persisted.length}` };
      },
      formatUserDetail: (u) => ({ id: u.id, email: u.email, ma_can_bo: u.ma_can_bo }),
    });

    // Trường hợp trùng email trong cùng file -> 400 EXCEL_IMPORT_VALIDATION_FAILED, không mở transaction
    await assert.rejects(
      () =>
        importer.importUsersFromExcel(
          [
            { ho_ten: 'A', email: 'same@test.vn' },
            { ho_ten: 'B', email: 'SAME@test.vn' },
          ],
          { id: 'admin-1' }
        ),
      (err) => err.statusCode === 400 && err.errorCode === 'EXCEL_IMPORT_VALIDATION_FAILED'
    );
    assert.equal(txCount, 0);

    // Trường hợp hợp lệ: 2 dòng dùng chung mật khẩu mặc định -> chỉ hash 1 lần, ghi trong 1 transaction
    const result = await importer.importUsersFromExcel(
      [
        { ho_ten: 'GV 1', email: 'gv1@test.vn' },
        { ho_ten: 'GV 2', email: 'gv2@test.vn' },
      ],
      { id: 'admin-1' },
      '127.0.0.1'
    );
    assert.equal(txCount, 1);
    assert.equal(hashCalls, 1);
    assert.equal(result.totalCreated, 2);
    assert.equal(result.users[0].ma_can_bo, 'GV002');
    assert.equal(result.users[1].ma_can_bo, 'GV003');
    assert.equal(audits.length, 1);
    assert.equal(audits[0].hanh_dong, 'IMPORT_USERS_EXCEL');
  });
});

describe('Đợt 2 — Pure Unit Tests: phongBanHoTro.helper.buildDepartmentTree', () => {
  it('8. Dựng cây Khoa -> Bộ môn và chặn vòng lặp chu trình vô hạn', () => {
    const flat = [
      { id: 'k1', ten_phong_ban: 'Khoa CNTT', don_vi_cha_id: null },
      { id: 'bm1', ten_phong_ban: 'BM Phần mềm', don_vi_cha_id: 'k1' },
      { id: 'bm2', ten_phong_ban: 'BM Mạng', don_vi_cha_id: 'k1' },
    ];
    const tree = buildDepartmentTree(flat, null);
    assert.equal(tree.length, 1);
    assert.equal(tree[0].id, 'k1');
    assert.equal(tree[0].danh_sach_con.length, 2);

    // Kiểm tra chống vòng lặp (chu trình a -> b -> a)
    const cyclic = [
      { id: 'a', ten_phong_ban: 'A', don_vi_cha_id: 'b' },
      { id: 'b', ten_phong_ban: 'B', don_vi_cha_id: 'a' },
    ];
    const cyclicTree = buildDepartmentTree(cyclic, 'b');
    assert.equal(cyclicTree.length, 1);
    assert.equal(cyclicTree[0].id, 'a');
    assert.equal(cyclicTree[0].danh_sach_con[0].id, 'b');
    assert.deepEqual(cyclicTree[0].danh_sach_con[0].danh_sach_con, []);
  });
});
