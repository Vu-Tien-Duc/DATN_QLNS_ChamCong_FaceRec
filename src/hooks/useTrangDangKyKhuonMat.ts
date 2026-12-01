import { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { faceApi, RegistrationStatusResponse } from '../services/khuonMat.api';
import { apiClient } from '../services/ketNoiApi';
import { userApi } from '../services/nguoiDung.api';
import { DepartmentItem } from '../components/chung/ChonDonVi';
import { useAuthStore } from '../stores/useXacThucStore';
import { hasRole, isAdmin } from '../utils/phanQuyen';
import {
  formatNameAndTitle,
  getEmpDepartmentId,
  getEmpDepartmentName as resolveEmpDepartmentName,
} from '../pages/khuonMat/components/dangKyKhuonMat.helpers';

export type FaceViewMode = 'table' | 'grid' | 'compact' | 'department';

export function useTrangDangKyKhuonMat() {
  const { user: authUser, fetchMe } = useAuthStore();

  const [, setStatus] = useState<RegistrationStatusResponse['data'] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState<boolean>(false);
  const [serviceHealth, setServiceHealth] = useState<{
    status: string;
    ready?: boolean;
    face_service?: any;
  } | null>(null);

  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [detailEmployee, setDetailEmployee] = useState<any>(null);
  const [detailFaceStatus, setDetailFaceStatus] = useState<
    RegistrationStatusResponse['data'] | null
  >(null);
  const [loadingDetailFace, setLoadingDetailFace] = useState<boolean>(false);
  const [employeeSearch, setEmployeeSearch] = useState<string>('');
  const [filterTab, setFilterTab] = useState<'all' | 'registered' | 'not_registered'>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [employeeList, setEmployeeList] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState<boolean>(false);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [isPageSizeOpen, setIsPageSizeOpen] = useState<boolean>(false);
  const [pageSizeMenuPos, setPageSizeMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({
    top: 0,
    left: 0,
    width: 128,
    openUp: true,
  });
  const pageSizeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pageSizeMenuRef = useRef<HTMLDivElement | null>(null);

  const handleTogglePageSizeMenu = () => {
    if (isPageSizeOpen) {
      setIsPageSizeOpen(false);
      return;
    }
    const trigger = pageSizeTriggerRef.current;
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      const estimatedMenuHeight = 116;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedMenuHeight + 12 && rect.top > estimatedMenuHeight;
      const menuWidth = Math.round(rect.width);
      const left = Math.min(
        Math.max(8, rect.left + (rect.width - menuWidth) / 2),
        window.innerWidth - menuWidth - 8
      );
      setPageSizeMenuPos({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left,
        width: menuWidth,
        openUp,
      });
    }
    setIsPageSizeOpen(true);
  };

  useEffect(() => {
    if (!isPageSizeOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        pageSizeTriggerRef.current?.contains(target) ||
        pageSizeMenuRef.current?.contains(target)
      ) {
        return;
      }
      setIsPageSizeOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPageSizeOpen(false);
    };
    const handleViewportChange = () => setIsPageSizeOpen(false);

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [isPageSizeOpen]);

  const [viewMode, setViewMode] = useState<FaceViewMode>(() => {
    try {
      return (localStorage.getItem('face_reg_view_mode') as FaceViewMode) || 'table';
    } catch (_) {
      return 'table';
    }
  });
  const [collapsedDepts, setCollapsedDepts] = useState<Record<string, boolean>>({});

  const toggleDeptCollapse = (deptName: string) => {
    setCollapsedDepts((prev) => ({
      ...prev,
      [deptName]: !prev[deptName],
    }));
  };

  const handleSetViewMode = (mode: FaceViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('face_reg_view_mode', mode);
    } catch (_) {}
  };

  const canManageOthers = useMemo(
    () =>
      hasRole(authUser, [
        'admin',
        'bgh',
        'tccb',
        'truong_khoa',
        'pho_khoa',
        'truong_bo_mon',
        'pho_bo_mon',
        'truong_phong',
        'pho_phong',
      ]),
    [authUser]
  );

  const loadStatus = async () => {
    try {
      setLoading(true);
      const res = await faceApi.getRegistrationStatus();
      if (res.success) {
        setStatus(res.data);
      }
    } catch (_) {
      // Offline fallback
    } finally {
      setLoading(false);
    }
  };

  const loadHealth = async () => {
    try {
      const h = await faceApi.getHealth();
      setServiceHealth(h);
    } catch (_) {
      setServiceHealth({ status: 'offline' });
    }
  };

  const searchSeqRef = useRef(0);

  const searchEmployees = async (keyword = '') => {
    if (!canManageOthers) return;
    const reqSeq = ++searchSeqRef.current;
    try {
      setLoadingEmployees(true);
      const res = await apiClient.get<any>(
        `/nguoi-dung?trang=1&gioi_han=100&tim_kiem=${encodeURIComponent(keyword)}`
      );
      let users = res.data?.data?.users || res.data?.users || res.data || [];
      const totalPages = Number(res.data?.data?.pagination?.totalPages || 1);
      if (Array.isArray(users) && totalPages > 1) {
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            apiClient
              .get<any>(
                `/nguoi-dung?trang=${i + 2}&gioi_han=100&tim_kiem=${encodeURIComponent(keyword)}`
              )
              .catch(() => null)
          )
        );
        rest.forEach((r) => {
          const extra = r?.data?.data?.users || r?.data?.users;
          if (Array.isArray(extra)) users = users.concat(extra);
        });
      }
      if (reqSeq !== searchSeqRef.current) return;
      if (Array.isArray(users)) {
        setEmployeeList(users.filter((u: any) => !isAdmin(u)));
      }
    } catch (_) {
    } finally {
      if (reqSeq === searchSeqRef.current) {
        setLoadingEmployees(false);
      }
    }
  };

  useEffect(() => {
    loadStatus();
    loadHealth();
    if (canManageOthers) {
      userApi
        .getDepartments()
        .then((res: any) => {
          if (res?.data && Array.isArray(res.data)) {
            setDepartments(res.data);
          }
        })
        .catch(() => {});
    }
  }, [canManageOthers]);

  useEffect(() => {
    if (canManageOthers) {
      searchEmployees(employeeSearch);
    }
  }, [canManageOthers, employeeSearch]);

  const handleOpenEmployeeEnroll = (emp: any) => {
    if (isAdmin(emp)) {
      toast.error(
        'Tài khoản Quản trị viên hệ thống không tham gia chấm công nên không cần đăng ký khuôn mặt.'
      );
      return;
    }
    if (authUser?.id && String(emp?.id) === String(authUser.id)) {
      toast.error(
        'Bạn không thể tự đăng ký khuôn mặt của chính mình. Vui lòng nhờ cấp trên thực hiện.'
      );
      return;
    }
    setSelectedEmployee(emp);
    setIsEnrollModalOpen(true);
  };

  const handleOpenEmployeeDetail = async (emp: any) => {
    setDetailEmployee(emp);
    setDetailFaceStatus(null);
    const targetId = emp?.id;
    if (!targetId) return;
    try {
      setLoadingDetailFace(true);
      const res = await faceApi.getRegistrationStatus(String(targetId));
      if (res?.success && res.data) {
        setDetailFaceStatus(res.data);
      }
    } catch (_) {
      // Fallback sang dữ liệu danh sách nếu không tải được chi tiết
    } finally {
      setLoadingDetailFace(false);
    }
  };

  const handleDeleteEmployeeFace = async (targetId: string, targetName: string) => {
    if (!targetId) {
      toast.error('Thiếu mã định danh của nhân sự cần xóa.');
      return;
    }
    if (authUser?.id && String(targetId) === String(authUser.id)) {
      toast.error(
        'Bạn không thể tự xóa dữ liệu sinh trắc học của chính mình. Vui lòng nhờ cấp trên thực hiện.'
      );
      return;
    }

    if (
      !window.confirm(
        `Xác nhận xóa sạch dữ liệu mẫu Face ID của "${targetName}" theo Nghị định 13/2023/NĐ-CP?`
      )
    ) {
      return;
    }

    try {
      const res = await faceApi.deleteFaceData(targetId);
      if (res.success) {
        toast.success(`Đã xóa dữ liệu Face ID của ${targetName}`);
        if (canManageOthers) searchEmployees(employeeSearch);
        const currentUserId = authUser?.id;
        if (targetId === currentUserId) {
          loadStatus();
          fetchMe();
        }
      } else {
        toast.error(res.message || 'Không thể xóa dữ liệu khuôn mặt.');
      }
    } catch (err: any) {
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Không thể xóa dữ liệu khuôn mặt.';
      toast.error(errMsg);
    }
  };

  const getEmpDepartmentName = (emp: any): string => resolveEmpDepartmentName(emp, departments);

  const filteredEmployees = useMemo(() => {
    return employeeList.filter((emp) => {
      const isReg = Boolean(emp.da_dang_ky_face);
      if (filterTab === 'registered' && !isReg) return false;
      if (filterTab === 'not_registered' && isReg) return false;

      if (departmentFilter !== 'ALL') {
        const empDeptId = getEmpDepartmentId(emp);
        const selectedDept = departments.find((d) => String(d.id) === String(departmentFilter));
        const isBghFilter = selectedDept
          ? String(selectedDept.loai_don_vi || '').toLowerCase().includes('bgh') ||
            String(selectedDept.ten_phong_ban || '').toLowerCase().includes('giám hiệu')
          : false;

        if (isBghFilter) {
          const isUserBgh =
            String(emp.vai_tro_chinh || '').toLowerCase().includes('bgh') ||
            empDeptId === departmentFilter;
          if (!isUserBgh) return false;
        } else {
          let matchesTree = false;
          let curId: string | null = empDeptId || null;
          const visited = new Set<string>();
          while (curId && !visited.has(curId)) {
            if (curId === String(departmentFilter)) {
              matchesTree = true;
              break;
            }
            visited.add(curId);
            const curDept = departments.find((d) => String(d.id) === curId);
            const rawParent = curDept?.don_vi_cha_id;
            curId = rawParent
              ? typeof rawParent === 'object' && rawParent !== null
                ? String((rawParent as any).id || '')
                : String(rawParent)
              : null;
          }

          const roleList = Array.isArray(emp.danh_sach_vai_tro) ? emp.danh_sach_vai_tro : [];
          const matchesRoles = roleList.some((r: any) => {
            const rDept = r.don_vi_id;
            if (!rDept) return false;
            const rId =
              typeof rDept === 'object' && rDept !== null ? String(rDept.id || '') : String(rDept);
            return rId === departmentFilter;
          });

          if (!matchesTree && !matchesRoles) {
            return false;
          }
        }
      }

      return true;
    });
  }, [employeeList, filterTab, departmentFilter, departments]);

  const totalFilteredCount = filteredEmployees.length;
  const totalPages = Math.ceil(totalFilteredCount / pageSize) || 1;
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedEmployees = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, validCurrentPage, pageSize]);

  const paginatedDepartmentGroups = useMemo(() => {
    const map = new Map<string, any[]>();
    paginatedEmployees.forEach((emp) => {
      const deptName = getEmpDepartmentName(emp);
      if (!map.has(deptName)) {
        map.set(deptName, []);
      }
      map.get(deptName)!.push(emp);
    });

    return Array.from(map.entries()).map(([deptName, members]) => {
      const registeredCount = members.filter((m) => Boolean(m.da_dang_ky_face)).length;
      const total = members.length;
      const percent = total > 0 ? Math.round((registeredCount / total) * 100) : 0;
      return {
        deptName,
        members,
        registeredCount,
        total,
        percent,
      };
    });
  }, [paginatedEmployees, departments]);

  const totalRegisteredCount = useMemo(() => {
    return employeeList.filter((e) => Boolean(e.da_dang_ky_face)).length;
  }, [employeeList]);

  const handleExportFaceExcel = () => {
    if (!filteredEmployees.length) {
      toast.error('Không có dữ liệu nhân sự để xuất file Excel');
      return;
    }
    try {
      const sanitizeExcelCell = (val: unknown): string | number => {
        if (typeof val === 'number') return val;
        if (val === null || val === undefined) return '';
        const str = String(val);
        return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      };

      const dataRows = filteredEmployees.map((emp, i) => {
        const { name } = formatNameAndTitle(emp.ho_ten || '');
        const deptName = getEmpDepartmentName(emp);
        const isReg = Boolean(emp.da_dang_ky_face);
        const posesCount = emp.so_luong_mau ?? (isReg ? 5 : 0);
        const registeredAt = emp.ngay_dang_ky_face
          ? new Date(emp.ngay_dang_ky_face).toLocaleDateString('vi-VN')
          : isReg
            ? 'Đã lưu mẫu'
            : '--';

        return {
          STT: i + 1,
          'Mã Cán Bộ': sanitizeExcelCell(emp.ma_can_bo || '--'),
          'Họ Và Tên': sanitizeExcelCell(name),
          'Khoa / Phòng Ban': sanitizeExcelCell(deptName),
          'Chức Vụ': sanitizeExcelCell(emp.chuc_vu || '--'),
          'Email Công Vụ': sanitizeExcelCell(emp.email || '--'),
          'Số Điện Thoại': sanitizeExcelCell(emp.so_dien_thoai || '--'),
          'Trạng Thái Face ID': isReg ? 'Đã kích hoạt' : 'Chưa đăng ký',
          'Số Góc Mặt Đã Thu Thập': isReg ? `${posesCount}/5 góc` : '0/5 góc',
          'Chuẩn Trích Xuất': isReg ? 'InsightFace 512D' : '--',
          'Ngày Đăng Ký Mẫu': sanitizeExcelCell(registeredAt),
          'Trạng Thái Tài Khoản': emp.kich_hoat !== false ? 'Đang hoạt động' : 'Đã khóa',
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 26 },
        { wch: 28 },
        { wch: 20 },
        { wch: 28 },
        { wch: 15 },
        { wch: 20 },
        { wch: 24 },
        { wch: 18 },
        { wch: 18 },
        { wch: 20 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh Sách Face ID');

      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      XLSX.writeFile(wb, `Danh_Sach_Face_ID_NTU_${todayIso}.xlsx`);
      toast.success('Đã xuất Danh sách Face ID (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất Danh sách Face ID:', err);
      toast.error('Lỗi khi đóng gói tệp Excel.');
    }
  };

  const totalEmployeesCount = employeeList.length || 0;
  const unregisteredCount = Math.max(0, totalEmployeesCount - totalRegisteredCount);
  const coveragePercent =
    totalEmployeesCount > 0 ? Math.round((totalRegisteredCount / totalEmployeesCount) * 100) : 0;
  const isAiReady = serviceHealth?.status === 'ok' && serviceHealth?.ready !== false;
  const isAiStarting = serviceHealth?.status === 'ok' && serviceHealth?.ready === false;

  return {
    authUser,
    fetchMe,
    loading,
    isEnrollModalOpen,
    setIsEnrollModalOpen,
    selectedEmployee,
    detailEmployee,
    setDetailEmployee,
    detailFaceStatus,
    loadingDetailFace,
    employeeSearch,
    setEmployeeSearch,
    filterTab,
    setFilterTab,
    departmentFilter,
    setDepartmentFilter,
    departments,
    loadingEmployees,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    isPageSizeOpen,
    setIsPageSizeOpen,
    pageSizeMenuPos,
    pageSizeTriggerRef,
    pageSizeMenuRef,
    viewMode,
    handleSetViewMode,
    collapsedDepts,
    toggleDeptCollapse,
    canManageOthers,
    loadStatus,
    loadHealth,
    searchEmployees,
    handleTogglePageSizeMenu,
    handleOpenEmployeeEnroll,
    handleOpenEmployeeDetail,
    handleDeleteEmployeeFace,
    filteredEmployees,
    totalFilteredCount,
    totalPages,
    validCurrentPage,
    paginatedEmployees,
    paginatedDepartmentGroups,
    totalRegisteredCount,
    handleExportFaceExcel,
    totalEmployeesCount,
    unregisteredCount,
    coveragePercent,
    isAiReady,
    isAiStarting,
  };
}
