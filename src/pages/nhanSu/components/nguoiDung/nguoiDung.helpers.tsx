import React from 'react';
import {
  UserProfile,
  DepartmentItem,
  AcademicRankType,
  DegreeType,
  StaffType,
  ContractType,
  EmploymentStatusType,
  RoleScopeType,
} from '../../../../types/index';
import { normalizeRoleKey } from '../../../../utils/phanQuyen';
import { UserAvatar } from '../../../../components/chung/AnhDaiDienNguoiDung';
import { getDeptCategory } from '../../../../components/chung/ChonDonVi';

// =============================================================================
// HẰNG SỐ VÀ BẢNG ÁNH XẠ CHUẨN ĐẠI HỌC (CSDL v2.5)
// =============================================================================

export const GLOBAL_SCOPE_ROLES = new Set(['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan']);
export const DEPUTY_DELEGATION_ROLES = new Set(['pho_khoa', 'pho_bo_mon', 'pho_phong']);
export const SECONDARY_FORBIDDEN_ROLES = new Set(['admin', 'truong_khoa', 'truong_bo_mon', 'truong_phong']);

export const toDateInputValue = (raw: unknown): string => {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
  }
  const parsed = raw instanceof Date ? raw : new Date(String(raw));
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const formatDateVN = (raw?: string | null): string => {
  const iso = toDateInputValue(raw);
  if (!iso) return 'Chưa cập nhật';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export const getDeptParentId = (dept?: DepartmentItem | null): string | null => {
  if (!dept?.don_vi_cha_id) return null;
  if (typeof dept.don_vi_cha_id === 'object' && dept.don_vi_cha_id !== null && 'id' in dept.don_vi_cha_id) {
    return String((dept.don_vi_cha_id as any).id || '') || null;
  }
  return String(dept.don_vi_cha_id) || null;
};

export const isParentChildDeptConflict = (
  deptIdA: string | null | undefined,
  deptIdB: string | null | undefined,
  departments: DepartmentItem[]
): boolean => {
  if (!deptIdA || !deptIdB) return false;
  const idA = String(deptIdA);
  const idB = String(deptIdB);
  if (idA === idB) return false;
  const deptA = departments.find((d) => String(d.id) === idA);
  const deptB = departments.find((d) => String(d.id) === idB);
  const parentA = getDeptParentId(deptA);
  const parentB = getDeptParentId(deptB);
  return parentA === idB || parentB === idA;
};

export const getAllowedDeptsForSecondaryRole = (role: string, departments: DepartmentItem[]): DepartmentItem[] => {
  if (GLOBAL_SCOPE_ROLES.has(role)) return [];
  if (role === 'pho_khoa') return departments.filter((d) => getDeptCategory(d) === 'khoa');
  if (role === 'pho_bo_mon') return departments.filter((d) => getDeptCategory(d) === 'bo_mon');
  if (role === 'giang_vien') return departments.filter((d) => ['khoa', 'bo_mon'].includes(getDeptCategory(d)));
  if (role === 'pho_phong' || role === 'nhan_vien') return departments.filter((d) => getDeptCategory(d) === 'phong_ban');
  return departments.filter((d) => getDeptCategory(d) !== 'bgh');
};

export const inferRoleScope = (
  role: string,
  deptId: string | null | undefined,
  departments: DepartmentItem[]
): RoleScopeType => {
  if (GLOBAL_SCOPE_ROLES.has(role)) {
    return 'toan_truong';
  }
  const dept = deptId ? departments.find((d) => String(d.id) === String(deptId)) : null;
  if (dept?.loai_don_vi === 'bo_mon') return 'bo_mon';
  if (dept?.loai_don_vi === 'phong_ban') return 'phong_ban';
  if (dept?.loai_don_vi === 'khoa') return 'khoa';
  if (role === 'pho_khoa' || role === 'truong_khoa') return 'khoa';
  if (role === 'pho_bo_mon' || role === 'truong_bo_mon') return 'bo_mon';
  if (role === 'pho_phong' || role === 'truong_phong') return 'phong_ban';
  return deptId ? 'khoa' : 'toan_truong';
};

export const ROLE_OPTIONS = [
  { value: 'bgh', label: 'Ban Giám Hiệu (BGH)', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800' },
  { value: 'admin', label: 'Quản trị Hệ thống (Admin IT)', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
  { value: 'tccb', label: 'Tổ Chức Cán Bộ (TCCB)', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800' },
  { value: 'dao_tao', label: 'Chuyên Viên Đào Tạo', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800' },
  { value: 'ke_toan', label: 'Kế Toán', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
  { value: 'truong_khoa', label: 'Trưởng Khoa / Trưởng Đơn Vị', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800' },
  { value: 'pho_khoa', label: 'Phó Trưởng Khoa', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800' },
  { value: 'truong_bo_mon', label: 'Trưởng Bộ Môn', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800' },
  { value: 'pho_bo_mon', label: 'Phó Trưởng Bộ Môn', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800' },
  { value: 'truong_phong', label: 'Trưởng Phòng', badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800' },
  { value: 'pho_phong', label: 'Phó Trưởng Phòng', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800' },
  { value: 'giang_vien', label: 'Giảng Viên', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
  { value: 'nhan_vien', label: 'Chuyên Viên / Nhân Viên', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
];

export const ACADEMIC_RANK_OPTIONS: { value: AcademicRankType; label: string; short: string }[] = [
  { value: 'khong', label: 'Không có học hàm', short: '' },
  { value: 'pho_giao_su', label: 'Phó Giáo sư (PGS)', short: 'PGS.' },
  { value: 'giao_su', label: 'Giáo sư (GS)', short: 'GS.' },
];

export const DEGREE_OPTIONS: { value: DegreeType; label: string; short: string }[] = [
  { value: 'cu_nhan', label: 'Cử nhân (CN)', short: 'CN.' },
  { value: 'ky_su', label: 'Kỹ sư (KS)', short: 'KS.' },
  { value: 'thac_si', label: 'Thạc sĩ (ThS)', short: 'ThS.' },
  { value: 'tien_si', label: 'Tiến sĩ (TS)', short: 'TS.' },
  { value: 'khac', label: 'Khác', short: '' },
];

export const STAFF_TYPE_OPTIONS: { value: StaffType; label: string }[] = [
  { value: 'giang_vien', label: 'Ngạch Giảng viên (Giảng dạy)' },
  { value: 'can_bo_quan_ly', label: 'Cán bộ quản lý' },
  { value: 'chuyen_vien', label: 'Chuyên viên' },
  { value: 'nhan_vien', label: 'Nhân viên / Hành chính' },
];

export const CONTRACT_TYPE_OPTIONS: { value: ContractType; label: string }[] = [
  { value: 'toan_thoi_gian', label: 'Cơ hữu toàn thời gian' },
  { value: 'ban_thoi_gian', label: 'Bán thời gian' },
  { value: 'thinh_giang', label: 'Giảng viên thỉnh giảng' },
  { value: 'hop_dong_vu_viec', label: 'Hợp đồng vụ việc' },
];

export const EMPLOYMENT_STATUS_OPTIONS: { value: EmploymentStatusType; label: string; color: string }[] = [
  { value: 'dang_lam_viec', label: 'Đang làm việc', color: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
  { value: 'tam_nghi', label: 'Tạm nghỉ / Nghỉ thai sản / Đi học', color: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
  { value: 'da_nghi_viec', label: 'Đã nghỉ việc / Chuyển công tác', color: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
];

export const SALARY_SCALE_PRESETS = [
  { code: 'V.07.01.01', label: 'V.07.01.01 - Giảng viên cao cấp (Hạng I)', defaultCoeff: 6.2 },
  { code: 'V.07.01.02', label: 'V.07.01.02 - Giảng viên chính (Hạng II)', defaultCoeff: 4.4 },
  { code: 'V.07.01.03', label: 'V.07.01.03 - Giảng viên (Hạng III)', defaultCoeff: 2.34 },
  { code: '01.002', label: '01.002 - Chuyên viên chính', defaultCoeff: 4.4 },
  { code: '01.003', label: '01.003 - Chuyên viên (Hành chính)', defaultCoeff: 2.34 },
];

/**
 * Tách Họ Tên và Chức Danh trong ngoặc đơn để hiển thị 2 dòng gọn gàng (Chuẩn FaceRegistrationPage)
 */
export const formatNameAndTitle = (rawName = '') => {
  const match = rawName.match(/^(.*?)\s*\((.*?)\)$/);
  if (match) {
    return { name: match[1].trim(), title: match[2].trim() };
  }
  return { name: rawName.trim(), title: '' };
};

export const getTodayVietnamIso = (): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

export const sanitizeExcelCell = (val: unknown): string | number => {
  if (typeof val === 'number') return val;
  const s = String(val ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

export const getActiveRoleSetFromUser = (u?: UserProfile | null): Set<string> => {
  const roles = new Set<string>();
  if (!u) return roles;
  const primary = normalizeRoleKey(u.vai_tro_chinh);
  if (primary) roles.add(primary);
  const todayKey = getTodayVietnamIso();
  if (Array.isArray(u.danh_sach_vai_tro)) {
    for (const r of u.danh_sach_vai_tro) {
      if (!r) continue;
      const start = r.tu_ngay ? String(r.tu_ngay).slice(0, 10) : null;
      const end = r.den_ngay ? String(r.den_ngay).slice(0, 10) : null;
      if (start && start > todayKey) continue;
      if (end && end < todayKey) continue;
      const code = normalizeRoleKey(r.ma_vai_tro);
      if (code) roles.add(code);
    }
  }
  return roles;
};

export const getRoleMeta = (role?: string) => {
  const key = normalizeRoleKey(role);
  return (
    ROLE_OPTIONS.find((opt) => opt.value === key) || {
      value: key,
      label: role || 'Cán bộ',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    }
  );
};

export const getAcademicPrefix = (u: UserProfile): string => {
  const parts: string[] = [];
  if (u.hoc_ham === 'giao_su') parts.push('GS.');
  else if (u.hoc_ham === 'pho_giao_su') parts.push('PGS.');

  if (u.hoc_vi === 'tien_si') parts.push('TS.');
  else if (u.hoc_vi === 'thac_si') parts.push('ThS.');
  else if (u.hoc_vi === 'ky_su') parts.push('KS.');
  return parts.join(' ');
};

export const getDepartmentName = (u: UserProfile, departments: DepartmentItem[]): string => {
  if (u.ten_phong_ban && u.ten_phong_ban.trim()) return u.ten_phong_ban;

  const rawDept = u.don_vi_chinh_id || u.don_vi_chinh;

  if (rawDept && typeof rawDept === 'object') {
    if ('ten_phong_ban' in rawDept && rawDept.ten_phong_ban) {
      return String(rawDept.ten_phong_ban);
    }
    if ('id' in rawDept && rawDept.id) {
      const found = departments.find((d) => String(d.id) === String(rawDept.id));
      if (found) return found.ten_phong_ban || '';
    }
  }

  if (rawDept) {
    const idStr = String(rawDept);
    const found = departments.find((d) => String(d.id) === idStr);
    if (found) return found.ten_phong_ban || '';
  }

  if (Array.isArray(u.danh_sach_vai_tro) && u.danh_sach_vai_tro.length > 0) {
    const primaryRoleObj = u.danh_sach_vai_tro[0];
    const roleDeptId = primaryRoleObj?.don_vi_id;
    if (roleDeptId) {
      const idStr = typeof roleDeptId === 'object' && 'id' in roleDeptId ? String(roleDeptId.id) : String(roleDeptId);
      const found = departments.find((d) => String(d.id) === idStr);
      if (found) return found.ten_phong_ban || '';
    }
  }

  return 'Chưa phân đơn vị';
};

export const getDepartmentIdValue = (u: UserProfile): string => {
  const rawDept = u.don_vi_chinh_id || u.don_vi_chinh;
  if (rawDept) {
    if (typeof rawDept === 'object' && 'id' in rawDept) {
      return String(rawDept.id);
    }
    return String(rawDept);
  }
  if (Array.isArray(u.danh_sach_vai_tro) && u.danh_sach_vai_tro.length > 0) {
    const primaryRoleObj = u.danh_sach_vai_tro[0];
    const roleDeptId = primaryRoleObj?.don_vi_id;
    if (roleDeptId) {
      return typeof roleDeptId === 'object' && 'id' in roleDeptId ? String(roleDeptId.id) : String(roleDeptId);
    }
  }
  return '';
};

export const isBghDept = (d?: DepartmentItem | null): boolean => {
  if (!d) return false;
  const name = (d.ten_phong_ban || '').toLowerCase();
  const rawType = String(d.loai_don_vi || '').toLowerCase();
  return name.includes('giám hiệu') || name.includes('ban giám hiệu') || name === 'bgh' || rawType === 'bgh';
};

export const getAvatarGradient = (role?: string) => {
  const key = normalizeRoleKey(role);
  switch (key) {
    case 'bgh':
      return 'from-purple-600 to-indigo-600';
    case 'admin':
      return 'from-rose-500 to-orange-500';
    case 'truong_khoa':
    case 'pho_khoa':
      return 'from-blue-600 to-cyan-600';
    case 'truong_bo_mon':
    case 'pho_bo_mon':
      return 'from-indigo-600 to-blue-500';
    case 'giang_vien':
      return 'from-brand-500 to-indigo-600';
    default:
      return 'from-amber-500 to-orange-600';
  }
};

export const getInitials = (fullName = '') => {
  const { name } = formatNameAndTitle(fullName);
  const clean = name
    .replace(/^(GS|PGS|TS|ThS|CN|KS)\.?\s*/gi, '')
    .replace(/^(GS|PGS|TS|ThS|CN|KS)\.?\s*/gi, '')
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CB';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
};

// =============================================================================
// COMPONENT AVATAR THÔNG MINH (HIỂN THỊ ẢNH THẬT + FALLBACK SVG SẮC NÉT)
// =============================================================================

interface StaffAvatarProps {
  user: UserProfile;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const StaffAvatar: React.FC<StaffAvatarProps> = ({
  user,
  size = 'md',
}) => {
  const statusColor =
    user.kich_hoat === false
      ? 'bg-rose-500'
      : user.da_dang_ky_face
        ? 'bg-emerald-500'
        : 'bg-amber-400';

  return (
    <UserAvatar
      user={user}
      name={user.ho_ten}
      avatarUrl={user.anh_dai_dien}
      staffCode={user.ma_can_bo || user.id}
      size={size}
      shape="circle"
      showStatusDot={true}
      statusColor={statusColor}
    />
  );
};
