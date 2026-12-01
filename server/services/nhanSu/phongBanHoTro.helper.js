// Các hàm hỗ trợ cây cơ cấu đơn vị, thống kê và đồng bộ trưởng đơn vị.
const { Op } = require('sequelize');
const { sequelize, PhongBan, NguoiDung, VaiTroNguoiDung, MonHoc } = require('../../models');
const { normalizeRole, getActiveUserRoles } = require('../../utils/vaiTro.utils');
const { isValidUuid } = require('../../utils/hoTroSequelize');

const INCLUDE_RELATIONS = [
  { model: PhongBan, as: 'don_vi_cha', attributes: ['id', 'ten_phong_ban', 'loai_don_vi'] },
  {
    model: NguoiDung,
    as: 'truong_don_vi',
    attributes: ['id', 'ho_ten', 'email', 'ma_can_bo', 'vai_tro_chinh', 'anh_dai_dien', 'trang_thai_lam_viec'],
  },
];

const DEPT_LEADER_META = {
  khoa: { role: 'truong_khoa', scope: 'khoa', fallbackRole: 'giang_vien' },
  bo_mon: { role: 'truong_bo_mon', scope: 'bo_mon', fallbackRole: 'giang_vien' },
  phong_ban: { role: 'truong_phong', scope: 'phong_ban', fallbackRole: 'nhan_vien' },
};

const ACADEMIC_MANAGER_ROLES = new Set(['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
const ADMIN_DEPT_MANAGER_ROLES = new Set(['nhan_vien', 'tccb', 'dao_tao', 'ke_toan', 'truong_phong', 'pho_phong']);

const isBghDepartmentName = (name = '') => {
  const lower = String(name || '').toLowerCase();
  return lower.includes('giám hiệu') || lower.includes('hội đồng trường');
};

const getTodayVietnamDate = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

// Đồng bộ vai trò người phụ trách khi bổ nhiệm hoặc miễn nhiệm (Khoa / Bộ môn / Phòng ban)
const syncDepartmentManager = async (deptId, newDeptType, newManagerId, oldManagerId = null, oldDeptType = null, transaction = null) => {
  const txOpts = transaction ? { transaction } : {};
  const prevType = oldDeptType || newDeptType;
  const prevMeta = DEPT_LEADER_META[prevType];
  const nextMeta = DEPT_LEADER_META[newDeptType];

  const managerChanged = oldManagerId && (!newManagerId || String(oldManagerId) !== String(newManagerId) || prevType !== newDeptType);
  if (managerChanged && prevMeta) {
    await VaiTroNguoiDung.destroy({
      where: { nguoi_dung_id: oldManagerId, ma_vai_tro: prevMeta.role, don_vi_id: deptId },
      ...txOpts,
    });

    const otherManagedCount = await PhongBan.count({
      where: { id: { [Op.ne]: deptId }, truong_don_vi_id: oldManagerId, loai_don_vi: prevType },
      ...txOpts,
    });

    if (otherManagedCount === 0) {
      const [demotedCount] = await NguoiDung.update(
        { vai_tro_chinh: prevMeta.fallbackRole },
        { where: { id: oldManagerId, vai_tro_chinh: prevMeta.role }, ...txOpts }
      );
      if (demotedCount > 0) {
        const existingFallback = await VaiTroNguoiDung.findOne({
          where: { nguoi_dung_id: oldManagerId, ma_vai_tro: prevMeta.fallbackRole, don_vi_id: deptId },
          ...txOpts,
        });
        if (!existingFallback) {
          await VaiTroNguoiDung.create(
            {
              nguoi_dung_id: oldManagerId,
              ma_vai_tro: prevMeta.fallbackRole,
              pham_vi: prevMeta.scope,
              don_vi_id: deptId,
              tu_ngay: getTodayVietnamDate(),
            },
            txOpts
          );
        }
      }
    }
  }

  if (newManagerId && nextMeta) {
    const userToUpdate = await NguoiDung.findByPk(newManagerId, {
      include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro' }],
      ...txOpts,
    });
    if (userToUpdate && !getActiveUserRoles(userToUpdate).has('admin')) {
      const currentPrimaryRole = normalizeRole(userToUpdate.vai_tro_chinh);
      // Cán bộ Ban Giám Hiệu (bgh) giữ nguyên vai trò BGH toàn trường, không gắn thêm vai trò truong_phong
      if (currentPrimaryRole === 'bgh') {
        return;
      }

      const previousDeptId = userToUpdate.don_vi_chinh_id || null;
      const updates = { vai_tro_chinh: nextMeta.role };
      if (!previousDeptId || String(previousDeptId) !== String(deptId)) {
        updates.don_vi_chinh_id = deptId;
      }
      await userToUpdate.update(updates, txOpts);

      // Thu hồi dòng vai trò chính cũ nếu chuyển vai trò hoặc chuyển trong phạm vi Khoa <-> Bộ môn trực thuộc
      if (
        currentPrimaryRole &&
        (currentPrimaryRole !== nextMeta.role || String(previousDeptId || '') !== String(deptId))
      ) {
        await VaiTroNguoiDung.destroy({
          where: {
            nguoi_dung_id: newManagerId,
            ma_vai_tro: currentPrimaryRole,
            don_vi_id: previousDeptId,
          },
          ...txOpts,
        });
      }

      const existingRole = await VaiTroNguoiDung.findOne({
        where: { nguoi_dung_id: newManagerId, ma_vai_tro: nextMeta.role, don_vi_id: deptId },
        ...txOpts,
      });
      if (!existingRole) {
        await VaiTroNguoiDung.create(
          {
            nguoi_dung_id: newManagerId,
            ma_vai_tro: nextMeta.role,
            pham_vi: nextMeta.scope,
            don_vi_id: deptId,
            tu_ngay: getTodayVietnamDate(),
          },
          txOpts
        );
      }
    }
  }
};

// Kiểm tra một đơn vị có phải con cháu của đơn vị khác để tránh vòng lặp cây tổ chức
const isDescendantOf = async (potentialAncestorId, targetDeptId) => {
  let currentId = potentialAncestorId;
  while (currentId) {
    if (String(currentId) === String(targetDeptId)) return true;
    const current = await PhongBan.findByPk(currentId, { attributes: ['id', 'don_vi_cha_id'] });
    currentId = current?.don_vi_cha_id || null;
  }
  return false;
};

// Kiểm tra quy tắc phân cấp (Khoa/Phòng ban trực thuộc trường, Bộ môn trực thuộc Khoa)
const validateDepartmentHierarchy = async (loaiDonVi, donViChaId) => {
  if (loaiDonVi === 'khoa' || loaiDonVi === 'phong_ban') {
    if (donViChaId !== null && donViChaId !== undefined && donViChaId !== '') {
      return `${loaiDonVi === 'khoa' ? 'Khoa' : 'Phòng ban'} là đơn vị cấp trường, bắt buộc trực thuộc Ban Giám hiệu (don_vi_cha_id phải là null).`;
    }
    return null;
  }

  if (loaiDonVi === 'bo_mon') {
    if (!donViChaId) {
      return 'Đơn vị loại Bộ môn bắt buộc phải trực thuộc một Khoa đào tạo (don_vi_cha_id không được để trống).';
    }
    if (!isValidUuid(donViChaId)) {
      return 'ID đơn vị cha (don_vi_cha_id) không đúng định dạng UUID.';
    }
    const parentDept = await PhongBan.findByPk(donViChaId);
    if (!parentDept) {
      return 'Khoa trực thuộc (don_vi_cha_id) không tồn tại trên hệ thống.';
    }
    if (parentDept.loai_don_vi !== 'khoa') {
      return 'Bộ môn chỉ có thể trực thuộc một Khoa đào tạo. Đơn vị cha được chọn không phải là Khoa.';
    }
    return null;
  }

  return 'Loại đơn vị không hợp lệ. Chỉ chấp nhận khoa, bo_mon hoặc phong_ban.';
};

// Kiểm tra điều kiện bổ nhiệm người phụ trách đơn vị (nội bộ đúng đơn vị, đúng khối, không kiêm nhiệm nhiều đơn vị)
const validateManagerEligibility = async (
  truongDonViId,
  loaiDonVi,
  currentDeptId = null,
  transaction = null,
  options = {}
) => {
  if (!truongDonViId) return null;
  if (!isValidUuid(truongDonViId)) {
    return 'ID người quản lý (truong_don_vi_id) không đúng định dạng UUID.';
  }

  const txOpts = transaction ? { transaction } : {};
  const manager = await NguoiDung.findByPk(truongDonViId, {
    include: [{ model: VaiTroNguoiDung, as: 'danh_sach_vai_tro' }],
    ...txOpts,
  });
  if (!manager) {
    return 'Người quản lý (truong_don_vi_id) không tồn tại trên hệ thống.';
  }
  if (manager.kich_hoat === false || manager.trang_thai_lam_viec !== 'dang_lam_viec') {
    return 'Tài khoản của người quản lý đã bị vô hiệu hóa hoặc chưa được kích hoạt.';
  }

  const managerActiveRoles = getActiveUserRoles(manager);
  const managerRole = normalizeRole(manager.vai_tro_chinh);
  const managerName = manager.ho_ten || 'Cán bộ';
  if (managerActiveRoles.has('admin')) {
    return 'Tài khoản Quản trị viên (Admin) không thể được bổ nhiệm làm Trưởng khoa hay người phụ trách đơn vị.';
  }

  // 1. Kiểm tra tương thích khối công tác (học thuật vs hành chính)
  const deptName = options.deptName || '';
  if (loaiDonVi === 'khoa' || loaiDonVi === 'bo_mon') {
    if (!ACADEMIC_MANAGER_ROLES.has(managerRole)) {
      return `Cán bộ "${managerName}" thuộc khối hành chính/chức năng, không thể bổ nhiệm làm ${loaiDonVi === 'khoa' ? 'Trưởng Khoa' : 'Trưởng Bộ môn'}.`;
    }
  } else if (loaiDonVi === 'phong_ban') {
    const isBghUnit = isBghDepartmentName(deptName);
    if (isBghUnit) {
      if (managerRole !== 'bgh') {
        return `Đơn vị Ban Giám Hiệu chỉ cho phép chọn Lãnh đạo có vai trò Ban Giám Hiệu (BGH) làm người đứng đầu.`;
      }
    } else if (!ADMIN_DEPT_MANAGER_ROLES.has(managerRole)) {
      return `Cán bộ "${managerName}" không thuộc khối phòng ban/chức năng, không thể bổ nhiệm làm Trưởng Phòng ban. Vui lòng điều chuyển đơn vị & vai trò tại mục Quản lý Người dùng trước.`;
    }
  }

  // 2. Kiểm tra người được bổ nhiệm phải trực thuộc nội bộ đơn vị (cấm "bốc" người từ đơn vị khác sang)
  const managerDeptId = manager.don_vi_chinh_id ? String(manager.don_vi_chinh_id) : null;
  const parentDeptId = options.parentDeptId ? String(options.parentDeptId) : null;

  if (!currentDeptId) {
    // Đang TẠO MỚI đơn vị
    if (loaiDonVi === 'khoa' || loaiDonVi === 'phong_ban') {
      return 'Đơn vị mới tạo chưa có nhân sự trực thuộc. Vui lòng tạo đơn vị trước (để trống người phụ trách), phân bổ nhân sự vào đơn vị rồi mới bổ nhiệm Trưởng đơn vị.';
    }
    if (loaiDonVi === 'bo_mon') {
      let inParentFaculty = Boolean(parentDeptId && managerDeptId && managerDeptId === parentDeptId);
      if (!inParentFaculty && parentDeptId && managerDeptId) {
        const managerDept = await PhongBan.findByPk(managerDeptId, {
          attributes: ['id', 'don_vi_cha_id'],
          ...txOpts,
        });
        inParentFaculty = Boolean(managerDept?.don_vi_cha_id && String(managerDept.don_vi_cha_id) === parentDeptId);
      }
      if (!inParentFaculty) {
        return `Cán bộ "${managerName}" không thuộc Khoa chủ quản (hoặc các bộ môn trực thuộc Khoa) của Bộ môn mới này. Chỉ có thể bổ nhiệm giảng viên trong cùng Khoa hoặc để trống bổ nhiệm sau.`;
      }
    }
  } else {
    // Đang CẬP NHẬT đơn vị đã tồn tại
    const allowedDeptIds = new Set([String(currentDeptId)]);
    if (loaiDonVi === 'khoa') {
      const childBomons = await PhongBan.findAll({
        where: { don_vi_cha_id: currentDeptId },
        attributes: ['id'],
        ...txOpts,
      });
      for (const child of childBomons) {
        if (child?.id) allowedDeptIds.add(String(child.id));
      }
    } else if (loaiDonVi === 'bo_mon' && parentDeptId) {
      allowedDeptIds.add(parentDeptId);
    }

    let inAllowedScope = Boolean(managerDeptId && allowedDeptIds.has(managerDeptId));
    if (!inAllowedScope && loaiDonVi === 'bo_mon' && parentDeptId && managerDeptId) {
      const managerDept = await PhongBan.findByPk(managerDeptId, {
        attributes: ['id', 'don_vi_cha_id'],
        ...txOpts,
      });
      inAllowedScope = Boolean(managerDept?.don_vi_cha_id && String(managerDept.don_vi_cha_id) === parentDeptId);
    }

    if (!inAllowedScope) {
      return `Cán bộ "${managerName}" hiện đang công tác tại đơn vị khác, không thể bổ nhiệm phụ trách đơn vị này. Vui lòng điều chuyển đơn vị công tác của cán bộ tại mục Quản lý Người dùng trước.`;
    }
  }

  // 3. Cấm kiêm nhiệm Trưởng đơn vị ở nhiều đơn vị cùng lúc (Khoa, Bộ môn hoặc Phòng ban khác)
  const otherManagedDept = await PhongBan.findOne({
    where: {
      truong_don_vi_id: truongDonViId,
      ...(currentDeptId ? { id: { [Op.ne]: currentDeptId } } : {}),
    },
    attributes: ['id', 'ten_phong_ban', 'loai_don_vi'],
    ...txOpts,
  });
  if (otherManagedDept) {
    return `Cán bộ "${managerName}" hiện đang là Trưởng đơn vị của "${otherManagedDept.ten_phong_ban}". Vui lòng miễn nhiệm ở đơn vị cũ trước khi bổ nhiệm mới.`;
  }

  return null;
};

// Định dạng thông tin đơn vị kèm số lượng nhân sự, môn học và đối tượng quan hệ
const formatDepartmentDoc = (d, countMaps = null) => {
  if (!d) return null;
  const raw = d.toJSON ? d.toJSON() : { ...d };

  const parentObj = raw.don_vi_cha
    ? {
        id: raw.don_vi_cha.id,
        ten_phong_ban: raw.don_vi_cha.ten_phong_ban,
        loai_don_vi: raw.don_vi_cha.loai_don_vi,
      }
    : null;

  let managerObj = null;
  if (raw.truong_don_vi) {
    const m = raw.truong_don_vi;
    const vaiTro = normalizeRole(m.vai_tro_chinh);
    managerObj = {
      id: m.id,
      ho_ten: m.ho_ten || '',
      email: m.email || '',
      ma_can_bo: m.ma_can_bo || '',
      vai_tro_chinh: vaiTro,
      anh_dai_dien: m.anh_dai_dien || null,
      trang_thai_lam_viec: m.trang_thai_lam_viec,
    };
  }

  const viDo = raw.vi_do !== null && raw.vi_do !== undefined ? Number(raw.vi_do) : null;
  const kinhDo = raw.kinh_do !== null && raw.kinh_do !== undefined ? Number(raw.kinh_do) : null;
  const banKinhMet = raw.ban_kinh_met ?? 200;

  const idStr = raw.id ? String(raw.id) : '';
  const memberCount = countMaps?.userCounts?.get(idStr) ?? 0;
  const totalMemberCount = countMaps?.totalUserCounts?.get(idStr) ?? memberCount;
  const subjectCount = countMaps?.subjectCounts?.get(idStr) ?? 0;

  return {
    id: raw.id,
    ten_phong_ban: raw.ten_phong_ban,
    loai_don_vi: raw.loai_don_vi,
    don_vi_cha_id: raw.don_vi_cha_id || null,
    don_vi_cha: parentObj,
    truong_don_vi_id: raw.truong_don_vi_id || null,
    truong_don_vi: managerObj,
    vi_do: viDo,
    kinh_do: kinhDo,
    toa_do: { vi_do: viDo, kinh_do: kinhDo },
    ban_kinh_met: banKinhMet,
    so_luong_thanh_vien: memberCount,
    tong_so_thanh_vien: totalMemberCount,
    so_luong_mon_hoc: subjectCount,
    tao_luc: raw.tao_luc,
    cap_nhat_luc: raw.cap_nhat_luc,
  };
};

// Thống kê số lượng nhân sự đang hoạt động, tổng nhân sự gắn FK và môn học theo từng đơn vị
const fetchDepartmentStatsMaps = async () => {
  try {
    const [activeUserAgg, totalUserAgg, subjectAgg] = await Promise.all([
      NguoiDung.findAll({
        attributes: ['don_vi_chinh_id', [sequelize.fn('COUNT', sequelize.col('id')), 'cnt']],
        where: {
          don_vi_chinh_id: { [Op.ne]: null },
          kich_hoat: true,
          trang_thai_lam_viec: { [Op.ne]: 'da_nghi_viec' },
        },
        group: ['don_vi_chinh_id'],
        raw: true,
      }),
      NguoiDung.findAll({
        attributes: ['don_vi_chinh_id', [sequelize.fn('COUNT', sequelize.col('id')), 'cnt']],
        where: {
          don_vi_chinh_id: { [Op.ne]: null },
        },
        group: ['don_vi_chinh_id'],
        raw: true,
      }),
      MonHoc.findAll({
        attributes: ['phong_ban_id', [sequelize.fn('COUNT', sequelize.col('id')), 'cnt']],
        where: { phong_ban_id: { [Op.ne]: null } },
        group: ['phong_ban_id'],
        raw: true,
      }),
    ]);

    const userCounts = new Map(activeUserAgg.map((i) => [String(i.don_vi_chinh_id), Number(i.cnt)]));
    const totalUserCounts = new Map(totalUserAgg.map((i) => [String(i.don_vi_chinh_id), Number(i.cnt)]));
    const subjectCounts = new Map(subjectAgg.map((i) => [String(i.phong_ban_id), Number(i.cnt)]));
    return { userCounts, totalUserCounts, subjectCounts };
  } catch (err) {
    console.error('[DepartmentService] fetchDepartmentStatsMaps error:', err.message);
    return { userCounts: new Map(), totalUserCounts: new Map(), subjectCounts: new Map() };
  }
};

// Dựng cấu trúc cây phân cấp Khoa -> Bộ môn từ danh sách phẳng
const buildDepartmentTree = (departments, parentId = null, visited = new Set(), depth = 0, maxDepth = 10) => {
  if (depth > maxDepth) return [];

  const result = [];
  const targetParentId = parentId ? String(parentId) : null;

  for (const dept of departments) {
    const deptParentId = dept.don_vi_cha_id ? String(dept.don_vi_cha_id) : null;

    if (deptParentId === targetParentId) {
      const deptIdStr = String(dept.id);
      if (visited.has(deptIdStr)) continue;

      visited.add(deptIdStr);
      const children = buildDepartmentTree(departments, dept.id, new Set(visited), depth + 1, maxDepth);
      result.push({ ...dept, danh_sach_con: children });
    }
  }
  return result;
};

module.exports = {
  INCLUDE_RELATIONS,
  DEPT_LEADER_META,
  syncDepartmentManager,
  isDescendantOf,
  validateDepartmentHierarchy,
  validateManagerEligibility,
  formatDepartmentDoc,
  fetchDepartmentStatsMaps,
  buildDepartmentTree,
};
