// Kiểm thử Luồng 3: Sinh trắc học khuôn mặt, Mã hóa AES-256-GCM, Chống trùng lặp & Phân quyền quản lý Face ID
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

const { NguoiDung, MauKhuonMat, PhongBan, VaiTroNguoiDung } = require('../models');
const {
  isEncryptedEnvelope,
  encryptBiometricJson,
  decryptBiometricJson,
} = require('../utils/maHoaSinhTrac');
const {
  computeNormalizedCentroid,
  cosineSimilarity,
  checkDuplicateFace,
} = require('../utils/hoTroChamCong');
const { assertCanManageFace, registerFaceDescriptorForUser } = require('../services/khuonMat/mauKhuonMat.service');
const khuonMatRoutes = require('../routes/khuonMat.routes');

const { stub, restoreAll } = createStubManager();

afterEach(() => {
  restoreAll();
});

const makeUnitVector = (hotIndex = 0) =>
  Array.from({ length: 512 }, (_, idx) => (idx === hotIndex ? 1 : 0));

describe('1. Mã hóa AES-256-GCM & Vector 512D', () => {
  it('mã hóa vector 512 chiều và giải mã khôi phục chính xác', () => {
    const vec512 = Array.from({ length: 512 }, (_, idx) => Number(((idx % 10) * 0.05).toFixed(4)));
    const encryptedStr = encryptBiometricJson([vec512]);
    assert.equal(typeof encryptedStr, 'string');

    const envelope = JSON.parse(encryptedStr);
    assert.equal(isEncryptedEnvelope(envelope), true);
    assert.equal(envelope.alg, 'aes-256-gcm');

    const decrypted = decryptBiometricJson(encryptedStr, []);
    assert.deepEqual(decrypted, [vec512]);
  });

  it('từ chối giải mã khi dữ liệu bị giả mạo / thay đổi', () => {
    const encryptedStr = encryptBiometricJson([1, 2, 3]);
    const tampered = JSON.parse(encryptedStr);
    tampered.data = Buffer.from('corrupted-payload').toString('base64');

    const res = decryptBiometricJson(JSON.stringify(tampered), null);
    assert.equal(res, null);
  });

  it('chuẩn hóa vector trung tâm L2, tính cosine similarity và phát hiện trùng khuôn mặt', () => {
    const v1 = makeUnitVector(0);
    const v2 = makeUnitVector(1);
    const centroid = computeNormalizedCentroid([v1, v1]);
    assert.equal(centroid.length, 512);
    assert.ok(Math.abs(centroid[0] - 1) < 1e-6);
    assert.equal(cosineSimilarity(v1, v1), 1);
    assert.equal(cosineSimilarity(v1, v2), 0);

    const dup = checkDuplicateFace([v1], [
      { id: UUIDS.NHAN_VIEN, ho_ten: 'Cán bộ khác', faceDescriptors: [v1] },
    ]);
    assert.equal(dup.isDuplicate, true);
    assert.equal(dup.duplicateUser.id, UUIDS.NHAN_VIEN);

    const noDup = checkDuplicateFace([v1], [
      { id: UUIDS.NHAN_VIEN, ho_ten: 'Cán bộ khác', faceDescriptors: [v2] },
    ]);
    assert.equal(noDup.isDuplicate, false);
  });
});

describe('2. Phân quyền đăng ký / xóa khuôn mặt (assertCanManageFace)', () => {
  it('chặn người dùng tự thao tác khuôn mặt của chính mình (403 FACE_SELF_MANAGE_FORBIDDEN)', async () => {
    const tccb = makeUser({ id: UUIDS.TCCB, vai_tro_chinh: 'tccb' });
    await assert.rejects(
      () => assertCanManageFace(tccb, tccb, 'đăng ký'),
      (err) => err.statusCode === 403 && err.errorCode === 'FACE_SELF_MANAGE_FORBIDDEN'
    );
  });

  it('chặn đăng ký khuôn mặt cho tài khoản Admin (403 FACE_ADMIN_EXEMPT)', async () => {
    const tccb = makeUser({ id: UUIDS.TCCB, vai_tro_chinh: 'tccb' });
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });
    await assert.rejects(
      () => assertCanManageFace(tccb, admin, 'đăng ký'),
      (err) => err.statusCode === 403 && err.errorCode === 'FACE_ADMIN_EXEMPT'
    );
  });

  it('chặn Trưởng khoa đăng ký cho nhân sự khoa khác và cho phép nhân sự thuộc khoa mình', async () => {
    const tk = makeUser({ id: UUIDS.TRUONG_KHOA, vai_tro_chinh: 'truong_khoa', don_vi_chinh_id: UUIDS.DEPT_CNTT });
    const gvSame = makeUser({ id: UUIDS.GIANG_VIEN, don_vi_chinh_id: UUIDS.DEPT_CNTT });
    const gvOther = makeUser({ id: UUIDS.NHAN_VIEN, don_vi_chinh_id: UUIDS.DEPT_KHAC });

    stub(PhongBan, 'findAll', async () => []);
    stub(NguoiDung, 'findByPk', async (id) => (String(id) === gvSame.id ? gvSame : gvOther));
    stub(VaiTroNguoiDung, 'findAll', async () => []);

    await assert.doesNotReject(() => assertCanManageFace(tk, gvSame, 'đăng ký'));

    await assert.rejects(
      () => assertCanManageFace(tk, gvOther, 'đăng ký'),
      (err) => err.statusCode === 403 && err.errorCode === 'FACE_OUT_OF_SCOPE'
    );
  });

  it('từ chối vector không đủ 512 chiều khi đăng ký (400)', async () => {
    const admin = makeUser({ id: UUIDS.ADMIN, vai_tro_chinh: 'admin' });
    await assert.rejects(
      () =>
        registerFaceDescriptorForUser({
          id: UUIDS.GIANG_VIEN,
          faceDescriptor: [0.1, 0.2, 0.3],
          currentUser: admin,
        }),
      (err) => err.statusCode === 400
    );
  });
});

describe('3. Routes /api/khuon-mat', () => {
  it('chặn giảng viên đăng ký khuôn mặt qua /dang-ky-da-goc (403) và cho phép xem trạng thái bản thân (200)', async () => {
    const app = createMountedApp('/api/khuon-mat', khuonMatRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    stubAuthAndTx(stub, gv);
    stub(MauKhuonMat, 'findOne', async () => null);

    const enrollBlocked = await dispatchRequest(app, {
      method: 'POST',
      url: '/api/khuon-mat/dang-ky-da-goc',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(enrollBlocked.status, 403);

    const statusRes = await dispatchRequest(app, {
      method: 'GET',
      url: '/api/khuon-mat/trang-thai-dang-ky',
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.da_dang_ky_face, false);
  });

  it('chặn giảng viên xóa dữ liệu khuôn mặt của người khác (403)', async () => {
    const app = createMountedApp('/api/khuon-mat', khuonMatRoutes);
    const gv = makeUser({ id: UUIDS.GIANG_VIEN, vai_tro_chinh: 'giang_vien' });
    const otherUser = makeUser({ id: UUIDS.NHAN_VIEN, vai_tro_chinh: 'nhan_vien', ma_can_bo: 'NV001' });
    stubAuthAndTx(stub, gv);
    stub(NguoiDung, 'findByPk', async (id) => (String(id) === UUIDS.NHAN_VIEN ? otherUser : gv));
    stub(NguoiDung, 'findAll', async () => [otherUser]);

    const delBlocked = await dispatchRequest(app, {
      method: 'DELETE',
      url: `/api/khuon-mat/du-lieu/${UUIDS.NHAN_VIEN}`,
      headers: { authorization: `Bearer ${signAccessToken(gv)}` },
    });
    assert.equal(delBlocked.status, 403);
  });
});
