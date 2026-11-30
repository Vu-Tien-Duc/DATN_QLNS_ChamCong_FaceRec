import React from 'react';
import {
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Mail,
  RefreshCw,
  ScanFace,
  Trash2,
} from 'lucide-react';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { DepartmentItem } from '../../../components/chung/ChonDonVi';
import { formatNameAndTitle, getEmpDepartmentName } from './dangKyKhuonMat.helpers';

// =============================================================================
// TYPES & PROPS
// =============================================================================

export interface DepartmentGroupItem {
  deptName: string;
  members: any[];
  registeredCount: number;
  total: number;
  percent: number;
}

export interface DanhSachNhanSuKhuonMatViewsProps {
  viewMode: 'table' | 'grid' | 'compact' | 'department';
  paginatedEmployees: any[];
  paginatedDepartmentGroups: DepartmentGroupItem[];
  collapsedDepts: Record<string, boolean>;
  authUserId?: string;
  departments: DepartmentItem[];
  onToggleDeptCollapse: (deptName: string) => void;
  onOpenEmployeeDetail: (emp: any) => void;
  onOpenEmployeeEnroll: (emp: any) => void;
  onDeleteEmployeeFace: (id: string, name: string) => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

export const DanhSachNhanSuKhuonMatViews: React.FC<DanhSachNhanSuKhuonMatViewsProps> = ({
  viewMode,
  paginatedEmployees,
  paginatedDepartmentGroups,
  collapsedDepts,
  authUserId,
  departments,
  onToggleDeptCollapse,
  onOpenEmployeeDetail,
  onOpenEmployeeEnroll,
  onDeleteEmployeeFace,
}) => {
  if (viewMode === 'table') {
    return (
      /* ── CHẾ ĐỘ 1: BẢNG CHI TIẾT 4 CỘT CHUẨN ── */
      <>
        {/* Header Bảng: 4 Cột Tinh Gọn */}
        <div className="hidden sm:grid grid-cols-[1.65fr_1.15fr_1.1fr_195px] gap-4 px-5 py-2.5 bg-slate-50/70 dark:bg-slate-850/60 border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider items-center select-none">
          <div className="min-w-0">Cán bộ / Giảng viên</div>
          <div className="min-w-0">Khoa / Đơn vị</div>
          <div className="min-w-0">Trạng thái</div>
          <div className="text-right">Thao tác</div>
        </div>

        {/* Body Danh Sách */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {paginatedEmployees.map((emp) => {
            const empId = emp.id;
            const isRegistered = Boolean(emp.da_dang_ky_face);
            const parsed = formatNameAndTitle(emp.ho_ten || '');
            const staffCodeVal = emp.ma_can_bo || (empId ? `CB-${empId.slice(-4).toUpperCase()}` : '—');
            const deptNameVal = getEmpDepartmentName(emp, departments);
            const registeredDateLabel = emp.ngay_dang_ky_face
              ? `Đăng ký ${new Date(emp.ngay_dang_ky_face).toLocaleDateString('vi-VN')}`
              : emp.so_luong_mau
                ? `Đã lưu ${emp.so_luong_mau} góc mẫu`
                : 'Sẵn sàng điểm danh · 512D';

            return (
              <div
                key={empId}
                className={`px-4 py-2.5 sm:px-5 sm:py-2.5 transition-colors flex flex-col sm:grid sm:grid-cols-[1.65fr_1.15fr_1.1fr_195px] gap-2.5 sm:gap-4 items-start sm:items-center w-full min-w-0 ${
                  !isRegistered
                    ? 'bg-amber-50/45 dark:bg-amber-950/15 hover:bg-amber-50/70 dark:hover:bg-amber-950/25'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                }`}
              >
                {/* Cột 1: Cán bộ / Giảng viên (Gộp Mã CB · Email gọn gàng) */}
                <div className="w-full sm:w-auto min-w-0 flex items-center gap-2.5">
                  <UserAvatar
                    name={emp.ho_ten}
                    avatarUrl={emp.anh_dai_dien}
                    staffCode={emp.ma_can_bo || empId}
                    size="sm"
                    shape="circle"
                  />
                  <div className="flex flex-col min-w-0 flex-1 leading-tight">
                    <span
                      className="font-semibold text-slate-800 dark:text-slate-100 text-xs truncate block"
                      title={parsed.name}
                    >
                      {parsed.name}
                    </span>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                      <span className="font-mono font-semibold text-brand-600 dark:text-brand-400 shrink-0 tabular-nums">
                        {staffCodeVal}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="truncate" title={emp.email}>
                        {emp.email || '--'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Cột 2: Khoa / Đơn vị */}
                <div className="w-full sm:w-auto min-w-0">
                  <span
                    className="text-xs text-slate-600 dark:text-slate-300 font-normal truncate block"
                    title={deptNameVal}
                  >
                    {deptNameVal}
                  </span>
                </div>

                {/* Cột 3: Trạng thái + Chi tiết thật */}
                <div className="w-full sm:w-auto min-w-0 flex items-center justify-between sm:block">
                  <div className="flex flex-col items-start">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                        isRegistered
                          ? 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100/85 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {isRegistered ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Đã có Face ID</span>
                        </>
                      ) : (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 dark:bg-amber-400 shrink-0" />
                          <span>Chưa đăng ký</span>
                        </>
                      )}
                    </span>
                    <span className="text-[10.5px] text-slate-400 dark:text-slate-500 mt-0.5 truncate max-w-full">
                      {isRegistered ? registeredDateLabel : 'Chưa có dữ liệu khuôn mặt'}
                    </span>
                  </div>

                  {/* Mobile Actions */}
                  <div className="sm:hidden flex items-center gap-1.5 shrink-0">
                    {authUserId && String(emp.id) === String(authUserId) ? (
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetail(emp)}
                        className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 text-[11px] font-medium inline-flex items-center gap-1"
                        title="Hồ sơ cá nhân (chỉ cấp trên thao tác)"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Chi tiết</span>
                      </button>
                    ) : isRegistered ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeEnroll(emp)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Chụp lại</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDetail(emp)}
                          className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 inline-flex items-center justify-center"
                          title="Xem chi tiết"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEmployeeFace(emp.id, emp.ho_ten)}
                          className="w-7 h-7 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-500 inline-flex items-center justify-center"
                          title="Xóa mẫu khuôn mặt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeEnroll(emp)}
                        className="h-7 px-3 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs"
                      >
                        <ScanFace className="w-3.5 h-3.5" />
                        <span>Đăng ký</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Cột 4: Thao tác (Desktop) */}
                <div className="hidden sm:flex items-center justify-end gap-1.5 shrink-0">
                  {authUserId && String(emp.id) === String(authUserId) ? (
                    <>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 px-2">Hồ sơ cá nhân</span>
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetail(emp)}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 transition-colors inline-flex items-center justify-center cursor-pointer shrink-0 shadow-2xs"
                        title="Xem chi tiết hồ sơ sinh trắc học"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : isRegistered ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeEnroll(emp)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                        title="Chụp lại mẫu khuôn mặt đa góc"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span>Chụp lại</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetail(emp)}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 transition-colors inline-flex items-center justify-center cursor-pointer shrink-0 shadow-2xs"
                        title="Xem chi tiết hồ sơ sinh trắc học"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteEmployeeFace(emp.id, emp.ho_ten)}
                        className="w-8 h-8 rounded-lg border border-rose-200/90 dark:border-rose-800/60 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 hover:text-rose-600 transition-colors inline-flex items-center justify-center cursor-pointer shrink-0 shadow-2xs"
                        title="Xóa mẫu khuôn mặt theo NĐ 13/2023"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeEnroll(emp)}
                      className="h-8 px-3.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                    >
                      <ScanFace className="w-3.5 h-3.5 shrink-0" />
                      <span>Đăng ký Face ID</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (viewMode === 'grid') {
    return (
      /* ── CHẾ ĐỘ 2: THẺ LƯỚI TRỰC QUAN (CARD GRID VIEW) ── */
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 p-3.5 sm:p-4 bg-slate-50/50 dark:bg-slate-950/20">
        {paginatedEmployees.map((emp) => {
          const empId = emp.id;
          const isRegistered = Boolean(emp.da_dang_ky_face);
          const parsed = formatNameAndTitle(emp.ho_ten || '');
          const staffCodeVal = emp.ma_can_bo || (empId ? `CB-${empId.slice(-4).toUpperCase()}` : '—');
          const deptNameVal = getEmpDepartmentName(emp, departments);

          return (
            <div
              key={empId}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs hover:shadow-md hover:border-brand-300 dark:hover:border-brand-700 transition-all flex flex-col justify-between group relative overflow-hidden"
            >
              <div>
                {/* Top Header Card */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      name={emp.ho_ten}
                      avatarUrl={emp.anh_dai_dien}
                      staffCode={emp.ma_can_bo || empId}
                      size="lg"
                      shape="circle"
                    />
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate" title={parsed.name}>
                        {parsed.name}
                      </h4>
                      {parsed.title ? (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate" title={parsed.title}>
                          {parsed.title}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 italic">Cán bộ cơ hữu</p>
                      )}
                    </div>
                  </div>

                  {/* Trạng thái Face ID Badge */}
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-flex items-center gap-1 ${
                      isRegistered
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {isRegistered ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Đã có</span>
                      </>
                    ) : (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                        <span>Chưa có</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Chi tiết thông tin */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">Mã CB:</span>
                    <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200/60 dark:border-slate-700/60">
                      {staffCodeVal}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0" title={deptNameVal}>
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-[11px] truncate">{deptNameVal}</span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0" title={emp.email}>
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{emp.email}</span>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenEmployeeDetail(emp)}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-2xs shrink-0"
                  title="Xem chi tiết hồ sơ sinh trắc học"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                {authUserId && String(emp.id) === String(authUserId) ? (
                  <span className="flex-1 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 py-1.5">
                    Hồ sơ cá nhân (cấp trên quản lý)
                  </span>
                ) : isRegistered ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeEnroll(emp)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-2xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                      <span>Chụp lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEmployeeFace(emp.id, emp.ho_ten)}
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 dark:hover:border-rose-800 transition-all cursor-pointer shadow-2xs"
                      title="Xóa mẫu khuôn mặt theo NĐ 13/2023"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenEmployeeEnroll(emp)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/50 dark:hover:bg-brand-900/60 border border-brand-200/80 dark:border-brand-800/70 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                  >
                    <Camera className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                    <span>Đăng ký Face ID</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (viewMode === 'compact') {
    return (
      /* ── CHẾ ĐỘ 3: TINH GỌN SIÊU TỐC (COMPACT VIEW) ── */
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {paginatedEmployees.map((emp) => {
          const empId = emp.id;
          const isRegistered = Boolean(emp.da_dang_ky_face);
          const parsed = formatNameAndTitle(emp.ho_ten || '');
          const staffCodeVal = emp.ma_can_bo || (empId ? `CB-${empId.slice(-4).toUpperCase()}` : '—');
          const deptNameVal = getEmpDepartmentName(emp, departments);

          return (
            <div
              key={empId}
              className="px-3.5 py-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3 text-xs"
            >
              {/* Bên trái: Avatar nhỏ, Tên, Mã, Đơn vị */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <UserAvatar
                  name={emp.ho_ten}
                  avatarUrl={emp.anh_dai_dien}
                  staffCode={emp.ma_can_bo || empId}
                  size="xs"
                  shape="circle"
                />

                <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                  <span className="font-bold text-slate-900 dark:text-white truncate max-w-[160px] sm:max-w-[220px]" title={parsed.name}>
                    {parsed.name}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/70 shrink-0">
                    {staffCodeVal}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100/70 dark:bg-slate-800/60 px-2 py-0.5 rounded-md truncate max-w-[180px]" title={deptNameVal}>
                    <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{deptNameVal}</span>
                  </span>
                </div>
              </div>

              {/* Bên phải: Trạng thái Face ID & Cụm nút compact */}
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${
                    isRegistered
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isRegistered ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <span className="hidden sm:inline">{isRegistered ? 'Đã có Face ID' : 'Chưa đăng ký'}</span>
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenEmployeeDetail(emp)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Xem chi tiết hồ sơ sinh trắc học"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  {authUserId && String(emp.id) === String(authUserId) ? (
                    <span className="text-[11px] text-slate-400 px-1.5">Cá nhân</span>
                  ) : isRegistered ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeEnroll(emp)}
                        className="p-1.5 rounded-lg text-slate-600 hover:text-brand-600 hover:bg-brand-50 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Chụp lại Face ID"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEmployeeFace(emp.id, emp.ho_ten)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        title="Xóa mẫu khuôn mặt"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeEnroll(emp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 transition-colors cursor-pointer"
                    >
                      <Camera className="w-3 h-3 text-brand-600" />
                      <span>Đăng ký</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    /* ── CHẾ ĐỘ 4: PHÂN NHÓM THEO KHOA / ĐƠN VỊ (DEPARTMENT GROUPS) ── */
    <div className="p-3 sm:p-4 space-y-4 bg-slate-50/50 dark:bg-slate-950/20">
      {paginatedDepartmentGroups.map((group) => {
        const isCollapsed = Boolean(collapsedDepts[group.deptName]);

        return (
          <div
            key={group.deptName}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden"
          >
            {/* Header Nhóm Đơn Vị (Accordion) */}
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
                    {group.total} nhân sự • {group.registeredCount} đã đăng ký ({group.percent}%)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {/* Mini Progress Bar */}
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

            {/* Nội dung danh sách nhân sự của đơn vị */}
            {!isCollapsed && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {group.members.map((emp) => {
                  const empId = emp.id;
                  const isRegistered = Boolean(emp.da_dang_ky_face);
                  const parsed = formatNameAndTitle(emp.ho_ten || '');
                  const staffCodeVal = emp.ma_can_bo || (empId ? `CB-${empId.slice(-4).toUpperCase()}` : '—');

                  return (
                    <div
                      key={empId}
                      className="p-3 sm:px-4 sm:py-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <UserAvatar
                          name={emp.ho_ten}
                          avatarUrl={emp.anh_dai_dien}
                          staffCode={emp.ma_can_bo || empId}
                          size="sm"
                          shape="circle"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white truncate" title={parsed.name}>
                              {parsed.name}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/70 shrink-0">
                              {staffCodeVal}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={emp.email}>
                            {parsed.title ? `${parsed.title} • ` : ''}{emp.email}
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
                          onClick={() => onOpenEmployeeDetail(emp)}
                          className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 transition-colors cursor-pointer"
                          title="Xem chi tiết hồ sơ sinh trắc học"
                        >
                          <Eye className="w-3 h-3" />
                        </button>

                        {authUserId && String(emp.id) === String(authUserId) ? (
                          <span className="text-[11px] text-slate-400 px-1.5">Cá nhân</span>
                        ) : isRegistered ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenEmployeeEnroll(emp)}
                              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3 text-slate-500" />
                              <span className="hidden sm:inline">Chụp lại</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEmployeeFace(emp.id, emp.ho_ten)}
                              className="p-1 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                              title="Xóa mẫu khuôn mặt"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenEmployeeEnroll(emp)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 cursor-pointer"
                          >
                            <Camera className="w-3 h-3 text-brand-600" />
                            <span>Đăng ký Face ID</span>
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
};
