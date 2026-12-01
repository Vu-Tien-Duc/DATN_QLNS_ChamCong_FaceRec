import React from 'react';
import { Building2, CheckCircle2, Edit3, Eye, Mail } from 'lucide-react';
import { DepartmentItem, UserProfile } from '@/types/index';
import {
  EMPLOYMENT_STATUS_OPTIONS,
  StaffAvatar,
  formatNameAndTitle,
  getDepartmentName,
  getRoleMeta,
} from './nguoiDung.helpers';

interface DanhSachNguoiDungGridViewProps {
  paginatedUsers: UserProfile[];
  departments: DepartmentItem[];
  canEdit: boolean;
  onOpenDetail: (emp: UserProfile) => void;
  onOpenEdit: (emp: UserProfile) => void;
}

export const DanhSachNguoiDungGridView: React.FC<DanhSachNguoiDungGridViewProps> = ({
  paginatedUsers,
  departments,
  canEdit,
  onOpenDetail,
  onOpenEdit,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 p-3.5 sm:p-4 bg-slate-50/50 dark:bg-slate-950/20">
    {paginatedUsers.map((emp) => {
      const isRegistered = Boolean(emp.da_dang_ky_face);
      const parsed = formatNameAndTitle(emp.ho_ten || '');
      const staffCodeVal = emp.ma_can_bo || (emp.id ? `CB-${emp.id.slice(-4).toUpperCase()}` : '—');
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
                <StaffAvatar user={emp} size="lg" />
                <div className="min-w-0">
                  <h4
                    onClick={() => onOpenDetail(emp)}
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
              onClick={() => onOpenDetail(emp)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>Hồ sơ</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onOpenEdit(emp)}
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
);
