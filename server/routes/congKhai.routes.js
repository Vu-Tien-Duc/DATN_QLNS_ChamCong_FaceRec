// Tuyến API công khai (không yêu cầu đăng nhập) cung cấp dữ liệu thực về đội ngũ giảng viên NTU.
const express = require('express');
const { Op } = require('sequelize');
const { NguoiDung, HoSoCanBo, PhongBan, MauKhuonMat } = require('../models');
const { getObject } = require('../config/minio');
const { classifyFileByName } = require('../services/heThong/chinhSachQuyenTep.helper');

const router = express.Router();

const PUBLIC_FACULTY_ROLES = [
  'truong_khoa',
  'pho_khoa',
  'truong_bo_mon',
  'pho_bo_mon',
  'giang_vien',
];

const ROLE_PRIORITY = {
  truong_khoa: 1,
  pho_khoa: 2,
  truong_bo_mon: 3,
  pho_bo_mon: 4,
  giang_vien: 5,
};

const RANK_PRIORITY = {
  gs: 1,
  giao_su: 1,
  pgs: 2,
  pho_giao_su: 2,
};

const DEGREE_PRIORITY = {
  tien_si: 1,
  ts: 1,
  thac_si: 2,
  ths: 2,
  cu_nhan: 3,
  dai_hoc: 3,
};

const extractAvatarObjectKey = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Strip domain if internal URL
  cleaned = cleaned.replace(/^https?:\/\/[^/]+/i, '');
  if (cleaned.startsWith('/api/tai-tep/tep/')) {
    return cleaned.slice('/api/tai-tep/tep/'.length);
  }
  if (cleaned.startsWith('/uploads/faces/')) {
    return cleaned.slice('/uploads/faces/'.length);
  }
  if (cleaned.startsWith('/uploads/')) {
    return cleaned.slice('/uploads/'.length);
  }
  if (cleaned.startsWith('/api/uploads/faces/')) {
    return cleaned.slice('/api/uploads/faces/'.length);
  }
  if (cleaned.startsWith('/api/uploads/')) {
    return cleaned.slice('/api/uploads/'.length);
  }
  return cleaned.replace(/^\/+/, '');
};

const resolvePublicAvatarUrl = (userId, rawAvatar) => {
  if (!rawAvatar || typeof rawAvatar !== 'string') return null;
  const trimmed = rawAvatar.trim();
  if (!trimmed) return null;

  const isExternalPublic =
    /^https?:\/\//i.test(trimmed) &&
    !trimmed.includes('/uploads/') &&
    !trimmed.includes('/api/tai-tep/tep/');

  if (isExternalPublic) return trimmed;
  return `/api/cong-khai/avatar/${userId}`;
};

router.get('/giang-vien', async (req, res) => {
  try {
    const lecturers = await NguoiDung.findAll({
      where: {
        trang_thai_lam_viec: 'dang_lam_viec',
        vai_tro_chinh: { [Op.in]: PUBLIC_FACULTY_ROLES },
      },
      attributes: [
        'id',
        'ma_can_bo',
        'ho_ten',
        'email',
        'anh_dai_dien',
        'vai_tro_chinh',
        'don_vi_chinh_id',
      ],
      include: [
        {
          model: HoSoCanBo,
          as: 'ho_so',
          attributes: ['chuc_vu', 'hoc_ham', 'hoc_vi', 'ngay_bat_dau_giang_day'],
          required: false,
        },
        {
          model: PhongBan,
          as: 'don_vi_chinh',
          attributes: ['id', 'ten_phong_ban', 'loai_don_vi'],
          required: false,
        },
      ],
    });

    const userIds = lecturers.map((u) => u.id);
    const facePhotos =
      userIds.length > 0
        ? await MauKhuonMat.findAll({
            where: {
              nguoi_dung_id: { [Op.in]: userIds },
              anh_dai_dien: { [Op.ne]: null },
            },
            attributes: ['nguoi_dung_id', 'anh_dai_dien'],
            order: [['mac_dinh', 'DESC'], ['ngay_dang_ky', 'DESC']],
          })
        : [];
    const facePhotoMap = new Map();
    facePhotos.forEach((fp) => {
      if (!facePhotoMap.has(fp.nguoi_dung_id) && fp.anh_dai_dien) {
        facePhotoMap.set(fp.nguoi_dung_id, fp.anh_dai_dien);
      }
    });

    const formatted = lecturers
      .map((u) => {
        const hoSo = u.ho_so;
        const donVi = u.don_vi_chinh;
        const rawAvatar = u.getDataValue('anh_dai_dien') || facePhotoMap.get(u.id) || null;
        return {
          id: u.id,
          ma_can_bo: u.ma_can_bo || '',
          ho_ten: u.ho_ten || '',
          email: u.email || '',
          anh_dai_dien: resolvePublicAvatarUrl(u.id, rawAvatar),
          vai_tro_chinh: u.vai_tro_chinh || 'giang_vien',
          chuc_vu: hoSo?.chuc_vu || '',
          hoc_ham: hoSo?.hoc_ham || 'khong',
          hoc_vi: hoSo?.hoc_vi || 'cu_nhan',
          tham_nien_nam: hoSo ? hoSo.tham_nien_nam : 0,
          don_vi_id: donVi?.id || u.don_vi_chinh_id || null,
          don_vi_ten: donVi?.ten_phong_ban || 'Trường Đại học Nguyễn Trãi',
        };
      })
      .sort((a, b) => {
        const rDiff = (ROLE_PRIORITY[a.vai_tro_chinh] || 99) - (ROLE_PRIORITY[b.vai_tro_chinh] || 99);
        if (rDiff !== 0) return rDiff;
        const hDiff = (RANK_PRIORITY[a.hoc_ham] || 99) - (RANK_PRIORITY[b.hoc_ham] || 99);
        if (hDiff !== 0) return hDiff;
        const dDiff = (DEGREE_PRIORITY[a.hoc_vi] || 99) - (DEGREE_PRIORITY[b.hoc_vi] || 99);
        if (dDiff !== 0) return dDiff;
        return a.ho_ten.localeCompare(b.ho_ten, 'vi');
      });

    const deptMap = new Map();
    formatted.forEach((item) => {
      if (item.don_vi_id && !deptMap.has(item.don_vi_id)) {
        deptMap.set(item.don_vi_id, {
          id: item.don_vi_id,
          ten_don_vi: item.don_vi_ten,
          so_giang_vien: 0,
        });
      }
      if (item.don_vi_id && deptMap.has(item.don_vi_id)) {
        deptMap.get(item.don_vi_id).so_giang_vien += 1;
      }
    });

    const danh_sach_khoa = Array.from(deptMap.values()).sort((a, b) =>
      a.ten_don_vi.localeCompare(b.ten_don_vi, 'vi')
    );

    return res.json({
      tong_so: formatted.length,
      danh_sach_khoa,
      danh_sach_giang_vien: formatted,
    });
  } catch (error) {
    console.error('[GET /api/cong-khai/giang-vien] Lỗi:', error.message);
    return res.status(500).json({
      message: 'Không thể tải danh sách đội ngũ giảng viên công khai.',
    });
  }
});

// Phục vụ ảnh đại diện công khai cho giảng viên (không cần JWT, chỉ cho phép tài khoản giảng viên đang làm việc)
router.get('/avatar/:userId', async (req, res) => {
  try {
    const user = await NguoiDung.findOne({
      where: {
        id: req.params.userId,
        trang_thai_lam_viec: 'dang_lam_viec',
        vai_tro_chinh: { [Op.in]: PUBLIC_FACULTY_ROLES },
      },
      attributes: ['id', 'anh_dai_dien'],
    });

    let rawAvatar = user?.getDataValue('anh_dai_dien');
    if (!rawAvatar && user) {
      const faceRec = await MauKhuonMat.findOne({
        where: {
          nguoi_dung_id: user.id,
          anh_dai_dien: { [Op.ne]: null },
        },
        attributes: ['anh_dai_dien'],
        order: [['mac_dinh', 'DESC'], ['ngay_dang_ky', 'DESC']],
      });
      rawAvatar = faceRec?.anh_dai_dien || null;
    }
    const objectKey = extractAvatarObjectKey(rawAvatar);
    if (!objectKey) {
      return res.status(404).end();
    }

    const baseName = objectKey.includes('/') ? objectKey.split('/').pop() : objectKey;
    const classified = baseName ? classifyFileByName(baseName) : null;
    const candidateKeys = Array.from(
      new Set(
        [
          classified?.objectKey,
          objectKey,
          baseName ? `avatars/${baseName}` : null,
          baseName ? `tep_dinh_kem/${baseName}` : null,
          baseName ? `faces/${baseName}` : null,
        ].filter(Boolean)
      )
    );

    let fileObj = null;
    for (const key of candidateKeys) {
      try {
        const result = await getObject(key);
        if (result?.buffer) {
          fileObj = result;
          break;
        }
      } catch {
        // thử key kế tiếp
      }
    }

    if (!fileObj?.buffer) {
      return res.status(404).end();
    }

    res.setHeader('Content-Type', fileObj.contentType || 'image/jpeg');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(fileObj.buffer);
  } catch {
    return res.status(404).end();
  }
});

module.exports = router;
