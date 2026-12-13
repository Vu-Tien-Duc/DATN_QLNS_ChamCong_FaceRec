import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { userApi } from '@/services/nguoiDung.api';
import { UserProfile, DepartmentItem } from '@/types/index';
import { useAuthStore } from '@/stores/useXacThucStore';
import { hasRole } from '@/utils/phanQuyen';
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';
import {
  formatNameAndTitle,
  getActiveRoleSetFromUser,
} from '@/pages/nhanSu/components/nguoiDung/nguoiDung.helpers';
import {
  UsersFilterTab,
  computeUsersStats,
  filterUsersList,
  groupUsersByDepartment,
} from '@/pages/nhanSu/components/nguoiDung/nguoiDungXuLy.helpers';
import { exportUsersToExcel } from '@/pages/nhanSu/components/nguoiDung/xuatNhanSuExcel';
import { useBieuMauNguoiDung } from './useBieuMauNguoiDung';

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

  const initialUsersSnap = getPageCache<{ users: UserProfile[]; departments: DepartmentItem[] }>('nguoi-dung');
  const [users, setUsers] = useState<UserProfile[]>(() => initialUsersSnap?.users ?? []);
  const [departments, setDepartments] = useState<DepartmentItem[]>(() => initialUsersSnap?.departments ?? []);
  const [loading, setLoading] = useState<boolean>(() => !initialUsersSnap);

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterTab, setFilterTab] = useState<UsersFilterTab>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');

  const [viewMode, setViewMode] = useState<'table' | 'department'>(() => {
    const saved = localStorage.getItem('users_list_view_mode');
    if (saved === 'table' || saved === 'department') return saved;
    return 'table';
  });
  const [collapsedDepts, setCollapsedDepts] = useState<Record<string, boolean>>({});

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [isImportExcelModalOpen, setIsImportExcelModalOpen] = useState<boolean>(false);

  const handleSetViewMode = (mode: 'table' | 'department') => {
    setViewMode(mode);
    setCurrentPage(1);
    localStorage.setItem('users_list_view_mode', mode);
  };

  const toggleDeptCollapse = (deptName: string) => {
    setCollapsedDepts((prev) => ({ ...prev, [deptName]: !prev[deptName] }));
  };

  const fetchAllData = useCallback(async () => {
    const cached = getPageCache<{ users: UserProfile[]; departments: DepartmentItem[] }>('nguoi-dung');
    if (!cached) {
      setLoading(true);
    }
    try {
      const [usersRes, deptsRes] = await Promise.allSettled([
        userApi.getUsers({ trang: 1, gioi_han: 100 }),
        userApi.getDepartments(),
      ]);

      let fetchedUsers: UserProfile[] | null = null;
      let fetchedDepts: DepartmentItem[] | null = null;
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
        fetchedUsers = list;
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
        fetchedDepts = deptsRes.value.data;
        setDepartments(deptsRes.value.data);
      }
      if (fetchedUsers || fetchedDepts) {
        setPageCache('nguoi-dung', {
          users: fetchedUsers ?? cached?.users ?? [],
          departments: fetchedDepts ?? cached?.departments ?? [],
        });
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

  const userForm = useBieuMauNguoiDung({
    currentUser,
    usersCount: users.length,
    departments,
    isBghViewer,
    isTopAdminViewer,
    canCreateOrDelete,
    isUnitLeaderViewer,
    fetchAllData,
  });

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

  const handleExportUsersExcel = () => exportUsersToExcel(filteredUsers, departments);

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
    ...userForm,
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
    isImportExcelModalOpen,
    setIsImportExcelModalOpen,
    fetchAllData,
    stats,
    filteredUsers,
    departmentGroups,
    totalFilteredCount,
    totalPages,
    validCurrentPage,
    paginatedUsers,
    handleExportUsersExcel,
    handleToggleActiveStatus,
    handleDeleteFaceData,
  };
}
