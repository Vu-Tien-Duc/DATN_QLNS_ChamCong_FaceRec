import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  AcademicRankType,
  DegreeType,
  StaffType,
  ContractType,
  EmploymentStatusType,
  GenderType,
  UserRoleAssignmentPayload,
} from '@/types/index';
import { normalizeRoleKey } from '@/utils/phanQuyen';
import { getDeptCategory } from '@/components/chung/ChonDonVi';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  toDateInputValue,
  isParentChildDeptConflict,
  getAllowedDeptsForSecondaryRole,
  inferRoleScope,
  getTodayVietnamIso,
  getDepartmentName,
  getDepartmentIdValue,
  isBghDept,
} from './nguoiDung.helpers';

export type UsersFilterTab =
  | 'all'
  | 'giang_vien'
  | 'leadership'
  | 'hanhchinh'
  | 'face_yes'
  | 'face_no';

export function computeUsersStats(users: UserProfile[]) {
  const total = users.length;
  const activeCount = users.filter((u) => u.kich_hoat !== false).length;
  const faceRegCount = users.filter((u) => Boolean(u.da_dang_ky_face)).length;
  const lecturerCount = users.filter((u) => {
    const r = normalizeRoleKey(u.vai_tro_chinh);
    return (
      u.loai_nhan_su === 'giang_vien' ||
      ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(r)
    );
  }).length;
  const leadershipCount = users.filter((u) =>
    [
      'bgh',
      'truong_khoa',
      'pho_khoa',
      'truong_bo_mon',
      'pho_bo_mon',
      'truong_phong',
      'pho_phong',
    ].includes(normalizeRoleKey(u.vai_tro_chinh))
  ).length;
  const adminStaffCount = users.filter((u) => {
    const r = normalizeRoleKey(u.vai_tro_chinh);
    return (
      u.loai_nhan_su === 'nhan_vien' ||
      u.loai_nhan_su === 'chuyen_vien' ||
      u.loai_nhan_su === 'can_bo_quan_ly' ||
      r === 'nhan_vien' ||
      r === 'admin'
    );
  }).length;
  const pgsTsCount = users.filter(
    (u) => u.hoc_ham === 'giao_su' || u.hoc_ham === 'pho_giao_su' || u.hoc_vi === 'tien_si'
  ).length;

  return {
    total,
    activeCount,
    faceRegCount,
    facePercent: total > 0 ? Math.round((faceRegCount / total) * 100) : 0,
    lecturerCount,
    leadershipCount,
    adminStaffCount,
    pgsTsCount,
  };
}

export function filterUsersList(params: {
  users: UserProfile[];
  searchTerm: string;
  filterTab: UsersFilterTab;
  departmentFilter: string;
  departments: DepartmentItem[];
}): UserProfile[] {
  const { users, searchTerm, filterTab, departmentFilter, departments } = params;
  return users.filter((u) => {
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      const matchName = (u.ho_ten || '').toLowerCase().includes(q);
      const matchEmail = (u.email || '').toLowerCase().includes(q);
      const matchCode = (u.ma_can_bo || '').toLowerCase().includes(q);
      const matchPhone = (u.so_dien_thoai || '').toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchCode && !matchPhone) return false;
    }

    const rKey = normalizeRoleKey(u.vai_tro_chinh);
    if (filterTab === 'giang_vien') {
      if (
        u.loai_nhan_su !== 'giang_vien' &&
        !['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(rKey)
      ) {
        return false;
      }
    } else if (filterTab === 'leadership') {
      if (
        ![
          'bgh',
          'truong_khoa',
          'pho_khoa',
          'truong_bo_mon',
          'pho_bo_mon',
          'truong_phong',
          'pho_phong',
        ].includes(rKey)
      ) {
        return false;
      }
    } else if (filterTab === 'hanhchinh') {
      if (
        !['nhan_vien', 'chuyen_vien', 'can_bo_quan_ly'].includes(String(u.loai_nhan_su || '')) &&
        rKey !== 'nhan_vien' &&
        rKey !== 'admin'
      ) {
        return false;
      }
    } else if (filterTab === 'face_yes') {
      if (!u.da_dang_ky_face) return false;
    } else if (filterTab === 'face_no') {
      if (u.da_dang_ky_face) return false;
    }

    if (departmentFilter !== 'ALL') {
      const deptId = getDepartmentIdValue(u);
      const selectedDept = departments.find((d) => String(d.id) === String(departmentFilter));
      const isBghFilter = selectedDept ? isBghDept(selectedDept) : false;

      if (isBghFilter) {
        const isUserBgh = normalizeRoleKey(u.vai_tro_chinh) === 'bgh' || deptId === departmentFilter;
        if (!isUserBgh) return false;
      } else {
        const matchesDirect = deptId === departmentFilter;
        const userDept = departments.find((d) => String(d.id) === String(deptId));
        const userParentId = userDept?.don_vi_cha_id
          ? typeof userDept.don_vi_cha_id === 'object' &&
            userDept.don_vi_cha_id !== null &&
            'id' in userDept.don_vi_cha_id
            ? String(userDept.don_vi_cha_id.id)
            : String(userDept.don_vi_cha_id)
          : '';
        const matchesParent = Boolean(userParentId && userParentId === departmentFilter);
        const matchesRoles =
          Array.isArray(u.danh_sach_vai_tro) &&
          u.danh_sach_vai_tro.some((r) => {
            const rDept = r.don_vi_id;
            if (!rDept) return false;
            const rId =
              typeof rDept === 'object' && rDept !== null && 'id' in rDept
                ? String(rDept.id)
                : String(rDept);
            return rId === departmentFilter;
          });

        if (!matchesDirect && !matchesParent && !matchesRoles) return false;
      }
    }

    return true;
  });
}

export function groupUsersByDepartment(
  filteredUsers: UserProfile[],
  departments: DepartmentItem[]
) {
  const map = new Map<string, UserProfile[]>();
  filteredUsers.forEach((emp) => {
    const deptName = getDepartmentName(emp, departments);
    if (!map.has(deptName)) map.set(deptName, []);
    map.get(deptName)!.push(emp);
  });
  return Array.from(map.entries()).map(([deptName, members]) => {
    const registeredCount = members.filter((m) => Boolean(m.da_dang_ky_face)).length;
    const percent = members.length > 0 ? Math.round((registeredCount / members.length) * 100) : 0;
    return { deptName, members, total: members.length, registeredCount, percent };
  });
}

export function mapUserProfileToFormData(
  u: UserProfile
): CreateUserPayload & { kich_hoat?: boolean } {
  const hoSo = ((u as any).ho_so && typeof (u as any).ho_so === 'object'
    ? (u as any).ho_so
    : {}) as Record<string, any>;
  const pick = <T,>(topVal: T | undefined | null, profileKey: string, fallback: T): T => {
    if (topVal !== undefined && topVal !== null && topVal !== '') return topVal;
    const nested = hoSo[profileKey];
    if (nested !== undefined && nested !== null && nested !== '') return nested as T;
    return fallback;
  };
  const roleKey = normalizeRoleKey(u.vai_tro_chinh);
  return {
    ho_ten: u.ho_ten || '',
    email: u.email || '',
    mat_khau: '',
    ma_can_bo: u.ma_can_bo || '',
    vai_tro_chinh: roleKey,
    don_vi_chinh_id: getDepartmentIdValue(u),
    so_dien_thoai: u.so_dien_thoai || '',
    chuc_vu: typeof pick(u.chuc_vu, 'chuc_vu', '') === 'string' ? pick(u.chuc_vu, 'chuc_vu', '') : '',
    hoc_ham: pick(u.hoc_ham, 'hoc_ham', 'khong') as AcademicRankType,
    hoc_vi: pick(u.hoc_vi, 'hoc_vi', 'thac_si') as DegreeType,
    loai_nhan_su: pick(
      u.loai_nhan_su,
      'loai_nhan_su',
      roleKey === 'nhan_vien' ? 'nhan_vien' : 'giang_vien'
    ) as StaffType,
    loai_hop_dong: pick(u.loai_hop_dong, 'loai_hop_dong', 'toan_thoi_gian') as ContractType,
    ngach_luong: pick(u.ngach_luong, 'ngach_luong', 'V.07.01.03'),
    he_so_luong: Number(u.he_so_luong ?? hoSo.he_so_luong ?? 2.34),
    so_nguoi_phu_thuoc: Number(u.so_nguoi_phu_thuoc ?? hoSo.so_nguoi_phu_thuoc ?? 0),
    han_muc_phep_nam: Number(u.han_muc_phep_nam ?? hoSo.han_muc_phep_nam ?? 12),
    gioi_tinh: pick(u.gioi_tinh, 'gioi_tinh', 'nam') as GenderType,
    ngay_sinh: toDateInputValue(u.ngay_sinh ?? hoSo.ngay_sinh),
    ngay_vao_lam: toDateInputValue(u.ngay_vao_lam ?? hoSo.ngay_vao_lam) || getTodayVietnamIso(),
    dia_chi: pick(u.dia_chi, 'dia_chi', ''),
    trang_thai_lam_viec: (u.trang_thai_lam_viec || 'dang_lam_viec') as EmploymentStatusType,
    anh_dai_dien: u.anh_dai_dien || '',
    ngay_het_han_hop_dong: toDateInputValue(u.ngay_het_han_hop_dong ?? hoSo.ngay_het_han_hop_dong),
    ngay_bat_dau_giang_day: toDateInputValue(
      u.ngay_bat_dau_giang_day ?? hoSo.ngay_bat_dau_giang_day
    ),
    so_cccd: pick(u.so_cccd, 'so_cccd', ''),
    ma_so_thue: pick(u.ma_so_thue, 'ma_so_thue', ''),
    so_tai_khoan_ngan_hang: pick(u.so_tai_khoan_ngan_hang, 'so_tai_khoan_ngan_hang', ''),
    ten_ngan_hang: pick(u.ten_ngan_hang, 'ten_ngan_hang', ''),
    chi_nhanh_ngan_hang: pick(u.chi_nhanh_ngan_hang, 'chi_nhanh_ngan_hang', ''),
    kich_hoat: u.kich_hoat !== false,
  };
}

export function extractUserRoleState(u: UserProfile, departments: DepartmentItem[]) {
  const todayIso = getTodayVietnamIso();
  const primaryCode = normalizeRoleKey(u.vai_tro_chinh);
  const primaryDeptId = GLOBAL_SCOPE_ROLES.has(primaryCode) ? null : getDepartmentIdValue(u) || null;
  let primaryDelegated = false;
  let primaryStartDate = todayIso;
  const secondaryRows: UserRoleAssignmentPayload[] = [];

  if (Array.isArray(u.danh_sach_vai_tro)) {
    for (const r of u.danh_sach_vai_tro as any[]) {
      if (!r) continue;
      const code = normalizeRoleKey(r?.ma_vai_tro || u.vai_tro_chinh);
      const rawDeptId =
        r?.don_vi_id && typeof r.don_vi_id === 'object'
          ? String(r.don_vi_id.id || '')
          : r?.don_vi_id
            ? String(r.don_vi_id)
            : '';
      const effectiveDeptId = GLOBAL_SCOPE_ROLES.has(code) ? null : rawDeptId || null;
      const phamVi = inferRoleScope(code, effectiveDeptId, departments);

      if (code === primaryCode && String(effectiveDeptId || '') === String(primaryDeptId || '')) {
        primaryDelegated = DEPUTY_DELEGATION_ROLES.has(code) && Boolean(r?.duoc_uy_quyen);
        primaryStartDate = toDateInputValue(r?.tu_ngay) || todayIso;
        continue;
      }

      secondaryRows.push({
        ma_vai_tro: code,
        pham_vi: phamVi,
        don_vi_id: effectiveDeptId,
        duoc_uy_quyen: DEPUTY_DELEGATION_ROLES.has(code) ? Boolean(r?.duoc_uy_quyen) : false,
        tu_ngay: toDateInputValue(r?.tu_ngay) || todayIso,
        den_ngay: toDateInputValue(r?.den_ngay) || null,
      });
    }
  }

  return { primaryDelegated, primaryStartDate, secondaryRows };
}

export function computeDepartmentChangePatch(params: {
  deptId: string;
  formData: CreateUserPayload & { kich_hoat?: boolean };
  departments: DepartmentItem[];
}) {
  const { deptId, formData, departments } = params;
  const selectedDept = departments.find((d) => String(d.id) === String(deptId));
  let newRole = formData.vai_tro_chinh || 'giang_vien';
  let newStaffType = formData.loai_nhan_su;
  let newPosition = formData.chuc_vu;

  if (selectedDept) {
    const cat = getDeptCategory(selectedDept);
    if (cat === 'bgh') {
      newRole = 'bgh';
      newStaffType = 'can_bo_quan_ly';
      newPosition =
        formData.chuc_vu && !['Giảng viên', 'Chuyên viên'].includes(formData.chuc_vu)
          ? formData.chuc_vu
          : 'Hiệu trưởng';
    } else if (cat === 'khoa') {
      if (
        [
          'bgh',
          'truong_bo_mon',
          'pho_bo_mon',
          'truong_phong',
          'pho_phong',
          'tccb',
          'dao_tao',
          'ke_toan',
          'admin',
        ].includes(newRole)
      ) {
        newRole = 'giang_vien';
        newStaffType = 'giang_vien';
        newPosition = 'Giảng viên';
      }
    } else if (cat === 'bo_mon') {
      if (
        [
          'bgh',
          'truong_khoa',
          'pho_khoa',
          'truong_phong',
          'pho_phong',
          'tccb',
          'dao_tao',
          'ke_toan',
          'nhan_vien',
          'admin',
        ].includes(newRole)
      ) {
        newRole = 'giang_vien';
        newStaffType = 'giang_vien';
        newPosition = 'Giảng viên';
      }
    } else if (cat === 'phong_ban') {
      if (
        ['bgh', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'giang_vien'].includes(
          newRole
        )
      ) {
        newRole = 'nhan_vien';
        newStaffType = 'chuyen_vien';
        newPosition = 'Chuyên viên';
      }
    }
  }

  return { newRole, newStaffType, newPosition };
}

export function computeRoleChangePatch(params: {
  newRole: string;
  formData: CreateUserPayload & { kich_hoat?: boolean };
  departments: DepartmentItem[];
}) {
  const { newRole, formData, departments } = params;
  let newDeptId = formData.don_vi_chinh_id;
  const isAdminDeptRole = ['nhan_vien', 'admin', 'tccb', 'dao_tao', 'ke_toan'].includes(newRole);
  const isUnitManagementRole = ['bgh', 'truong_phong', 'pho_phong'].includes(newRole);
  const newStaffType: StaffType = isUnitManagementRole
    ? 'can_bo_quan_ly'
    : isAdminDeptRole
      ? 'chuyen_vien'
      : 'giang_vien';
  let newPosition = formData.chuc_vu;

  const currentDept = departments.find((d) => String(d.id) === String(newDeptId));
  const currentCat = currentDept ? getDeptCategory(currentDept) : null;

  if (newRole === 'bgh') {
    const bghDept = departments.find((d) => getDeptCategory(d) === 'bgh');
    newDeptId = bghDept ? bghDept.id : '';
    newPosition = 'Lãnh đạo Ban Giám Hiệu';
  } else if (newRole === 'admin') {
    const adminDept =
      departments.find(
        (d) =>
          (d.ten_phong_ban || '').toLowerCase().includes('quản trị') ||
          (d.ten_phong_ban || '').toLowerCase().includes('hành chính')
      ) || departments.find((d) => getDeptCategory(d) === 'phong_ban');
    newDeptId = adminDept ? adminDept.id : '';
    newPosition = 'Quản trị viên hệ thống';
  } else if (newRole === 'truong_khoa' || newRole === 'pho_khoa') {
    if (currentCat !== 'khoa') {
      const firstKhoa = departments.find((d) => getDeptCategory(d) === 'khoa');
      newDeptId = firstKhoa ? firstKhoa.id : '';
    }
    newPosition = newRole === 'truong_khoa' ? 'Trưởng Khoa' : 'Phó Trưởng Khoa';
  } else if (newRole === 'truong_bo_mon' || newRole === 'pho_bo_mon') {
    if (currentCat !== 'bo_mon') {
      const firstBomon = departments.find((d) => getDeptCategory(d) === 'bo_mon');
      newDeptId = firstBomon ? firstBomon.id : '';
    }
    newPosition = newRole === 'truong_bo_mon' ? 'Trưởng Bộ Môn' : 'Phó Trưởng Bộ Môn';
  } else if (newRole === 'giang_vien') {
    if (currentCat === 'bgh' || currentCat === 'phong_ban') {
      const firstKhoa = departments.find((d) => getDeptCategory(d) === 'khoa');
      newDeptId = firstKhoa ? firstKhoa.id : '';
    }
    newPosition = 'Giảng viên';
  } else if (
    ['nhan_vien', 'tccb', 'dao_tao', 'ke_toan', 'truong_phong', 'pho_phong'].includes(newRole)
  ) {
    if (currentCat !== 'phong_ban') {
      const firstPhong = departments.find((d) => getDeptCategory(d) === 'phong_ban');
      newDeptId = firstPhong ? firstPhong.id : '';
    }
    if (newRole === 'truong_phong') newPosition = 'Trưởng Phòng';
    else if (newRole === 'pho_phong') newPosition = 'Phó Trưởng Phòng';
    else if (newRole === 'tccb') newPosition = 'Chuyên viên TCCB';
    else if (newRole === 'dao_tao') newPosition = 'Chuyên viên Đào tạo';
    else if (newRole === 'ke_toan') newPosition = 'Kế toán viên';
    else newPosition = 'Chuyên viên';
  }

  return { newDeptId, newStaffType, newPosition };
}

export function pickNextSecondaryRoleAssignment(params: {
  formData: CreateUserPayload & { kich_hoat?: boolean };
  roleAssignments: UserRoleAssignmentPayload[];
  secondaryRoleOptions: Array<{ value: string }>;
  departments: DepartmentItem[];
}): UserRoleAssignmentPayload {
  const { formData, roleAssignments, secondaryRoleOptions, departments } = params;
  const todayIso = getTodayVietnamIso();
  const currentPrimaryRole = formData.vai_tro_chinh || 'giang_vien';
  const currentPrimaryEffDept = GLOBAL_SCOPE_ROLES.has(currentPrimaryRole)
    ? null
    : formData.don_vi_chinh_id || null;

  const usedKeys = new Set<string>([
    `${currentPrimaryRole}::${currentPrimaryEffDept || 'ALL'}`,
    ...roleAssignments.map((r) => {
      const effDept = GLOBAL_SCOPE_ROLES.has(r.ma_vai_tro) ? null : r.don_vi_id || null;
      return `${r.ma_vai_tro}::${effDept || 'ALL'}`;
    }),
  ]);

  const allowedValues = new Set(secondaryRoleOptions.map((o) => o.value));
  const basePriority =
    currentPrimaryRole === 'giang_vien'
      ? ['pho_khoa', 'pho_bo_mon', 'dao_tao', 'tccb', 'ke_toan', 'pho_phong', 'nhan_vien', 'bgh']
      : ['giang_vien', 'dao_tao', 'tccb', 'ke_toan', 'pho_khoa', 'pho_bo_mon', 'pho_phong', 'nhan_vien', 'bgh'];
  const priorityOrder = basePriority.filter(
    (r) => allowedValues.has(r) && r !== currentPrimaryRole
  );

  let chosenRole = priorityOrder[0] || secondaryRoleOptions[0]?.value || 'giang_vien';
  let chosenDeptId: string | null = null;

  for (const candidateRole of priorityOrder) {
    if (GLOBAL_SCOPE_ROLES.has(candidateRole)) {
      if (!usedKeys.has(`${candidateRole}::ALL`)) {
        chosenRole = candidateRole;
        chosenDeptId = null;
        break;
      }
      continue;
    }
    const allowedDepts = getAllowedDeptsForSecondaryRole(candidateRole, departments);
    const existingLecturerDepts = [
      ...(currentPrimaryRole === 'giang_vien' && currentPrimaryEffDept
        ? [String(currentPrimaryEffDept)]
        : []),
      ...roleAssignments
        .filter((r) => r.ma_vai_tro === 'giang_vien' && r.don_vi_id)
        .map((r) => String(r.don_vi_id)),
    ];
    const preferredOrder = [
      ...allowedDepts.filter((d) => String(d.id) === String(formData.don_vi_chinh_id || '')),
      ...allowedDepts.filter((d) => String(d.id) !== String(formData.don_vi_chinh_id || '')),
    ];
    const freeDept = preferredOrder.find((d) => {
      if (usedKeys.has(`${candidateRole}::${d.id}`)) return false;
      if (
        candidateRole === 'giang_vien' &&
        existingLecturerDepts.some((otherId) =>
          isParentChildDeptConflict(d.id, otherId, departments)
        )
      ) {
        return false;
      }
      return true;
    });
    if (freeDept) {
      chosenRole = candidateRole;
      chosenDeptId = freeDept.id;
      break;
    }
  }

  const chosenScope = inferRoleScope(chosenRole, chosenDeptId, departments);
  return {
    ma_vai_tro: chosenRole,
    pham_vi: chosenScope,
    don_vi_id: chosenScope === 'toan_truong' ? null : chosenDeptId,
    duoc_uy_quyen: false,
    tu_ngay: todayIso,
    den_ngay: null,
  };
}
