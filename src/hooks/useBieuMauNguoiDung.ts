import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { userApi } from '@/services/nguoiDung.api';
import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  UpdateUserPayload,
  UserRoleAssignmentPayload,
} from '@/types/index';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  inferRoleScope,
  ROLE_OPTIONS,
  getTodayVietnamIso,
  getDepartmentIdValue,
} from '@/pages/nhanSu/components/nguoiDung/nguoiDung.helpers';
import {
  mapUserProfileToFormData,
  extractUserRoleState,
  computeDepartmentChangePatch,
  computeRoleChangePatch,
  pickNextSecondaryRoleAssignment,
} from '@/pages/nhanSu/components/nguoiDung/nguoiDungXuLy.helpers';
import { validateUserFormInput } from '@/pages/nhanSu/components/nguoiDung/nguoiDungBieuMau.helpers';

interface UseBieuMauNguoiDungParams {
  currentUser: UserProfile | null;
  usersCount: number;
  departments: DepartmentItem[];
  isBghViewer: boolean;
  isTopAdminViewer: boolean;
  canCreateOrDelete: boolean;
  isUnitLeaderViewer: boolean;
  fetchAllData: () => Promise<void>;
}

const createInitialUserFormData = (
  suggestedCode = '',
  initialDeptId = '',
  defaultPassword = ''
): CreateUserPayload & { kich_hoat?: boolean } => ({
  ho_ten: '',
  email: '',
  mat_khau: defaultPassword,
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

export function useBieuMauNguoiDung({
  currentUser,
  usersCount,
  departments,
  isBghViewer,
  isTopAdminViewer,
  canCreateOrDelete,
  isUnitLeaderViewer,
  fetchAllData,
}: UseBieuMauNguoiDungParams) {
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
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

  const [formData, setFormData] = useState<CreateUserPayload & { kich_hoat?: boolean }>(() =>
    createInitialUserFormData()
  );
  const [formValidationErrors, setFormValidationErrors] = useState<string[]>([]);

  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setActiveFormTab('basic');
    setFormValidationErrors([]);
    const nextIdx = usersCount + 1;
    const suggestedCode = `GV${String(nextIdx).padStart(3, '0')}`;
    const initialDeptId = isUnitLeaderViewer ? getDepartmentIdValue(currentUser as any) || '' : '';

    setFormData(createInitialUserFormData(suggestedCode, initialDeptId, 'password123'));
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

  return {
    submitting,
    isFormModalOpen,
    setIsFormModalOpen,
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
    handleOpenCreateModal,
    handleOpenDetailModal,
    handleOpenEditModal,
    handleDepartmentChange,
    handleRoleChange,
    availableRoleOptions,
    secondaryRoleOptions,
    handleAddSecondaryRole,
    handleSubmitForm,
  };
}
