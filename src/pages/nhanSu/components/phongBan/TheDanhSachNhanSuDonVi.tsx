import React from 'react';
import {
  Lock,
  RefreshCw,
  ScanFace,
  Search,
  Users as UsersIcon,
} from 'lucide-react';
import { DepartmentItem, UserProfile } from '../../../../types';
import { Card, CardContent } from '../../../../components/chung/TheThongTin';
import { Button } from '../../../../components/chung/NutBam';
import { UserAvatar } from '../../../../components/chung/AnhDaiDienNguoiDung';
import {
  DepartmentAggregateStats,
  DeptMembersCacheEntry,
  getRoleDisplayLabel,
  isActiveStaff,
  splitNameAndTitle,
} from './phongBan.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface ClassifiedMember {
  user: UserProfile;
  primaryDeptId: string;
  isOfficial: boolean;
}

interface DanhSachNhanSuDonViCardProps {
  activeDepartment: DepartmentItem;
  agg: DepartmentAggregateStats;
  childDepartments: DepartmentItem[];
  deptNameMap: Map<string, string>;
  canFetchUsers: boolean;
  membersEntry: DeptMembersCacheEntry;
  officialActiveCount: number;
  concurrentActiveCount: number;
  filteredMembers: ClassifiedMember[];
  subDeptFilter: string;
  setSubDeptFilter: (val: string) => void;
  staffSearchQuery: string;
  setStaffSearchQuery: (val: string) => void;
  staffStatusFilter: 'active' | 'all';
  setStaffStatusFilter: (val: 'active' | 'all') => void;
  staffFaceFilter: 'all' | 'registered' | 'unregistered';
  setStaffFaceFilter: (val: 'all' | 'registered' | 'unregistered') => void;
  onManageUsers: () => void;
  onSelectMember: (member: UserProfile) => void;
  onRetryLoadMembers: (deptId: string) => void;
}

export const DanhSachNhanSuDonViCard: React.FC<DanhSachNhanSuDonViCardProps> = ({
  activeDepartment,
  agg,
  childDepartments,
  deptNameMap,
  canFetchUsers,
  membersEntry,
  officialActiveCount,
  concurrentActiveCount,
  filteredMembers,
  subDeptFilter,
  setSubDeptFilter,
  staffSearchQuery,
  setStaffSearchQuery,
  staffStatusFilter,
  setStaffStatusFilter,
  staffFaceFilter,
  setStaffFaceFilter,
  onManageUsers,
  onSelectMember,
  onRetryLoadMembers,
}) => (
  <Card className="border-slate-200/80 dark:border-slate-800/80 shadow-xs rounded-2xl">
    <CardContent className="p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
            <UsersIcon className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            {activeDepartment.loai_don_vi === 'khoa'
              ? `Danh Sách Nhân Sự Toàn Khoa (${agg.totalMembers})`
              : `Nhân Sự Trực Thuộc (${agg.totalMembers})`}
          </h4>
          {membersEntry.status === 'loaded' && concurrentActiveCount > 0 && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              {officialActiveCount} nhân sự chính thức • {concurrentActiveCount} cán bộ kiêm nhiệm
            </p>
          )}
        </div>
        {canFetchUsers && (
          <Button
            variant="outline"
            size="sm"
            className="text-xs self-start sm:self-auto"
            onClick={onManageUsers}
          >
            Quản lý / Điều chuyển nhân sự
          </Button>
        )}
      </div>

      {!canFetchUsers ? (
        <div className="p-5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 text-center space-y-1">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Đơn vị hiện có {agg.totalMembers} cán bộ, giảng viên đang hoạt động.
          </p>
          <p className="text-[11px] text-slate-400">
            Danh sách hồ sơ chi tiết chỉ hiển thị cho Ban Giám Hiệu, TCCB, Đào tạo và Lãnh đạo đơn vị.
          </p>
        </div>
      ) : membersEntry.status === 'loading' || membersEntry.status === 'idle' ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
          <RefreshCw className="w-4 h-4 animate-spin text-brand-500" />
          Đang tải danh sách nhân sự đơn vị...
        </div>
      ) : membersEntry.status === 'forbidden' ? (
        <div className="p-5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 flex flex-col items-center text-center gap-1.5">
          <Lock className="w-5 h-5 text-slate-400" />
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Bạn chỉ có quyền xem chi tiết nhân sự thuộc đơn vị quản lý.
          </p>
          <p className="text-[11px] text-slate-400">
            Tổng sĩ số đang hoạt động tại đơn vị này: {agg.totalMembers} nhân sự.
          </p>
        </div>
      ) : membersEntry.status === 'error' ? (
        <div className="p-5 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900 flex flex-col items-center gap-2 text-center">
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {membersEntry.errorMessage || 'Không thể tải danh sách nhân sự.'}
          </p>
          <Button variant="outline" size="sm" onClick={() => onRetryLoadMembers(activeDepartment.id)}>
            Thử lại
          </Button>
        </div>
      ) : (
        <>
          {activeDepartment.loai_don_vi === 'khoa' &&
            (childDepartments.length > 0 || concurrentActiveCount > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL', label: `Toàn Khoa (${agg.totalMembers})` },
                  { id: 'DIRECT', label: `Trực thuộc Khoa (${agg.directMembers})` },
                  ...childDepartments.map((bm) => ({
                    id: bm.id,
                    label: `${bm.ten_phong_ban} (${bm.so_luong_thanh_vien ?? 0})`,
                  })),
                  ...(concurrentActiveCount > 0
                    ? [{ id: 'CONCURRENT', label: `Kiêm nhiệm (${concurrentActiveCount})` }]
                    : []),
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSubDeptFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      subDeptFilter === tab.id
                        ? 'bg-brand-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={staffSearchQuery}
                onChange={(e) => setStaffSearchQuery(e.target.value)}
                placeholder="Tìm tên, mã cán bộ, email..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <CustomSelect
              value={staffStatusFilter}
              onChange={(e) => setStaffStatusFilter(e.target.value as 'active' | 'all')}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <option value="active">Đang hoạt động</option>
              <option value="all">Tất cả (gồm đã khóa)</option>
            </CustomSelect>
            <CustomSelect
              value={staffFaceFilter}
              onChange={(e) =>
                setStaffFaceFilter(e.target.value as 'all' | 'registered' | 'unregistered')
              }
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <option value="all">Tất cả Face ID</option>
              <option value="registered">Đã đăng ký Face ID</option>
              <option value="unregistered">Chưa đăng ký Face ID</option>
            </CustomSelect>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="py-8 text-center rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
              Không có nhân sự nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-2xl overflow-hidden">
              {filteredMembers.map(({ user: member, primaryDeptId, isOfficial }) => {
                const { cleanName } = splitNameAndTitle(member.ho_ten);
                const active = isActiveStaff(member);
                const memberDeptName =
                  member.ten_phong_ban ||
                  member.don_vi_chinh?.ten_phong_ban ||
                  deptNameMap.get(primaryDeptId) ||
                  '';
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onSelectMember(member)}
                    className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                      !active ? 'opacity-65 bg-slate-50/40 dark:bg-slate-950/30' : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        user={member}
                        name={member.ho_ten}
                        avatarUrl={member.anh_dai_dien}
                        staffCode={member.ma_can_bo || member.id}
                        size="sm"
                        shape="circle"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {cleanName}
                          </span>
                          {member.ma_can_bo && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                              {member.ma_can_bo}
                            </span>
                          )}
                          {!isOfficial && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-semibold">
                              Kiêm nhiệm
                            </span>
                          )}
                          {!active && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-semibold">
                              Đã khóa
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {getRoleDisplayLabel(member.vai_tro_chinh)}
                          {activeDepartment.loai_don_vi === 'khoa' && memberDeptName
                            ? ` • ${memberDeptName}`
                            : ''}
                          {member.email ? ` • ${member.email}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          member.da_dang_ky_face
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        <ScanFace className="w-3 h-3" />
                        {member.da_dang_ky_face ? 'Face ID' : 'Chưa ĐK'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </CardContent>
  </Card>
);
