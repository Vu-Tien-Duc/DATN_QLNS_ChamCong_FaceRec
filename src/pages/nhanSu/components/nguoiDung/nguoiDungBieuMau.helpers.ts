import {
  CreateUserPayload,
  DepartmentItem,
  UserProfile,
  UserRoleAssignmentPayload,
} from '@/types/index';
import {
  GLOBAL_SCOPE_ROLES,
  SECONDARY_FORBIDDEN_ROLES,
  getTodayVietnamIso,
  inferRoleScope,
  isBghDept,
  isParentChildDeptConflict,
} from './nguoiDung.helpers';

export interface ValidateUserFormParams {
  formData: CreateUserPayload & { kich_hoat?: boolean };
  editingUser: UserProfile | null;
  departments: DepartmentItem[];
  canCreateOrDelete: boolean;
  roleAssignments: UserRoleAssignmentPayload[];
}

export function validateUserFormInput({
  formData,
  editingUser,
  departments,
  canCreateOrDelete,
  roleAssignments,
}: ValidateUserFormParams): {
  validationErrors: string[];
  firstErrorTab: 'basic' | 'academic' | 'salary' | null;
  deptConsistencyError: string | null;
} {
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

  if (!formData.don_vi_chinh_id) addErr('basic', 'Khoa / Bộ môn / Phòng ban trực thuộc');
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

  // Kiểm tra danh sách vai trò kiêm nhiệm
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
        addErr('basic', `Vai trò kiêm nhiệm #${lineNum}: Không được gán Admin hoặc Trưởng đơn vị tại mục kiêm nhiệm`);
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
        addErr('basic', `Vai trò kiêm nhiệm #${lineNum}: Không thể gán trùng Giảng viên ở cả Khoa và Bộ môn trực thuộc cùng một Khoa`);
      }
      seenRoleKeys.add(rowKey);
      if (row.ma_vai_tro === 'giang_vien' && row.don_vi_id) {
        seenLecturerDeptIds.push(String(row.don_vi_id));
      }
    });
  }

  let deptConsistencyError: string | null = null;
  if (validationErrors.length === 0) {
    const selectedDept = departments.find((d) => d.id === formData.don_vi_chinh_id);
    if (selectedDept) {
      if (primaryRole === 'bgh' && !isBghDept(selectedDept)) {
        deptConsistencyError = 'Cán bộ có vai trò Ban Giám Hiệu (BGH) bắt buộc phải thuộc đơn vị Ban Giám Hiệu.';
      } else if (['truong_khoa', 'pho_khoa'].includes(primaryRole) && selectedDept.loai_don_vi !== 'khoa') {
        deptConsistencyError = 'Trưởng Khoa / Phó Trưởng Khoa bắt buộc phải thuộc đơn vị cấp Khoa.';
      } else if (['truong_bo_mon', 'pho_bo_mon'].includes(primaryRole) && selectedDept.loai_don_vi !== 'bo_mon') {
        deptConsistencyError = 'Trưởng Bộ Môn / Phó Trưởng Bộ Môn bắt buộc phải thuộc đơn vị cấp Bộ Môn.';
      } else if (['truong_phong', 'pho_phong', 'tccb', 'dao_tao', 'ke_toan'].includes(primaryRole) && selectedDept.loai_don_vi !== 'phong_ban') {
        deptConsistencyError = 'Vai trò khối phòng ban / chức năng bắt buộc phải thuộc đơn vị cấp Phòng ban.';
      } else if (primaryRole === 'giang_vien' && !['khoa', 'bo_mon'].includes(selectedDept.loai_don_vi || '')) {
        deptConsistencyError = 'Giảng viên bắt buộc phải trực thuộc một Khoa hoặc Bộ Môn đào tạo.';
      } else if (primaryRole === 'admin' && (selectedDept.loai_don_vi === 'khoa' || selectedDept.loai_don_vi === 'bo_mon')) {
        deptConsistencyError = 'Quản trị viên hệ thống (Admin) phải thuộc Hội Đồng Trường hoặc các Ban chức năng NTU.';
      } else if (isBghDept(selectedDept) && !['bgh', 'admin'].includes(primaryRole)) {
        deptConsistencyError = 'Đơn vị Ban Giám Hiệu chỉ dành cho nhân sự thuộc Ban Giám Hiệu hoặc Quản trị viên cấp trường.';
      }
    }
  }

  return { validationErrors, firstErrorTab, deptConsistencyError };
}
