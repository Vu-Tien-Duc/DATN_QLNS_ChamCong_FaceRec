import React from 'react';
import {
  BookOpen,
  Plus,
  RefreshCw,
  Edit3,
  Trash2,
  Eye,
  Building2,
  FileSpreadsheet,
} from 'lucide-react';
import { SearchInput } from '../../components/chung/OTimKiem';
import { DepartmentSelect } from '../../components/chung/ChonDonVi';
import { Button } from '../../components/chung/NutBam';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '../../components/chung/ThanhPhanTrang';
import { useTrangMonHoc } from '../../hooks/useTrangMonHoc';
import { CacModalMonHoc } from './components/monHoc/CacModalMonHoc';

export const Subjects: React.FC = () => {
  const {
    departments,
    isLoading,
    totalCount,
    currentPage,
    setCurrentPage,
    limit,
    setLimit,
    totalPages,
    searchKeyword,
    setSearchKeyword,
    selectedDeptId,
    setSelectedDeptId,
    selectedStatus,
    setSelectedStatus,
    selectedCredits,
    setSelectedCredits,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingSubject,
    setEditingSubject,
    viewingSubject,
    setViewingSubject,
    deletingSubject,
    setDeletingSubject,
    formData,
    setFormData,
    isSubmitting,
    canManage,
    canDelete,
    distinctCreditsList,
    displayedSubjects,
    kpis,
    handleResetFilters,
    getDepartmentName,
    handleExportExcel,
    openCreateModal,
    openEditModal,
    handleFormSubmit,
    handleDeleteSubject,
  } = useTrangMonHoc();

  return (
    <div className="space-y-5" data-purpose="academic-courses-dashboard">
      <PageHeader
        title="Quản Lý Học Phần & Môn Học"
        subtitle="Danh mục học phần tín chỉ, số tiết lý thuyết, thực hành theo từng Khoa / Bộ môn."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={handleResetFilters}
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              type="button"
            >
              Làm mới
            </Button>

            <Button
              onClick={handleExportExcel}
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất danh mục môn học ra file Excel (.xlsx)"
              type="button"
            >
              Xuất Excel
            </Button>

            {canManage && (
              <Button
                onClick={openCreateModal}
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                type="button"
              >
                Thêm môn học
              </Button>
            )}
          </div>
        }
      />

      <CompactStatsBar
        items={[
          {
            label: 'Tổng môn học',
            value: kpis.total,
            unit: 'môn',
            subtext: 'Toàn chương trình đào tạo',
            tone: 'neutral',
            active: selectedStatus === '',
            onClick: () => {
              setSelectedStatus('');
              setCurrentPage(1);
            },
          },
          {
            label: 'Đang giảng dạy',
            value: kpis.active,
            badge: `${kpis.total > 0 ? Math.round((kpis.active / kpis.total) * 100) : 0}%`,
            progress: kpis.total > 0 ? Math.round((kpis.active / kpis.total) * 100) : 0,
            tone: 'success',
            active: selectedStatus === 'active',
            onClick: () => {
              setSelectedStatus((prev) => (prev === 'active' ? '' : 'active'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Tổng tín chỉ',
            value: kpis.totalCredits,
            badge: `${kpis.totalHours} tiết`,
            subtext: 'Khối lượng đào tạo',
            tone: 'warning',
          },
          {
            label: 'Khoa / Bộ môn',
            value: kpis.deptCount,
            unit: 'đơn vị',
            subtext: 'Đang phụ trách môn',
            tone: 'brand',
          },
        ]}
      />

      <section
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col"
        data-purpose="course-table-card"
      >
        <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <SearchInput
            value={searchKeyword}
            onChange={(next) => {
              setSearchKeyword(next);
              setCurrentPage(1);
            }}
            debounceMs={300}
            placeholder="Tìm theo mã môn hoặc tên môn..."
            className="relative flex-1 min-w-[200px]"
          />

          <div className="w-full sm:w-56 shrink-0">
            <DepartmentSelect
              departments={departments}
              value={selectedDeptId}
              onChange={(deptId) => {
                setSelectedDeptId(deptId);
                setCurrentPage(1);
              }}
              allowAll={true}
              allLabel="-- Tất cả Khoa / Bộ môn --"
              placeholder="Chọn Khoa / Bộ môn..."
              size="sm"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 pl-3 pr-7 text-xs bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-brand-500 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang giảng dạy</option>
            <option value="pause">Tạm ngưng</option>
          </select>

          <select
            value={selectedCredits}
            onChange={(e) => {
              setSelectedCredits(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 pl-3 pr-7 text-xs bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-brand-500 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
          >
            <option value="">Tất cả tín chỉ</option>
            {distinctCreditsList.map((c) => (
              <option key={c} value={c}>
                {c} Tín chỉ
              </option>
            ))}
          </select>

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-auto whitespace-nowrap">
            {totalCount || displayedSubjects.length} môn học
          </span>
        </div>

        <div className="w-full overflow-x-hidden">
          <table className="w-full table-fixed text-left border-collapse">
            <colgroup>
              <col style={{ width: '11%' }} />
              <col style={{ width: '23%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '8%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="py-3 pl-4 pr-2" scope="col">
                  Mã môn
                </th>
                <th className="py-2.5 px-3.5" scope="col">
                  Tên môn học
                </th>
                <th className="py-2.5 px-3.5 text-center" scope="col">
                  Tín chỉ
                </th>
                <th className="py-2.5 px-3.5 text-center" scope="col">
                  Định mức giờ
                </th>
                <th className="py-2.5 px-3.5" scope="col">
                  Khoa / Bộ môn
                </th>
                <th className="py-2.5 px-3.5 text-center" scope="col">
                  Trạng thái
                </th>
                <th className="py-3 pl-2 pr-4 text-center" scope="col">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
                      <span>Đang tải danh sách môn học...</span>
                    </div>
                  </td>
                </tr>
              ) : displayedSubjects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <BookOpen className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                      <span className="text-xs font-semibold text-slate-600">
                        Không tìm thấy môn học nào
                      </span>
                      <p className="text-xs text-slate-400">
                        Thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt các bộ lọc
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedSubjects.map((sub) => {
                  const credits = Number(sub.so_tin_chi) || 3;
                  const standardHours = credits * 15;
                  const deptName = getDepartmentName(sub.phong_ban_id);

                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                    >
                      <td className="py-3 pl-4 pr-2 text-sm font-semibold tabular-nums text-brand-600 dark:text-brand-400">
                        {sub.ma_mon}
                      </td>

                      <td className="py-2.5 px-3.5 truncate leading-snug">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {sub.ten_mon}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {sub.mo_ta || 'Không có mô tả chi tiết'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3.5 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800 tabular-nums">
                          {credits} TC
                        </span>
                      </td>

                      <td className="py-2.5 px-3.5 text-center text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {standardHours} tiết
                      </td>

                      <td className="py-2.5 px-3.5 text-xs text-slate-700 dark:text-slate-300 truncate">
                        <div className="flex items-center gap-1.5 truncate">
                          <Building2 className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                          <span className="truncate" title={deptName}>
                            {deptName}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3.5 text-center">
                        {sub.kich_hoat ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Đang giảng dạy
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            Tạm ngưng
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 pl-2 pr-6 text-center">
                        <div className="flex items-center justify-center gap-1 text-slate-400">
                          <button
                            onClick={() => setViewingSubject(sub)}
                            className="p-1 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                            title="Xem chi tiết"
                            type="button"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <button
                              onClick={() => openEditModal(sub)}
                              className="p-1 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                              title="Chỉnh sửa"
                              type="button"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => setDeletingSubject(sub)}
                              className="p-1 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              title="Xóa học phần"
                              type="button"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ThanhPhanTrang
          currentPage={currentPage}
          totalPages={totalPages || 1}
          totalItems={totalCount || displayedSubjects.length}
          pageSize={limit}
          itemLabel="môn học"
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setLimit(newSize);
            setCurrentPage(1);
          }}
        />
      </section>

      <CacModalMonHoc
        isCreateModalOpen={isCreateModalOpen}
        editingSubject={editingSubject}
        viewingSubject={viewingSubject}
        deletingSubject={deletingSubject}
        formData={formData}
        setFormData={setFormData}
        departments={departments}
        isSubmitting={isSubmitting}
        getDepartmentName={getDepartmentName}
        onCloseFormModal={() => {
          setIsCreateModalOpen(false);
          setEditingSubject(null);
        }}
        onCloseViewModal={() => setViewingSubject(null)}
        onCloseDeleteModal={() => setDeletingSubject(null)}
        onSubmitForm={handleFormSubmit}
        onConfirmDelete={handleDeleteSubject}
      />
    </div>
  );
};
