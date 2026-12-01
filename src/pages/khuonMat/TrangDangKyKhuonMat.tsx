import React from 'react';
import { RefreshCw, Building2, LayoutGrid, List, Download } from 'lucide-react';
import { SearchInput } from '../../components/chung/OTimKiem';
import { DepartmentSelect } from '../../components/chung/ChonDonVi';
import { FaceRegistrationModal } from '../../components/sinhTracHoc/ModalDangKyKhuonMat';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { useTrangDangKyKhuonMat } from '../../hooks/useTrangDangKyKhuonMat';
import { DanhSachNhanSuKhuonMatViews } from './components/CheDoXemNhanSuKhuonMat';
import { ModalChiTietKhuonMat } from './components/ModalChiTietKhuonMat';
import { ThanhPhanTrangKhuonMat } from './components/ThanhPhanTrangKhuonMat';

export const FaceRegistrationPage: React.FC = () => {
  const {
    authUser,
    fetchMe,
    loading,
    isEnrollModalOpen,
    setIsEnrollModalOpen,
    selectedEmployee,
    detailEmployee,
    setDetailEmployee,
    detailFaceStatus,
    loadingDetailFace,
    employeeSearch,
    setEmployeeSearch,
    filterTab,
    setFilterTab,
    departmentFilter,
    setDepartmentFilter,
    departments,
    loadingEmployees,
    setCurrentPage,
    pageSize,
    setPageSize,
    isPageSizeOpen,
    setIsPageSizeOpen,
    pageSizeMenuPos,
    pageSizeTriggerRef,
    pageSizeMenuRef,
    viewMode,
    handleSetViewMode,
    collapsedDepts,
    toggleDeptCollapse,
    canManageOthers,
    loadStatus,
    loadHealth,
    searchEmployees,
    handleTogglePageSizeMenu,
    handleOpenEmployeeEnroll,
    handleOpenEmployeeDetail,
    handleDeleteEmployeeFace,
    filteredEmployees,
    totalFilteredCount,
    totalPages,
    validCurrentPage,
    paginatedEmployees,
    paginatedDepartmentGroups,
    totalRegisteredCount,
    handleExportFaceExcel,
    totalEmployeesCount,
    unregisteredCount,
    coveragePercent,
    isAiReady,
    isAiStarting,
  } = useTrangDangKyKhuonMat();

  return (
    <div className="w-full space-y-4 animate-fadeIn pb-16">
      <PageHeader
        title="Đăng ký & Quản lý Face ID"
        subtitle="Nhận diện khuôn mặt ArcFace 512 chiều cho điểm danh thời gian thực."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div
              className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border ${
                isAiReady
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
                  : isAiStarting
                    ? 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60'
                    : 'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isAiReady
                    ? 'bg-emerald-500 animate-pulse'
                    : isAiStarting
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-rose-500'
                }`}
              />
              <span>
                {isAiReady ? 'AI sẵn sàng' : isAiStarting ? 'AI đang khởi tạo' : 'Chưa kết nối AI'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportFaceExcel}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Xuất danh sách đăng ký Face ID ra file Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Xuất Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                loadStatus();
                loadHealth();
                if (canManageOthers) searchEmployees(employeeSearch);
              }}
              disabled={loading}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer shadow-2xs"
              title="Làm mới trạng thái dữ liệu"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full">
        <button
          type="button"
          onClick={() => {
            setFilterTab('all');
            setCurrentPage(1);
          }}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-left transition-all hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Tổng cán bộ / GV
          </span>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1 leading-none">
            {totalEmployeesCount}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1.5">
            nhân sự trong hệ thống
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterTab('registered');
            setCurrentPage(1);
          }}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-left transition-all hover:border-emerald-300 dark:hover:border-emerald-800 hover:shadow-xs cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Đã có Face ID
          </span>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1 leading-none">
            {totalRegisteredCount}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1.5">
            sẵn sàng điểm danh
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterTab('not_registered');
            setCurrentPage(1);
          }}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-left transition-all hover:border-amber-300 dark:hover:border-amber-800 hover:shadow-xs cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Chưa đăng ký
          </span>
          <div className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1 leading-none">
            {unregisteredCount}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1.5">
            {unregisteredCount > 0 ? 'cần xử lý' : 'đã hoàn tất'}
          </span>
        </button>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Tỷ lệ bao phủ
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold shrink-0">
              Vector 512D
            </span>
          </div>
          <div className="text-xl font-bold text-brand-600 dark:text-brand-400 tabular-nums mt-1 leading-none">
            {coveragePercent}%
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
            <div
              className="h-full rounded-full bg-brand-600 dark:bg-brand-500 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, coveragePercent))}%` }}
            />
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden w-full">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={employeeSearch}
            onChange={(next) => {
              setEmployeeSearch(next);
              setCurrentPage(1);
            }}
            debounceMs={300}
            placeholder="Tìm theo tên, mã CB, email..."
            className="relative flex-1 min-w-[220px]"
            iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />

          <div className="w-full sm:w-52">
            <DepartmentSelect
              departments={departments}
              value={departmentFilter}
              onChange={(val) => {
                setDepartmentFilter(val);
                setCurrentPage(1);
              }}
              allowAll={true}
              allLabel="Tất cả Khoa / Đơn vị"
              placeholder="Lọc theo đơn vị..."
              size="sm"
            />
          </div>

          <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => {
                setFilterTab('all');
                setCurrentPage(1);
              }}
              className={`h-7 px-3 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                filterTab === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>Tất cả</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                {totalEmployeesCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterTab('registered');
                setCurrentPage(1);
              }}
              className={`h-7 px-3 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                filterTab === 'registered'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>Đã có</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                {totalRegisteredCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterTab('not_registered');
                setCurrentPage(1);
              }}
              className={`h-7 px-3 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                filterTab === 'not_registered'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>Chưa có</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                {unregisteredCount}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => handleSetViewMode('table')}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400'
                  : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Dạng Bảng chi tiết"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('grid')}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400'
                  : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Dạng Thẻ lưới"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('department')}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'department'
                  ? 'bg-brand-50 border-brand-200 text-brand-600 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400'
                  : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              title="Dạng Theo Khoa / Đơn vị"
            >
              <Building2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="w-full">
          {loadingEmployees ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-500" />
              Đang tải danh sách nhân sự...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              Không tìm thấy nhân sự nào phù hợp với bộ lọc.
            </div>
          ) : (
            <DanhSachNhanSuKhuonMatViews
              viewMode={viewMode}
              paginatedEmployees={paginatedEmployees}
              paginatedDepartmentGroups={paginatedDepartmentGroups}
              collapsedDepts={collapsedDepts}
              authUserId={authUser?.id}
              departments={departments}
              onToggleDeptCollapse={toggleDeptCollapse}
              onOpenEmployeeDetail={handleOpenEmployeeDetail}
              onOpenEmployeeEnroll={handleOpenEmployeeEnroll}
              onDeleteEmployeeFace={handleDeleteEmployeeFace}
            />
          )}
        </div>

        <ThanhPhanTrangKhuonMat
          totalFilteredCount={totalFilteredCount}
          validCurrentPage={validCurrentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          setPageSize={setPageSize}
          setCurrentPage={setCurrentPage}
          isPageSizeOpen={isPageSizeOpen}
          setIsPageSizeOpen={setIsPageSizeOpen}
          pageSizeMenuPos={pageSizeMenuPos}
          pageSizeTriggerRef={pageSizeTriggerRef}
          pageSizeMenuRef={pageSizeMenuRef}
          onTogglePageSizeMenu={handleTogglePageSizeMenu}
        />
      </div>

      <FaceRegistrationModal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        employee={selectedEmployee}
        user={selectedEmployee}
        onSuccess={() => {
          loadStatus();
          try {
            fetchMe();
          } catch (_) {}
          if (canManageOthers) searchEmployees(employeeSearch);
        }}
      />

      <ModalChiTietKhuonMat
        detailEmployee={detailEmployee}
        detailFaceStatus={detailFaceStatus}
        loadingDetailFace={loadingDetailFace}
        authUserId={authUser?.id}
        departments={departments}
        onClose={() => setDetailEmployee(null)}
        onOpenEnroll={handleOpenEmployeeEnroll}
        onDeleteFace={handleDeleteEmployeeFace}
      />
    </div>
  );
};

export default FaceRegistrationPage;
