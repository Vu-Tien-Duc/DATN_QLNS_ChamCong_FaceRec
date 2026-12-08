import React from 'react';
import {
  PartyPopper,
  Calendar,
  Plus,
  Download,
  RefreshCw,
  Edit3,
  Trash2,
  Eye,
  CheckCircle2,
  Table as TableIcon,
  LayoutGrid,
  ArrowRight,
} from 'lucide-react';
import { SearchInput } from '@/components/chung/OTimKiem';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { Button } from '@/components/chung/NutBam';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '@/components/chung/ThanhPhanTrang';
import { useTrangNgayNghiLe } from '@/hooks/useTrangNgayNghiLe';
import {
  formatDateVN,
  formatDateShort,
  calculateDayCount,
  getTimingStatus,
} from './components/ngayNghiLe/ngayNghiLe.helpers';
import { ModalNgayNghiLe } from './components/ngayNghiLe/ModalNgayNghiLe';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
export const Holidays: React.FC = () => {
  const {
    holidays,
    isLoading,
    selectedYear,
    setSelectedYear,
    searchKeyword,
    setSearchKeyword,
    selectedPaid,
    setSelectedPaid,
    selectedTiming,
    setSelectedTiming,
    viewMode,
    setViewMode,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    isAddModalOpen,
    setIsAddModalOpen,
    isEditModalOpen,
    setIsEditModalOpen,
    isViewModalOpen,
    setIsViewModalOpen,
    isDeleteModalOpen,
    setIsDeleteModalOpen,
    activeHoliday,
    setActiveHoliday,
    formData,
    setFormData,
    isSubmitting,
    canManage,
    fetchHolidays,
    availableYears,
    filteredHolidays,
    totalPages,
    paginatedHolidays,
    kpis,
    handleExportCSV,
    hasActiveFilters,
    handleResetFilters,
    openAddModal,
    openEditModal,
    handleFormSubmit,
    handleDeleteHoliday,
  } = useTrangNgayNghiLe();

  return (
    <div className="space-y-4" data-purpose="holidays-management-page">
      {/* 1. PAGE HEADER + ACTIONS */}
      <PageHeader
        title="Quản Lý Ngày Nghỉ Lễ & Sự Kiện"
        subtitle="Danh mục ngày lễ toàn quốc, kỳ nghỉ Tết và chế độ nghỉ bù hưởng lương."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={fetchHolidays}
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              type="button"
            >
              Làm mới
            </Button>
            <Button
              onClick={handleExportCSV}
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              type="button"
            >
              Xuất CSV
            </Button>
            {canManage && (
              <Button
                onClick={openAddModal}
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                type="button"
              >
                Thêm ngày nghỉ
              </Button>
            )}
          </div>
        }
      />

      {/* 2. UNIFIED HOLIDAYS CARD: KPI STRIP */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng kỳ nghỉ',
            value: kpis.totalHolidays,
            unit: 'đợt',
            subtext: selectedYear === 'all' ? 'Tất cả các năm' : `Năm ${selectedYear}`,
            tone: 'neutral',
            active: selectedPaid === '' && selectedTiming === '',
            onClick: () => {
              setSelectedPaid('');
              setSelectedTiming('');
              setCurrentPage(1);
            },
          },
          {
            label: 'Tổng ngày nghỉ',
            value: kpis.totalDays,
            unit: 'ngày',
            subtext: 'Tổng thời lượng nghỉ lễ',
            tone: 'warning',
          },
          {
            label: 'Hưởng 100% lương',
            value: `${kpis.paidDays}/${kpis.totalDays}`,
            badge: `${kpis.paidPercentage}%`,
            progress: kpis.paidPercentage,
            tone: 'success',
            active: selectedPaid === 'true',
            onClick: () => {
              setSelectedPaid((prev) => (prev === 'true' ? '' : 'true'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Kỳ nghỉ tới',
            value: kpis.nextHoliday ? kpis.nextHoliday.ten_ngay_le : 'Chưa có',
            badge: kpis.nextHoliday ? `Còn ${kpis.daysUntilNext}d` : undefined,
            subtext: kpis.nextHoliday ? 'Sắp diễn ra' : 'Không có lịch sắp tới',
            tone: 'brand',
            active: selectedTiming === 'upcoming',
            onClick: () => {
              setSelectedTiming((prev) => (prev === 'upcoming' ? '' : 'upcoming'));
              setCurrentPage(1);
            },
          },
        ]}
      />

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
        <div className="p-3 sm:p-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2">
          <SearchInput
            value={searchKeyword}
            onChange={(next) => {
              setSearchKeyword(next);
              setCurrentPage(1);
            }}
            debounceMs={180}
            placeholder="Tìm kỳ nghỉ lễ theo tên hoặc mô tả..."
            className="relative w-full lg:flex-1 lg:min-w-[200px]"
          />

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0 w-full lg:w-auto">
            <CustomSelect
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer shrink-0"
            >
              <option value="all">Tất cả năm</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  Năm {yr}
                </option>
              ))}
            </CustomSelect>

            <CustomSelect
              value={selectedPaid}
              onChange={(e) => {
                setSelectedPaid(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer shrink-0"
            >
              <option value="">Tất cả chế độ</option>
              <option value="true">Hưởng 100% lương</option>
              <option value="false">Không hưởng lương</option>
            </CustomSelect>

            <CustomSelect
              value={selectedTiming}
              onChange={(e) => {
                setSelectedTiming(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer shrink-0"
            >
              <option value="">Tất cả thời điểm</option>
              <option value="ongoing">Đang diễn ra</option>
              <option value="upcoming">Sắp diễn ra</option>
              <option value="passed">Đã kết thúc</option>
            </CustomSelect>
          </div>

          <div className="flex items-center justify-between gap-2 w-full lg:w-auto lg:ml-auto">
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100/80 dark:bg-slate-800 p-1 rounded-xl shrink-0 h-9">
                <button
                  onClick={() => setViewMode('table')}
                  className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-700 shadow-2xs text-brand-700 dark:text-brand-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  type="button"
                >
                  <TableIcon className="w-3.5 h-3.5" />
                  <span>Bảng</span>
                </button>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`h-full flex items-center gap-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-700 shadow-2xs text-brand-700 dark:text-brand-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  type="button"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Thẻ</span>
                </button>
              </div>

              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline cursor-pointer px-1 whitespace-nowrap"
                  type="button"
                >
                  Đặt lại
                </button>
              )}
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
              {filteredHolidays.length} / {holidays.length} kỳ nghỉ
            </span>
          </div>
        </div>

        {/* VIEW MODE 1: TABLE VIEW */}
        {viewMode === 'table' ? (
          <div className="flex flex-col">
            <div className="w-full overflow-x-auto">
              <table className="table-fixed min-w-[720px] lg:min-w-0 w-full text-left border-collapse">
                <colgroup>
                  <col style={{ width: '22%' }} />
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '8%' }} />
                </colgroup>
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 px-3.5 font-semibold whitespace-nowrap">Tên kỳ nghỉ lễ</th>
                    <th className="py-2.5 px-3.5 font-semibold whitespace-nowrap">Khoảng thời gian</th>
                    <th className="py-2.5 px-3.5 font-semibold text-center whitespace-nowrap">Số ngày</th>
                    <th className="py-2.5 px-3.5 font-semibold text-center whitespace-nowrap">Chế độ lương</th>
                    <th className="py-2.5 px-3.5 font-semibold text-center whitespace-nowrap">Trạng thái</th>
                    <th className="py-2.5 px-3.5 font-semibold whitespace-nowrap">Mô tả / Căn cứ</th>
                    <th className="py-2.5 px-3.5 font-semibold text-center whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {isLoading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
                          <span>Đang tải lịch nghỉ lễ...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedHolidays.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <PartyPopper className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                          <span className="text-xs font-semibold text-slate-600">Không tìm thấy kỳ nghỉ lễ nào</span>
                          <p className="text-xs text-slate-400">Thử thay đổi năm hoặc bỏ bớt các tiêu chí lọc</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedHolidays.map((h) => {
                      const days = calculateDayCount(h.ngay_bat_dau, h.ngay_ket_thuc);
                      const timing = getTimingStatus(h.ngay_bat_dau, h.ngay_ket_thuc);

                      return (
                        <tr key={h.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group">
                          <td className="py-2.5 px-3.5 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                                <PartyPopper className="w-4 h-4" />
                              </div>
                              <div className="flex items-center gap-1.5 truncate min-w-0">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {h.ten_ngay_le || '--'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium tabular-nums shrink-0">
                                  {h.nam || '--'}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 tabular-nums text-sm font-medium whitespace-nowrap">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {h.ngay_bat_dau === h.ngay_ket_thuc ? (
                                <span>{formatDateVN(h.ngay_bat_dau)}</span>
                              ) : (
                                <>
                                  <span>{formatDateShort(h.ngay_bat_dau)}</span>
                                  <ArrowRight className="w-3 h-3 text-slate-400" />
                                  <span>{formatDateVN(h.ngay_ket_thuc)}</span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 text-xs font-medium tabular-nums">
                              {days} ngày
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            {h.huong_luong ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-medium whitespace-nowrap">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>100% Lương</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap">
                                <span>Không lương</span>
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${timing.badgeClass}`}>
                              {timing.label}
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5 min-w-0">
                            <span className="text-slate-600 dark:text-slate-400 text-sm block truncate" title={h.mo_ta || 'Không có mô tả'}>
                              {h.mo_ta || 'Theo quy định'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1 text-slate-400">
                              <button
                                onClick={() => {
                                  setActiveHoliday(h);
                                  setIsViewModalOpen(true);
                                }}
                                className="p-1 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                                title="Xem chi tiết"
                                type="button"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {canManage && (
                                <button
                                  onClick={() => openEditModal(h)}
                                  className="p-1 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                  title="Chỉnh sửa"
                                  type="button"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                              {canManage && (
                                <button
                                  onClick={() => {
                                    setActiveHoliday(h);
                                    setIsDeleteModalOpen(true);
                                  }}
                                  className="p-1 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                  title="Xóa"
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
              totalPages={totalPages}
              totalItems={filteredHolidays.length}
              pageSize={pageSize}
              itemLabel="kỳ nghỉ lễ"
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
            />
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 bg-slate-50/40 dark:bg-slate-950/30">
            {paginatedHolidays.map((h) => {
              const days = calculateDayCount(h.ngay_bat_dau, h.ngay_ket_thuc);
              const timing = getTimingStatus(h.ngay_bat_dau, h.ngay_ket_thuc);

              return (
                <div
                  key={h.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-sm p-4 flex flex-col justify-between transition-all group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                          <PartyPopper className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-rose-600 dark:group-hover:text-rose-400 leading-snug">
                            {h.ten_ngay_le}
                          </h4>
                          <span className="text-[11px] text-slate-400 font-medium">Năm học {h.nam}</span>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${timing.badgeClass}`}>
                        {timing.label}
                      </span>
                    </div>

                    <div className="mt-3.5 py-2.5 px-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Thời gian nghỉ:</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                          {formatDateVN(h.ngay_bat_dau)} → {formatDateVN(h.ngay_ket_thuc)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Thời lượng:</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200/60 dark:border-amber-800/60">
                          {days} ngày thực tế
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Chế độ:</span>
                        <span className={`font-semibold ${h.huong_luong ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                          {h.huong_luong ? '✓ 100% Lương' : 'Không hưởng lương'}
                        </span>
                      </div>
                    </div>

                    {h.mo_ta && (
                      <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 italic">
                        "{h.mo_ta}"
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-1 text-slate-400">
                    <button
                      onClick={() => {
                        setActiveHoliday(h);
                        setIsViewModalOpen(true);
                      }}
                      className="p-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors cursor-pointer"
                      title="Xem chi tiết"
                      type="button"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {canManage && (
                      <button
                        onClick={() => openEditModal(h)}
                        className="p-1.5 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        title="Chỉnh sửa"
                        type="button"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {canManage && (
                      <button
                        onClick={() => {
                          setActiveHoliday(h);
                          setIsDeleteModalOpen(true);
                        }}
                        className="p-1.5 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                        title="Xóa"
                        type="button"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ModalNgayNghiLe
        isAddModalOpen={isAddModalOpen}
        isEditModalOpen={isEditModalOpen}
        isViewModalOpen={isViewModalOpen}
        isDeleteModalOpen={isDeleteModalOpen}
        activeHoliday={activeHoliday}
        formData={formData}
        setFormData={setFormData}
        isSubmitting={isSubmitting}
        onCloseFormModal={() => {
          setIsAddModalOpen(false);
          setIsEditModalOpen(false);
        }}
        onSubmitForm={handleFormSubmit}
        onCloseViewModal={() => setIsViewModalOpen(false)}
        onCloseDeleteModal={() => setIsDeleteModalOpen(false)}
        onConfirmDelete={handleDeleteHoliday}
      />
    </div>
  );
};
