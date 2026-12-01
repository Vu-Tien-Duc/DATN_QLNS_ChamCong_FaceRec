// Kiểm thử tích hợp thật (HTTP Express + SQL Server): Sinh trắc học khuôn mặt, AES-256-GCM & Vector 512D
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createRealTestContext } = require('./hoTroKiemThu');
const { encryptBiometricJson, decryptBiometricJson } = require('../utils/maHoaSinhTrac');
const { computeNormalizedCentroid, checkDuplicateFace } = require('../utils/hoTroKhuonMat');
const { assertCanManageFace, registerFaceDescriptorForUser } = require('../services/khuonMat/mauKhuonMat.service');

let ctx;

const makeUnitVector = (seedIndex, dims = 512) => {
  const vec = Array.from({ length: dims }, () => 0);
  vec[seedIndex % dims] = 1;
  return vec;
};

before(async () => {
  ctx = await createRealTestContext();
});

after(async () => {
  await ctx.teardown();
});

describe('1. Mã hóa AES-256-GCM & Toán học Vector 512D', () => {
  it('mã hóa/giải mã vector 512D chính xác và từ chối dữ liệu giả mạo', () => {
    const rawVec = makeUnitVector(7, 512);
    const encrypted = encryptBiometricJson([rawVec]);
    assert.equal(typeof encrypted, 'string');

    const decrypted = decryptBiometricJson(encrypted);
    assert.equal(Array.isArray(decrypted), true);
    assert.equal(decrypted[0].length, 512);
    assert.equal(decrypted[0][7], 1);

    const parsedEnvelope = JSON.parse(encrypted);
    parsedEnvelope.tag = Buffer.alloc(16, 0).toString('base64');
    assert.equal(decryptBiometricJson(JSON.stringify(parsedEnvelope)), null);
  });

  it('tính centroid chuẩn hóa L2 và phát hiện trùng khuôn mặt giữa hai người dùng', () => {
    const v1 = makeUnitVector(10, 512);
    const v2 = makeUnitVector(11, 512);
    const centroid = computeNormalizedCentroid([v1, v2]);
    assert.equal(centroid.length, 512);

    const norm = Math.sqrt(centroid.reduce((s, val) => s + val * val, 0));
    assert.ok(Math.abs(norm - 1) < 1e-6);

    const dup = checkDuplicateFace([v1], [{ id: 'u2', ho_ten: 'GV Khác', faceDescriptors: [v1] }]);
    assert.equal(dup.isDuplicate, true);
    assert.equal(dup.duplicateUser.id, 'u2');

    const distinct = checkDuplicateFace([v1], [{ id: 'u3', ho_ten: 'GV 3', faceDescriptors: [v2] }]);
    assert.equal(distinct.isDuplicate, false);
  });
});

describe('2. Phân quyền & Lưu trữ thật bảng MauKhuonMat trên SQL Server', () => {
  it('chặn tự thao tác, chặn Admin, chặn Trưởng khoa khác khoa và cho phép đăng ký/xóa thật trong CSDL', async () => {
    const khoaA = await ctx.createRealDept({ loai_don_vi: 'khoa' });
    const khoaB = await ctx.createRealDept({ loai_don_vi: 'khoa' });

    const { user: admin } = await ctx.createRealUser({ vai_tro_chinh: 'admin' });
    const { user: deanA } = await ctx.createRealUser({ vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: khoaA.id });
    const { user: gvA, token: gvAToken } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaA.id });
    const { user: gvB } = await ctx.createRealUser({ vai_tro_chinh: 'giang_vien', don_vi_chinh_id: khoaB.id });

    // Tự quản lý khuôn mặt -> bị chặn
    await assert.rejects(
      () => assertCanManageFace(gvA, gvA, 'đăng ký'),
      (err) => err.statusCode === 403 && err.errorCode === 'FACE_SELF_MANAGE_FORBIDDEN'
    );

    // Đăng ký cho Admin -> miễn trừ (chặn 403)
    await assert.rejects(
      () => assertCanManageFace(deanA, admin, 'đăng ký'),
      (err) => err.statusCode === 403 && err.errorCode === 'FACE_ADMIN_EXEMPT'
    );

    // Trưởng khoa A không quản lý giảng viên khoa B
    await assert.rejects(
      () => assertCanManageFace(deanA, gvB, 'đăng ký'),
      (err) => err.statusCode === 403
    );

    // Vector không đủ 512 chiều -> 400
    await assert.rejects(
      () =>
        registerFaceDescriptorForUser({
          id: gvA.id,
          descriptors: [[0.1, 0.2]],
          currentUser: deanA,
          syncFaiss: false,
        }),
      (err) => err.statusCode === 400
    );

    // Đăng ký thật vào bảng MauKhuonMat trên SQL Server
    const regResult = await registerFaceDescriptorForUser({
      id: gvA.id,
      descriptors: [makeUnitVector(100, 512), makeUnitVector(101, 512)],
      currentUser: deanA,
      syncFaiss: false,
    });
    assert.equal(regResult.da_dang_ky_face, true);
    assert.equal(regResult.so_luong_mau, 2);

    // Kiểm tra HTTP GET /api/khuon-mat/trang-thai-dang-ky/:id trả về đúng từ SQL Server
    const statusRes = await ctx.requestJson('GET', `/api/khuon-mat/trang-thai-dang-ky/${gvA.id}`, {
      token: gvAToken,
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.da_dang_ky_face, true);
    assert.equal(statusRes.body.data.so_luong_mau, 2);

    // Giảng viên tự xóa khuôn mặt chính mình qua HTTP -> 403
    const selfDel = await ctx.requestJson('DELETE', `/api/khuon-mat/du-lieu/${gvA.id}`, {
      token: gvAToken,
    });
    assert.equal(selfDel.status, 403);

    // Trưởng khoa A xóa khuôn mặt giảng viên khoa mình qua HTTP -> 200
    const { token: deanAToken } = await ctx.createRealUser({
      vai_tro_chinh: 'truong_khoa',
      don_vi_chinh_id: khoaA.id,
    });
    const okDel = await ctx.requestJson('DELETE', `/api/khuon-mat/du-lieu/${gvA.id}`, {
      token: deanAToken,
    });
    assert.equal(okDel.status, 200);

    const statusAfter = await ctx.requestJson('GET', `/api/khuon-mat/trang-thai-dang-ky/${gvA.id}`, {
      token: gvAToken,
    });
    assert.equal(statusAfter.status, 200);
    assert.equal(statusAfter.body.data.da_dang_ky_face, false);
  });
});
