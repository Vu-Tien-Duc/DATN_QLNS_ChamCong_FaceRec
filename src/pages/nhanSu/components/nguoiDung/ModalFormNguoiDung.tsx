import React from 'react';
import {
  Edit3,
  UserPlus,
  X,
  Mail,
  Phone,
  Trash2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  UserProfile,
  DepartmentItem,
  CreateUserPayload,
  UserRoleAssignmentPayload,
} from '../../../../types/index';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { HoSoBenTrai, ThanhTabHoSo } from '../../../../components/chung/HoSoBenTrai';
import { AnhBaoMat } from '../../../../components/chung/AnhBaoMat';
import { getInitials } from './nguoiDung.helpers';
import { RoleOptionItem } from './PhanQuyenKiemNhiemForm';
import { TabCoBanNguoiDung } from './TabCoBanNguoiDung';
import {
  TabHocHamBienCheNguoiDung,
  TabNgachLuongPhepNguoiDung,
} from './TabHocHamVaLuongNguoiDung';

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
                  Chuẩn hóa theo hồ sơ nhân sự Đại học Nguyễn Trãi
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
                      <strong className="font-bold">
                        Vui lòng kiểm tra và điền đầy đủ thông tin bắt buộc (kiểm tra cả 3 tab):
                      </strong>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5">
                        {formValidationErrors.map((errMsg, idx) => (
                          <li key={idx}>{errMsg}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {activeFormTab === 'basic' && (
                  <TabCoBanNguoiDung
                    editingUser={editingUser}
                    formData={formData}
                    setFormData={setFormData}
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
                    onRoleChange={onRoleChange}
                    onDepartmentChange={onDepartmentChange}
                    onAddSecondaryRole={onAddSecondaryRole}
                  />
                )}

                {activeFormTab === 'academic' && (
                  <TabHocHamBienCheNguoiDung formData={formData} setFormData={setFormData} />
                )}

                {activeFormTab === 'salary' && (
                  <TabNgachLuongPhepNguoiDung
                    editingUser={editingUser}
                    formData={formData}
                    setFormData={setFormData}
                  />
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
