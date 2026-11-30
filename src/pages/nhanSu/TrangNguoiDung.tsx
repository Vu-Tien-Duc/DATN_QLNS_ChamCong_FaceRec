import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Users as UsersIcon,
  UserPlus,
  Search,
  Building2,
  ScanFace,
  Edit3,
  Trash2,
  Eye,
  Mail,
  Phone,
  CheckCircle2,
  RefreshCw,
  X,
  Lock,
  Unlock,
  MapPin,
  List,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  Camera,
  FileSpreadsheet,
  Plus,
  ShieldCheck,
  AlertCircle,
  Upload,
  Calendar,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { userApi } from '../../api/nguoiDung.api';
import { Button } from '../../components/chung/NutBam';
import { ModalNhapExcelNhanSu } from '../../components/nhanSu/ModalNhapExcelNhanSu';
import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  UpdateUserPayload,
  AcademicRankType,
  DegreeType,
  StaffType,
  ContractType,
  EmploymentStatusType,
  GenderType,
  RoleScopeType,
  UserRoleAssignmentPayload,
} from '../../types/index';
import { useAuthStore } from '../../stores/useXacThucStore';
import { normalizeRoleKey, hasRole } from '../../utils/phanQuyen';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '../../components/chung/ThanhPhanTrang';
import { DepartmentSelect, getDeptCategory } from '../../components/chung/ChonDonVi';
import { SearchInput } from '../../components/chung/OTimKiem';
import { ModalFormNguoiDung } from './components/nguoiDung/ModalFormNguoiDung';
import { ModalChiTietNguoiDung } from './components/nguoiDung/ModalChiTietNguoiDung';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  SECONDARY_FORBIDDEN_ROLES,
  toDateInputValue,
  isParentChildDeptConflict,
  getAllowedDeptsForSecondaryRole,
  inferRoleScope,
  ROLE_OPTIONS,
  ACADEMIC_RANK_OPTIONS,
  DEGREE_OPTIONS,
  STAFF_TYPE_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  formatNameAndTitle,
  getTodayVietnamIso,
  sanitizeExcelCell,
  getActiveRoleSetFromUser,
  getRoleMeta,
  getAcademicPrefix,
  getDepartmentName,
  getDepartmentIdValue,
  isBghDept,
  StaffAvatar,
} from './components/nguoiDung/nguoiDung.helpers';

// =============================================================================
// COMPONENT CHÍNH: QUẢN LÝ DANH SÁCH CÁN BỘ & GIẢNG VIÊN (CHUẨN GIAO DIỆN)
// =============================================================================

export const Users: React.FC = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuthStore();

  const isBghViewer = hasRole(currentUser, ['bgh']);
  const isTopAdminViewer = hasRole(currentUser, ['admin', 'bgh']);
  const canCreateOrDelete = hasRole(currentUser, ['admin', 'bgh', 'tccb']);
  const canLockAccount = isTopAdminViewer;
  const isUnitLeaderViewer =
    hasRole(currentUser, ['truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong']) &&
    !canCreateOrDelete;
  const canEdit = hasRole(currentUser, [
    'admin', 'bgh', 'tccb', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong',
  ]);

  // Kiểm tra phân cấp quyền khóa/mở khóa tài khoản (chỉ Admin/BGH; chỉ BGH được khóa/mở Admin/BGH, kể cả vai trò kiêm nhiệm)
  const canManageUserStatus = useCallback(
    (targetEmp: UserProfile) => {
      if (!canLockAccount) return false;
      const currentId = String(currentUser?.id || '');
      const targetId = String(targetEmp.id || '');
      if (currentId && targetId && currentId === targetId) return false; // Không tự khóa chính mình

      const targetRoles = getActiveRoleSetFromUser(targetEmp);
      const isViewerBgh = hasRole(currentUser, ['bgh']);
      if (targetRoles.has('bgh') || targetRoles.has('admin')) {
        return isViewerBgh;
      }

      return true;
    },
    [canLockAccount, currentUser]
  );

  // State dữ liệu
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // State bộ lọc & Tìm kiếm
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterTab, setFilterTab] = useState<'all' | 'giang_vien' | 'leadership' | 'hanhchinh' | 'face_yes' | 'face_no'>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');

  // Chế độ hiển thị (3 chế độ: Bảng, Thẻ lưới, Theo Khoa)
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'department'>(() => {
    const saved = localStorage.getItem('users_list_view_mode');
    if (saved === 'table' || saved === 'grid' || saved === 'department') {
      return saved;
    }
    return 'table';
  });
  const [collapsedDepts, setCollapsedDepts] = useState<Record<string, boolean>>({});

  // State Phân trang (Pagination)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // State Modals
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

  // Form State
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

  // ---------------------------------------------------------------------------
  // TẢI DỮ LIỆU TỪ API
  // ---------------------------------------------------------------------------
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
        const err = usersRes.reason;
        toast.error(err?.response?.data?.message || 'Không thể tải danh sách cán bộ, giảng viên.');
      }

      if (deptsRes.status === 'fulfilled' && deptsRes.value?.data && Array.isArray(deptsRes.value.data)) {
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

  // ---------------------------------------------------------------------------
  // THỐNG KÊ KPI VÀ LỌC DỮ LIỆU ĐA CHIỀU
  // ---------------------------------------------------------------------------
  const stats = useMemo(() => {
    const total = users.length;
    const activeCount = users.filter((u) => u.kich_hoat !== false).length;
    const faceRegCount = users.filter((u) => Boolean(u.da_dang_ky_face)).length;
    const lecturerCount = users.filter((u) => {
      const r = normalizeRoleKey(u.vai_tro_chinh);
      return u.loai_nhan_su === 'giang_vien' || ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(r);
    }).length;
    const leadershipCount = users.filter((u) =>
      ['bgh', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong'].includes(normalizeRoleKey(u.vai_tro_chinh))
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
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // 1. Tìm kiếm từ khóa
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchName = (u.ho_ten || '').toLowerCase().includes(q);
        const matchEmail = (u.email || '').toLowerCase().includes(q);
        const matchCode = (u.ma_can_bo || '').toLowerCase().includes(q);
        const matchPhone = (u.so_dien_thoai || '').toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchCode && !matchPhone) return false;
      }

      // 2. Lọc theo Tab
      const rKey = normalizeRoleKey(u.vai_tro_chinh);
      if (filterTab === 'giang_vien') {
        if (u.loai_nhan_su !== 'giang_vien' && !['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(rKey)) {
          return false;
        }
      } else if (filterTab === 'leadership') {
        if (!['bgh', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong'].includes(rKey)) return false;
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

      // 3. Lọc theo Khoa / Phòng ban
      if (departmentFilter !== 'ALL') {
        const deptId = getDepartmentIdValue(u);
        const selectedDept = departments.find((d) => String(d.id) === String(departmentFilter));
        const isBghFilter = selectedDept ? isBghDept(selectedDept) : false;

        if (isBghFilter) {
          const isUserBgh = normalizeRoleKey(u.vai_tro_chinh) === 'bgh' || deptId === departmentFilter;
          if (!isUserBgh) return false;
        } else {
          // 3.1 Khớp trực tiếp đơn vị chính
          const matchesDirect = deptId === departmentFilter;

          // 3.2 Khớp đơn vị cấp cha (khi lọc theo Khoa cha mà cán bộ thuộc Bộ môn con)
          const userDept = departments.find((d) => String(d.id) === String(deptId));
          const userParentId = userDept?.don_vi_cha_id
            ? typeof userDept.don_vi_cha_id === 'object' && userDept.don_vi_cha_id !== null && 'id' in userDept.don_vi_cha_id
              ? String(userDept.don_vi_cha_id.id)
              : String(userDept.don_vi_cha_id)
            : '';
          const matchesParent = Boolean(userParentId && userParentId === departmentFilter);

          // 3.3 Khớp danh sách vai trò u.danh_sach_vai_tro (nếu có gán đơn vị trực thuộc)
          const matchesRoles = Array.isArray(u.danh_sach_vai_tro) && u.danh_sach_vai_tro.some((r) => {
            const rDept = r.don_vi_id;
            if (!rDept) return false;
            const rId = typeof rDept === 'object' && rDept !== null && 'id' in rDept ? String(rDept.id) : String(rDept);
            return rId === departmentFilter;
          });

          if (!matchesDirect && !matchesParent && !matchesRoles) {
            return false;
          }
        }
      }

      return true;
    });
  }, [users, searchTerm, filterTab, departmentFilter]);

  // Phân nhóm theo Khoa / Đơn vị cho chế độ 'department'
  const departmentGroups = useMemo(() => {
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
  }, [filteredUsers, departments]);

  // Tính toán Phân trang (Pagination)
  const totalFilteredCount = filteredUsers.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  const paginatedUsers = useMemo(() => {
    const startIndex = (validCurrentPage - 1) * pageSize;
    return filteredUsers.slice(startIndex, startIndex + pageSize);
  }, [filteredUsers, validCurrentPage, pageSize]);

  // ---------------------------------------------------------------------------
  // XỬ LÝ MỞ MODAL THÊM / SỬA
  // ---------------------------------------------------------------------------
  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setActiveFormTab('basic');
    setFormValidationErrors([]);
    const nextIdx = users.length + 1;
    const suggestedCode = `GV${String(nextIdx).padStart(3, '0')}`;

    const initialDeptId = isUnitLeaderViewer ? (getDepartmentIdValue(currentUser as any) || '') : '';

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

  const mapUserToFormData = useCallback((u: UserProfile) => {
    const hoSo = ((u as any).ho_so && typeof (u as any).ho_so === 'object' ? (u as any).ho_so : {}) as Record<string, any>;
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
      ngay_bat_dau_giang_day: toDateInputValue(u.ngay_bat_dau_giang_day ?? hoSo.ngay_bat_dau_giang_day),
      so_cccd: pick(u.so_cccd, 'so_cccd', ''),
      ma_so_thue: pick(u.ma_so_thue, 'ma_so_thue', ''),
      so_tai_khoan_ngan_hang: pick(u.so_tai_khoan_ngan_hang, 'so_tai_khoan_ngan_hang', ''),
      ten_ngan_hang: pick(u.ten_ngan_hang, 'ten_ngan_hang', ''),
      chi_nhanh_ngan_hang: pick(u.chi_nhanh_ngan_hang, 'chi_nhanh_ngan_hang', ''),
      kich_hoat: u.kich_hoat !== false,
    };
  }, []);

  const extractRoleStateFromUser = useCallback(
    (u: UserProfile) => {
      const todayIso = getTodayVietnamIso();
      const primaryCode = normalizeRoleKey(u.vai_tro_chinh);
      const primaryDeptId = GLOBAL_SCOPE_ROLES.has(primaryCode) ? null : (getDepartmentIdValue(u) || null);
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
          const effectiveDeptId = GLOBAL_SCOPE_ROLES.has(code) ? null : (rawDeptId || null);
          const phamVi = inferRoleScope(code, effectiveDeptId, departments);

          const isPrimaryRow =
            code === primaryCode &&
            String(effectiveDeptId || '') === String(primaryDeptId || '');

          if (isPrimaryRow) {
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
    },
    [departments]
  );

  const handleOpenDetailModal = useCallback(async (u: UserProfile) => {
    setDetailUser(u);
    try {
      const res = await userApi.getUserById(String(u.id));
      if (res?.data && String(res.data.id) === String(u.id)) {
        setDetailUser((current) =>
          current && String(current.id) === String(u.id) ? res.data : current
        );
      }
    } catch {
      // Giữ nguyên dữ liệu từ danh sách nếu tải chi tiết thất bại
    }
  }, []);

  const handleOpenEditModal = async (u: UserProfile) => {
    let sourceUser = u;
    try {
      const res = await userApi.getUserById(String(u.id));
      if (res?.data && String(res.data.id) === String(u.id)) {
        sourceUser = res.data;
      }
    } catch {
      // Dự phòng dùng dữ liệu từ danh sách nếu tải chi tiết thất bại
    }

    const extractedRoles = extractRoleStateFromUser(sourceUser);
    setEditingUser(sourceUser);
    setActiveFormTab('basic');
    setFormValidationErrors([]);
    setPrimaryRoleDelegated(extractedRoles.primaryDelegated);
    setPrimaryRoleStartDate(extractedRoles.primaryStartDate);
    setRoleAssignments(extractedRoles.secondaryRows);
    setExpandedRoleDateRows({});
    setRoleAssignmentsDirty(false);
    setFormData(mapUserToFormData(sourceUser));
    setIsFormModalOpen(true);
  };

  // ---------------------------------------------------------------------------
  // XUẤT DANH SÁCH NHÂN SỰ RA FILE EXCEL (.XLSX)
  // ---------------------------------------------------------------------------
  const handleExportUsersExcel = () => {
    if (!filteredUsers.length) {
      toast.error('Không có dữ liệu nhân sự để xuất file Excel');
      return;
    }
    try {
      const dataRows = filteredUsers.map((u, i) => {
        const prefix = getAcademicPrefix(u);
        const academicDesc = [
          ACADEMIC_RANK_OPTIONS.find((r) => r.value === u.hoc_ham)?.label || '',
          DEGREE_OPTIONS.find((d) => d.value === u.hoc_vi)?.label || '',
        ].filter(Boolean).join(' - ') || 'Không';

        const roleMeta = getRoleMeta(u.vai_tro_chinh);
        const deptName = getDepartmentName(u, departments);
        const contractDesc = CONTRACT_TYPE_OPTIONS.find((c) => c.value === u.loai_hop_dong)?.label || u.loai_hop_dong || '--';
        const empStatusDesc = EMPLOYMENT_STATUS_OPTIONS.find((s) => s.value === u.trang_thai_lam_viec)?.label || 'Đang công tác';

        const staffTypeLabel =
          STAFF_TYPE_OPTIONS.find((s) => s.value === u.loai_nhan_su)?.label ||
          (u.loai_nhan_su === 'giang_vien' ? 'Giảng viên' : 'Hành chính');

        return {
          'STT': i + 1,
          'Mã Cán Bộ': sanitizeExcelCell(u.ma_can_bo || '--'),
          'Họ Và Tên': sanitizeExcelCell(prefix ? `${prefix} ${u.ho_ten}` : u.ho_ten),
          'Chức Danh / Vị Trí': sanitizeExcelCell(u.chuc_vu || '--'),
          'Khoa / Phòng Ban': sanitizeExcelCell(deptName),
          'Vai Trò Hệ Thống': sanitizeExcelCell(roleMeta.label),
          'Email Công Vụ': sanitizeExcelCell(u.email),
          'Số Điện Thoại': sanitizeExcelCell(u.so_dien_thoai || '--'),
          'Học Hàm & Học Vị': sanitizeExcelCell(academicDesc),
          'Loại Nhân Sự': sanitizeExcelCell(staffTypeLabel),
          'Loại Hợp Đồng': sanitizeExcelCell(contractDesc),
          'Ngạch Lương': sanitizeExcelCell(u.ngach_luong || '--'),
          'Hệ Số Lương': u.he_so_luong ?? 2.34,
          'Người Phụ Thuộc': u.so_nguoi_phu_thuoc ?? 0,
          'Phép Năm': sanitizeExcelCell(`${u.han_muc_phep_nam ?? 12} ngày`),
          'Sinh Trắc Học Face ID': u.da_dang_ky_face ? 'Đã đăng ký (512D)' : 'Chưa đăng ký',
          'Tình Trạng Công Tác': sanitizeExcelCell(empStatusDesc),
          'Trạng Thái Hoạt Động': u.kich_hoat !== false ? 'Đang hoạt động' : 'Đã khóa',
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 26 },
        { wch: 22 },
        { wch: 28 },
        { wch: 24 },
        { wch: 28 },
        { wch: 15 },
        { wch: 28 },
        { wch: 14 },
        { wch: 22 },
        { wch: 14 },
        { wch: 12 },
        { wch: 16 },
        { wch: 12 },
        { wch: 22 },
        { wch: 20 },
        { wch: 18 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh Sách Cán Bộ');

      XLSX.writeFile(wb, `Danh_Sach_Nhan_Su_NTU_${getTodayVietnamIso()}.xlsx`);
      toast.success('Đã xuất Danh sách nhân sự (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất Danh sách nhân sự:', err);
      toast.error('Lỗi khi đóng gói tệp Excel.');
    }
  };

  // ---------------------------------------------------------------------------
  // ĐỒNG BỘ THÔNG MINH 2 CHIỀU: ĐƠN VỊ & VAI TRÒ HỆ THỐNG (RBAC)
  // ---------------------------------------------------------------------------
  const syncRolesAfterPrimaryChange = useCallback(
    (nextRole: string, nextDeptId: string) => {
      if (!DEPUTY_DELEGATION_ROLES.has(nextRole) && primaryRoleDelegated) {
        setPrimaryRoleDelegated(false);
        setRoleAssignmentsDirty(true);
      }
      const nextPrimaryEffDept = GLOBAL_SCOPE_ROLES.has(nextRole) ? null : (nextDeptId || null);
      const nextPrimaryKey = `${nextRole}::${nextPrimaryEffDept || 'ALL'}`;
      setRoleAssignments((prev) => {
        const filtered = prev.filter((item) => {
          const itemEffDept = GLOBAL_SCOPE_ROLES.has(item.ma_vai_tro) ? null : (item.don_vi_id || null);
          return `${item.ma_vai_tro}::${itemEffDept || 'ALL'}` !== nextPrimaryKey;
        });
        if (filtered.length !== prev.length) {
          setRoleAssignmentsDirty(true);
        }
        return filtered;
      });
    },
    [primaryRoleDelegated]
  );

  const handleDepartmentChange = (deptId: string) => {
    const selectedDept = departments.find((d) => String(d.id) === String(deptId));
    let newRole = formData.vai_tro_chinh || 'giang_vien';
    let newStaffType = formData.loai_nhan_su;
    let newPosition = formData.chuc_vu;

    if (selectedDept) {
      const cat = getDeptCategory(selectedDept);
      if (cat === 'bgh') {
        newRole = 'bgh';
        newStaffType = 'can_bo_quan_ly';
        newPosition = formData.chuc_vu && !['Giảng viên', 'Chuyên viên'].includes(formData.chuc_vu) ? formData.chuc_vu : 'Hiệu trưởng';
      } else if (cat === 'khoa') {
        if (['bgh', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong', 'tccb', 'dao_tao', 'ke_toan', 'admin'].includes(newRole)) {
          newRole = 'giang_vien';
          newStaffType = 'giang_vien';
          newPosition = 'Giảng viên';
        }
      } else if (cat === 'bo_mon') {
        if (['bgh', 'truong_khoa', 'pho_khoa', 'truong_phong', 'pho_phong', 'tccb', 'dao_tao', 'ke_toan', 'nhan_vien', 'admin'].includes(newRole)) {
          newRole = 'giang_vien';
          newStaffType = 'giang_vien';
          newPosition = 'Giảng viên';
        }
      } else if (cat === 'phong_ban') {
        if (['bgh', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'giang_vien'].includes(newRole)) {
          newRole = 'nhan_vien';
          newStaffType = 'chuyen_vien';
          newPosition = 'Chuyên viên';
        }
      }
    }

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
    let newDeptId = formData.don_vi_chinh_id;
    const isAdminDeptRole = ['nhan_vien', 'admin', 'tccb', 'dao_tao', 'ke_toan'].includes(newRole);
    const isUnitManagementRole = ['bgh', 'truong_phong', 'pho_phong'].includes(newRole);
    let newStaffType: StaffType = isUnitManagementRole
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
      const adminDept = departments.find(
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
    } else if (['nhan_vien', 'tccb', 'dao_tao', 'ke_toan', 'truong_phong', 'pho_phong'].includes(newRole)) {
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

    setFormData((prev) => ({
      ...prev,
      vai_tro_chinh: newRole,
      don_vi_chinh_id: newDeptId,
      loai_nhan_su: newStaffType,
      chuc_vu: editingUser && prev.chuc_vu?.trim() ? prev.chuc_vu : newPosition,
    }));
    syncRolesAfterPrimaryChange(newRole, newDeptId);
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
      if (SECONDARY_FORBIDDEN_ROLES.has(r.value)) return false;
      if (r.value === 'bgh' && !isBghViewer) return false;
      return true;
    });
  }, [availableRoleOptions, isBghViewer]);

  const handleAddSecondaryRole = useCallback(() => {
    const todayIso = getTodayVietnamIso();
    const currentPrimaryRole = formData.vai_tro_chinh || 'giang_vien';
    const currentPrimaryEffDept = GLOBAL_SCOPE_ROLES.has(currentPrimaryRole)
      ? null
      : (formData.don_vi_chinh_id || null);

    const usedKeys = new Set<string>([
      `${currentPrimaryRole}::${currentPrimaryEffDept || 'ALL'}`,
      ...roleAssignments.map((r) => {
        const effDept = GLOBAL_SCOPE_ROLES.has(r.ma_vai_tro) ? null : (r.don_vi_id || null);
        return `${r.ma_vai_tro}::${effDept || 'ALL'}`;
      }),
    ]);

    const allowedValues = new Set(secondaryRoleOptions.map((o) => o.value));
    const basePriority =
      currentPrimaryRole === 'giang_vien'
        ? ['pho_khoa', 'pho_bo_mon', 'dao_tao', 'tccb', 'ke_toan', 'pho_phong', 'nhan_vien', 'bgh']
        : ['giang_vien', 'dao_tao', 'tccb', 'ke_toan', 'pho_khoa', 'pho_bo_mon', 'pho_phong', 'nhan_vien', 'bgh'];
    const priorityOrder = basePriority.filter((r) => allowedValues.has(r) && r !== currentPrimaryRole);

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
        ...(currentPrimaryRole === 'giang_vien' && currentPrimaryEffDept ? [String(currentPrimaryEffDept)] : []),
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
          existingLecturerDepts.some((otherId) => isParentChildDeptConflict(d.id, otherId, departments))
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
    setRoleAssignments((prev) => [
      ...prev,
      {
        ma_vai_tro: chosenRole,
        pham_vi: chosenScope,
        don_vi_id: chosenScope === 'toan_truong' ? null : chosenDeptId,
        duoc_uy_quyen: false,
        tu_ngay: todayIso,
        den_ngay: null,
      },
    ]);
    setRoleAssignmentsDirty(true);
  }, [departments, formData.don_vi_chinh_id, formData.vai_tro_chinh, roleAssignments, secondaryRoleOptions]);


  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormValidationErrors([]);

    const validationErrors: string[] = [];
    let firstErrorTab: 'basic' | 'academic' | 'salary' | null = null;
    const addErr = (tab: 'basic' | 'academic' | 'salary', msg: string) => {
      if (!firstErrorTab) firstErrorTab = tab;
      validationErrors.push(msg);
    };

    const trimmedName = formData.ho_ten.trim();
    const trimmedEmail = formData.email.trim();
    const staffCode = (formData.ma_can_bo || '').trim().toUpperCase();
    const primaryRole = formData.vai_tro_chinh || 'giang_vien';
    const cleanPhone = (formData.so_dien_thoai || '').replace(/[\s.-]/g, '').trim();
    const cleanCccd = (formData.so_cccd || '').trim();
    const cleanTaxCode = (formData.ma_so_thue || '').trim();
    const cleanBankAccount = (formData.so_tai_khoan_ngan_hang || '').trim();
    const cleanBankName = (formData.ten_ngan_hang || '').trim();
    const trimmedPosition = (formData.chuc_vu || '').trim();
    const trimmedAddress = (formData.dia_chi || '').trim();
    const todayIsoCheck = getTodayVietnamIso();
    const isLecturerForm =
      formData.loai_nhan_su === 'giang_vien' ||
      ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(primaryRole);
    const isFixedTermContract = ['ban_thoi_gian', 'thinh_giang', 'hop_dong_vu_viec'].includes(
      formData.loai_hop_dong || ''
    );

    // Tab 1: Thông tin cơ bản & Đơn vị
    if (!trimmedName) addErr('basic', 'Họ và tên đầy đủ');
    if (!staffCode) addErr('basic', 'Mã cán bộ / giảng viên');
    if (!trimmedEmail) {
      addErr('basic', 'Email công vụ');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      addErr('basic', 'Email công vụ không đúng định dạng');
    }

    if (!editingUser) {
      if (!formData.mat_khau || formData.mat_khau.trim().length < 6) {
        addErr('basic', 'Mật khẩu khởi tạo (tối thiểu 6 ký tự)');
      }
    } else if (formData.mat_khau && formData.mat_khau.trim().length > 0 && formData.mat_khau.trim().length < 6) {
      addErr('basic', 'Mật khẩu mới (phải có tối thiểu 6 ký tự nếu muốn đổi)');
    }

    if (!cleanPhone) {
      addErr('basic', 'Số điện thoại liên hệ');
    } else if (!/^(0|\+84)\d{9,10}$/.test(cleanPhone)) {
      addErr('basic', 'Số điện thoại không hợp lệ (cần 10–11 số bắt đầu bằng 0 hoặc +84)');
    }

    if (!formData.don_vi_chinh_id) {
      addErr('basic', 'Khoa / Bộ môn / Phòng ban trực thuộc');
    }
    if (!formData.ngay_sinh) {
      addErr('basic', 'Ngày sinh');
    } else if (formData.ngay_sinh > todayIsoCheck) {
      addErr('basic', 'Ngày sinh không được lớn hơn ngày hiện tại');
    }

    if (!cleanCccd) {
      addErr('basic', 'Số CCCD / CMND');
    } else if (!/^\d{9}$|^\d{12}$/.test(cleanCccd)) {
      addErr('basic', 'Số CCCD / CMND phải gồm đúng 9 hoặc 12 chữ số');
    }

    if (!trimmedPosition) addErr('basic', 'Chức vụ / Chức danh');

    // Tab 2: Học hàm, Học vị & Biên chế
    if (!formData.ngay_vao_lam) addErr('academic', 'Ngày vào trường công tác');
    if (isLecturerForm && !formData.ngay_bat_dau_giang_day) {
      addErr('academic', 'Ngày bắt đầu giảng dạy (bắt buộc đối với giảng viên)');
    } else if (formData.ngay_bat_dau_giang_day) {
      if (formData.ngay_bat_dau_giang_day > todayIsoCheck) {
        addErr('academic', 'Ngày bắt đầu giảng dạy không được lớn hơn ngày hiện tại');
      } else if (formData.ngay_sinh && formData.ngay_bat_dau_giang_day <= formData.ngay_sinh) {
        addErr('academic', 'Ngày bắt đầu giảng dạy phải sau ngày sinh');
      }
    }
    if (isFixedTermContract && !formData.ngay_het_han_hop_dong) {
      addErr('academic', 'Ngày hết hạn hợp đồng (bắt buộc đối với hợp đồng có thời hạn)');
    } else if (
      formData.ngay_het_han_hop_dong &&
      formData.ngay_vao_lam &&
      formData.ngay_het_han_hop_dong < formData.ngay_vao_lam
    ) {
      addErr('academic', 'Ngày hết hạn hợp đồng phải sau hoặc bằng ngày vào trường');
    }
    if (!trimmedAddress) addErr('academic', 'Địa chỉ thường trú / Liên hệ');

    // Tab 3: Ngạch lương, Thuế & Ngân hàng
    const isVisitingContract = ['thinh_giang', 'hop_dong_vu_viec'].includes(formData.loai_hop_dong || '');
    const coeffVal = Number(formData.he_so_luong);
    if (!Number.isFinite(coeffVal) || coeffVal < 0 || coeffVal > 30 || (!isVisitingContract && coeffVal <= 0)) {
      addErr('salary', 'Hệ số lương hiện hưởng (phải > 0 đối với hợp đồng cơ hữu)');
    }
    const leaveQuotaVal = Number(formData.han_muc_phep_nam);
    if (!Number.isFinite(leaveQuotaVal) || leaveQuotaVal < 0 || leaveQuotaVal > 45) {
      addErr('salary', 'Quỹ nghỉ phép năm định mức (0–45 ngày)');
    }
    if (cleanTaxCode && !/^\d{10}(\d{3})?$/.test(cleanTaxCode)) {
      addErr('salary', 'Mã số thuế cá nhân phải gồm đúng 10 hoặc 13 chữ số');
    }
    if (cleanBankAccount && !cleanBankName) {
      addErr('salary', 'Tên ngân hàng (bắt buộc khi đã nhập số tài khoản)');
    } else if (cleanBankName && !cleanBankAccount) {
      addErr('salary', 'Số tài khoản ngân hàng (bắt buộc khi đã nhập tên ngân hàng)');
    }

    // Kiểm tra danh sách vai trò kiêm nhiệm (nếu người dùng có quyền quản lý phân vai)
    const primaryDeptIdCheck = formData.don_vi_chinh_id || null;
    const primaryScopeCheck = inferRoleScope(primaryRole, primaryDeptIdCheck, departments);
    if (canCreateOrDelete && roleAssignments.length > 0) {
      const primaryEffDeptCheck = primaryScopeCheck === 'toan_truong' ? null : primaryDeptIdCheck;
      const seenRoleKeys = new Set<string>([`${primaryRole}::${primaryEffDeptCheck || 'ALL'}`]);
      const seenLecturerDeptIds: string[] =
        primaryRole === 'giang_vien' && primaryEffDeptCheck ? [String(primaryEffDeptCheck)] : [];
      roleAssignments.forEach((row, idx) => {
        const lineNum = idx + 1;
        if (SECONDARY_FORBIDDEN_ROLES.has(row.ma_vai_tro)) {
          addErr(
            'basic',
            `Vai trò kiêm nhiệm #${lineNum}: Không được gán Admin hoặc Trưởng đơn vị tại mục kiêm nhiệm`
          );
        }
        const isGlobal = GLOBAL_SCOPE_ROLES.has(row.ma_vai_tro);
        if (!isGlobal && !row.don_vi_id) {
          addErr('basic', `Vai trò kiêm nhiệm #${lineNum}: Vui lòng chọn đơn vị áp dụng`);
        }
        if (row.den_ngay && row.tu_ngay && row.den_ngay < row.tu_ngay) {
          addErr('basic', `Vai trò kiêm nhiệm #${lineNum}: Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu`);
        }
        const rowKey = `${row.ma_vai_tro}::${isGlobal ? 'ALL' : (row.don_vi_id || 'ALL')}`;
        if (seenRoleKeys.has(rowKey)) {
          addErr('basic', `Vai trò kiêm nhiệm #${lineNum}: Bị trùng vai trò và đơn vị`);
        }
        if (
          row.ma_vai_tro === 'giang_vien' &&
          row.don_vi_id &&
          seenLecturerDeptIds.some((otherId) => isParentChildDeptConflict(row.don_vi_id, otherId, departments))
        ) {
          addErr(
            'basic',
            `Vai trò kiêm nhiệm #${lineNum}: Không thể gán trùng Giảng viên ở cả Khoa và Bộ môn trực thuộc cùng một Khoa`
          );
        }
        seenRoleKeys.add(rowKey);
        if (row.ma_vai_tro === 'giang_vien' && row.don_vi_id) {
          seenLecturerDeptIds.push(String(row.don_vi_id));
        }
      });
    }

    if (validationErrors.length > 0) {
      setFormValidationErrors(validationErrors);
      if (firstErrorTab) setActiveFormTab(firstErrorTab);
      toast.error(`Chưa điền đủ hoặc sai thông tin: ${validationErrors[0]}`);
      return;
    }

    const selectedDept = departments.find((d) => d.id === formData.don_vi_chinh_id);
    if (selectedDept) {
      if (primaryRole === 'bgh' && !isBghDept(selectedDept)) {
        toast.error('Cán bộ có vai trò Ban Giám Hiệu (BGH) bắt buộc phải thuộc đơn vị Ban Giám Hiệu.');
        return;
      }
      if (['truong_khoa', 'pho_khoa'].includes(primaryRole) && selectedDept.loai_don_vi !== 'khoa') {
        toast.error('Trưởng Khoa / Phó Trưởng Khoa bắt buộc phải thuộc đơn vị cấp Khoa.');
        return;
      }
      if (['truong_bo_mon', 'pho_bo_mon'].includes(primaryRole) && selectedDept.loai_don_vi !== 'bo_mon') {
        toast.error('Trưởng Bộ Môn / Phó Trưởng Bộ Môn bắt buộc phải thuộc đơn vị cấp Bộ Môn.');
        return;
      }
      if (['truong_phong', 'pho_phong', 'tccb', 'dao_tao', 'ke_toan'].includes(primaryRole) && selectedDept.loai_don_vi !== 'phong_ban') {
        toast.error('Vai trò khối phòng ban / chức năng bắt buộc phải thuộc đơn vị cấp Phòng ban.');
        return;
      }
      if (primaryRole === 'giang_vien' && !['khoa', 'bo_mon'].includes(selectedDept.loai_don_vi || '')) {
        toast.error('Giảng viên bắt buộc phải trực thuộc một Khoa hoặc Bộ Môn đào tạo.');
        return;
      }
      if (primaryRole === 'admin' && (selectedDept.loai_don_vi === 'khoa' || selectedDept.loai_don_vi === 'bo_mon')) {
        toast.error('Quản trị viên hệ thống (Admin) phải thuộc Hội Đồng Trường hoặc các Ban chức năng NTU.');
        return;
      }
      if (isBghDept(selectedDept) && !['bgh', 'admin'].includes(primaryRole)) {
        toast.error('Đơn vị Ban Giám Hiệu chỉ dành cho nhân sự thuộc Ban Giám Hiệu hoặc Quản trị viên cấp trường.');
        return;
      }
    }

    const todayIso = getTodayVietnamIso();
    const primaryDeptId = formData.don_vi_chinh_id || null;
    const primaryScope = inferRoleScope(primaryRole, primaryDeptId, departments);
    let preparedRoleAssignments: UserRoleAssignmentPayload[] | undefined;

    if (canCreateOrDelete && roleAssignmentsDirty) {
      const normalizedSecondaryRows: UserRoleAssignmentPayload[] = roleAssignments.map((r) => {
        const isGlobal = GLOBAL_SCOPE_ROLES.has(r.ma_vai_tro);
        const effDeptId = isGlobal ? null : (r.don_vi_id || null);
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

      if (editingUser) {
        const updatePayload: UpdateUserPayload = {
          ho_ten: formData.ho_ten.trim(),
          email: formData.email.trim(),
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
          ...(canCreateOrDelete && editingUser.anh_dai_dien && !formData.anh_dai_dien?.trim()
            ? { anh_dai_dien: null }
            : {}),
          ngay_het_han_hop_dong: formData.ngay_het_han_hop_dong || null,
          ngay_bat_dau_giang_day: formData.ngay_bat_dau_giang_day || null,
          so_cccd: formData.so_cccd?.trim() || null,
          ma_so_thue: formData.ma_so_thue?.trim() || null,
          so_tai_khoan_ngan_hang: formData.so_tai_khoan_ngan_hang?.trim() || null,
          ten_ngan_hang: formData.ten_ngan_hang?.trim() || null,
          chi_nhanh_ngan_hang: formData.chi_nhanh_ngan_hang?.trim() || null,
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
          ho_ten: formData.ho_ten.trim(),
          email: formData.email.trim().toLowerCase(),
          mat_khau: formData.mat_khau,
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
        await userApi.createUser(createPayload);
        toast.success(`Đã tạo tài khoản cán bộ ${formData.ho_ten} thành công!`);
      }

      setIsFormModalOpen(false);
      await fetchAllData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Có lỗi xảy ra khi lưu hồ sơ cán bộ.', { duration: 6000 });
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
      toast.error(error?.response?.data?.message || 'Không thể thay đổi trạng thái tài khoản.', { duration: 6000 });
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

  return (
    <div className="space-y-5">
      {/* ── 0. TIÊU ĐỀ TRANG ── */}
      <PageHeader
        title="Danh Sách Cán Bộ & Giảng Viên"
        subtitle="Quản lý hồ sơ viên chức, đơn vị công tác và trạng thái Face ID."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchAllData}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} />}
              title="Làm mới dữ liệu hồ sơ"
            >
              <span className="hidden sm:inline">Làm mới</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportUsersExcel}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất danh sách nhân sự ra file Excel (.xlsx)"
            >
              <span className="hidden sm:inline">Xuất Excel</span>
            </Button>

            {canCreateOrDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsImportExcelModalOpen(true)}
                leftIcon={<Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                title="Thêm nhanh nhiều nhân sự từ file Excel (.xlsx)"
              >
                <span className="hidden sm:inline">Nhập Excel</span>
              </Button>
            )}

            {canCreateOrDelete && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleOpenCreateModal}
                leftIcon={<UserPlus className="w-3.5 h-3.5" />}
              >
                Thêm Cán Bộ
              </Button>
            )}
          </div>
        }
      />

      {/* ── FLUX STATS ROW: 4 SEPARATE METRIC CARDS ── */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng cán bộ',
            value: stats.total,
            badge: `${stats.activeCount} công tác`,
            subtext: 'Toàn hệ thống',
            tone: 'neutral',
            active: filterTab === 'all',
            onClick: () => {
              setFilterTab('all');
              setCurrentPage(1);
            },
          },
          {
            label: 'Khối giảng dạy',
            value: stats.lecturerCount,
            badge: `${stats.pgsTsCount} PGS/TS`,
            subtext: 'Giảng viên & nghiên cứu',
            tone: 'brand',
            active: filterTab === 'giang_vien',
            onClick: () => {
              setFilterTab((prev) => (prev === 'giang_vien' ? 'all' : 'giang_vien'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Đã có Face ID',
            value: stats.faceRegCount,
            badge: `${stats.facePercent}%`,
            progress: stats.facePercent,
            tone: 'success',
            active: filterTab === 'face_yes',
            onClick: () => {
              setFilterTab((prev) => (prev === 'face_yes' ? 'all' : 'face_yes'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Khoa / Phòng ban',
            value: departments.length,
            badge: `${stats.leadershipCount} lãnh đạo`,
            subtext: 'Đơn vị trực thuộc',
            tone: 'warning',
            active: filterTab === 'leadership',
            onClick: () => {
              setFilterTab((prev) => (prev === 'leadership' ? 'all' : 'leadership'));
              setCurrentPage(1);
            },
          },
        ]}
      />

      {/* ── MAIN STAFF WORKSPACE CARD (FLUX STYLE) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Thanh công cụ tìm kiếm & lọc 1 hàng Flux Style */}
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          {/* Ô tìm kiếm */}
          <SearchInput
            value={searchTerm}
            onChange={(next) => {
              setSearchTerm(next);
              setCurrentPage(1);
            }}
            debounceMs={180}
            placeholder="Tìm tên cán bộ, mã CB, email, SĐT..."
            className="relative flex-1 min-w-[220px]"
          />

          {/* Lọc Khoa / Đơn vị */}
          <div className="w-full sm:w-56 shrink-0">
            <DepartmentSelect
              departments={departments}
              value={departmentFilter}
              onChange={(val) => {
                setDepartmentFilter(val || 'ALL');
                setFilterTab('all');
                setCurrentPage(1);
              }}
              size="sm"
              allowAll={true}
              allLabel={`Tất cả đơn vị (${departments.length})`}
              placeholder="Lọc theo đơn vị..."
            />
          </div>

          {/* Phân loại cán bộ */}
          <div className="relative h-9 shrink-0">
            <select
              value={filterTab}
              onChange={(e) => {
                setFilterTab(e.target.value as any);
                setCurrentPage(1);
              }}
              className="h-9 appearance-none pl-3 pr-8 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-brand-500 cursor-pointer transition-all"
              aria-label="Phân loại cán bộ"
            >
              <option value="all">Tất cả ({stats.total})</option>
              <option value="giang_vien">Khối Giảng dạy ({stats.lecturerCount})</option>
              <option value="leadership">Lãnh đạo ({stats.leadershipCount})</option>
              <option value="hanhchinh">Khối Hành chính ({stats.adminStaffCount})</option>
              <option value="face_yes">Đã có Face ID ({stats.faceRegCount})</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Chế độ xem */}
          <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-slate-800 p-1 rounded-xl h-9 shrink-0">
            <button
              type="button"
              onClick={() => handleSetViewMode('table')}
              className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Dạng Bảng"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Bảng</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('grid')}
              className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Dạng Thẻ lưới"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Lưới</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('department')}
              className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'department'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Theo Khoa / Đơn vị"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Đơn vị</span>
            </button>
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-auto whitespace-nowrap">
            {filteredUsers.length} / {users.length} cán bộ
          </span>
        </div>

        {/* Khung Hiển Thị Danh Sách Cán Bộ */}
        <div className="overflow-hidden w-full">
          {loading ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-500" />
              Đang tải danh sách cán bộ, giảng viên...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-16 text-center text-slate-400 space-y-2">
              <UsersIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-medium">Không tìm thấy cán bộ / giảng viên nào phù hợp với bộ lọc.</p>
            </div>
          ) : viewMode === 'table' ? (
            /* ── CHẾ ĐỘ 1: BẢNG CHI TIẾT CHUẨN (TABLE VIEW) ── */
            <>
              <div className="hidden lg:grid grid-cols-[1.6fr_1.1fr_1.25fr_1fr_130px_145px] gap-3 px-5 py-3.5 bg-slate-50/70 dark:bg-slate-850/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider items-center select-none">
                <div className="min-w-0">Cán bộ / Giảng viên</div>
                <div className="min-w-0">Mã CB &amp; Liên hệ</div>
                <div className="min-w-0">Khoa / Đơn vị &amp; Vai trò</div>
                <div className="min-w-0">Học hàm • Ngạch lương</div>
                <div className="text-center">Face ID / Trạng thái</div>
                <div className="text-right">Thao tác</div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginatedUsers.map((emp) => {
                  const isRegistered = Boolean(emp.da_dang_ky_face);
                  const parsed = formatNameAndTitle(emp.ho_ten || '');
                  const staffCodeVal =
                    emp.ma_can_bo || (emp.id ? `CB-${emp.id.slice(-4).toUpperCase()}` : '—');
                  const deptNameVal = getDepartmentName(emp, departments);
                  const roleMeta = getRoleMeta(emp.vai_tro_chinh);
                  const academicPrefix = getAcademicPrefix(emp);

                  return (
                    <div
                      key={emp.id}
                      className={`p-3 sm:px-4 sm:py-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col lg:grid lg:grid-cols-[1.6fr_1.1fr_1.25fr_1fr_130px_145px] gap-2 lg:gap-3 items-start lg:items-center w-full min-w-0 ${
                        emp.kich_hoat === false ? 'opacity-60 bg-slate-50/40 dark:bg-slate-950/30' : ''
                      }`}
                    >
                      {/* Cột 1: Avatar + Họ tên + Chức danh */}
                      <div className="w-full lg:w-auto min-w-0 flex items-center justify-between lg:justify-start gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <StaffAvatar
                            user={emp}
                            size="sm"
                          />
                          <div className="flex flex-col min-w-0 flex-1 leading-tight">
                            <button
                              type="button"
                              onClick={() => handleOpenDetailModal(emp)}
                              className="font-semibold text-slate-800 dark:text-slate-100 hover:text-brand-600 dark:hover:text-brand-400 text-xs truncate text-left transition-colors cursor-pointer"
                              title={parsed.name}
                            >
                              {parsed.name}
                            </button>
                            <span
                              className="text-[11px] text-slate-400 dark:text-slate-500 truncate block mt-0.5"
                              title={parsed.title || (typeof emp.chuc_vu === 'string' ? emp.chuc_vu : '')}
                            >
                              {parsed.title || (typeof emp.chuc_vu === 'string' && emp.chuc_vu) || 'Cán bộ cơ hữu'}
                            </span>
                          </div>
                        </div>

                        <span className="lg:hidden text-[11px] font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded shrink-0 tabular-nums font-mono">
                          {staffCodeVal}
                        </span>
                      </div>

                      {/* Cột 2: Mã CB / Email */}
                      <div className="hidden lg:flex min-w-0 flex-col gap-0.5 leading-tight">
                        <span className="text-xs font-mono font-semibold text-brand-600 dark:text-brand-400 tabular-nums truncate">
                          {staffCodeVal}
                        </span>
                        <span
                          className="text-[11px] text-slate-400 dark:text-slate-500 truncate block font-normal"
                          title={emp.email}
                        >
                          {emp.email}
                        </span>
                      </div>

                      {/* Cột 3: Khoa / Đơn vị & Vai trò */}
                      <div className="w-full lg:w-auto min-w-0 flex flex-col gap-1 leading-tight">
                        <span
                          className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium text-xs max-w-full min-w-0"
                          title={deptNameVal}
                        >
                          <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{deptNameVal}</span>
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold w-fit ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </span>
                      </div>

                      {/* Cột 4: Học hàm / Ngạch lương */}
                      <div className="hidden lg:flex min-w-0 flex-col gap-0.5 leading-tight">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                          {academicPrefix || 'Cử nhân / Kỹ sư'} •{' '}
                          {emp.loai_nhan_su === 'giang_vien' ? 'Giảng dạy' : 'Hành chính'}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums font-mono">
                          Ngạch {emp.ngach_luong || 'V.07.01.03'} (HS {(emp.he_so_luong ?? 2.34).toFixed(2)})
                        </span>
                      </div>

                      {/* Cột 5: Trạng thái Face ID & Tài khoản */}
                      <div className="w-full lg:w-auto min-w-0 flex items-center justify-between lg:justify-center shrink-0">
                        <div className="flex flex-col items-start lg:items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                              isRegistered
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {isRegistered ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>Face ID</span>
                              </>
                            ) : (
                              <>
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                                <span>Chưa Face ID</span>
                              </>
                            )}
                          </span>
                          {(emp.kich_hoat === false || (emp.trang_thai_lam_viec && emp.trang_thai_lam_viec !== 'dang_lam_viec')) && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                              {emp.kich_hoat === false
                                ? 'Đã khóa TK'
                                : EMPLOYMENT_STATUS_OPTIONS.find((s) => s.value === emp.trang_thai_lam_viec)?.label || emp.trang_thai_lam_viec}
                            </span>
                          )}
                        </div>

                        {/* Cụm nút trên Mobile */}
                        <div className="lg:hidden flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenDetailModal(emp)}
                            className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center"
                            title="Xem chi tiết"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(emp)}
                              className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 text-brand-600 flex items-center justify-center"
                              title="Chỉnh sửa"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Cột 6: Thao tác */}
                      <div className="hidden lg:flex items-center justify-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenDetailModal(emp)}
                          className="w-7 h-7 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center cursor-pointer"
                          title="Xem hồ sơ chi tiết"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(emp)}
                            className="w-7 h-7 rounded-full text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors flex items-center justify-center cursor-pointer"
                            title="Chỉnh sửa hồ sơ & Tải ảnh đại diện"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {canCreateOrDelete && (
                          <button
                            type="button"
                            onClick={() => navigate('/dang-ky-khuon-mat')}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                            title="Đăng ký / Chụp lại khuôn mặt 5 góc"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {canManageUserStatus(emp) && (
                          <button
                            type="button"
                            onClick={() => handleToggleActiveStatus(emp)}
                            className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer ${
                              emp.kich_hoat === false
                                ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                            title={emp.kich_hoat === false ? 'Mở khóa tài khoản' : 'Khóa / Vô hiệu hóa tài khoản'}
                          >
                            {emp.kich_hoat === false ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : viewMode === 'grid' ? (
            /* ── CHẾ ĐỘ 2: THẺ LƯỚI TRỰC QUAN (CARD GRID VIEW) ── */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 p-3.5 sm:p-4 bg-slate-50/50 dark:bg-slate-950/20">
              {paginatedUsers.map((emp) => {
                const isRegistered = Boolean(emp.da_dang_ky_face);
                const parsed = formatNameAndTitle(emp.ho_ten || '');
                const staffCodeVal =
                  emp.ma_can_bo || (emp.id ? `CB-${emp.id.slice(-4).toUpperCase()}` : '—');
                const deptNameVal = getDepartmentName(emp, departments);
                const roleMeta = getRoleMeta(emp.vai_tro_chinh);

                return (
                  <div
                    key={emp.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs hover:shadow-md hover:border-brand-300 dark:hover:border-brand-700 transition-all flex flex-col justify-between group relative overflow-hidden"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <StaffAvatar
                            user={emp}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <h4
                              onClick={() => handleOpenDetailModal(emp)}
                              className="font-bold text-slate-900 dark:text-white hover:text-brand-600 text-sm truncate cursor-pointer"
                              title={parsed.name}
                            >
                              {parsed.name}
                            </h4>
                            <p
                              className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate"
                              title={parsed.title || (typeof emp.chuc_vu === 'string' ? emp.chuc_vu : '')}
                            >
                              {parsed.title || (typeof emp.chuc_vu === 'string' && emp.chuc_vu) || 'Cán bộ cơ hữu'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-flex items-center gap-1 ${
                              isRegistered
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {isRegistered ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>Face ID</span>
                              </>
                            ) : (
                              <span>Chưa có</span>
                            )}
                          </span>
                          {(emp.kich_hoat === false || (emp.trang_thai_lam_viec && emp.trang_thai_lam_viec !== 'dang_lam_viec')) && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              {emp.kich_hoat === false
                                ? 'Đã khóa'
                                : EMPLOYMENT_STATUS_OPTIONS.find((s) => s.value === emp.trang_thai_lam_viec)?.label || emp.trang_thai_lam_viec}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">Mã CB:</span>
                          <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-700/60">
                            {staffCodeVal}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">Vai trò:</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${roleMeta.badgeClass}`}>
                            {roleMeta.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 min-w-0 pt-0.5" title={deptNameVal}>
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-[11px] truncate font-medium">{deptNameVal}</span>
                        </div>

                        <div className="flex items-center gap-1.5 min-w-0" title={emp.email}>
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{emp.email}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDetailModal(emp)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500" />
                        <span>Hồ sơ</span>
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(emp)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/50 border border-brand-200/80 dark:border-brand-800/70 transition-all cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Chỉnh sửa</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ── CHẾ ĐỘ 3: PHÂN NHÓM THEO KHOA / ĐƠN VỊ (DEPARTMENT GROUPS) ── */
            <div className="p-3 sm:p-4 space-y-4 bg-slate-50/50 dark:bg-slate-950/20">
              {departmentGroups.map((group) => {
                const isCollapsed = Boolean(collapsedDepts[group.deptName]);

                return (
                  <div
                    key={group.deptName}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden"
                  >
                    <div
                      onClick={() => toggleDeptCollapse(group.deptName)}
                      className="p-3.5 sm:px-4 sm:py-3 bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-slate-100/80 dark:hover:bg-slate-800/90 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                            {group.deptName}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {group.total} cán bộ • {group.registeredCount} đã có Face ID ({group.percent}%)
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="hidden sm:flex items-center gap-2">
                          <div className="w-24 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                              style={{ width: `${group.percent}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 w-9 text-right">
                            {group.percent}%
                          </span>
                        </div>
                        <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
                          {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </div>
                      </div>
                    </div>

                    {!isCollapsed && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {group.members.map((emp) => {
                          const isRegistered = Boolean(emp.da_dang_ky_face);
                          const parsed = formatNameAndTitle(emp.ho_ten || '');
                          const staffCodeVal =
                            emp.ma_can_bo || (emp.id ? `CB-${emp.id.slice(-4).toUpperCase()}` : '—');
                          const roleMeta = getRoleMeta(emp.vai_tro_chinh);

                          return (
                            <div
                              key={emp.id}
                              className="p-3 sm:px-4 sm:py-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <StaffAvatar
                                  user={emp}
                                  size="md"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDetailModal(emp)}
                                      className="font-bold text-slate-900 dark:text-white hover:text-brand-600 truncate cursor-pointer"
                                    >
                                      {parsed.name}
                                    </button>
                                    <span className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/70 shrink-0">
                                      {staffCodeVal}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${roleMeta.badgeClass}`}>
                                      {roleMeta.label}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {parsed.title ? `${parsed.title} • ` : ''}
                                    {emp.email}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                                    isRegistered
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${isRegistered ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                  <span className="hidden sm:inline">{isRegistered ? 'Đã có Face ID' : 'Chưa có'}</span>
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleOpenDetailModal(emp)}
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
                                >
                                  Chi tiết
                                </button>
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(emp)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-brand-600 hover:bg-brand-50 cursor-pointer"
                                    title="Chỉnh sửa"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── 3. BỘ ĐIỀU HƯỚNG PHÂN TRANG CHUẨN (PAGINATION BAR) ─────────── */}
        <ThanhPhanTrang
          currentPage={validCurrentPage}
          totalPages={totalPages}
          totalItems={totalFilteredCount}
          pageSize={pageSize}
          pageSizeOptions={[5, 10, 20, 50]}
          itemLabel="cán bộ, giảng viên"
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
        />
      </div>

      <ModalFormNguoiDung
        isOpen={isFormModalOpen}
        editingUser={editingUser}
        activeFormTab={activeFormTab}
        setActiveFormTab={setActiveFormTab}
        formData={formData}
        setFormData={setFormData}
        formValidationErrors={formValidationErrors}
        submitting={submitting}
        canCreateOrDelete={canCreateOrDelete}
        isUnitLeaderViewer={isUnitLeaderViewer}
        departments={departments}
        availableRoleOptions={availableRoleOptions}
        secondaryRoleOptions={secondaryRoleOptions}
        primaryRoleDelegated={primaryRoleDelegated}
        setPrimaryRoleDelegated={setPrimaryRoleDelegated}
        roleAssignments={roleAssignments}
        setRoleAssignments={setRoleAssignments}
        expandedRoleDateRows={expandedRoleDateRows}
        setExpandedRoleDateRows={setExpandedRoleDateRows}
        setRoleAssignmentsDirty={setRoleAssignmentsDirty}
        onRoleChange={handleRoleChange}
        onDepartmentChange={handleDepartmentChange}
        onAddSecondaryRole={handleAddSecondaryRole}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleSubmitForm}
      />

      <ModalChiTietNguoiDung
        detailUser={detailUser}
        detailTab={detailTab}
        setDetailTab={setDetailTab}
        departments={departments}
        canEdit={canEdit}
        canCreateOrDelete={canCreateOrDelete}
        onClose={() => setDetailUser(null)}
        onOpenEdit={(target) => handleOpenEditModal(target)}
        onNavigateFaceRegister={() => navigate('/dang-ky-khuon-mat')}
        onDeleteFaceData={handleDeleteFaceData}
      />

      <ModalNhapExcelNhanSu
        isOpen={isImportExcelModalOpen}
        onClose={() => setIsImportExcelModalOpen(false)}
        departments={departments}
        existingUsers={users}
        currentUserRole={
          hasRole(currentUser, ['bgh'])
            ? 'bgh'
            : isTopAdminViewer
              ? 'admin'
              : normalizeRoleKey(currentUser?.vai_tro_chinh)
        }
        onSuccess={fetchAllData}
      />
    </div>
  );
};

export default Users;
