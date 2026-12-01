import React from 'react';
import { Building2, Camera, CheckCircle2, Edit3, Eye, Lock, Unlock } from 'lucide-react';
import { DepartmentItem, UserProfile } from '@/types/index';
import {
  EMPLOYMENT_STATUS_OPTIONS,
  StaffAvatar,
  formatNameAndTitle,
  getAcademicPrefix,
  getDepartmentName,
  getRoleMeta,
} from './nguoiDung.helpers';

interface DanhSachNguoiDungTableViewProps {
  paginatedUsers: UserProfile[];
  departments: DepartmentItem[];
  canEdit: boolean;
  canCreateOrDelete: boolean;
  canManageUserStatus: (emp: UserProfile) => boolean;
  onOpenDetail: (emp: UserProfile) => void;
  onOpenEdit: (emp: UserProfile) => void;
  onNavigateFaceRegister: () => void;
  onToggleActiveStatus: (emp: UserProfile) => void;
}

export const DanhSachNguoiDungTableView: React.FC<DanhSachNguoiDungTableViewProps> = ({
  paginatedUsers,
  departments,
  canEdit,
  canCreateOrDelete,
  canManageUserStatus,
  onOpenDetail,
  onOpenEdit,
  onNavigateFaceRegister,
  onToggleActiveStatus,
}) => (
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
        const staffCodeVal = emp.ma_can_bo || (emp.id ? `CB-${emp.id.slice(-4).toUpperCase()}` : '—');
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
            {/* Cột 1 */}
            <div className="w-full lg:w-auto min-w-0 flex items-center justify-between lg:justify-start gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <StaffAvatar user={emp} size="sm" />
                <div className="flex flex-col min-w-0 flex-1 leading-tight">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(emp)}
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

            {/* Cột 2 */}
            <div className="hidden lg:flex min-w-0 flex-col gap-0.5 leading-tight">
              <span className="text-xs font-mono font-semibold text-brand-600 dark:text-brand-400 tabular-nums truncate">
                {staffCodeVal}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate block font-normal" title={emp.email}>
                {emp.email}
              </span>
            </div>

            {/* Cột 3 */}
            <div className="w-full lg:w-auto min-w-0 flex flex-col gap-1 leading-tight">
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium text-xs max-w-full min-w-0" title={deptNameVal}>
                <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{deptNameVal}</span>
              </span>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold w-fit ${roleMeta.badgeClass}`}>
                {roleMeta.label}
              </span>
            </div>

            {/* Cột 4 */}
            <div className="hidden lg:flex min-w-0 flex-col gap-0.5 leading-tight">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                {academicPrefix || 'Cử nhân / Kỹ sư'} • {emp.loai_nhan_su === 'giang_vien' ? 'Giảng dạy' : 'Hành chính'}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums font-mono">
                Ngạch {emp.ngach_luong || 'V.07.01.03'} (HS {(emp.he_so_luong ?? 2.34).toFixed(2)})
              </span>
            </div>

            {/* Cột 5 */}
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

              <div className="lg:hidden flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onOpenDetail(emp)}
                  className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center"
                  title="Xem chi tiết"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onOpenEdit(emp)}
                    className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 text-brand-600 flex items-center justify-center"
                    title="Chỉnh sửa"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Cột 6 */}
            <div className="hidden lg:flex items-center justify-end gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenDetail(emp)}
                className="w-7 h-7 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center cursor-pointer"
                title="Xem hồ sơ chi tiết"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => onOpenEdit(emp)}
                  className="w-7 h-7 rounded-full text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors flex items-center justify-center cursor-pointer"
                  title="Chỉnh sửa hồ sơ & Tải ảnh đại diện"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}

              {canCreateOrDelete && (
                <button
                  type="button"
                  onClick={onNavigateFaceRegister}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                  title="Đăng ký / Chụp lại khuôn mặt 5 góc"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              )}

              {canManageUserStatus(emp) && (
                <button
                  type="button"
                  onClick={() => onToggleActiveStatus(emp)}
                  className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer ${
                    emp.kich_hoat === false
                      ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                  }`}
                  title={emp.kich_hoat === false ? 'Mở khóa tài khoản' : 'Khóa / Vô hiệu hóa tài khoản'}
                >
                  {emp.kich_hoat === false ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  </>
);
