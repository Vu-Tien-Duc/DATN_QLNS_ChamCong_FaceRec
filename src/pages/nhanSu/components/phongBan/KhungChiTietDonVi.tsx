import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Compass,
  Edit,
  ExternalLink,
  GraduationCap,
  Layers,
  Mail,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  Users as UsersIcon,
} from 'lucide-react';
import { DepartmentItem, DepartmentType, UserProfile } from '../../../../types';
import { Card, CardContent } from '../../../../components/chung/TheThongTin';
import { Button } from '../../../../components/chung/NutBam';
import { Badge } from '../../../../components/chung/NhanTrangThai';
import { UserAvatar } from '../../../../components/chung/AnhDaiDienNguoiDung';
import {
  DepartmentAggregateStats,
  DeptMembersCacheEntry,
  UNIT_TYPE_META,
  getDeptManagerId,
  getDeptParentId,
  getUnitDeputyMeta,
  getUnitLeaderTitle,
  getUserPrimaryDeptId,
  isActiveStaff,
  splitNameAndTitle,
} from './phongBan.helpers';
import { TongQuanCoCauDonVi } from './TongQuanCoCauDonVi';
import { DanhSachNhanSuDonViCard } from './TheDanhSachNhanSuDonVi';

interface ChiTietDonViPanelProps {
  selectedNodeId: string;
  activeDepartment: DepartmentItem | null;
  departments: DepartmentItem[];
  faculties: DepartmentItem[];
  functionalDepts: DepartmentItem[];
  childrenByFacultyId: Record<string, DepartmentItem[]>;
  totalCampusStaff: number;
  isAdmin: boolean;
  canFetchUsers: boolean;
  membersEntry: DeptMembersCacheEntry;
  getAggregateStats: (dept: DepartmentItem) => DepartmentAggregateStats;
  onSelectNode: (nodeId: string) => void;
  onOpenCreate: (presetType: DepartmentType, presetParentId?: string) => void;
  onOpenEdit: (dept: DepartmentItem, e?: React.MouseEvent) => void;
  onOpenDelete: (dept: DepartmentItem) => void;
  onSelectMember: (member: UserProfile) => void;
  onRetryLoadMembers: (deptId: string) => void;
}

export const ChiTietDonViPanel: React.FC<ChiTietDonViPanelProps> = ({
  selectedNodeId,
  activeDepartment,
  departments,
  faculties,
  functionalDepts,
  childrenByFacultyId,
  totalCampusStaff,
  isAdmin,
  canFetchUsers,
  membersEntry,
  getAggregateStats,
  onSelectNode,
  onOpenCreate,
  onOpenEdit,
  onOpenDelete,
  onSelectMember,
  onRetryLoadMembers,
}) => {
  const navigate = useNavigate();
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [staffFaceFilter, setStaffFaceFilter] = useState<'all' | 'registered' | 'unregistered'>('all');
  const [staffStatusFilter, setStaffStatusFilter] = useState<'active' | 'all'>('active');
  const [subDeptFilter, setSubDeptFilter] = useState<string>('ALL');

  useEffect(() => {
    setStaffSearchQuery('');
    setStaffFaceFilter('all');
    setStaffStatusFilter('active');
    setSubDeptFilter('ALL');
  }, [selectedNodeId]);

  const unassignedUnits = useMemo(
    () => departments.filter((d) => !getDeptManagerId(d)),
    [departments]
  );

  const deptNameMap = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => map.set(d.id, d.ten_phong_ban));
    return map;
  }, [departments]);

  const childDepartments = useMemo(() => {
    if (!activeDepartment || activeDepartment.loai_don_vi !== 'khoa') return [];
    return childrenByFacultyId[activeDepartment.id] || [];
  }, [activeDepartment, childrenByFacultyId]);

  const officialDeptIdSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeDepartment) return set;
    set.add(activeDepartment.id);
    childDepartments.forEach((c) => set.add(c.id));
    return set;
  }, [activeDepartment, childDepartments]);

  const classifiedMembers = useMemo(() => {
    const raw = membersEntry.users || [];
    return raw.map((u) => {
      const primaryDeptId = getUserPrimaryDeptId(u);
      const isOfficial = Boolean(primaryDeptId && officialDeptIdSet.has(primaryDeptId));
      return { user: u, primaryDeptId, isOfficial };
    });
  }, [membersEntry.users, officialDeptIdSet]);

  const officialActiveCount = useMemo(
    () => classifiedMembers.filter((m) => m.isOfficial && isActiveStaff(m.user)).length,
    [classifiedMembers]
  );

  const concurrentActiveCount = useMemo(
    () => classifiedMembers.filter((m) => !m.isOfficial && isActiveStaff(m.user)).length,
    [classifiedMembers]
  );

  const deputyMeta = useMemo(
    () =>
      activeDepartment
        ? getUnitDeputyMeta(activeDepartment.loai_don_vi, activeDepartment.ten_phong_ban)
        : null,
    [activeDepartment]
  );

  const deputyLeaders = useMemo(() => {
    if (!activeDepartment || !deputyMeta) {
      return [] as Array<{ user: UserProfile; isDelegated: boolean }>;
    }
    const todayKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const activeDeptId = String(activeDepartment.id);
    const list: Array<{ user: UserProfile; isDelegated: boolean }> = [];

    for (const { user, primaryDeptId } of classifiedMembers) {
      if (!isActiveStaff(user)) continue;
      const roleRows = Array.isArray(user.danh_sach_vai_tro) ? user.danh_sach_vai_tro : [];
      const matchingRoleRow = roleRows.find((r: any) => {
        if (!r || String(r.ma_vai_tro || '').toLowerCase().trim() !== deputyMeta.role) return false;
        const rowDeptId = r.don_vi_id ? String(r.don_vi_id) : primaryDeptId;
        if (rowDeptId !== activeDeptId) return false;
        const start = r.tu_ngay ? String(r.tu_ngay).slice(0, 10) : null;
        const end = r.den_ngay ? String(r.den_ngay).slice(0, 10) : null;
        if (start && start > todayKey) return false;
        if (end && end < todayKey) return false;
        return true;
      });
      const isPrimaryDeputy =
        String(user.vai_tro_chinh || '').toLowerCase().trim() === deputyMeta.role &&
        primaryDeptId === activeDeptId;

      if (matchingRoleRow || isPrimaryDeputy) {
        list.push({
          user,
          isDelegated: Boolean((matchingRoleRow as any)?.duoc_uy_quyen),
        });
      }
    }
    return list.sort((a, b) => (a.user.ho_ten || '').localeCompare(b.user.ho_ten || '', 'vi'));
  }, [activeDepartment, deputyMeta, classifiedMembers]);

  const filteredMembers = useMemo(() => {
    const q = staffSearchQuery.toLowerCase().trim();
    return classifiedMembers.filter(({ user, primaryDeptId, isOfficial }) => {
      if (staffStatusFilter === 'active' && !isActiveStaff(user)) return false;
      if (staffFaceFilter === 'registered' && !user.da_dang_ky_face) return false;
      if (staffFaceFilter === 'unregistered' && user.da_dang_ky_face) return false;

      if (activeDepartment?.loai_don_vi === 'khoa' && subDeptFilter !== 'ALL') {
        if (subDeptFilter === 'CONCURRENT') {
          if (isOfficial) return false;
        } else if (subDeptFilter === 'DIRECT') {
          if (primaryDeptId !== activeDepartment.id) return false;
        } else {
          if (primaryDeptId !== subDeptFilter) return false;
        }
      }

      if (q) {
        const name = (user.ho_ten || '').toLowerCase();
        const code = (user.ma_can_bo || '').toLowerCase();
        const email = (user.email || '').toLowerCase();
        if (!name.includes(q) && !code.includes(q) && !email.includes(q)) return false;
      }
      return true;
    });
  }, [classifiedMembers, staffStatusFilter, staffFaceFilter, staffSearchQuery, activeDepartment, subDeptFilter]);

  if (!activeDepartment || selectedNodeId === 'ROOT_BGH') {
    return (
      <TongQuanCoCauDonVi
        departments={departments}
        faculties={faculties}
        functionalDepts={functionalDepts}
        unassignedUnits={unassignedUnits}
        totalCampusStaff={totalCampusStaff}
        isAdmin={isAdmin}
        getAggregateStats={getAggregateStats}
        onSelectNode={onSelectNode}
        onOpenCreate={onOpenCreate}
      />
    );
  }

  const agg = getAggregateStats(activeDepartment);
  const parentId = getDeptParentId(activeDepartment);
  const parentDeptName =
    activeDepartment.don_vi_cha?.ten_phong_ban || (parentId ? deptNameMap.get(parentId) : '') || '';
  const managerRef = activeDepartment.truong_don_vi || null;
  const lat = activeDepartment.vi_do ?? activeDepartment.toa_do?.vi_do ?? null;
  const lng = activeDepartment.kinh_do ?? activeDepartment.toa_do?.kinh_do ?? null;
  const hasGps = lat !== null && lng !== null;

  const handleOpenManagerProfile = () => {
    if (!managerRef) return;
    const foundFull = membersEntry.users.find((u) => String(u.id) === String(managerRef.id));
    if (foundFull) {
      onSelectMember(foundFull);
      return;
    }
    onSelectMember({
      id: managerRef.id,
      ho_ten: managerRef.ho_ten,
      email: managerRef.email || '',
      ma_can_bo: managerRef.ma_can_bo || '',
      vai_tro_chinh: managerRef.vai_tro_chinh || 'giang_vien',
      anh_dai_dien: managerRef.anh_dai_dien || null,
      ten_phong_ban: activeDepartment.ten_phong_ban,
      kich_hoat: managerRef.kich_hoat !== false,
      da_dang_ky_face: false,
    });
  };

  return (
    <div className="lg:col-span-8 p-4 sm:p-6 space-y-5 min-w-0">
      {/* 1. Header Đơn vị + Breadcrumb + Nút thao tác */}
      <Card className="border-slate-200/80 dark:border-slate-800/80 shadow-xs rounded-2xl">
        <CardContent className="p-5 space-y-3.5">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
            <button
              type="button"
              onClick={() => onSelectNode('ROOT_BGH')}
              className="hover:text-brand-600 dark:hover:text-brand-400 font-medium cursor-pointer"
            >
              Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự
            </button>
            {activeDepartment.loai_don_vi === 'bo_mon' && parentId && (
              <>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => onSelectNode(parentId)}
                  className="hover:text-brand-600 dark:hover:text-brand-400 font-medium cursor-pointer"
                >
                  {parentDeptName || 'Khoa chủ quản'}
                </button>
              </>
            )}
            <span>/</span>
            <span className="text-slate-600 dark:text-slate-300 font-semibold">
              {activeDepartment.ten_phong_ban}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                  activeDepartment.loai_don_vi === 'khoa'
                    ? 'bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 ring-4 ring-brand-500/10'
                    : activeDepartment.loai_don_vi === 'bo_mon'
                      ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400 ring-4 ring-indigo-500/10'
                      : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 ring-4 ring-emerald-500/10'
                }`}
              >
                {activeDepartment.loai_don_vi === 'khoa' ? (
                  <GraduationCap className="w-6 h-6" />
                ) : activeDepartment.loai_don_vi === 'bo_mon' ? (
                  <Layers className="w-6 h-6" />
                ) : (
                  <Briefcase className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                    {activeDepartment.ten_phong_ban}
                  </h2>
                  <Badge variant={UNIT_TYPE_META[activeDepartment.loai_don_vi]?.badgeVariant || 'info'} size="sm">
                    {UNIT_TYPE_META[activeDepartment.loai_don_vi]?.label || activeDepartment.loai_don_vi}
                  </Badge>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200">{agg.totalMembers}</strong> nhân sự đang hoạt động
                  </span>
                  {activeDepartment.loai_don_vi === 'khoa' && (
                    <span>
                      • <strong className="text-slate-700 dark:text-slate-200">{agg.childCount}</strong> bộ môn
                    </span>
                  )}
                  {(activeDepartment.loai_don_vi === 'khoa' || activeDepartment.loai_don_vi === 'bo_mon') && (
                    <span>
                      • <strong className="text-slate-700 dark:text-slate-200">{agg.totalSubjects}</strong> môn học
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {activeDepartment.loai_don_vi === 'khoa' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    leftIcon={<Plus className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
                    onClick={() => onOpenCreate('bo_mon', activeDepartment.id)}
                  >
                    Thêm Bộ Môn
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  leftIcon={<Edit className="w-3.5 h-3.5 text-brand-600" />}
                  onClick={(e) => onOpenEdit(activeDepartment, e)}
                >
                  Sửa
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  className="text-xs"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => onOpenDelete(activeDepartment)}
                >
                  Xóa
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Hai thẻ thông tin: Lãnh đạo phụ trách & Geofence GPS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-slate-200/80 dark:border-slate-800/80 shadow-xs rounded-2xl">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                {getUnitLeaderTitle(activeDepartment.loai_don_vi, activeDepartment.ten_phong_ban)}
              </span>
              {isAdmin && managerRef && (
                <button
                  type="button"
                  onClick={(e) => onOpenEdit(activeDepartment, e)}
                  className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                >
                  Đổi / Miễn nhiệm
                </button>
              )}
            </div>

            {managerRef ? (
              (() => {
                const { cleanName, title } = splitNameAndTitle(managerRef.ho_ten);
                return (
                  <button
                    type="button"
                    onClick={handleOpenManagerProfile}
                    className="w-full flex items-center gap-3.5 pt-1 text-left rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1.5 -m-1.5 transition-colors cursor-pointer"
                  >
                    <UserAvatar
                      user={managerRef}
                      name={managerRef.ho_ten}
                      avatarUrl={managerRef.anh_dai_dien}
                      staffCode={managerRef.ma_can_bo || managerRef.id}
                      size="md"
                      shape="circle"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {cleanName}
                      </h4>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        {managerRef.ma_can_bo && (
                          <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold">
                            {managerRef.ma_can_bo}
                          </span>
                        )}
                        {title && <span className="truncate">{title}</span>}
                      </div>
                      {managerRef.email && (
                        <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                          <Mail className="w-3 h-3 shrink-0" /> {managerRef.email}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })()
            ) : (
              <div className="py-3 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400 italic flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 opacity-50" />
                  Chưa bổ nhiệm lãnh đạo
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={(e) => onOpenEdit(activeDepartment, e)}
                    className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer shrink-0"
                  >
                    Bổ nhiệm ngay
                  </button>
                )}
              </div>
            )}

            {deputyMeta && (
              <div className="pt-3 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <UsersIcon className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                    {deputyMeta.title}
                    {deputyLeaders.length > 0 && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {deputyLeaders.length}
                      </span>
                    )}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => navigate('/nguoi-dung')}
                      className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                    >
                      Phân công / Ủy quyền
                    </button>
                  )}
                </div>

                {deputyLeaders.length > 0 ? (
                  <div className="space-y-1.5">
                    {deputyLeaders.map(({ user: depUser, isDelegated }) => {
                      const { cleanName, title } = splitNameAndTitle(depUser.ho_ten);
                      return (
                        <button
                          key={depUser.id}
                          type="button"
                          onClick={() => onSelectMember(depUser)}
                          className="w-full flex items-center gap-3 text-left rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1.5 -m-1.5 transition-colors cursor-pointer"
                        >
                          <UserAvatar
                            user={depUser}
                            name={depUser.ho_ten}
                            avatarUrl={depUser.anh_dai_dien}
                            staffCode={depUser.ma_can_bo || depUser.id}
                            size="sm"
                            shape="circle"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {cleanName}
                              </span>
                              {isDelegated && (
                                <span
                                  title="Được ủy quyền duyệt đơn cấp 1 & xếp lịch/môn học thay Trưởng đơn vị"
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800"
                                >
                                  <ShieldCheck className="w-2.5 h-2.5" /> Ủy quyền
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {depUser.ma_can_bo && (
                                <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded text-[10px] font-semibold">
                                  {depUser.ma_can_bo}
                                </span>
                              )}
                              {title && <span className="truncate">{title}</span>}
                              {depUser.email && (
                                <span className="text-slate-400 truncate inline-flex items-center gap-1">
                                  <Mail className="w-2.5 h-2.5 shrink-0" /> {depUser.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    {membersEntry.status === 'loading'
                      ? 'Đang tải danh sách lãnh đạo...'
                      : `Chưa có ${deputyMeta.title} được phân công.`}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 dark:border-slate-800/80 shadow-xs rounded-2xl">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Tọa Độ Geofence
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                Bán kính: {activeDepartment.ban_kinh_met || 200}m
              </span>
            </div>

            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold truncate">
                    {hasGps
                      ? `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`
                      : 'Kế thừa tọa độ mặc định của trường'}
                  </span>
                </span>
                {hasGps && (
                  <a
                    href={`https://www.google.com/maps?q=${lat},${lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    Bản đồ <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {hasGps
                  ? `Phạm vi điểm danh hợp lệ trong bán kính ${activeDepartment.ban_kinh_met || 200}m quanh tọa độ riêng của đơn vị.`
                  : 'Đơn vị chưa thiết lập tọa độ riêng, hệ thống tự động áp dụng cấu hình Geofence khuôn viên trường.'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. Bộ môn trực thuộc (nếu là Khoa) */}
      {activeDepartment.loai_don_vi === 'khoa' && (
        <Card className="border-slate-200/80 dark:border-slate-800/80 shadow-xs rounded-2xl">
          <CardContent className="p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-indigo-500" />
                Bộ Môn Chuyên Môn Trực Thuộc ({childDepartments.length})
              </h4>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenCreate('bo_mon', activeDepartment.id)}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm Bộ môn
                </button>
              )}
            </div>

            {childDepartments.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-3 text-center bg-slate-50/50 dark:bg-slate-800/30 rounded-xl">
                Khoa này chưa có bộ môn trực thuộc nào.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {childDepartments.map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => onSelectNode(bm.id)}
                    className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/60 hover:shadow-2xs transition-all text-left space-y-2 cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                      {bm.ten_phong_ban}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {bm.truong_don_vi?.ho_ten
                        ? `TBM: ${splitNameAndTitle(bm.truong_don_vi.ho_ten).cleanName}`
                        : 'Chưa có Trưởng BM'}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span>{bm.so_luong_thanh_vien ?? 0} nhân sự</span>
                      <span>{bm.so_luong_mon_hoc ?? 0} môn</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. Danh sách Nhân sự trực thuộc */}
      <DanhSachNhanSuDonViCard
        activeDepartment={activeDepartment}
        agg={agg}
        childDepartments={childDepartments}
        deptNameMap={deptNameMap}
        canFetchUsers={canFetchUsers}
        membersEntry={membersEntry}
        officialActiveCount={officialActiveCount}
        concurrentActiveCount={concurrentActiveCount}
        filteredMembers={filteredMembers}
        subDeptFilter={subDeptFilter}
        setSubDeptFilter={setSubDeptFilter}
        staffSearchQuery={staffSearchQuery}
        setStaffSearchQuery={setStaffSearchQuery}
        staffStatusFilter={staffStatusFilter}
        setStaffStatusFilter={setStaffStatusFilter}
        staffFaceFilter={staffFaceFilter}
        setStaffFaceFilter={setStaffFaceFilter}
        onManageUsers={() => navigate('/nguoi-dung')}
        onSelectMember={onSelectMember}
        onRetryLoadMembers={onRetryLoadMembers}
      />
    </div>
  );
};
