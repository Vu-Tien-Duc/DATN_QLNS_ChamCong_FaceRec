import React from 'react';
import { Building2, ChevronDown, ChevronUp, Edit3 } from 'lucide-react';
import { UserProfile } from '@/types/index';
import { StaffAvatar, formatNameAndTitle, getRoleMeta } from './nguoiDung.helpers';

interface DepartmentGroup {
  deptName: string;
  members: UserProfile[];
  total: number;
  registeredCount: number;
  percent: number;
}

interface DanhSachNguoiDungDeptViewProps {
  departmentGroups: DepartmentGroup[];
  collapsedDepts: Record<string, boolean>;
  canEdit: boolean;
  onToggleDeptCollapse: (deptName: string) => void;
  onOpenDetail: (emp: UserProfile) => void;
  onOpenEdit: (emp: UserProfile) => void;
}

export const DanhSachNguoiDungDeptView: React.FC<DanhSachNguoiDungDeptViewProps> = ({
  departmentGroups,
  collapsedDepts,
  canEdit,
  onToggleDeptCollapse,
  onOpenDetail,
  onOpenEdit,
}) => (
  <div className="p-3 sm:p-4 space-y-4 bg-slate-50/50 dark:bg-slate-950/20">
    {departmentGroups.map((group) => {
      const isCollapsed = Boolean(collapsedDepts[group.deptName]);

      return (
        <div
          key={group.deptName}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden"
        >
          <div
            onClick={() => onToggleDeptCollapse(group.deptName)}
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
                const staffCodeVal = emp.ma_can_bo || (emp.id ? `CB-${emp.id.slice(-4).toUpperCase()}` : '—');
                const roleMeta = getRoleMeta(emp.vai_tro_chinh);

                return (
                  <div
                    key={emp.id}
                    className="p-3 sm:px-4 sm:py-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <StaffAvatar user={emp} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(emp)}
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
                        onClick={() => onOpenDetail(emp)}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        Chi tiết
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onOpenEdit(emp)}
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
);
