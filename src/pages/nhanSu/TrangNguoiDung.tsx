import React from 'react';
import {
  Building2,
  ChevronDown,
  FileSpreadsheet,
  LayoutGrid,
  List,
  RefreshCw,
  Upload,
  UserPlus,
  Users as UsersIcon,
} from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '@/components/chung/ThanhPhanTrang';
import { DepartmentSelect } from '@/components/chung/ChonDonVi';
import { SearchInput } from '@/components/chung/OTimKiem';
import { hasRole, normalizeRoleKey } from '@/utils/phanQuyen';
import { useTrangNguoiDung } from '@/hooks/useTrangNguoiDung';
import { ModalNhapExcelNhanSu } from './components/nguoiDung/ModalNhapExcelNhanSu';
import { ModalFormNguoiDung } from './components/nguoiDung/ModalFormNguoiDung';
import { ModalChiTietNguoiDung } from './components/nguoiDung/ModalChiTietNguoiDung';
import { DanhSachNguoiDungTableView } from './components/nguoiDung/DanhSachNguoiDungDangBang';
import { DanhSachNguoiDungGridView } from './components/nguoiDung/DanhSachNguoiDungDangLuoi';
import { DanhSachNguoiDungDeptView } from './components/nguoiDung/DanhSachNguoiDungTheoDonVi';

export const Users: React.FC = () => {
  const s = useTrangNguoiDung();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Danh Sách Cán Bộ & Giảng Viên"
        subtitle="Quản lý hồ sơ viên chức, đơn vị công tác và trạng thái Face ID."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={s.fetchAllData}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${s.loading ? 'animate-spin text-brand-600' : ''}`} />}
              title="Làm mới dữ liệu hồ sơ"
            >
              <span className="hidden sm:inline">Làm mới</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={s.handleExportUsersExcel}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất danh sách nhân sự ra file Excel (.xlsx)"
            >
              <span className="hidden sm:inline">Xuất Excel</span>
            </Button>

            {s.canCreateOrDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => s.setIsImportExcelModalOpen(true)}
                leftIcon={<Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                title="Thêm nhanh nhiều nhân sự từ file Excel (.xlsx)"
              >
                <span className="hidden sm:inline">Nhập Excel</span>
              </Button>
            )}

            {s.canCreateOrDelete && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={s.handleOpenCreateModal}
                leftIcon={<UserPlus className="w-3.5 h-3.5" />}
              >
                Thêm Cán Bộ
              </Button>
            )}
          </div>
        }
      />

      <CompactStatsBar
        items={[
          {
            label: 'Tổng cán bộ',
            value: s.stats.total,
            badge: `${s.stats.activeCount} công tác`,
            subtext: 'Toàn hệ thống',
            tone: 'neutral',
            active: s.filterTab === 'all',
            onClick: () => {
              s.setFilterTab('all');
              s.setCurrentPage(1);
            },
          },
          {
            label: 'Khối giảng dạy',
            value: s.stats.lecturerCount,
            badge: `${s.stats.pgsTsCount} PGS/TS`,
            subtext: 'Giảng viên & nghiên cứu',
            tone: 'brand',
            active: s.filterTab === 'giang_vien',
            onClick: () => {
              s.setFilterTab((prev) => (prev === 'giang_vien' ? 'all' : 'giang_vien'));
              s.setCurrentPage(1);
            },
          },
          {
            label: 'Đã có Face ID',
            value: s.stats.faceRegCount,
            badge: `${s.stats.facePercent}%`,
            progress: s.stats.facePercent,
            tone: 'success',
            active: s.filterTab === 'face_yes',
            onClick: () => {
              s.setFilterTab((prev) => (prev === 'face_yes' ? 'all' : 'face_yes'));
              s.setCurrentPage(1);
            },
          },
          {
            label: 'Khoa / Phòng ban',
            value: s.departments.length,
            badge: `${s.stats.leadershipCount} lãnh đạo`,
            subtext: 'Đơn vị trực thuộc',
            tone: 'warning',
            active: s.filterTab === 'leadership',
            onClick: () => {
              s.setFilterTab((prev) => (prev === 'leadership' ? 'all' : 'leadership'));
              s.setCurrentPage(1);
            },
          },
        ]}
      />

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={s.searchTerm}
            onChange={(next) => {
              s.setSearchTerm(next);
              s.setCurrentPage(1);
            }}
            debounceMs={180}
            placeholder="Tìm tên cán bộ, mã CB, email, SĐT..."
            className="relative flex-1 min-w-[220px]"
          />

          <div className="w-full sm:w-56 shrink-0">
            <DepartmentSelect
              departments={s.departments}
              value={s.departmentFilter}
              onChange={(val) => {
                s.setDepartmentFilter(val || 'ALL');
                s.setFilterTab('all');
                s.setCurrentPage(1);
              }}
              size="sm"
              allowAll={true}
              allLabel={`Tất cả đơn vị (${s.departments.length})`}
              placeholder="Lọc theo đơn vị..."
            />
          </div>

          <div className="relative h-9 shrink-0">
            <select
              value={s.filterTab}
              onChange={(e) => {
                s.setFilterTab(e.target.value as any);
                s.setCurrentPage(1);
              }}
              className="h-9 appearance-none pl-3 pr-8 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-brand-500 cursor-pointer transition-all"
              aria-label="Phân loại cán bộ"
            >
              <option value="all">Tất cả ({s.stats.total})</option>
              <option value="giang_vien">Khối Giảng dạy ({s.stats.lecturerCount})</option>
              <option value="leadership">Lãnh đạo ({s.stats.leadershipCount})</option>
              <option value="hanhchinh">Khối Hành chính ({s.stats.adminStaffCount})</option>
              <option value="face_yes">Đã có Face ID ({s.stats.faceRegCount})</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-slate-800 p-1 rounded-xl h-9 shrink-0">
            <button
              type="button"
              onClick={() => s.handleSetViewMode('table')}
              className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                s.viewMode === 'table'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Dạng Bảng"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Bảng</span>
            </button>
            <button
              type="button"
              onClick={() => s.handleSetViewMode('grid')}
              className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                s.viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Dạng Thẻ lưới"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Lưới</span>
            </button>
            <button
              type="button"
              onClick={() => s.handleSetViewMode('department')}
              className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                s.viewMode === 'department'
                  ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Theo Khoa / Đơn vị"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Đơn vị</span>
            </button>
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-auto whitespace-nowrap">
            {s.filteredUsers.length} / {s.users.length} cán bộ
          </span>
        </div>

        <div className="overflow-hidden w-full">
          {s.loading ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-500" />
              Đang tải danh sách cán bộ, giảng viên...
            </div>
          ) : s.filteredUsers.length === 0 ? (
            <div className="py-16 text-center text-slate-400 space-y-2">
              <UsersIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-medium">Không tìm thấy cán bộ / giảng viên nào phù hợp với bộ lọc.</p>
            </div>
          ) : s.viewMode === 'table' ? (
            <DanhSachNguoiDungTableView
              paginatedUsers={s.paginatedUsers}
              departments={s.departments}
              canEdit={s.canEdit}
              canCreateOrDelete={s.canCreateOrDelete}
              canManageUserStatus={s.canManageUserStatus}
              onOpenDetail={s.handleOpenDetailModal}
              onOpenEdit={s.handleOpenEditModal}
              onNavigateFaceRegister={() => s.navigate('/dang-ky-khuon-mat')}
              onToggleActiveStatus={s.handleToggleActiveStatus}
            />
          ) : s.viewMode === 'grid' ? (
            <DanhSachNguoiDungGridView
              paginatedUsers={s.paginatedUsers}
              departments={s.departments}
              canEdit={s.canEdit}
              onOpenDetail={s.handleOpenDetailModal}
              onOpenEdit={s.handleOpenEditModal}
            />
          ) : (
            <DanhSachNguoiDungDeptView
              departmentGroups={s.departmentGroups}
              collapsedDepts={s.collapsedDepts}
              canEdit={s.canEdit}
              onToggleDeptCollapse={s.toggleDeptCollapse}
              onOpenDetail={s.handleOpenDetailModal}
              onOpenEdit={s.handleOpenEditModal}
            />
          )}
        </div>

        <ThanhPhanTrang
          currentPage={s.validCurrentPage}
          totalPages={s.totalPages}
          totalItems={s.totalFilteredCount}
          pageSize={s.pageSize}
          pageSizeOptions={[5, 10, 20, 50]}
          itemLabel="cán bộ, giảng viên"
          onPageChange={s.setCurrentPage}
          onPageSizeChange={(newSize) => {
            s.setPageSize(newSize);
            s.setCurrentPage(1);
          }}
        />
      </div>

      <ModalFormNguoiDung
        isOpen={s.isFormModalOpen}
        editingUser={s.editingUser}
        activeFormTab={s.activeFormTab}
        setActiveFormTab={s.setActiveFormTab}
        formData={s.formData}
        setFormData={s.setFormData}
        formValidationErrors={s.formValidationErrors}
        submitting={s.submitting}
        canCreateOrDelete={s.canCreateOrDelete}
        isUnitLeaderViewer={s.isUnitLeaderViewer}
        departments={s.departments}
        availableRoleOptions={s.availableRoleOptions}
        secondaryRoleOptions={s.secondaryRoleOptions}
        primaryRoleDelegated={s.primaryRoleDelegated}
        setPrimaryRoleDelegated={s.setPrimaryRoleDelegated}
        roleAssignments={s.roleAssignments}
        setRoleAssignments={s.setRoleAssignments}
        expandedRoleDateRows={s.expandedRoleDateRows}
        setExpandedRoleDateRows={s.setExpandedRoleDateRows}
        setRoleAssignmentsDirty={s.setRoleAssignmentsDirty}
        onRoleChange={s.handleRoleChange}
        onDepartmentChange={s.handleDepartmentChange}
        onAddSecondaryRole={s.handleAddSecondaryRole}
        onClose={() => s.setIsFormModalOpen(false)}
        onSubmit={s.handleSubmitForm}
      />

      <ModalChiTietNguoiDung
        detailUser={s.detailUser}
        detailTab={s.detailTab}
        setDetailTab={s.setDetailTab}
        departments={s.departments}
        canEdit={s.canEdit}
        canCreateOrDelete={s.canCreateOrDelete}
        onClose={() => s.setDetailUser(null)}
        onOpenEdit={(target) => s.handleOpenEditModal(target)}
        onNavigateFaceRegister={() => s.navigate('/dang-ky-khuon-mat')}
        onDeleteFaceData={s.handleDeleteFaceData}
      />

      <ModalNhapExcelNhanSu
        isOpen={s.isImportExcelModalOpen}
        onClose={() => s.setIsImportExcelModalOpen(false)}
        departments={s.departments}
        existingUsers={s.users}
        currentUserRole={
          hasRole(s.currentUser, ['bgh'])
            ? 'bgh'
            : s.isTopAdminViewer
              ? 'admin'
              : normalizeRoleKey(s.currentUser?.vai_tro_chinh)
        }
        onSuccess={s.fetchAllData}
      />
    </div>
  );
};

export default Users;
