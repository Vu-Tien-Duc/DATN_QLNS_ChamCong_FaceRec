import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  GraduationCap,
  Layers,
  Plus,
  Users as UsersIcon,
} from 'lucide-react';
import { DepartmentItem, DepartmentType } from '../../../../types';
import { Card, CardContent } from '../../../../components/chung/TheThongTin';
import { Button } from '../../../../components/chung/NutBam';
import {
  DepartmentAggregateStats,
  isBghDepartmentName,
  splitNameAndTitle,
} from './phongBan.helpers';

interface TongQuanCoCauDonViProps {
  departments: DepartmentItem[];
  faculties: DepartmentItem[];
  functionalDepts: DepartmentItem[];
  unassignedUnits: DepartmentItem[];
  totalCampusStaff: number;
  isAdmin: boolean;
  getAggregateStats: (dept: DepartmentItem) => DepartmentAggregateStats;
  onSelectNode: (nodeId: string) => void;
  onOpenCreate: (presetType: DepartmentType, presetParentId?: string) => void;
}

export const TongQuanCoCauDonVi: React.FC<TongQuanCoCauDonViProps> = ({
  departments,
  faculties,
  functionalDepts,
  unassignedUnits,
  totalCampusStaff,
  isAdmin,
  getAggregateStats,
  onSelectNode,
  onOpenCreate,
}) => (
  <div className="lg:col-span-8 p-4 sm:p-6 space-y-5 min-w-0">
    {/* Banner Ban Giám Hiệu */}
    <Card className="border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
      <CardContent className="p-5 sm:p-6 bg-gradient-to-br from-brand-50/70 via-white to-slate-50/60 dark:from-brand-950/30 dark:via-slate-900 dark:to-slate-950 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Cơ Cấu Tổ Chức Trường Đại Học Nguyễn Trãi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tổng số <strong>{totalCampusStaff}</strong> cán bộ/giảng viên đang hoạt động trực thuộc các đơn vị ({departments.length} đơn vị).
              </p>
            </div>
          </div>
          {isAdmin && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => onOpenCreate('khoa')}
            >
              Thêm Khoa mới
            </Button>
          )}
        </div>

        {unassignedUnits.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Đơn vị chưa bổ nhiệm Trưởng đơn vị ({unassignedUnits.length})
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {unassignedUnits.slice(0, 8).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onSelectNode(u.id)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:border-amber-400 transition-colors cursor-pointer"
                >
                  {u.ten_phong_ban}
                </button>
              ))}
              {unassignedUnits.length > 8 && (
                <span className="px-2 py-1 text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                  +{unassignedUnits.length - 8} đơn vị khác
                </span>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>

    {/* Lưới Khối Khoa Đào Tạo */}
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
          <GraduationCap className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          Khối Khoa Đào Tạo ({faculties.length})
        </h3>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onOpenCreate('khoa')}
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm Khoa
          </button>
        )}
      </div>
      {faculties.length === 0 ? (
        <div className="p-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          Chưa có Khoa đào tạo nào.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {faculties.map((f) => {
            const agg = getAggregateStats(f);
            const mgrName = f.truong_don_vi?.ho_ten ? splitNameAndTitle(f.truong_don_vi.ho_ten).cleanName : null;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectNode(f.id)}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-400 dark:hover:border-brand-700 hover:shadow-sm transition-all text-left space-y-2.5 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 truncate">
                      {f.ten_phong_ban}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {mgrName ? `Trưởng Khoa: ${mgrName}` : 'Chưa bổ nhiệm Trưởng Khoa'}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-brand-500 shrink-0 mt-0.5 transition-transform group-hover:translate-x-0.5" />
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                    <UsersIcon className="w-3.5 h-3.5 text-brand-500" />
                    {agg.totalMembers} nhân sự
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-indigo-500" />
                    {agg.childCount} bộ môn
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                    {agg.totalSubjects} môn
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>

    {/* Lưới Khối Phòng Ban Chức Năng */}
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
          <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Khối Phòng Ban Chức Năng ({functionalDepts.length})
        </h3>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onOpenCreate('phong_ban')}
            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm Phòng ban
          </button>
        )}
      </div>
      {functionalDepts.length === 0 ? (
        <div className="p-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          Chưa có Phòng ban chức năng nào.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {functionalDepts.map((pb) => {
            const mgrName = pb.truong_don_vi?.ho_ten ? splitNameAndTitle(pb.truong_don_vi.ho_ten).cleanName : null;
            const leaderLabel = isBghDepartmentName(pb.ten_phong_ban) ? 'Người đứng đầu' : 'Trưởng phòng';
            return (
              <button
                key={pb.id}
                type="button"
                onClick={() => onSelectNode(pb.id)}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-400 dark:hover:border-emerald-700 hover:shadow-sm transition-all text-left space-y-2 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 truncate">
                      {pb.ten_phong_ban}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {mgrName ? `${leaderLabel}: ${mgrName}` : `Chưa gán ${leaderLabel.toLowerCase()}`}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0">
                    {pb.so_luong_thanh_vien ?? 0} NS
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  </div>
);
