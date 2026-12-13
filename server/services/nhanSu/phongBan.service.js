// Quản lý cơ cấu khoa, bộ môn, phòng ban và đồng bộ vai trò trưởng đơn vị.
const { Op } = require('sequelize');
const { sequelize, PhongBan, MonHoc, NguoiDung, VaiTroNguoiDung, NhatKyKiemToan } = require('../../models');
const { runInTransaction } = require('../../utils/giaoDichDb');
const { isValidUuid, normalizePagination } = require('../../utils/hoTroSequelize');
const ServiceError = require('../../utils/loiNghiepVu');
const {
  CATALOG_CACHE_KEYS,
  getOrSetCatalogCache,
  invalidateDepartmentCatalogCache,
} = require('../../utils/boNhoDemDanhMuc');
const {
  INCLUDE_RELATIONS,
  DEPT_LEADER_META,
  syncDepartmentManager,
  isDescendantOf,
  validateDepartmentHierarchy,
  validateManagerEligibility,
  formatDepartmentDoc,
  fetchDepartmentStatsMaps,
  buildDepartmentTree,
} = require('./phongBanHoTro.helper');

// Lấy danh sách đơn vị dạng cây phân cấp, phân trang hoặc danh sách phẳng
const getAllDepartments = async ({ loai_don_vi, don_vi_cha_id, cay = 'false', page, limit } = {}) => {
  const where = {};

  if (loai_don_vi) {
    if (!['khoa', 'bo_mon', 'phong_ban'].includes(loai_don_vi)) {
      throw new ServiceError('Loại đơn vị không hợp lệ. Chỉ chấp nhận khoa, bo_mon hoặc phong_ban.', 400);
    }
    where.loai_don_vi = loai_don_vi;
  }

  let rootParentForTree = null;
  if (don_vi_cha_id !== undefined && don_vi_cha_id !== '') {
    if (don_vi_cha_id === 'null' || don_vi_cha_id === null) {
      where.don_vi_cha_id = null;
    } else {
      if (!isValidUuid(don_vi_cha_id)) {
        throw new ServiceError('ID đơn vị cha (don_vi_cha_id) không đúng định dạng UUID.', 400);
      }
      where.don_vi_cha_id = don_vi_cha_id;
      rootParentForTree = don_vi_cha_id;
    }
  }

  const isTreeMode = cay === 'true' || cay === true;
  const isUnfilteredUnpaginated =
    !loai_don_vi &&
    (don_vi_cha_id === undefined || don_vi_cha_id === '') &&
    page === undefined &&
    limit === undefined;

  if (isTreeMode) {
    const loadTree = async () => {
      const [departments, countMaps] = await Promise.all([
        PhongBan.findAll({
          where,
          include: INCLUDE_RELATIONS,
          order: [['ten_phong_ban', 'ASC']],
        }),
        fetchDepartmentStatsMaps(),
      ]);
      const formattedDepts = departments.map((d) => formatDepartmentDoc(d, countMaps));
      if (loai_don_vi === 'bo_mon' && rootParentForTree === null) {
        return { isTree: true, data: formattedDepts.map((d) => ({ ...d, danh_sach_con: [] })) };
      }
      return { isTree: true, data: buildDepartmentTree(formattedDepts, rootParentForTree) };
    };
    return isUnfilteredUnpaginated
      ? getOrSetCatalogCache(CATALOG_CACHE_KEYS.DEPARTMENTS_TREE, 180, loadTree)
      : loadTree();
  }

  if (page !== undefined || limit !== undefined) {
    const { page: pageNum, limit: limitNum, offset } = normalizePagination(page || 1, limit || 20, 200);
    const [{ count: total, rows: departments }, countMaps] = await Promise.all([
      PhongBan.findAndCountAll({
        where,
        include: INCLUDE_RELATIONS,
        order: [['ten_phong_ban', 'ASC']],
        offset,
        limit: limitNum,
        distinct: true,
      }),
      fetchDepartmentStatsMaps(),
    ]);
    return {
      isPaginated: true,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      limit: limitNum,
      departments: departments.map((d) => formatDepartmentDoc(d, countMaps)),
    };
  }

  const loadFlat = async () => {
    const [departments, countMaps] = await Promise.all([
      PhongBan.findAll({
        where,
        include: INCLUDE_RELATIONS,
        order: [['ten_phong_ban', 'ASC']],
      }),
      fetchDepartmentStatsMaps(),
    ]);
    return { isFlat: true, data: departments.map((d) => formatDepartmentDoc(d, countMaps)) };
  };

  return isUnfilteredUnpaginated
    ? getOrSetCatalogCache(CATALOG_CACHE_KEYS.DEPARTMENTS_FLAT, 180, loadFlat)
    : loadFlat();
};

// Lấy chi tiết một đơn vị theo ID
const getDepartmentById = async (id) => {
  if (!isValidUuid(id)) throw new ServiceError('ID đơn vị không hợp lệ.', 400);
  const [department, countMaps] = await Promise.all([
    PhongBan.findByPk(id, { include: INCLUDE_RELATIONS }),
    fetchDepartmentStatsMaps(),
  ]);
  if (!department) throw new ServiceError('Không tìm thấy Khoa / Phòng ban.', 404);
  return formatDepartmentDoc(department, countMaps);
};

// Chuẩn hóa và kiểm tra tọa độ GPS cùng bán kính điểm danh hợp lệ
const parseCoordinatesAndRadius = (body = {}, current = null) => {
  const result = {};
  const hasLat = body.toa_do?.vi_do !== undefined || body.vi_do !== undefined;
  const hasLng = body.toa_do?.kinh_do !== undefined || body.kinh_do !== undefined;
  const hasRadius = body.ban_kinh_met !== undefined;

  if (hasLat) {
    const rawLat = body.toa_do?.vi_do !== undefined ? body.toa_do.vi_do : body.vi_do;
    if (rawLat === '' || rawLat === null) {
      result.vi_do = null;
    } else {
      const latNum = Number(rawLat);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        throw new ServiceError('Vĩ độ (vi_do) phải là số thực hợp lệ trong khoảng [-90, 90].', 400);
      }
      result.vi_do = latNum;
    }
  } else if (!current) {
    result.vi_do = null;
  }

  if (hasLng) {
    const rawLng = body.toa_do?.kinh_do !== undefined ? body.toa_do.kinh_do : body.kinh_do;
    if (rawLng === '' || rawLng === null) {
      result.kinh_do = null;
    } else {
      const lngNum = Number(rawLng);
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        throw new ServiceError('Kinh độ (kinh_do) phải là số thực hợp lệ trong khoảng [-180, 180].', 400);
      }
      result.kinh_do = lngNum;
    }
  } else if (!current) {
    result.kinh_do = null;
  }

  const currentLat = current?.vi_do !== null && current?.vi_do !== undefined ? Number(current.vi_do) : null;
  const currentLng = current?.kinh_do !== null && current?.kinh_do !== undefined ? Number(current.kinh_do) : null;
  const finalLat = hasLat ? result.vi_do : currentLat;
  const finalLng = hasLng ? result.kinh_do : currentLng;
  if ((finalLat === null) !== (finalLng === null)) {
    throw new ServiceError(
      'Vui lòng cung cấp đầy đủ cả Vĩ độ (vi_do) và Kinh độ (kinh_do), hoặc để trống cả hai để kế thừa tọa độ mặc định của trường.',
      400
    );
  }

  if (hasRadius) {
    const rawRadius = body.ban_kinh_met;
    if (rawRadius === '' || rawRadius === null) {
      result.ban_kinh_met = 200;
    } else {
      const radiusNum = Number(rawRadius);
      if (!Number.isFinite(radiusNum) || radiusNum < 10 || radiusNum > 5000) {
        throw new ServiceError('Bán kính geofence (ban_kinh_met) phải nằm trong khoảng 10 đến 5000 mét.', 400);
      }
      result.ban_kinh_met = Math.round(radiusNum);
    }
  } else if (!current) {
    result.ban_kinh_met = 200;
  }

  return result;
};

// Tạo mới Khoa, Bộ môn hoặc Phòng ban và đồng bộ vai trò người phụ trách
const createDepartment = async (payload) => {
  const { ten_phong_ban, loai_don_vi, don_vi_cha_id, truong_don_vi_id, nguoi_thuc_hien_id, dia_chi_ip } = payload || {};

  if (!ten_phong_ban || !loai_don_vi) {
    throw new ServiceError('Tên và loại đơn vị (khoa, bo_mon, phong_ban) là bắt buộc.', 400);
  }
  if (typeof ten_phong_ban !== 'string' || !ten_phong_ban.trim()) {
    throw new ServiceError('Tên đơn vị phải là chuỗi ký tự hợp lệ và không được để trống.', 400);
  }
  const trimmedName = ten_phong_ban.trim();
  if (trimmedName.length > 150) {
    throw new ServiceError('Tên đơn vị không được vượt quá 150 ký tự.', 400);
  }
  if (!['khoa', 'bo_mon', 'phong_ban'].includes(loai_don_vi)) {
    throw new ServiceError('Loại đơn vị không hợp lệ. Chỉ chấp nhận khoa, bo_mon hoặc phong_ban.', 400);
  }

  const normalizedParentId = don_vi_cha_id === 'null' || don_vi_cha_id === '' || !don_vi_cha_id ? null : don_vi_cha_id;
  const coords = parseCoordinatesAndRadius(payload);

  const hierarchyError = await validateDepartmentHierarchy(loai_don_vi, normalizedParentId);
  if (hierarchyError) throw new ServiceError(hierarchyError, 400);

  let newDept = null;
  await runInTransaction(async (transaction) => {
    const duplicateDept = await PhongBan.findOne({
      where: {
        don_vi_cha_id: normalizedParentId,
        [Op.and]: sequelize.where(sequelize.fn('LOWER', sequelize.col('ten_phong_ban')), trimmedName.toLowerCase()),
      },
      transaction,
    });
    if (duplicateDept) {
      throw new ServiceError(`Đơn vị mang tên "${trimmedName}" đã tồn tại trong cùng cấp phân cấp.`, 409);
    }

    const managerError = await validateManagerEligibility(
      truong_don_vi_id,
      loai_don_vi,
      null,
      transaction,
      { parentDeptId: normalizedParentId, deptName: trimmedName }
    );
    if (managerError) throw new ServiceError(managerError, 400);

    newDept = await PhongBan.create(
      {
        ten_phong_ban: trimmedName,
        loai_don_vi,
        don_vi_cha_id: normalizedParentId,
        truong_don_vi_id: truong_don_vi_id || null,
        vi_do: coords.vi_do,
        kinh_do: coords.kinh_do,
        ban_kinh_met: coords.ban_kinh_met,
      },
      { transaction }
    );

    if (newDept.truong_don_vi_id) {
      await syncDepartmentManager(newDept.id, newDept.loai_don_vi, newDept.truong_don_vi_id, null, null, transaction);
    }
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: nguoi_thuc_hien_id || null,
    loai_chu_the: 'user',
    hanh_dong: 'CREATE_DEPARTMENT',
    doi_tuong_id: String(newDept.id),
    loai_doi_tuong: 'phong_ban',
    dia_chi_ip: dia_chi_ip || null,
    chi_tiet: {
      ten_phong_ban: newDept.ten_phong_ban,
      loai_don_vi: newDept.loai_don_vi,
      don_vi_cha_id: newDept.don_vi_cha_id,
      truong_don_vi_id: newDept.truong_don_vi_id,
    },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  await invalidateDepartmentCatalogCache({ includeEdges: true });
  return getDepartmentById(newDept.id);
};

// Cập nhật thông tin đơn vị, tọa độ geofence và người phụ trách
const updateDepartment = async ({ id, body = {}, nguoi_thuc_hien_id, dia_chi_ip }) => {
  if (!isValidUuid(id)) throw new ServiceError('ID đơn vị không hợp lệ.', 400);
  const existingDept = await PhongBan.findByPk(id);
  if (!existingDept) throw new ServiceError('Không tìm thấy Khoa / Phòng ban.', 404);

  const { ten_phong_ban, loai_don_vi, don_vi_cha_id, truong_don_vi_id } = body;

  const nextType = loai_don_vi !== undefined ? loai_don_vi : existingDept.loai_don_vi;
  if (!['khoa', 'bo_mon', 'phong_ban'].includes(nextType)) {
    throw new ServiceError('Loại đơn vị không hợp lệ. Chỉ chấp nhận khoa, bo_mon hoặc phong_ban.', 400);
  }

  let nextParent = existingDept.don_vi_cha_id;
  if (don_vi_cha_id !== undefined) {
    nextParent = don_vi_cha_id === 'null' || don_vi_cha_id === '' || !don_vi_cha_id ? null : don_vi_cha_id;
  }

  if (nextParent && String(nextParent) === String(id)) {
    throw new ServiceError('Một đơn vị không thể làm đơn vị cha của chính nó.', 400);
  }
  if (nextParent && (await isDescendantOf(nextParent, id))) {
    throw new ServiceError('Lỗi vòng lặp: Không thể chọn đơn vị con/cháu làm đơn vị cha.', 400);
  }

  if (loai_don_vi !== undefined || don_vi_cha_id !== undefined) {
    const hierarchyError = await validateDepartmentHierarchy(nextType, nextParent);
    if (hierarchyError) throw new ServiceError(hierarchyError, 400);
  }

  const nextName = ten_phong_ban !== undefined ? String(ten_phong_ban).trim() : existingDept.ten_phong_ban;
  if (!nextName || nextName.length > 150) {
    throw new ServiceError('Tên đơn vị không hợp lệ (1 - 150 ký tự).', 400);
  }

  const nextManager = truong_don_vi_id !== undefined ? (truong_don_vi_id || null) : existingDept.truong_don_vi_id;
  const coords = parseCoordinatesAndRadius(body, existingDept);

  const oldManagerId = existingDept.truong_don_vi_id;
  const oldDeptType = existingDept.loai_don_vi;
  const isChangingBlock = (oldDeptType === 'phong_ban') !== (nextType === 'phong_ban');

  await runInTransaction(async (transaction) => {
    if (nextType !== 'khoa') {
      const childCount = await PhongBan.count({ where: { don_vi_cha_id: id }, transaction });
      if (childCount > 0) {
        throw new ServiceError(
          `Không thể chuyển đổi loại đơn vị vì đang có ${childCount} đơn vị con trực thuộc.`,
          400,
          'DEPARTMENT_HAS_CHILDREN'
        );
      }
    }

    if (isChangingBlock) {
      const [memberCount, subjectCount] = await Promise.all([
        NguoiDung.count({ where: { don_vi_chinh_id: id }, transaction }),
        MonHoc.count({ where: { phong_ban_id: id }, transaction }),
      ]);
      if (memberCount > 0) {
        throw new ServiceError(
          `Không thể chuyển đổi loại đơn vị chéo khối vì đang có ${memberCount} nhân sự gắn với đơn vị này. Vui lòng điều chuyển nhân sự trước.`,
          400,
          'DEPARTMENT_HAS_MEMBERS'
        );
      }
      if (subjectCount > 0) {
        throw new ServiceError(
          `Không thể chuyển đổi loại đơn vị chéo khối vì đang có ${subjectCount} môn học thuộc đơn vị này. Vui lòng chuyển môn học sang khoa/bộ môn khác trước.`,
          400,
          'DEPARTMENT_HAS_SUBJECTS'
        );
      }
    }

    if (ten_phong_ban !== undefined || don_vi_cha_id !== undefined) {
      const duplicate = await PhongBan.findOne({
        where: {
          id: { [Op.ne]: id },
          don_vi_cha_id: nextParent,
          [Op.and]: sequelize.where(sequelize.fn('LOWER', sequelize.col('ten_phong_ban')), nextName.toLowerCase()),
        },
        transaction,
      });
      if (duplicate) {
        throw new ServiceError(`Đơn vị mang tên "${nextName}" đã tồn tại trong cùng cấp phân cấp.`, 409);
      }
    }

    if (truong_don_vi_id !== undefined || loai_don_vi !== undefined || don_vi_cha_id !== undefined) {
      const managerError = await validateManagerEligibility(
        nextManager,
        nextType,
        id,
        transaction,
        { parentDeptId: nextParent, deptName: nextName }
      );
      if (managerError) throw new ServiceError(managerError, 400);
    }

    const updates = {
      ten_phong_ban: nextName,
      loai_don_vi: nextType,
      don_vi_cha_id: nextParent,
      truong_don_vi_id: nextManager,
      ...coords,
    };

    await existingDept.update(updates, { transaction });
    await syncDepartmentManager(id, nextType, nextManager, oldManagerId, oldDeptType, transaction);
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: nguoi_thuc_hien_id || null,
    loai_chu_the: 'user',
    hanh_dong: 'UPDATE_DEPARTMENT',
    doi_tuong_id: String(id),
    loai_doi_tuong: 'phong_ban',
    dia_chi_ip: dia_chi_ip || null,
    chi_tiet: {
      ten_phong_ban: nextName,
      loai_don_vi: nextType,
      don_vi_cha_id: nextParent,
      truong_don_vi_id: nextManager,
    },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  await invalidateDepartmentCatalogCache({ includeEdges: true });
  return getDepartmentById(id);
};

// Xóa đơn vị nếu chưa có nhân sự, môn học hay đơn vị con trực thuộc
const deleteDepartment = async ({ id, nguoi_thuc_hien_id, dia_chi_ip }) => {
  if (!isValidUuid(id)) throw new ServiceError('ID đơn vị không hợp lệ.', 400);
  let deletedDept = null;

  await runInTransaction(async (transaction) => {
    const txOpts = { transaction };

    const userCount = await NguoiDung.count({ where: { don_vi_chinh_id: id }, ...txOpts });
    if (userCount > 0) {
      throw new ServiceError(`Không thể xóa đơn vị vì đang có ${userCount} cán bộ/giảng viên trực thuộc.`, 400);
    }

    const childDeptCount = await PhongBan.count({ where: { don_vi_cha_id: id }, ...txOpts });
    if (childDeptCount > 0) {
      throw new ServiceError(`Không thể xóa đơn vị vì đang có ${childDeptCount} bộ môn/đơn vị con trực thuộc.`, 400);
    }

    const subjectCount = await MonHoc.count({ where: { phong_ban_id: id }, ...txOpts });
    if (subjectCount > 0) {
      throw new ServiceError(`Không thể xóa đơn vị vì đang có ${subjectCount} môn học thuộc đơn vị này.`, 400);
    }

    await VaiTroNguoiDung.destroy({ where: { don_vi_id: id }, ...txOpts });

    deletedDept = await PhongBan.findByPk(id, txOpts);
    if (!deletedDept) {
      throw new ServiceError('Không tìm thấy Khoa / Phòng ban.', 404);
    }

    await deletedDept.destroy(txOpts);

    const leaderMeta = DEPT_LEADER_META[deletedDept.loai_don_vi];
    if (deletedDept.truong_don_vi_id && leaderMeta) {
      await VaiTroNguoiDung.destroy({
        where: { nguoi_dung_id: deletedDept.truong_don_vi_id, ma_vai_tro: leaderMeta.role, don_vi_id: id },
        ...txOpts,
      });

      const otherDeptCount = await PhongBan.count({
        where: { id: { [Op.ne]: id }, truong_don_vi_id: deletedDept.truong_don_vi_id, loai_don_vi: deletedDept.loai_don_vi },
        ...txOpts,
      });
      if (otherDeptCount === 0) {
        await NguoiDung.update(
          { vai_tro_chinh: leaderMeta.fallbackRole },
          { where: { id: deletedDept.truong_don_vi_id, vai_tro_chinh: leaderMeta.role }, ...txOpts }
        );
      }
    }
  });

  NhatKyKiemToan.create({
    nguoi_thuc_hien_id: nguoi_thuc_hien_id || null,
    loai_chu_the: 'user',
    hanh_dong: 'DELETE_DEPARTMENT',
    doi_tuong_id: String(id),
    loai_doi_tuong: 'phong_ban',
    dia_chi_ip: dia_chi_ip || null,
    chi_tiet: {
      ten_phong_ban: deletedDept.ten_phong_ban,
      loai_don_vi: deletedDept.loai_don_vi,
    },
  }).catch((err) => console.error('[AuditLog Error]:', err.message));

  await invalidateDepartmentCatalogCache({ includeEdges: true });
  return { message: 'Xóa Khoa / Phòng ban thành công.', department: deletedDept };
};

module.exports = {
  ServiceError,
  getAllDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  validateManagerEligibility,
};
