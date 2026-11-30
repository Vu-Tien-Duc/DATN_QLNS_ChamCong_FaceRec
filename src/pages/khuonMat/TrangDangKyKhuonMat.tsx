import React, { useState, useEffect, useMemo, useRef } from 'react';
import { SearchInput } from '../../components/chung/OTimKiem';
import {
  RefreshCw,
  Check,
  Building2,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from '../../components/chung/NutBam';
import toast from 'react-hot-toast';
import { faceApi, RegistrationStatusResponse } from '../../api/khuonMat.api';
import { apiClient } from '../../api/apiClient';
import { userApi } from '../../api/nguoiDung.api';
import { DepartmentSelect, DepartmentItem } from '../../components/chung/ChonDonVi';
import { FaceRegistrationModal } from '../../components/sinhTracHoc/ModalDangKyKhuonMat';
import { useAuthStore } from '../../stores/useXacThucStore';
import { hasRole, isAdmin } from '../../utils/phanQuyen';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { Portal } from '../../components/chung/CongDichChuyen';
import {
  formatNameAndTitle,
  getEmpDepartmentId,
  getEmpDepartmentName as resolveEmpDepartmentName,
} from './components/dangKyKhuonMat.helpers';
import { DanhSachNhanSuKhuonMatViews } from './components/DanhSachNhanSuKhuonMatViews';
import { ModalChiTietKhuonMat } from './components/ModalChiTietKhuonMat';

export const FaceRegistrationPage: React.FC = () => {
  const { user: authUser, fetchMe } = useAuthStore();

  const [status, setStatus] = useState<RegistrationStatusResponse['data'] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState<boolean>(false);
  const [serviceHealth, setServiceHealth] = useState<{ status: string; ready?: boolean; face_service?: any } | null>(null);

  // Quản lý nhân sự khác (Admin / BGH / TCCB)
  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [detailEmployee, setDetailEmployee] = useState<any>(null);
  const [detailFaceStatus, setDetailFaceStatus] = useState<RegistrationStatusResponse['data'] | null>(null);
  const [loadingDetailFace, setLoadingDetailFace] = useState<boolean>(false);
  const [employeeSearch, setEmployeeSearch] = useState<string>('');
  const [filterTab, setFilterTab] = useState<'all' | 'registered' | 'not_registered'>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [employeeList, setEmployeeList] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState<boolean>(false);

  // Phân trang danh sách nhân sự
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

  // Chế độ bố cục hiển thị danh sách nhân sự (Table / Grid / Compact / Department)
  type ViewMode = 'table' | 'grid' | 'compact' | 'department';
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('face_reg_view_mode') as ViewMode) || 'table';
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

  const handleSetViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('face_reg_view_mode', mode);
    } catch (_) {}
  };

  const canManageOthers = useMemo(
    () => hasRole(authUser, ['admin', 'bgh', 'tccb', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong']),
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
      const res = await apiClient.get<any>(`/nguoi-dung?trang=1&gioi_han=100&tim_kiem=${encodeURIComponent(keyword)}`);
      let users = res.data?.data?.users || res.data?.users || res.data || [];
      const totalPages = Number(res.data?.data?.pagination?.totalPages || 1);
      if (Array.isArray(users) && totalPages > 1) {
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            apiClient
              .get<any>(`/nguoi-dung?trang=${i + 2}&gioi_han=100&tim_kiem=${encodeURIComponent(keyword)}`)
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
        // Quản trị viên hệ thống (admin) chỉ quản trị, không tham gia chấm công sinh trắc học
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
      userApi.getDepartments().then((res: any) => {
        if (res?.data && Array.isArray(res.data)) {
          setDepartments(res.data);
        }
      }).catch(() => {});
    }
  }, [canManageOthers]);

  useEffect(() => {
    if (canManageOthers) {
      searchEmployees(employeeSearch);
    }
  }, [canManageOthers, employeeSearch]);

  const handleOpenEmployeeEnroll = (emp: any) => {
    if (isAdmin(emp)) {
      toast.error('Tài khoản Quản trị viên hệ thống không tham gia chấm công nên không cần đăng ký khuôn mặt.');
      return;
    }
    if (authUser?.id && String(emp?.id) === String(authUser.id)) {
      toast.error('Bạn không thể tự đăng ký khuôn mặt của chính mình. Vui lòng nhờ cấp trên thực hiện.');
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
      toast.error('Bạn không thể tự xóa dữ liệu sinh trắc học của chính mình. Vui lòng nhờ cấp trên thực hiện.');
      return;
    }

    if (!window.confirm(`Xác nhận xóa sạch dữ liệu mẫu Face ID của "${targetName}" theo Nghị định 13/2023/NĐ-CP?`)) {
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

  // Helper lấy tên hiển thị đơn vị chính xác theo bảng Departments
  const getEmpDepartmentName = (emp: any): string => resolveEmpDepartmentName(emp, departments);

  // Lọc danh sách nhân viên theo Tab và Khoa/Bộ môn
  const filteredEmployees = useMemo(() => {
    return employeeList.filter((emp) => {
      // 1. Lọc theo trạng thái Face ID
      const isReg = Boolean(emp.da_dang_ky_face);
      if (filterTab === 'registered' && !isReg) return false;
      if (filterTab === 'not_registered' && isReg) return false;

      // 2. Lọc theo Khoa / Bộ môn
      if (departmentFilter !== 'ALL') {
        const empDeptId = getEmpDepartmentId(emp);
        const selectedDept = departments.find((d) => String(d.id) === String(departmentFilter));
        const isBghFilter = selectedDept
          ? String(selectedDept.loai_don_vi || '').toLowerCase().includes('bgh') ||
            String(selectedDept.ten_phong_ban || '').toLowerCase().includes('giám hiệu')
          : false;

        if (isBghFilter) {
          const isUserBgh = String(emp.vai_tro_chinh || '').toLowerCase().includes('bgh') || empDeptId === departmentFilter;
          if (!isUserBgh) return false;
        } else {
          // Khớp trực tiếp hoặc theo cây đơn vị đa cấp (Khoa -> Bộ môn -> Tổ)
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

          // Khớp roles phân quyền
          const roleList = Array.isArray(emp.danh_sach_vai_tro) ? emp.danh_sach_vai_tro : [];
          const matchesRoles = roleList.some((r: any) => {
            const rDept = r.don_vi_id;
            if (!rDept) return false;
            const rId = typeof rDept === 'object' && rDept !== null ? String(rDept.id || '') : String(rDept);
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

  // Tính toán phân trang
  const totalFilteredCount = filteredEmployees.length;
  const totalPages = Math.ceil(totalFilteredCount / pageSize) || 1;
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedEmployees = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, validCurrentPage, pageSize]);

  // Phân nhóm nhân sự theo Khoa / Phòng ban phục vụ View Mode 'department' (dựa trên danh sách trang hiện tại)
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

  // ---------------------------------------------------------------------------
  // XUẤT DANH SÁCH SINH TRẮC HỌC FACE ID RA FILE EXCEL (.XLSX)
  // ---------------------------------------------------------------------------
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
        const registeredAt = emp.ngay_dang_ky_face ? new Date(emp.ngay_dang_ky_face).toLocaleDateString('vi-VN') : (isReg ? 'Đã lưu mẫu' : '--');

        return {
          'STT': i + 1,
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
  const coveragePercent = totalEmployeesCount > 0 ? Math.round((totalRegisteredCount / totalEmployeesCount) * 100) : 0;
  const isAiReady = serviceHealth?.status === 'ok' && serviceHealth?.ready !== false;
  const isAiStarting = serviceHealth?.status === 'ok' && serviceHealth?.ready === false;

  return (
    <div className="w-full space-y-4 animate-fadeIn pb-16">
      {/* ── 1. Header Trang ──────────────────────────────────────────────── */}
      <PageHeader
        title="Đăng ký & Quản lý Face ID"
        subtitle="Nhận diện khuôn mặt ArcFace 512 chiều cho điểm danh thời gian thực."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div
              className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border ${
                isAiReady
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
                  : isAiStarting
                    ? 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60'
                    : 'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isAiReady
                    ? 'bg-emerald-500 animate-pulse'
                    : isAiStarting
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-rose-500'
                }`}
              />
              <span>
                {isAiReady ? 'AI sẵn sàng' : isAiStarting ? 'AI đang khởi tạo' : 'Chưa kết nối AI'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportFaceExcel}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Xuất danh sách đăng ký Face ID ra file Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Xuất Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                loadStatus();
                loadHealth();
                if (canManageOthers) searchEmployees(employeeSearch);
              }}
              disabled={loading}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer shadow-2xs"
              title="Làm mới trạng thái dữ liệu"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        }
      />

      {/* ── 2. Hàng 4 Thẻ Thống Kê KPI (Dữ Liệu Thật) ───────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full">
        <button
          type="button"
          onClick={() => {
            setFilterTab('all');
            setCurrentPage(1);
          }}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-left transition-all hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Tổng cán bộ / GV
          </span>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 leading-none">
            {totalEmployeesCount}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1.5">
            nhân sự trong hệ thống
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterTab('registered');
            setCurrentPage(1);
          }}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-left transition-all hover:border-emerald-300 dark:hover:border-emerald-800 hover:shadow-xs cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Đã có Face ID
          </span>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1 leading-none">
            {totalRegisteredCount}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1.5">
            sẵn sàng điểm danh
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterTab('not_registered');
            setCurrentPage(1);
          }}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-left transition-all hover:border-amber-300 dark:hover:border-amber-800 hover:shadow-xs cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Chưa đăng ký
          </span>
          <div className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1 leading-none">
            {unregisteredCount}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1.5">
            {unregisteredCount > 0 ? 'cần xử lý' : 'đã hoàn tất'}
          </span>
        </button>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Tỷ lệ bao phủ
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold shrink-0">
              Vector 512D
            </span>
          </div>
          <div className="text-xl font-bold text-brand-600 dark:text-brand-400 tabular-nums mt-1 leading-none">
            {coveragePercent}%
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
            <div
              className="h-full rounded-full bg-brand-600 dark:bg-brand-500 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, coveragePercent))}%` }}
            />
          </div>
        </div>
      </div>

      {/* ── 4. Khung Danh Sách Nhân Sự ──────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden w-full">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          {/* Ô tìm kiếm */}
          <SearchInput
            value={employeeSearch}
            onChange={(next) => {
              setEmployeeSearch(next);
              setCurrentPage(1);
            }}
            debounceMs={300}
            placeholder="Tìm theo tên, mã CB, email..."
            className="relative flex-1 min-w-[220px]"
            iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />

          {/* Bộ lọc Khoa / Bộ môn */}
          <div className="w-full sm:w-52">
            <DepartmentSelect
              departments={departments}
              value={departmentFilter}
              onChange={(val) => {
                setDepartmentFilter(val);
                setCurrentPage(1);
              }}
              allowAll={true}
              allLabel="Tất cả Khoa / Đơn vị"
              placeholder="Lọc theo đơn vị..."
              size="sm"
            />
          </div>

          {/* Bộ lọc Tab trạng thái (Segmented Control) */}
          <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => {
                setFilterTab('all');
                setCurrentPage(1);
              }}
              className={`h-7 px-3 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                filterTab === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>Tất cả</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">{totalEmployeesCount}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterTab('registered');
                setCurrentPage(1);
              }}
              className={`h-7 px-3 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                filterTab === 'registered'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>Đã có</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">{totalRegisteredCount}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterTab('not_registered');
                setCurrentPage(1);
              }}
              className={`h-7 px-3 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                filterTab === 'not_registered'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>Chưa có</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">{unregisteredCount}</span>
            </button>
          </div>

          {/* Bộ chọn Bố Cục Hiển Thị (Icon Buttons) */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => handleSetViewMode('table')}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400'
                  : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Dạng Bảng chi tiết"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('grid')}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400'
                  : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Dạng Thẻ lưới"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('department')}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'department'
                  ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400'
                  : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Dạng Theo Khoa / Đơn vị"
            >
              <Building2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Khung Hiển Thị Danh Sách Nhân Sự */}
        <div className="w-full">
          {loadingEmployees ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-500" />
              Đang tải danh sách nhân sự...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              Không tìm thấy nhân sự nào phù hợp với bộ lọc.
            </div>
          ) : (
            <DanhSachNhanSuKhuonMatViews
              viewMode={viewMode}
              paginatedEmployees={paginatedEmployees}
              paginatedDepartmentGroups={paginatedDepartmentGroups}
              collapsedDepts={collapsedDepts}
              authUserId={authUser?.id}
              departments={departments}
              onToggleDeptCollapse={toggleDeptCollapse}
              onOpenEmployeeDetail={handleOpenEmployeeDetail}
              onOpenEmployeeEnroll={handleOpenEmployeeEnroll}
              onDeleteEmployeeFace={handleDeleteEmployeeFace}
            />
          )}
        </div>

        {/* ── BỘ ĐIỀU HƯỚNG PHÂN TRANG (PAGINATION BAR) ─────────── */}
        {totalFilteredCount > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            {/* Hiển thị phạm vi bản ghi */}
            <div className="tabular-nums">
              Hiển thị <strong className="font-semibold text-slate-800 dark:text-white">{(validCurrentPage - 1) * pageSize + 1}</strong>–
              <strong className="font-semibold text-slate-800 dark:text-white">{Math.min(validCurrentPage * pageSize, totalFilteredCount)}</strong> /{' '}
              <strong className="font-semibold text-brand-600 dark:text-brand-400">{totalFilteredCount}</strong> nhân sự
            </div>

            <div className="flex items-center gap-2.5 flex-wrap justify-end">
              {/* Chọn số dòng trên mỗi trang (Custom Flux Dropdown) */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Hiển thị:</span>
                <button
                  ref={pageSizeTriggerRef}
                  type="button"
                  onClick={handleTogglePageSizeMenu}
                  aria-haspopup="listbox"
                  aria-expanded={isPageSizeOpen}
                  className={`h-7 w-[98px] inline-flex items-center justify-center gap-1 px-2 rounded-lg border text-xs font-semibold tabular-nums transition-all cursor-pointer select-none ${
                    isPageSizeOpen
                      ? 'bg-white dark:bg-slate-900 border-brand-500/80 text-brand-700 dark:text-brand-300 ring-2 ring-brand-500/10'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span>{pageSize} / trang</span>
                  <ChevronDown
                    className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
                      isPageSizeOpen
                        ? 'rotate-180 text-brand-600 dark:text-brand-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </button>

                {isPageSizeOpen && (
                  <Portal>
                    <div
                      ref={pageSizeMenuRef}
                      role="listbox"
                      aria-label="Số nhân sự mỗi trang"
                      style={{
                        position: 'fixed',
                        top: pageSizeMenuPos.top,
                        left: pageSizeMenuPos.left,
                        width: pageSizeMenuPos.width,
                        transform: pageSizeMenuPos.openUp ? 'translateY(-100%)' : undefined,
                      }}
                      className="z-[120] rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-lg shadow-slate-900/10 dark:shadow-black/40 p-1 space-y-0.5"
                    >
                      {[10, 20, 50].map((size) => {
                        const isSelected = pageSize === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setPageSize(size);
                              setCurrentPage(1);
                              setIsPageSizeOpen(false);
                            }}
                            className={`relative w-full h-7 flex items-center justify-center px-2 rounded-lg text-xs tabular-nums transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-300 font-semibold'
                                : 'text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>{size} / trang</span>
                            {isSelected && (
                              <Check className="w-3 h-3 text-brand-600 dark:text-brand-400 absolute right-1.5 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </Portal>
                )}
              </div>

              <span className="hidden sm:block h-4 w-px bg-slate-200/90 dark:bg-slate-700/80" />

              {/* Các nút bấm phân trang (Basic Minimal) */}
              <div className="flex items-center gap-0.5">
                {/* Nút Đầu */}
                {totalPages > 3 && (
                  <button
                    type="button"
                    onClick={() => setCurrentPage(1)}
                    disabled={validCurrentPage <= 1}
                    className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Trang đầu"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Nút Trước */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={validCurrentPage <= 1}
                  className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Trang trước"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                {/* Các số trang */}
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => {
                    if (totalPages <= 7) return true;
                    if (p === 1 || p === totalPages) return true;
                    return Math.abs(p - validCurrentPage) <= 1;
                  })
                  .map((p, idx, arr) => {
                    const prevP = arr[idx - 1];
                    const hasGap = prevP && p - prevP > 1;

                    return (
                      <React.Fragment key={p}>
                        {hasGap && <span className="px-0.5 text-slate-400">...</span>}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          className={`min-w-[26px] h-7 px-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer flex items-center justify-center ${
                            p === validCurrentPage
                              ? 'bg-brand-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}

                {/* Nút Tiếp */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={validCurrentPage >= totalPages}
                  className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Trang tiếp"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                {/* Nút Cuối */}
                {totalPages > 3 && (
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={validCurrentPage >= totalPages}
                    className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Trang cuối"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 4. Modal Đăng Ký Khuôn Mặt 5 Góc ─────────────────────────── */}
      <FaceRegistrationModal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        employee={selectedEmployee}
        user={selectedEmployee}
        onSuccess={() => {
          loadStatus();
          try {
            fetchMe();
          } catch (_) {}
          if (canManageOthers) searchEmployees(employeeSearch);
        }}
      />

      {/* ── 5. Popup Xem Chi Tiết Hồ Sơ Sinh Trắc Học Face ID ─────────── */}
      <ModalChiTietKhuonMat
        detailEmployee={detailEmployee}
        detailFaceStatus={detailFaceStatus}
        loadingDetailFace={loadingDetailFace}
        authUserId={authUser?.id}
        departments={departments}
        onClose={() => setDetailEmployee(null)}
        onOpenEnroll={handleOpenEmployeeEnroll}
        onDeleteFace={handleDeleteEmployeeFace}
      />

    </div>
  );
};

export default FaceRegistrationPage;
