import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { userApi } from '@/services/nguoiDung.api';
import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  UpdateUserPayload,
  UserRoleAssignmentPayload,
} from '@/types/index';
import { useAuthStore } from '@/stores/useXacThucStore';
import { hasRole } from '@/utils/phanQuyen';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  inferRoleScope,
  ROLE_OPTIONS,
  formatNameAndTitle,
  getTodayVietnamIso,
  getActiveRoleSetFromUser,
  getDepartmentIdValue,
} from '@/pages/nhanSu/components/nguoiDung/nguoiDung.helpers';
import {
  UsersFilterTab,
  computeUsersStats,
  filterUsersList,
  groupUsersByDepartment,
  mapUserProfileToFormData,
  extractUserRoleState,
  computeDepartmentChangePatch,
  computeRoleChangePatch,
  pickNextSecondaryRoleAssignment,
} from '@/pages/nhanSu/components/nguoiDung/nguoiDungXuLy.helpers';
import { validateUserFormInput } from '@/pages/nhanSu/components/nguoiDung/nguoiDungBieuMau.helpers';
import { exportUsersToExcel } from '@/pages/nhanSu/components/nguoiDung/xuatNhanSuExcel';

export function useTrangNguoiDung() {
  const navigate = useNavigate();
  const { user: currentUser } = useAuthStore();

  const isBghViewer = hasRole(currentUser, ['bgh']);
  const isTopAdminViewer = hasRole(currentUser, ['admin', 'bgh']);
  const canCreateOrDelete = hasRole(currentUser, ['admin', 'bgh', 'tccb']);
  const canLockAccount = isTopAdminViewer;
  const isUnitLeaderViewer =
    hasRole(currentUser, [
      'truong_khoa',
      'pho_khoa',
      'truong_bo_mon',
      'pho_bo_mon',
      'truong_phong',
      'pho_phong',
    ]) && !canCreateOrDelete;
  const canEdit = hasRole(currentUser, [
    'admin',
    'bgh',
    'tccb',
    'truong_khoa',
    'pho_khoa',
    'truong_bo_mon',
    'pho_bo_mon',
    'truong_phong',
    'pho_phong',
  ]);

  const canManageUserStatus = useCallback(
    (targetEmp: UserProfile) => {
      if (!canLockAccount) return false;
      const currentId = String(currentUser?.id || '');
      const targetId = String(targetEmp.id || '');
      if (currentId && targetId && currentId === targetId) return false;

      const targetRoles = getActiveRoleSetFromUser(targetEmp);
      const isViewerBgh = hasRole(currentUser, ['bgh']);
      if (targetRoles.has('bgh') || targetRoles.has('admin')) {
        return isViewerBgh;
      }
      return true;
    },
    [canLockAccount, currentUser]
  );

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterTab, setFilterTab] = useState<UsersFilterTab>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');

  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'department'>(() => {
    const saved = localStorage.getItem('users_list_view_mode');
    if (saved === 'table' || saved === 'grid' || saved === 'department') return saved;
    return 'table';
  });
  const [collapsedDepts, setCollapsedDepts] = useState<Record<string, boolean>>({});

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [isImportExcelModalOpen, setIsImportExcelModalOpen] = useState<boolean>(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [detailUser, setDetailUser] = useState<UserProfile | null>(null);
  const [detailTab, setDetailTab] = useState<'chi_tiet' | 'face' | 'role'>('chi_tiet');

  useEffect(() => {
    if (detailUser) setDetailTab('chi_tiet');
  }, [detailUser?.id]);

  const [activeFormTab, setActiveFormTab] = useState<'basic' | 'academic' | 'salary'>('basic');
  const [roleAssignments, setRoleAssignments] = useState<UserRoleAssignmentPayload[]>([]);
  const [primaryRoleDelegated, setPrimaryRoleDelegated] = useState<boolean>(false);
  const [primaryRoleStartDate, setPrimaryRoleStartDate] = useState<string>(() => getTodayVietnamIso());
  const [expandedRoleDateRows, setExpandedRoleDateRows] = useState<Record<number, boolean>>({});
  const [roleAssignmentsDirty, setRoleAssignmentsDirty] = useState(false);

  const [formData, setFormData] = useState<CreateUserPayload & { kich_hoat?: boolean }>({
    ho_ten: '',
    email: '',
    mat_khau: '',
    ma_can_bo: '',
    vai_tro_chinh: 'giang_vien',
    don_vi_chinh_id: '',
    so_dien_thoai: '',
    chuc_vu: 'Giảng viên',
    hoc_ham: 'khong',
    hoc_vi: 'thac_si',
    loai_nhan_su: 'giang_vien',
    loai_hop_dong: 'toan_thoi_gian',
    ngach_luong: 'V.07.01.03',
    he_so_luong: 2.34,
    so_nguoi_phu_thuoc: 0,
    han_muc_phep_nam: 12,
    gioi_tinh: 'nam',
    ngay_sinh: '',
    ngay_vao_lam: getTodayVietnamIso(),
    dia_chi: '',
    trang_thai_lam_viec: 'dang_lam_viec',
    anh_dai_dien: '',
    ngay_het_han_hop_dong: '',
    ngay_bat_dau_giang_day: '',
    so_cccd: '',
    ma_so_thue: '',
    so_tai_khoan_ngan_hang: '',
    ten_ngan_hang: '',
    chi_nhanh_ngan_hang: '',
    kich_hoat: true,
  });
  const [formValidationErrors, setFormValidationErrors] = useState<string[]>([]);

  const handleSetViewMode = (mode: 'table' | 'grid' | 'department') => {
    setViewMode(mode);
    setCurrentPage(1);
    localStorage.setItem('users_list_view_mode', mode);
  };

  const toggleDeptCollapse = (deptName: string) => {
    setCollapsedDepts((prev) => ({ ...prev, [deptName]: !prev[deptName] }));
  };

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, deptsRes] = await Promise.allSettled([
        userApi.getUsers({ trang: 1, gioi_han: 100 }),
        userApi.getDepartments(),
      ]);

      if (usersRes.status === 'fulfilled' && usersRes.value?.data) {
        const raw = usersRes.value.data;
        let list: UserProfile[] = Array.isArray(raw)
          ? raw
          : Array.isArray((raw as any).users)
            ? (raw as any).users
            : [];
        const totalPages = Number((raw as any)?.pagination?.totalPages || 1);
        if (totalPages > 1) {
          const rest = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, i) =>
              userApi.getUsers({ trang: i + 2, gioi_han: 100 }).catch(() => null)
            )
          );
          rest.forEach((r) => {
            const extra = (r?.data as any)?.users;
            if (Array.isArray(extra)) list = list.concat(extra);
          });
        }
        setUsers(list);
      } else if (usersRes.status === 'rejected') {
        toast.error(
          usersRes.reason?.response?.data?.message || 'Không thể tải danh sách cán bộ, giảng viên.'
        );
      }

      if (
        deptsRes.status === 'fulfilled' &&
        deptsRes.value?.data &&
        Array.isArray(deptsRes.value.data)
      ) {
        setDepartments(deptsRes.value.data);
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Không thể tải dữ liệu cán bộ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const stats = useMemo(() => computeUsersStats(users), [users]);

  const filteredUsers = useMemo(
    () => filterUsersList({ users, searchTerm, filterTab, departmentFilter, departments }),
    [users, searchTerm, filterTab, departmentFilter, departments]
  );

  const departmentGroups = useMemo(
    () => groupUsersByDepartment(filteredUsers, departments),
    [filteredUsers, departments]
  );

  const totalFilteredCount = filteredUsers.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  const paginatedUsers = useMemo(() => {
    const startIndex = (validCurrentPage - 1) * pageSize;
    return filteredUsers.slice(startIndex, startIndex + pageSize);
  }, [filteredUsers, validCurrentPage, pageSize]);

  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setActiveFormTab('basic');
    setFormValidationErrors([]);
    const nextIdx = users.length + 1;
    const suggestedCode = `GV${String(nextIdx).padStart(3, '0')}`;
    const initialDeptId = isUnitLeaderViewer ? getDepartmentIdValue(currentUser as any) || '' : '';

    setFormData({
      ho_ten: '',
      email: '',
      mat_khau: 'password123',
      ma_can_bo: suggestedCode,
      vai_tro_chinh: 'giang_vien',
      don_vi_chinh_id: initialDeptId,
      so_dien_thoai: '',
      chuc_vu: 'Giảng viên',
      hoc_ham: 'khong',
      hoc_vi: 'thac_si',
      loai_nhan_su: 'giang_vien',
      loai_hop_dong: 'toan_thoi_gian',
      ngach_luong: 'V.07.01.03',
      he_so_luong: 2.34,
      so_nguoi_phu_thuoc: 0,
      han_muc_phep_nam: 12,
      gioi_tinh: 'nam',
      ngay_sinh: '',
      ngay_vao_lam: getTodayVietnamIso(),
      dia_chi: '',
      trang_thai_lam_viec: 'dang_lam_viec',
      anh_dai_dien: '',
      ngay_het_han_hop_dong: '',
      ngay_bat_dau_giang_day: '',
      so_cccd: '',
      ma_so_thue: '',
      so_tai_khoan_ngan_hang: '',
      ten_ngan_hang: '',
      chi_nhanh_ngan_hang: '',
      kich_hoat: true,
    });
    setRoleAssignments([]);
    setPrimaryRoleDelegated(false);
    setPrimaryRoleStartDate(getTodayVietnamIso());
    setExpandedRoleDateRows({});
    setRoleAssignmentsDirty(false);
    setIsFormModalOpen(true);
  };

  const handleOpenDetailModal = useCallback(async (u: UserProfile) => {
    setDetailUser(u);
    try {
      const res = await userApi.getUserById(String(u.id));
      if (res?.data && String(res.data.id) === String(u.id)) {
        setDetailUser((current) =>
          current && String(current.id) === String(u.id) ? res.data : current
        );
      }
    } catch {}
  }, []);

  const handleOpenEditModal = async (u: UserProfile) => {
    let sourceUser = u;
    try {
      const res = await userApi.getUserById(String(u.id));
      if (res?.data && String(res.data.id) === String(u.id)) sourceUser = res.data;
    } catch {}

    const extractedRoles = extractUserRoleState(sourceUser, departments);
    setEditingUser(sourceUser);
    setActiveFormTab('basic');
    setFormValidationErrors([]);
    setPrimaryRoleDelegated(extractedRoles.primaryDelegated);
    setPrimaryRoleStartDate(extractedRoles.primaryStartDate);
    setRoleAssignments(extractedRoles.secondaryRows);
    setExpandedRoleDateRows({});
    setRoleAssignmentsDirty(false);
    setFormData(mapUserProfileToFormData(sourceUser));
    setIsFormModalOpen(true);
  };

  const handleExportUsersExcel = () => exportUsersToExcel(filteredUsers, departments);

  const syncRolesAfterPrimaryChange = useCallback(
    (nextRole: string, nextDeptId: string) => {
      if (!DEPUTY_DELEGATION_ROLES.has(nextRole) && primaryRoleDelegated) {
        setPrimaryRoleDelegated(false);
        setRoleAssignmentsDirty(true);
      }
      const nextPrimaryEffDept = GLOBAL_SCOPE_ROLES.has(nextRole) ? null : nextDeptId || null;
      const nextPrimaryKey = `${nextRole}::${nextPrimaryEffDept || 'ALL'}`;
      setRoleAssignments((prev) => {
        const filtered = prev.filter((item) => {
          const itemEffDept = GLOBAL_SCOPE_ROLES.has(item.ma_vai_tro) ? null : item.don_vi_id || null;
          return `${item.ma_vai_tro}::${itemEffDept || 'ALL'}` !== nextPrimaryKey;
        });
        if (filtered.length !== prev.length) setRoleAssignmentsDirty(true);
        return filtered;
      });
    },
    [primaryRoleDelegated]
  );

  const handleDepartmentChange = (deptId: string) => {
    const { newRole, newStaffType, newPosition } = computeDepartmentChangePatch({
      deptId,
      formData,
      departments,
    });
    setFormData((prev) => ({
      ...prev,
      don_vi_chinh_id: deptId,
      vai_tro_chinh: newRole,
      loai_nhan_su: newStaffType,
      chuc_vu: editingUser && prev.chuc_vu?.trim() ? prev.chuc_vu : newPosition,
    }));
    syncRolesAfterPrimaryChange(newRole, deptId);
  };

  const handleRoleChange = (newRole: string) => {
    const { newDeptId, newStaffType, newPosition } = computeRoleChangePatch({
      newRole,
      formData,
      departments,
    });
    setFormData((prev) => ({
      ...prev,
      vai_tro_chinh: newRole,
      don_vi_chinh_id: newDeptId,
      loai_nhan_su: newStaffType,
      chuc_vu: editingUser && prev.chuc_vu?.trim() ? prev.chuc_vu : newPosition,
    }));
    syncRolesAfterPrimaryChange(newRole, newDeptId ?? '');
  };

  const availableRoleOptions = useMemo(() => {
    if (isUnitLeaderViewer) {
      return ROLE_OPTIONS.filter((r) => ['giang_vien', 'nhan_vien'].includes(r.value));
    }
    if (!isTopAdminViewer) {
      return ROLE_OPTIONS.filter((r) => !['admin', 'bgh'].includes(r.value));
    }
    return ROLE_OPTIONS;
  }, [isUnitLeaderViewer, isTopAdminViewer]);

  const secondaryRoleOptions = useMemo(() => {
    return availableRoleOptions.filter((r) => {
      if (
        r.value === 'admin' ||
        r.value === 'truong_khoa' ||
        r.value === 'truong_bo_mon' ||
        r.value === 'truong_phong'
      ) {
        return false;
      }
      if (r.value === 'bgh' && !isBghViewer) return false;
      return true;
    });
  }, [availableRoleOptions, isBghViewer]);

  const handleAddSecondaryRole = useCallback(() => {
    const nextRow = pickNextSecondaryRoleAssignment({
      formData,
      roleAssignments,
      secondaryRoleOptions,
      departments,
    });
    setRoleAssignments((prev) => [...prev, nextRow]);
    setRoleAssignmentsDirty(true);
  }, [departments, formData, roleAssignments, secondaryRoleOptions]);

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormValidationErrors([]);

    const { validationErrors, firstErrorTab, deptConsistencyError } = validateUserFormInput({
      formData,
      editingUser,
      departments,
      canCreateOrDelete,
      roleAssignments,
    });

    if (validationErrors.length > 0) {
      setFormValidationErrors(validationErrors);
      if (firstErrorTab) setActiveFormTab(firstErrorTab);
      toast.error(`Chưa điền đủ hoặc sai thông tin: ${validationErrors[0]}`);
      return;
    }

    if (deptConsistencyError) {
      toast.error(deptConsistencyError);
      return;
    }

    const primaryRole = formData.vai_tro_chinh || 'giang_vien';
    const staffCode = (formData.ma_can_bo || '').trim().toUpperCase();
    const todayIso = getTodayVietnamIso();
    const primaryDeptId = formData.don_vi_chinh_id || null;
    const primaryScope = inferRoleScope(primaryRole, primaryDeptId, departments);
    let preparedRoleAssignments: UserRoleAssignmentPayload[] | undefined;

    if (canCreateOrDelete && roleAssignmentsDirty) {
      const normalizedSecondaryRows: UserRoleAssignmentPayload[] = roleAssignments.map((r) => {
        const isGlobal = GLOBAL_SCOPE_ROLES.has(r.ma_vai_tro);
        const effDeptId = isGlobal ? null : r.don_vi_id || null;
        const effScope = inferRoleScope(r.ma_vai_tro, effDeptId, departments);
        return {
          ma_vai_tro: r.ma_vai_tro,
          pham_vi: effScope,
          don_vi_id: effDeptId,
          duoc_uy_quyen: DEPUTY_DELEGATION_ROLES.has(r.ma_vai_tro) ? Boolean(r.duoc_uy_quyen) : false,
          tu_ngay: r.tu_ngay || todayIso,
          den_ngay: r.den_ngay || null,
        };
      });

      preparedRoleAssignments = [
        {
          ma_vai_tro: primaryRole,
          pham_vi: primaryScope,
          don_vi_id: primaryScope === 'toan_truong' ? null : primaryDeptId,
          duoc_uy_quyen: DEPUTY_DELEGATION_ROLES.has(primaryRole) ? primaryRoleDelegated : false,
          tu_ngay: primaryRoleStartDate || todayIso,
          den_ngay: null,
        },
        ...normalizedSecondaryRows,
      ];
    }

    setSubmitting(true);
    try {
      const commonPayload = {
        ho_ten: formData.ho_ten.trim(),
        email: editingUser ? formData.email.trim() : formData.email.trim().toLowerCase(),
        ma_can_bo: staffCode,
        vai_tro_chinh: primaryRole,
        don_vi_chinh_id: primaryDeptId,
        ...(preparedRoleAssignments ? { danh_sach_vai_tro: preparedRoleAssignments } : {}),
        so_dien_thoai: formData.so_dien_thoai?.trim() || undefined,
        chuc_vu: formData.chuc_vu?.trim() || undefined,
        hoc_ham: formData.hoc_ham,
        hoc_vi: formData.hoc_vi,
        loai_nhan_su: formData.loai_nhan_su,
        loai_hop_dong: formData.loai_hop_dong,
        ngach_luong: formData.ngach_luong,
        he_so_luong: Number(formData.he_so_luong),
        so_nguoi_phu_thuoc: Number(formData.so_nguoi_phu_thuoc),
        han_muc_phep_nam: Number(formData.han_muc_phep_nam),
        gioi_tinh: formData.gioi_tinh,
        ngay_sinh: formData.ngay_sinh || undefined,
        ngay_vao_lam: formData.ngay_vao_lam || undefined,
        dia_chi: formData.dia_chi?.trim() || '',
        trang_thai_lam_viec: formData.trang_thai_lam_viec,
        ngay_het_han_hop_dong: formData.ngay_het_han_hop_dong || null,
        ngay_bat_dau_giang_day: formData.ngay_bat_dau_giang_day || null,
        so_cccd: formData.so_cccd?.trim() || null,
        ma_so_thue: formData.ma_so_thue?.trim() || null,
        so_tai_khoan_ngan_hang: formData.so_tai_khoan_ngan_hang?.trim() || null,
        ten_ngan_hang: formData.ten_ngan_hang?.trim() || null,
        chi_nhanh_ngan_hang: formData.chi_nhanh_ngan_hang?.trim() || null,
      };

      if (editingUser) {
        const updatePayload: UpdateUserPayload = {
          ...commonPayload,
          ...(canCreateOrDelete && editingUser.anh_dai_dien && !formData.anh_dai_dien?.trim()
            ? { anh_dai_dien: null }
            : {}),
          kich_hoat: formData.kich_hoat,
        };
        if (formData.mat_khau && formData.mat_khau.trim().length > 0) {
          updatePayload.mat_khau = formData.mat_khau.trim();
        }
        await userApi.updateUser(editingUser.id, updatePayload);
        toast.success(`Đã cập nhật hồ sơ của ${formData.ho_ten}!`);
      } else {
        if (!formData.mat_khau || formData.mat_khau.length < 6) {
          toast.error('Mật khẩu khởi tạo phải có tối thiểu 6 ký tự.');
          setSubmitting(false);
          return;
        }
        const createPayload: CreateUserPayload = {
          ...commonPayload,
          mat_khau: formData.mat_khau,
        };
        await userApi.createUser(createPayload);
        toast.success(`Đã tạo tài khoản cán bộ ${formData.ho_ten} thành công!`);
      }

      setIsFormModalOpen(false);
      await fetchAllData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Có lỗi xảy ra khi lưu hồ sơ cán bộ.', {
        duration: 6000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActiveStatus = async (u: UserProfile) => {
    const nextState = u.kich_hoat === false;
    const parsed = formatNameAndTitle(u.ho_ten);
    const confirmMsg = nextState
      ? `Kích hoạt lại tài khoản của "${parsed.name}"?`
      : `Khóa / Vô hiệu hóa tài khoản của "${parsed.name}"? Toàn bộ phiên đăng nhập của người dùng này sẽ bị thu hồi.`;

    if (!window.confirm(confirmMsg)) return;

    try {
      if (!nextState) {
        await userApi.deleteUser(u.id);
        toast.success(`Đã vô hiệu hóa tài khoản của ${parsed.name}.`);
      } else {
        await userApi.updateUser(u.id, { kich_hoat: true, trang_thai_lam_viec: 'dang_lam_viec' });
        toast.success(`Đã mở khóa tài khoản của ${parsed.name}.`);
      }
      await fetchAllData();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || 'Không thể thay đổi trạng thái tài khoản.',
        { duration: 6000 }
      );
    }
  };

  const handleDeleteFaceData = async (u: UserProfile) => {
    const parsed = formatNameAndTitle(u.ho_ten);
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa dữ liệu sinh trắc học Face ID 512D của "${parsed.name}"? Cán bộ sẽ cần đăng ký lại khuôn mặt 5 góc để chấm công.`
      )
    ) {
      return;
    }

    try {
      await userApi.deleteFaceDescriptor(u.id);
      toast.success(`Đã xóa mẫu sinh trắc học Face ID của ${parsed.name}.`);
      await fetchAllData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Không thể xóa dữ liệu khuôn mặt.');
    }
  };

  return {
    navigate,
    currentUser,
    isTopAdminViewer,
    canCreateOrDelete,
    isUnitLeaderViewer,
    canEdit,
    canManageUserStatus,
    users,
    departments,
    loading,
    submitting,
    searchTerm,
    setSearchTerm,
    filterTab,
    setFilterTab,
    departmentFilter,
    setDepartmentFilter,
    viewMode,
    handleSetViewMode,
    collapsedDepts,
    toggleDeptCollapse,
    setCurrentPage,
    pageSize,
    setPageSize,
    isFormModalOpen,
    setIsFormModalOpen,
    isImportExcelModalOpen,
    setIsImportExcelModalOpen,
    editingUser,
    detailUser,
    setDetailUser,
    detailTab,
    setDetailTab,
    activeFormTab,
    setActiveFormTab,
    roleAssignments,
    setRoleAssignments,
    primaryRoleDelegated,
    setPrimaryRoleDelegated,
    expandedRoleDateRows,
    setExpandedRoleDateRows,
    setRoleAssignmentsDirty,
    formData,
    setFormData,
    formValidationErrors,
    fetchAllData,
    stats,
    filteredUsers,
    departmentGroups,
    totalFilteredCount,
    totalPages,
    validCurrentPage,
    paginatedUsers,
    handleOpenCreateModal,
    handleOpenDetailModal,
    handleOpenEditModal,
    handleExportUsersExcel,
    handleDepartmentChange,
    handleRoleChange,
    availableRoleOptions,
    secondaryRoleOptions,
    handleAddSecondaryRole,
    handleSubmitForm,
    handleToggleActiveStatus,
    handleDeleteFaceData,
  };
}
