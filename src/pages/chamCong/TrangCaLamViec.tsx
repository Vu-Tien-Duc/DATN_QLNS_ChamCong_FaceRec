import React from 'react';
import {
  Clock,
  Plus,
  RefreshCw,
  Edit3,
  Trash2,
  Eye,
  Timer,
  FileSpreadsheet,
} from 'lucide-react';
import { SearchInput } from '../../components/chung/OTimKiem';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { Button } from '../../components/chung/NutBam';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '../../components/chung/ThanhPhanTrang';
import { useTrangCaLamViec } from '../../hooks/useTrangCaLamViec';
import {
  calculateDuration,
  getShiftPeriodType,
} from './components/caLamViec/caLamViec.helpers';
import { CacModalCaLamViec } from './components/caLamViec/CacModalCaLamViec';

export const Shifts: React.FC = () => {
  const {
    shifts,
    isLoading,
    searchKeyword,
    setSearchKeyword,
    selectedPeriod,
    setSelectedPeriod,
    selectedStatus,
    setSelectedStatus,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingShift,
    setEditingShift,
    viewingShift,
    setViewingShift,
    deletingShift,
    setDeletingShift,
    formData,
    setFormData,
    isSubmitting,
    togglingId,
    canManage,
    filteredShifts,
    totalPages,
    paginatedShifts,
    kpis,
    fetchShifts,
    handleResetFilters,
    handleExportExcel,
    openCreateModal,
    openEditModal,
    handleFormSubmit,
    handleDeleteShift,
    handleToggleStatus,
  } = useTrangCaLamViec();

  return (
    <div className="space-y-4" data-purpose="shift-configuration-dashboard">
      <PageHeader
        title="Quản Lý Ca Làm Việc & Khung Giờ"
        subtitle="Cấu hình khung giờ bắt đầu, kết thúc và giới hạn đi muộn, về sớm theo từng ca."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={fetchShifts}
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
              title="Xuất danh mục ca làm việc ra file Excel (.xlsx)"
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
                Thêm ca làm
              </Button>
            )}
          </div>
        }
      />

      <CompactStatsBar
        items={[
          {
            label: 'Tổng số ca',
            value: kpis.totalShifts,
            unit: 'ca',
            subtext: 'Cấu hình toàn trường',
            tone: 'neutral',
            active: selectedStatus === '',
            onClick: () => {
              setSelectedStatus('');
              setCurrentPage(1);
            },
          },
          {
            label: 'Đang áp dụng',
            value: kpis.activeShifts,
            badge: `${kpis.totalShifts > 0 ? Math.round((kpis.activeShifts / kpis.totalShifts) * 100) : 0}%`,
            progress: kpis.totalShifts > 0 ? Math.round((kpis.activeShifts / kpis.totalShifts) * 100) : 0,
            tone: 'success',
            active: selectedStatus === 'active',
            onClick: () => {
              setSelectedStatus((prev) => (prev === 'active' ? '' : 'active'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Ân hạn đi muộn',
            value: kpis.avgGracePeriod,
            unit: 'phút TB',
            subtext: 'Ngưỡng cho phép',
            tone: 'warning',
          },
          {
            label: 'Khung giờ trường',
            value: `${kpis.earliestTime} – ${kpis.latestTime}`,
            subtext: 'Sớm nhất đến muộn nhất',
            tone: 'brand',
          },
        ]}
      />

      <section
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden"
        data-purpose="shift-table-card"
      >
        <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <SearchInput
            value={searchKeyword}
            onChange={(next) => {
              setSearchKeyword(next);
              setCurrentPage(1);
            }}
            debounceMs={180}
            placeholder="Tìm theo tên ca, khung giờ (VD: Ca Sáng, 07:00)..."
            className="relative flex-1 min-w-[200px]"
          />

          <select
            value={selectedPeriod}
            onChange={(e) => {
              setSelectedPeriod(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer"
          >
            <option value="">Tất cả buổi</option>
            <option value="morning">Buổi Sáng</option>
            <option value="afternoon">Buổi Chiều</option>
            <option value="evening">Buổi Tối</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-brand-500 cursor-pointer"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang áp dụng</option>
            <option value="inactive">Tạm ngưng</option>
          </select>

          {(searchKeyword || selectedPeriod || selectedStatus) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 px-3 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Đặt lại tất cả bộ lọc"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          )}

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-auto whitespace-nowrap">
            {filteredShifts.length} / {shifts.length} ca
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="table-fixed min-w-[780px] w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <th className="w-[20%] py-3 pl-4 pr-2 font-semibold">Tên ca làm việc</th>
                <th className="w-[13%] py-3 px-2 font-semibold">Buổi trong ngày</th>
                <th className="w-[11%] py-3 px-2 text-center font-semibold">Giờ vào (IN)</th>
                <th className="w-[11%] py-3 px-2 text-center font-semibold">Giờ ra (OUT)</th>
                <th className="w-[11%] py-3 px-2 font-semibold">Thời lượng ca</th>
                <th className="w-[11%] py-3 px-2 font-semibold">Ân hạn trễ</th>
                <th className="w-[13%] py-2.5 px-3.5 text-center font-semibold">Trạng thái</th>
                <th className="w-[10%] py-3 pl-2 pr-4 text-center font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
                      <span>Đang tải cấu hình ca làm việc...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedShifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 stroke-[1.5]" />
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Không tìm thấy ca làm việc nào
                      </span>
                      <p className="text-xs text-slate-400">Thử thay đổi từ khóa hoặc bộ lọc trạng thái</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedShifts.map((s) => {
                  const period = getShiftPeriodType(s.gio_bat_dau);
                  const PeriodIcon = period.icon;
                  const duration = calculateDuration(s.gio_bat_dau, s.gio_ket_thuc);
                  const shortId = (s.id || '').slice(-6).toUpperCase();

                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                    >
                      <td className="py-3 pl-4 pr-2 align-middle">
                        <div className="flex flex-col min-w-0 leading-snug">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 truncate">
                            {s.ten_ca}
                          </span>
                          <span className="text-xs text-slate-400 tabular-nums">ID: {shortId}</span>
                        </div>
                      </td>

                      <td className="py-3 px-2 align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${period.badgeClass}`}
                        >
                          <PeriodIcon className="w-3.5 h-3.5" />
                          <span>{period.label}</span>
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle text-center">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm font-semibold tabular-nums border border-emerald-200/60 dark:border-emerald-800/60">
                          {s.gio_bat_dau}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle text-center">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 text-sm font-semibold tabular-nums border border-brand-200/60 dark:border-brand-800/60">
                          {s.gio_ket_thuc}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle">
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {duration}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 text-xs font-medium tabular-nums">
                          <Timer className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          <span>{s.nguong_di_muon_phut ?? 15} phút</span>
                        </span>
                      </td>

                      <td className="py-2.5 px-3.5 align-middle text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!canManage || togglingId === s.id}
                          onClick={() => handleToggleStatus(s)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                            canManage ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                          } ${
                            s.kich_hoat
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          } ${togglingId === s.id ? 'opacity-50 pointer-events-none' : ''}`}
                          title={canManage ? 'Nhấn để chuyển đổi trạng thái ca' : undefined}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              s.kich_hoat ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          ></span>
                          <span>
                            {togglingId === s.id
                              ? 'Đang đổi...'
                              : s.kich_hoat
                                ? 'Đang áp dụng'
                                : 'Tạm ngưng'}
                          </span>
                        </button>
                      </td>

                      <td className="py-3 pl-2 pr-4 align-middle">
                        <div className="flex items-center justify-center gap-1 text-slate-400">
                          <button
                            onClick={() => setViewingShift(s)}
                            className="w-7 h-7 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center justify-center transition-colors cursor-pointer"
                            title="Xem chi tiết"
                            type="button"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <button
                              onClick={() => openEditModal(s)}
                              className="w-7 h-7 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                              title="Chỉnh sửa ca"
                              type="button"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && (
                            <button
                              onClick={() => setDeletingShift(s)}
                              className="w-7 h-7 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                              title="Xóa ca"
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
          totalItems={filteredShifts.length}
          pageSize={pageSize}
          itemLabel="ca làm việc"
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
        />
      </section>

      <CacModalCaLamViec
        isCreateModalOpen={isCreateModalOpen}
        editingShift={editingShift}
        viewingShift={viewingShift}
        deletingShift={deletingShift}
        formData={formData}
        setFormData={setFormData}
        isSubmitting={isSubmitting}
        onCloseFormModal={() => {
          setIsCreateModalOpen(false);
          setEditingShift(null);
        }}
        onCloseViewModal={() => setViewingShift(null)}
        onCloseDeleteModal={() => setDeletingShift(null)}
        onSubmitForm={handleFormSubmit}
        onConfirmDelete={handleDeleteShift}
      />
    </div>
  );
};
