import React from 'react';
import { ShieldCheck, Plus, Calendar, Trash2, AlertCircle, X } from 'lucide-react';
import {
  CreateUserPayload,
  DepartmentItem,
  UserRoleAssignmentPayload,
} from '../../../../types/index';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  isParentChildDeptConflict,
  getAllowedDeptsForSecondaryRole,
  inferRoleScope,
  getRoleMeta,
} from './nguoiDung.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
export interface RoleOptionItem {
  value: string;
  label: string;
  badgeClass: string;
}

interface PhanQuyenKiemNhiemFormProps {
  formData: CreateUserPayload & { kich_hoat?: boolean };
  departments: DepartmentItem[];
  secondaryRoleOptions: RoleOptionItem[];
  primaryRoleDelegated: boolean;
  setPrimaryRoleDelegated: React.Dispatch<React.SetStateAction<boolean>>;
  roleAssignments: UserRoleAssignmentPayload[];
  setRoleAssignments: React.Dispatch<React.SetStateAction<UserRoleAssignmentPayload[]>>;
  expandedRoleDateRows: Record<number, boolean>;
  setExpandedRoleDateRows: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  setRoleAssignmentsDirty: React.Dispatch<React.SetStateAction<boolean>>;
  onAddSecondaryRole: () => void;
}

export const PhanQuyenKiemNhiemForm: React.FC<PhanQuyenKiemNhiemFormProps> = ({
  formData,
  departments,
  secondaryRoleOptions,
  primaryRoleDelegated,
  setPrimaryRoleDelegated,
  roleAssignments,
  setRoleAssignments,
  expandedRoleDateRows,
  setExpandedRoleDateRows,
  setRoleAssignmentsDirty,
  onAddSecondaryRole,
}) => {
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
              primaryRoleDelegated ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-600'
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
                    <CustomSelect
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
                    </CustomSelect>

                    {isGlobalSecondary ? (
                      <div className="flex-1 h-9 px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center text-xs text-slate-500 dark:text-slate-400">
                        Toàn trường
                      </div>
                    ) : (
                      <CustomSelect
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
                      </CustomSelect>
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
                        title={
                          ra.den_ngay ? `Hiệu lực đến ${ra.den_ngay}` : 'Đặt ngày hết hiệu lực (tùy chọn)'
                        }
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
};
