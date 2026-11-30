import { DepartmentItem } from '../../../components/chung/ChonDonVi';

// =============================================================================
// HELPERS CHO TRANG ĐĂNG KÝ KHUÔN MẶT
// =============================================================================

export const formatNameAndTitle = (rawName: string) => {
  if (!rawName) return { name: 'Cán bộ', title: '' };
  const match = rawName.match(/^(.*?)\s*\((.*?)\)$/);
  if (match) {
    return { name: match[1].trim(), title: match[2].trim() };
  }
  return { name: rawName, title: '' };
};

export const getUserInitials = (fullName?: string): string => {
  if (!fullName) return 'CB';
  const cleaned = fullName
    .replace(/\(.*?\)/g, '')
    .replace(/^(GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|Đ\/c|Thầy|Cô|GS|PGS|TS|ThS)\s+/gi, '')
    .replace(/^(GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|Đ\/c|Thầy|Cô|GS|PGS|TS|ThS)\s+/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return (cleaned.substring(0, 2) || 'CB').toUpperCase();
};

export const getCleanAvatarUrl = (emp: any): string | null => {
  const raw = emp.anh_dai_dien;
  if (!raw || typeof raw !== 'string') return null;
  if (raw.includes('/faces/face-') || raw.includes('category=face-registration')) return null;
  return raw;
};

export const getEmpDepartmentId = (emp: any): string => {
  if (emp.don_vi_chinh_id) return String(emp.don_vi_chinh_id);
  if (emp.don_vi_chinh && typeof emp.don_vi_chinh === 'object') {
    return String(emp.don_vi_chinh.id || '');
  }
  return '';
};

export const getEmpDepartmentName = (emp: any, departments: DepartmentItem[] = []): string => {
  if (emp.ten_phong_ban && String(emp.ten_phong_ban).trim()) {
    return String(emp.ten_phong_ban).trim();
  }
  if (emp.don_vi_chinh && typeof emp.don_vi_chinh === 'object' && emp.don_vi_chinh.ten_phong_ban) {
    return String(emp.don_vi_chinh.ten_phong_ban);
  }
  const deptId = getEmpDepartmentId(emp);
  if (deptId && departments.length > 0) {
    const found = departments.find((d) => String(d.id) === deptId);
    if (found) return found.ten_phong_ban || 'Văn phòng / Ban';
  }
  return 'Văn phòng / Ban';
};
