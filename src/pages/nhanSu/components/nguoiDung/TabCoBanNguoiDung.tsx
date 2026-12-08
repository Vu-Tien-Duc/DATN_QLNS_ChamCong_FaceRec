import React from 'react';
import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  GenderType,
  UserRoleAssignmentPayload,
} from '../../../../types/index';
import { DepartmentSelect } from '../../../../components/chung/ChonDonVi';
import { PhanQuyenKiemNhiemForm, RoleOptionItem } from './PhanQuyenKiemNhiemForm';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface TabCoBanNguoiDungProps {
  editingUser: UserProfile | null;
  formData: CreateUserPayload & { kich_hoat?: boolean };
  setFormData: React.Dispatch<React.SetStateAction<CreateUserPayload & { kich_hoat?: boolean }>>;
  canCreateOrDelete: boolean;
  isUnitLeaderViewer: boolean;
  departments: DepartmentItem[];
  availableRoleOptions: RoleOptionItem[];
  secondaryRoleOptions: RoleOptionItem[];
  primaryRoleDelegated: boolean;
  setPrimaryRoleDelegated: React.Dispatch<React.SetStateAction<boolean>>;
  roleAssignments: UserRoleAssignmentPayload[];
  setRoleAssignments: React.Dispatch<React.SetStateAction<UserRoleAssignmentPayload[]>>;
  expandedRoleDateRows: Record<number, boolean>;
  setExpandedRoleDateRows: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  setRoleAssignmentsDirty: React.Dispatch<React.SetStateAction<boolean>>;
  onRoleChange: (newRole: string) => void;
  onDepartmentChange: (deptId: string) => void;
  onAddSecondaryRole: () => void;
}

export const TabCoBanNguoiDung: React.FC<TabCoBanNguoiDungProps> = ({
  editingUser,
  formData,
  setFormData,
  canCreateOrDelete,
  isUnitLeaderViewer,
  departments,
  availableRoleOptions,
  secondaryRoleOptions,
  primaryRoleDelegated,
  setPrimaryRoleDelegated,
  roleAssignments,
  setRoleAssignments,
  expandedRoleDateRows,
  setExpandedRoleDateRows,
  setRoleAssignmentsDirty,
  onRoleChange,
  onDepartmentChange,
  onAddSecondaryRole,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <div className="sm:col-span-2">
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Họ và tên đầy đủ <span className="text-rose-500">*</span>
      </label>
      <input
        type="text"
        required
        value={formData.ho_ten}
        onChange={(e) => setFormData({ ...formData, ho_ten: e.target.value })}
        placeholder="VD: TS. Nguyễn Văn Minh"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Mã cán bộ / giảng viên <span className="text-rose-500">*</span>
      </label>
      <input
        type="text"
        required
        value={formData.ma_can_bo}
        onChange={(e) => setFormData({ ...formData, ma_can_bo: e.target.value.toUpperCase() })}
        placeholder="VD: GV005, TK003"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Email công vụ (.edu.vn) <span className="text-rose-500">*</span>
      </label>
      <input
        type="email"
        required
        value={formData.email}
        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
        placeholder="ten.donvi@university.edu.vn"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        {editingUser ? 'Đổi mật khẩu mới (Để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo *'}
      </label>
      <input
        type="password"
        required={!editingUser}
        value={formData.mat_khau}
        onChange={(e) => setFormData({ ...formData, mat_khau: e.target.value })}
        placeholder={editingUser ? '••••••••' : 'Tối thiểu 6 ký tự'}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Số điện thoại liên hệ <span className="text-rose-500">*</span>
      </label>
      <input
        type="text"
        value={formData.so_dien_thoai || ''}
        onChange={(e) => setFormData({ ...formData, so_dien_thoai: e.target.value })}
        placeholder="VD: 0912345678"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Vai trò hệ thống (RBAC) <span className="text-rose-500">*</span>
      </label>
      <CustomSelect
        value={formData.vai_tro_chinh}
        onChange={(e) => onRoleChange(e.target.value)}
        disabled={isUnitLeaderViewer}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {availableRoleOptions.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Khoa / Bộ môn / Phòng ban <span className="text-rose-500">*</span>
      </label>
      <DepartmentSelect
        departments={departments}
        value={formData.don_vi_chinh_id}
        onChange={onDepartmentChange}
        role={formData.vai_tro_chinh}
        disabled={isUnitLeaderViewer || formData.vai_tro_chinh === 'bgh'}
        required
      />
      {formData.vai_tro_chinh === 'bgh' && (
        <p className="text-[11px] text-purple-600 dark:text-purple-400 mt-1">
          * Cán bộ Ban Giám Hiệu (BGH) được tự động cố định tại Hội Đồng Trường & Ban Giám Hiệu.
        </p>
      )}
      {formData.vai_tro_chinh === 'admin' && (
        <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-1">
          * Quản trị viên (Admin) có thể thuộc Hội đồng quản trị hoặc đơn vị chức năng.
        </p>
      )}
    </div>

    {canCreateOrDelete && (
      <PhanQuyenKiemNhiemForm
        formData={formData}
        departments={departments}
        secondaryRoleOptions={secondaryRoleOptions}
        primaryRoleDelegated={primaryRoleDelegated}
        setPrimaryRoleDelegated={setPrimaryRoleDelegated}
        roleAssignments={roleAssignments}
        setRoleAssignments={setRoleAssignments}
        expandedRoleDateRows={expandedRoleDateRows}
        setExpandedRoleDateRows={setExpandedRoleDateRows}
        setRoleAssignmentsDirty={setRoleAssignmentsDirty}
        onAddSecondaryRole={onAddSecondaryRole}
      />
    )}

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Giới tính
      </label>
      <CustomSelect
        value={formData.gioi_tinh}
        onChange={(e) => setFormData({ ...formData, gioi_tinh: e.target.value as GenderType })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        <option value="nam">Nam</option>
        <option value="nu">Nữ</option>
        <option value="khac">Khác</option>
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Ngày sinh <span className="text-rose-500">*</span>
      </label>
      <input
        type="date"
        value={formData.ngay_sinh || ''}
        onChange={(e) => setFormData({ ...formData, ngay_sinh: e.target.value })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Số CCCD / CMND <span className="text-rose-500">*</span>
      </label>
      <input
        type="text"
        value={formData.so_cccd || ''}
        onChange={(e) => setFormData({ ...formData, so_cccd: e.target.value })}
        placeholder="VD: 001201012345"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Chức vụ / Chức danh <span className="text-rose-500">*</span>
      </label>
      <input
        type="text"
        value={formData.chuc_vu || ''}
        onChange={(e) => setFormData({ ...formData, chuc_vu: e.target.value })}
        placeholder="VD: Giảng viên chính, Trưởng bộ môn..."
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>
  </div>
);
