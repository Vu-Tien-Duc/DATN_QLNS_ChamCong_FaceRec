import React from 'react';
import {
  Edit3,
  UserPlus,
  X,
  Mail,
  Phone,
  Trash2,
  AlertCircle,
  ShieldCheck,
  Plus,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  AcademicRankType,
  DegreeType,
  StaffType,
  ContractType,
  EmploymentStatusType,
  GenderType,
  UserRoleAssignmentPayload,
} from '../../../../types/index';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { HoSoBenTrai, ThanhTabHoSo } from '../../../../components/chung/HoSoBenTrai';
import { AnhBaoMat } from '../../../../components/chung/AnhBaoMat';
import { DepartmentSelect } from '../../../../components/chung/ChonDonVi';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  ACADEMIC_RANK_OPTIONS,
  DEGREE_OPTIONS,
  STAFF_TYPE_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  SALARY_SCALE_PRESETS,
  isParentChildDeptConflict,
  getAllowedDeptsForSecondaryRole,
  inferRoleScope,
  getRoleMeta,
  getInitials,
} from './nguoiDung.helpers';

interface RoleOptionItem {
  value: string;
  label: string;
  badgeClass: string;
}

interface ModalFormNguoiDungProps {
  isOpen: boolean;
  editingUser: UserProfile | null;
  activeFormTab: 'basic' | 'academic' | 'salary';
  setActiveFormTab: (tab: 'basic' | 'academic' | 'salary') => void;
  formData: CreateUserPayload & { kich_hoat?: boolean };
  setFormData: React.Dispatch<React.SetStateAction<CreateUserPayload & { kich_hoat?: boolean }>>;
  formValidationErrors: string[];
  submitting: boolean;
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
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ModalFormNguoiDung: React.FC<ModalFormNguoiDungProps> = ({
  isOpen,
  editingUser,
  activeFormTab,
  setActiveFormTab,
  formData,
  setFormData,
  formValidationErrors,
  submitting,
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
  onClose,
  onSubmit,
}) => {
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
          {/* Modal Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-xs">
                {editingUser ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingUser ? 'Cập Nhật Hồ Sơ Cán Bộ / Giảng Viên' : 'Thêm Mới Cán Bộ / Giảng Viên'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chuẩn hóa theo CSDL Nhân sự Đại học v2.5
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-1 min-h-0 flex-col md:flex-row">
            {/* Cột trái: Ảnh đại diện mặc định / hiện tại & thông tin tóm tắt */}
            <HoSoBenTrai
              className="md:w-64 md:shrink-0 md:border-r border-b md:border-b-0 bg-slate-50/60 dark:bg-slate-900/80 max-h-56 md:max-h-none"
              anhDaiDien={
                <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-brand-500 to-indigo-600 text-white flex items-center justify-center font-bold text-2xl overflow-hidden shadow-md ring-4 ring-white dark:ring-slate-800">
                  {editingUser && formData.anh_dai_dien ? (
                    <AnhBaoMat
                      src={formData.anh_dai_dien}
                      alt={formData.ho_ten || 'Avatar'}
                      className="w-full h-full object-cover"
                      fallback={getInitials(formData.ho_ten || 'CB')}
                    />
                  ) : (
                    getInitials(formData.ho_ten || 'CB')
                  )}
                </div>
              }
              maCanBo={formData.ma_can_bo || (editingUser ? '' : 'MÃ MỚI')}
              trangThai={editingUser ? 'Đang cập nhật hồ sơ' : 'Thêm mới hồ sơ'}
              hoTen={formData.ho_ten || 'Cán bộ / Giảng viên'}
              lienHe={[
                { icon: <Mail className="w-3.5 h-3.5" />, text: formData.email || 'Chưa nhập email' },
                {
                  icon: <Phone className="w-3.5 h-3.5" />,
                  text: formData.so_dien_thoai || 'Chưa nhập số điện thoại',
                },
              ]}
              thaoTac={
                <div className="space-y-2 w-full">
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 text-center">
                    {editingUser
                      ? 'Ảnh đại diện do cán bộ tự cập nhật tại mục Hồ sơ cá nhân.'
                      : 'Ảnh đại diện khởi tạo mặc định. Cán bộ sẽ tự cập nhật tại Hồ sơ cá nhân.'}
                  </p>
                  {editingUser && canCreateOrDelete && formData.anh_dai_dien && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, anh_dai_dien: '' }));
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Đặt lại ảnh mặc định</span>
                    </button>
                  )}
                </div>
              }
            />

            {/* Cột phải: Tab + Form */}
            <div className="flex-1 min-w-0 flex flex-col min-h-0">
              <ThanhTabHoSo
                active={activeFormTab}
                onChange={(id) => setActiveFormTab(id as 'basic' | 'academic' | 'salary')}
                tabs={[
                  { id: 'basic', label: 'Thông tin cơ bản & Đơn vị' },
                  { id: 'academic', label: 'Học hàm, Học vị & Biên chế' },
                  { id: 'salary', label: 'Ngạch lương & Phép năm' },
                ]}
              />

              {/* Form Body */}
              <form noValidate onSubmit={onSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
                {formValidationErrors.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                    <div>
                      <strong className="font-bold">Vui lòng kiểm tra và điền đầy đủ thông tin bắt buộc (kiểm tra cả 3 tab):</strong>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5">
                        {formValidationErrors.map((errMsg, idx) => (
                          <li key={idx}>{errMsg}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {activeFormTab === 'basic' && (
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
                      <select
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
                      </select>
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
                          * Quản trị viên (Admin) có thể thuộc Hội Đồng Trường hoặc các Ban chức năng của NTU.
                        </p>
                      )}
                    </div>

                    {canCreateOrDelete && (() => {
                      const currentPrimaryRole = formData.vai_tro_chinh || 'giang_vien';
                      const isPrimaryDeputy = DEPUTY_DELEGATION_ROLES.has(currentPrimaryRole);

                      return (
                        <div className="sm:col-span-2 space-y-2.5">
                          {isPrimaryDeputy && (
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                                  Ủy quyền duyệt đơn thay Trưởng đơn vị
                                </p>
                                <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                                  Cho phép duyệt đơn nghỉ phép, đổi ca cấp 1 tại đơn vị khi Trưởng đơn vị vắng mặt.
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={primaryRoleDelegated}
                                onClick={() => {
                                  setPrimaryRoleDelegated((prev) => !prev);
                                  setRoleAssignmentsDirty(true);
                                }}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                  primaryRoleDelegated
                                    ? 'bg-brand-600'
                                    : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                    primaryRoleDelegated ? 'translate-x-4' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                            </div>
                          )}

                          {roleAssignments.length === 0 ? (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
                              <div className="flex items-center gap-2 min-w-0">
                                <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  Chức vụ kiêm nhiệm (nếu cán bộ đảm nhiệm thêm vai trò khác)
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={onAddSecondaryRole}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Kiêm nhiệm chức vụ khác</span>
                              </button>
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <ShieldCheck className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                    Chức vụ kiêm nhiệm ({roleAssignments.length})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={onAddSecondaryRole}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Thêm</span>
                                </button>
                              </div>

                              <div className="space-y-2">
                                {roleAssignments.map((ra, rIdx) => {
                                  const isGlobalSecondary = GLOBAL_SCOPE_ROLES.has(ra.ma_vai_tro);
                                  const isDeputySecondary = DEPUTY_DELEGATION_ROLES.has(ra.ma_vai_tro);
                                  const otherLecturerDeptIds = [
                                    ...(formData.vai_tro_chinh === 'giang_vien' && formData.don_vi_chinh_id
                                      ? [String(formData.don_vi_chinh_id)]
                                      : []),
                                    ...roleAssignments
                                      .filter((other, oIdx) => oIdx !== rIdx && other.ma_vai_tro === 'giang_vien' && other.don_vi_id)
                                      .map((other) => String(other.don_vi_id)),
                                  ];
                                  const hasParentChildLecturerConflict =
                                    ra.ma_vai_tro === 'giang_vien' &&
                                    Boolean(ra.don_vi_id) &&
                                    otherLecturerDeptIds.some((otherId) =>
                                      isParentChildDeptConflict(ra.don_vi_id, otherId, departments)
                                    );
                                  const rawAllowedDepts = getAllowedDeptsForSecondaryRole(ra.ma_vai_tro, departments);
                                  const allowedDepts =
                                    ra.ma_vai_tro === 'giang_vien'
                                      ? rawAllowedDepts.filter((d) => {
                                          if (String(d.id) === String(ra.don_vi_id || '')) return true;
                                          if (otherLecturerDeptIds.includes(String(d.id))) return false;
                                          return !otherLecturerDeptIds.some((otherId) =>
                                            isParentChildDeptConflict(d.id, otherId, departments)
                                          );
                                        })
                                      : rawAllowedDepts;
                                  const isLegacyOption = !secondaryRoleOptions.some((o) => o.value === ra.ma_vai_tro);
                                  const legacyMeta = isLegacyOption ? getRoleMeta(ra.ma_vai_tro) : null;
                                  const showDateRow = Boolean(expandedRoleDateRows[rIdx] || ra.den_ngay);

                                  return (
                                    <div
                                      key={rIdx}
                                      className={`p-2.5 rounded-lg bg-white dark:bg-slate-900 border space-y-2 ${
                                        hasParentChildLecturerConflict
                                          ? 'border-rose-300 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/20'
                                          : 'border-slate-200/90 dark:border-slate-700'
                                      }`}
                                    >
                                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                        <select
                                          aria-label="Chức vụ kiêm nhiệm"
                                          value={ra.ma_vai_tro}
                                          onChange={(e) => {
                                            const nextRole = e.target.value;
                                            const nextIsGlobal = GLOBAL_SCOPE_ROLES.has(nextRole);
                                            const baseAllowedDepts = getAllowedDeptsForSecondaryRole(nextRole, departments);
                                            const nextAllowedDepts =
                                              nextRole === 'giang_vien'
                                                ? baseAllowedDepts.filter(
                                                    (d) =>
                                                      !otherLecturerDeptIds.includes(String(d.id)) &&
                                                      !otherLecturerDeptIds.some((otherId) =>
                                                        isParentChildDeptConflict(d.id, otherId, departments)
                                                      )
                                                  )
                                                : baseAllowedDepts;
                                            setRoleAssignments((prev) =>
                                              prev.map((item, idx) => {
                                                if (idx !== rIdx) return item;
                                                const keepCurrentDept =
                                                  !nextIsGlobal &&
                                                  item.don_vi_id &&
                                                  nextAllowedDepts.some((d) => String(d.id) === String(item.don_vi_id));
                                                const nextDeptId = nextIsGlobal
                                                  ? null
                                                  : keepCurrentDept
                                                    ? item.don_vi_id
                                                    : nextAllowedDepts[0]?.id || null;
                                                return {
                                                  ...item,
                                                  ma_vai_tro: nextRole,
                                                  don_vi_id: nextDeptId,
                                                  pham_vi: inferRoleScope(nextRole, nextDeptId, departments),
                                                  duoc_uy_quyen: DEPUTY_DELEGATION_ROLES.has(nextRole)
                                                    ? Boolean(item.duoc_uy_quyen)
                                                    : false,
                                                };
                                              })
                                            );
                                            setRoleAssignmentsDirty(true);
                                          }}
                                          className="w-full sm:w-[44%] h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                                        >
                                          {isLegacyOption && legacyMeta && (
                                            <option value={ra.ma_vai_tro} disabled>
                                              {legacyMeta.label} (Vui lòng đổi hoặc xóa)
                                            </option>
                                          )}
                                          {secondaryRoleOptions.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                              {opt.label}
                                            </option>
                                          ))}
                                        </select>

                                        {isGlobalSecondary ? (
                                          <div className="flex-1 h-9 px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center text-xs text-slate-500 dark:text-slate-400">
                                            Toàn trường
                                          </div>
                                        ) : (
                                          <select
                                            aria-label="Đơn vị kiêm nhiệm"
                                            value={ra.don_vi_id || ''}
                                            onChange={(e) => {
                                              const nextDept = e.target.value || null;
                                              setRoleAssignments((prev) =>
                                                prev.map((item, idx) =>
                                                  idx === rIdx
                                                    ? {
                                                        ...item,
                                                        don_vi_id: nextDept,
                                                        pham_vi: inferRoleScope(item.ma_vai_tro, nextDept, departments),
                                                      }
                                                    : item
                                                )
                                              );
                                              setRoleAssignmentsDirty(true);
                                            }}
                                            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                                          >
                                            <option value="">-- Chọn đơn vị --</option>
                                            {allowedDepts.map((d) => (
                                              <option key={d.id} value={d.id}>
                                                {d.ten_phong_ban}
                                              </option>
                                            ))}
                                          </select>
                                        )}

                                        <div className="flex items-center justify-end gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedRoleDateRows((prev) => ({
                                                ...prev,
                                                [rIdx]: !showDateRow,
                                              }))
                                            }
                                            title={ra.den_ngay ? `Hiệu lực đến ${ra.den_ngay}` : 'Đặt ngày hết hiệu lực (tùy chọn)'}
                                            className={`inline-flex items-center gap-1 h-9 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                              showDateRow
                                                ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300'
                                                : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                                            }`}
                                          >
                                            <Calendar className="w-3.5 h-3.5" />
                                            <span className="hidden sm:inline">{ra.den_ngay ? 'Có hạn' : 'Đặt hạn'}</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => {
                                              setRoleAssignments((prev) => prev.filter((_, idx) => idx !== rIdx));
                                              setExpandedRoleDateRows((prev) => {
                                                const next: Record<number, boolean> = {};
                                                Object.entries(prev).forEach(([k, v]) => {
                                                  const idxNum = Number(k);
                                                  if (idxNum < rIdx) next[idxNum] = v;
                                                  else if (idxNum > rIdx) next[idxNum - 1] = v;
                                                });
                                                return next;
                                              });
                                              setRoleAssignmentsDirty(true);
                                            }}
                                            title="Xóa chức vụ kiêm nhiệm"
                                            className="h-9 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>

                                      {hasParentChildLecturerConflict && (
                                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                          <span>
                                            Trùng phạm vi Khoa – Bộ môn trực thuộc với vai trò Giảng viên khác. Hãy chọn Khoa khác hoặc xóa dòng này.
                                          </span>
                                        </p>
                                      )}

                                      {(isDeputySecondary || showDateRow) && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                          {isDeputySecondary ? (
                                            <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer select-none">
                                              <input
                                                type="checkbox"
                                                checked={Boolean(ra.duoc_uy_quyen)}
                                                onChange={(e) => {
                                                  const checked = e.target.checked;
                                                  setRoleAssignments((prev) =>
                                                    prev.map((item, idx) =>
                                                      idx === rIdx ? { ...item, duoc_uy_quyen: checked } : item
                                                    )
                                                  );
                                                  setRoleAssignmentsDirty(true);
                                                }}
                                                className="w-3.5 h-3.5 rounded text-brand-600 focus:ring-brand-500"
                                              />
                                              <span>Ủy quyền duyệt đơn thay Trưởng đơn vị</span>
                                            </label>
                                          ) : (
                                            <span />
                                          )}

                                          {showDateRow && (
                                            <div className="flex items-center gap-1.5">
                                              <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                                Hiệu lực đến:
                                              </span>
                                              <input
                                                type="date"
                                                min={ra.tu_ngay || undefined}
                                                value={ra.den_ngay || ''}
                                                onChange={(e) => {
                                                  const nextEnd = e.target.value || null;
                                                  setRoleAssignments((prev) =>
                                                    prev.map((item, idx) =>
                                                      idx === rIdx ? { ...item, den_ngay: nextEnd } : item
                                                    )
                                                  );
                                                  setRoleAssignmentsDirty(true);
                                                }}
                                                className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
                                              />
                                              {ra.den_ngay && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setRoleAssignments((prev) =>
                                                      prev.map((item, idx) =>
                                                        idx === rIdx ? { ...item, den_ngay: null } : item
                                                      )
                                                    );
                                                    setExpandedRoleDateRows((prev) => ({ ...prev, [rIdx]: false }));
                                                    setRoleAssignmentsDirty(true);
                                                  }}
                                                  title="Xóa ngày hết hạn (vô thời hạn)"
                                                  className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                                >
                                                  <X className="w-3 h-3" />
                                                </button>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Giới tính
                      </label>
                      <select
                        value={formData.gioi_tinh}
                        onChange={(e) => setFormData({ ...formData, gioi_tinh: e.target.value as GenderType })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        <option value="nam">Nam</option>
                        <option value="nu">Nữ</option>
                        <option value="khac">Khác</option>
                      </select>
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
                )}

                {activeFormTab === 'academic' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Học hàm (Academic Rank)
                      </label>
                      <select
                        value={formData.hoc_ham}
                        onChange={(e) => setFormData({ ...formData, hoc_ham: e.target.value as AcademicRankType })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {ACADEMIC_RANK_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Học vị chuyên môn (Degree)
                      </label>
                      <select
                        value={formData.hoc_vi}
                        onChange={(e) => setFormData({ ...formData, hoc_vi: e.target.value as DegreeType })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {DEGREE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Phân loại ngạch nhân sự
                      </label>
                      <select
                        value={formData.loai_nhan_su}
                        onChange={(e) => setFormData({ ...formData, loai_nhan_su: e.target.value as StaffType })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {STAFF_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Loại hợp đồng lao động
                      </label>
                      <select
                        value={formData.loai_hop_dong}
                        onChange={(e) => {
                          const nextContract = e.target.value as ContractType;
                          const isVisiting = nextContract === 'thinh_giang' || nextContract === 'hop_dong_vu_viec';
                          setFormData({
                            ...formData,
                            loai_hop_dong: nextContract,
                            he_so_luong: isVisiting ? 0 : (Number(formData.he_so_luong) <= 0 ? 2.34 : formData.he_so_luong),
                          });
                        }}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {CONTRACT_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Trạng thái công tác
                      </label>
                      <select
                        value={formData.trang_thai_lam_viec}
                        onChange={(e) =>
                          setFormData({ ...formData, trang_thai_lam_viec: e.target.value as EmploymentStatusType })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Ngày vào trường công tác <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={formData.ngay_vao_lam || ''}
                        onChange={(e) => setFormData({ ...formData, ngay_vao_lam: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Ngày bắt đầu giảng dạy
                        {(formData.loai_nhan_su === 'giang_vien' ||
                          ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(
                            formData.vai_tro_chinh || ''
                          )) && <span className="text-rose-500"> *</span>}
                      </label>
                      <input
                        type="date"
                        value={formData.ngay_bat_dau_giang_day || ''}
                        onChange={(e) => setFormData({ ...formData, ngay_bat_dau_giang_day: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Ngày hết hạn hợp đồng
                        {['ban_thoi_gian', 'thinh_giang', 'hop_dong_vu_viec'].includes(formData.loai_hop_dong || '') && (
                          <span className="text-rose-500"> *</span>
                        )}
                      </label>
                      <input
                        type="date"
                        value={formData.ngay_het_han_hop_dong || ''}
                        onChange={(e) => setFormData({ ...formData, ngay_het_han_hop_dong: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Địa chỉ thường trú / Liên hệ <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.dia_chi || ''}
                        onChange={(e) => setFormData({ ...formData, dia_chi: e.target.value })}
                        placeholder="Số nhà, đường, quận/huyện, tỉnh/thành..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>
                  </div>
                )}

                {activeFormTab === 'salary' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Mã ngạch viên chức / giảng viên (Chọn nhanh)
                      </label>
                      <select
                        value={formData.ngach_luong}
                        onChange={(e) => {
                          const preset = SALARY_SCALE_PRESETS.find((p) => p.code === e.target.value);
                          setFormData({
                            ...formData,
                            ngach_luong: e.target.value,
                            he_so_luong: preset ? preset.defaultCoeff : formData.he_so_luong,
                          });
                        }}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {SALARY_SCALE_PRESETS.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Hệ số lương hiện hưởng <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="30"
                        value={formData.he_so_luong}
                        onChange={(e) => setFormData({ ...formData, he_so_luong: Number(e.target.value) })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Số người phụ thuộc (Giảm trừ thuế TNCN)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={formData.so_nguoi_phu_thuoc}
                        onChange={(e) => setFormData({ ...formData, so_nguoi_phu_thuoc: Number(e.target.value) })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Quỹ nghỉ phép năm định mức (Ngày/năm)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="45"
                        value={formData.han_muc_phep_nam}
                        onChange={(e) => setFormData({ ...formData, han_muc_phep_nam: Number(e.target.value) })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Mã số thuế cá nhân
                      </label>
                      <input
                        type="text"
                        value={formData.ma_so_thue || ''}
                        onChange={(e) => setFormData({ ...formData, ma_so_thue: e.target.value })}
                        placeholder="VD: 8123456789"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Số tài khoản ngân hàng
                      </label>
                      <input
                        type="text"
                        value={formData.so_tai_khoan_ngan_hang || ''}
                        onChange={(e) => setFormData({ ...formData, so_tai_khoan_ngan_hang: e.target.value })}
                        placeholder="VD: 1903..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Tên ngân hàng
                      </label>
                      <input
                        type="text"
                        value={formData.ten_ngan_hang || ''}
                        onChange={(e) => setFormData({ ...formData, ten_ngan_hang: e.target.value })}
                        placeholder="VD: Vietcombank, BIDV, Techcombank..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Chi nhánh ngân hàng
                      </label>
                      <input
                        type="text"
                        value={formData.chi_nhanh_ngan_hang || ''}
                        onChange={(e) => setFormData({ ...formData, chi_nhanh_ngan_hang: e.target.value })}
                        placeholder="VD: Chi nhánh Hà Nội"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    {editingUser && (
                      <div className="flex items-center pt-5">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData.kich_hoat !== false}
                            onChange={(e) => setFormData({ ...formData, kich_hoat: e.target.checked })}
                            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Cho phép tài khoản đăng nhập hệ thống
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Modal */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-400">
                    Mẹo: Bạn có thể chuyển qua lại giữa 3 tab trước khi nhấn Lưu.
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>{editingUser ? 'Lưu Cập Nhật' : 'Tạo Hồ Sơ Cán Bộ'}</span>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
};
