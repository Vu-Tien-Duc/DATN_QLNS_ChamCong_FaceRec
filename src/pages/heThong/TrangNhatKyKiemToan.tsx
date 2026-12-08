import React from 'react';
import {
  ShieldCheck,
  Filter,
  RefreshCw,
  Eye,
  CheckCircle2,
  XCircle,
  Link2,
  Copy,
  Check,
  Clock,
  Server,
  FileSpreadsheet,
} from 'lucide-react';
import { SearchInput } from '@/components/chung/OTimKiem';
import { Button } from '@/components/chung/NutBam';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { ThanhPhanTrang } from '@/components/chung/ThanhPhanTrang';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { getRoleLabel } from '@/utils/phanQuyen';
import { useTrangNhatKyKiemToan } from '@/hooks/useTrangNhatKyKiemToan';
import {
  formatDateAndTimeParts,
  getActionLabel,
  truncateHash,
  TARGET_TYPE_OPTIONS,
  TARGET_TYPE_LABELS,
  getAuditActorInfo,
  getActionColor,
} from './components/nhatKyKiemToan.helpers';
import { ModalNhatKyKiemToan } from './components/ModalNhatKyKiemToan';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
export const AuditLogs: React.FC = () => {
  const {
    logs,
    totalRecords,
    isLoading,
    pagination,
    keyword,
    setKeyword,
    selectedStatus,
    setSelectedStatus,
    selectedTargetType,
    setSelectedTargetType,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    showDateFilters,
    setShowDateFilters,
    pageSize,
    setPageSize,
    setCurrentPage,
    selectedLog,
    setSelectedLog,
    isDetailModalOpen,
    setIsDetailModalOpen,
    isIntegrityModalOpen,
    setIsIntegrityModalOpen,
    integrityData,
    isCheckingIntegrity,
    copiedKey,
    copyToClipboard,
    fetchAuditLogs,
    runIntegrityVerification,
    kpis,
    handleExportExcel,
  } = useTrangNhatKyKiemToan();

  return (
    <div className="space-y-4">
      {/* 1. HEADER SECTION */}
      <PageHeader
        title="Nhật Ký Kiểm Toán Hệ Thống"
        subtitle="Lưu vết thao tác hệ thống và kiểm tra tính toàn vẹn dữ liệu SHA-256."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchAuditLogs}
              disabled={isLoading}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              Làm mới
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={logs.length === 0}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất nhật ký kiểm toán ra file Excel (.xlsx)"
            >
              Xuất Excel
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={runIntegrityVerification}
              disabled={isCheckingIntegrity}
              leftIcon={<Link2 className={`w-3.5 h-3.5 ${isCheckingIntegrity ? 'animate-spin' : ''}`} />}
            >
              {isCheckingIntegrity ? 'Đang đối soát...' : 'Đối soát SHA-256'}
            </Button>
          </div>
        }
      />

      {/* 2. FLUX SEPARATE STATS ROW */}
      <CompactStatsBar
        items={[
          {
            label: 'Tổng sự kiện',
            value: kpis.totalRecords.toLocaleString(),
            subtext: 'Nhật ký toàn hệ thống',
            tone: 'neutral',
            active: selectedStatus === '',
            onClick: () => {
              setSelectedStatus('');
              setCurrentPage(1);
            },
          },
          {
            label: 'Thao tác hợp lệ',
            value: kpis.successCount,
            badge: `${kpis.successRate}%`,
            progress: Number(kpis.successRate) || 0,
            tone: 'success',
            active: selectedStatus === 'success',
            onClick: () => {
              setSelectedStatus((prev) => (prev === 'success' ? '' : 'success'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Cảnh báo / Lỗi',
            value: kpis.failedCount,
            subtext: kpis.failedCount > 0 ? 'Cần rà soát bảo mật' : 'Không phát hiện lỗi',
            tone: kpis.failedCount > 0 ? 'danger' : 'neutral',
            active: selectedStatus === 'failed',
            onClick: () => {
              setSelectedStatus((prev) => (prev === 'failed' ? '' : 'failed'));
              setCurrentPage(1);
            },
          },
          {
            label: 'Toàn vẹn dữ liệu',
            value: 'SHA-256',
            unit: 'Khớp chuỗi',
            subtext: 'Chống sửa đổi log',
            tone: 'brand',
          },
        ]}
      />

      {/* 3. MAIN AUDIT LOGS CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={keyword}
              onChange={(next) => {
                setKeyword(next);
                setCurrentPage(1);
              }}
              debounceMs={300}
              placeholder="Tìm theo hành động, loại đối tượng, ID..."
              className="relative flex-1 min-w-[200px]"
            />

            <CustomSelect
              value={selectedTargetType}
              onChange={(e) => {
                setSelectedTargetType(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 pl-3 pr-7 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-500 cursor-pointer"
            >
              <option value="">Tất cả đối tượng</option>
              {TARGET_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </CustomSelect>

            <CustomSelect
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 pl-3 pr-7 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-500 cursor-pointer"
            >
              <option value="">Tất cả kết quả</option>
              <option value="success">Thành công</option>
              <option value="failed">Thất bại</option>
            </CustomSelect>

            <button
              type="button"
              onClick={() => setShowDateFilters((prev) => !prev)}
              className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                showDateFilters || startDate || endDate
                  ? 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/50 dark:text-brand-300 dark:border-brand-800'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Khoảng ngày</span>
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-auto pr-1 whitespace-nowrap">
              {totalRecords} bản ghi
            </span>
          </div>

          {showDateFilters && (
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Từ ngày:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono focus:outline-none"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 px-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono focus:outline-none"
              />
              {(keyword || selectedStatus || selectedTargetType || startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyword('');
                    setSelectedStatus('');
                    setSelectedTargetType('');
                    setStartDate('');
                    setEndDate('');
                    setCurrentPage(1);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline ml-auto cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 mb-3 animate-spin">
              <RefreshCw className="w-6 h-6" />
            </div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Đang tải danh sách nhật ký kiểm toán...
            </p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
              Không tìm thấy sự kiện kiểm toán nào
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
              Không có nhật ký nào phù hợp với các tiêu chí tìm kiếm hiện tại. Hãy thử mở rộng khoảng thời gian hoặc bỏ bớt bộ lọc.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <colgroup>
                <col style={{ width: '16%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '20%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '10%' }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Thời Điểm</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Người Thực Hiện</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Hành Động</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Đối Tượng</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Kết Quả</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {logs.map((log: any) => {
                  const actVal = log.hanh_dong || 'THAO TÁC';
                  const actLabel = getActionLabel(actVal);
                  const actStyle = getActionColor(actVal);
                  const actorInfo = getAuditActorInfo(log);
                  const timestampVal = log.thoi_diem || log.tao_luc;
                  const timeParts = formatDateAndTimeParts(timestampVal);
                  const ipVal = log.dia_chi_ip || '127.0.0.1';
                  const hashVal = log.ma_bam_hien_tai || '';
                  const targetTypeVal = log.loai_doi_tuong || 'he_thong';
                  const targetLabel = TARGET_TYPE_LABELS[targetTypeVal] || targetTypeVal;
                  const targetIdVal = log.doi_tuong_id || '';
                  const statusVal = (log.ket_qua || 'success').toString().toLowerCase();
                  const isSuccess = statusVal === 'success' || statusVal === 'thanh_cong';

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="leading-snug">
                          <div className="flex items-center gap-1.5 text-sm font-medium tabular-nums text-slate-800 dark:text-slate-200">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{timeParts.date}</span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums pl-5">
                            {timeParts.time} • {ipVal}
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3.5 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {actorInfo.isSystem ? (
                            <div className="w-8 h-8 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                              <Server className="w-3.5 h-3.5" />
                            </div>
                          ) : (
                            <UserAvatar
                              user={actorInfo.actorObj}
                              name={actorInfo.name}
                              staffCode={actorInfo.staffCode}
                              size="sm"
                              shape="circle"
                            />
                          )}
                          <div className="min-w-0 leading-snug">
                            <div
                              className="font-semibold text-xs text-slate-900 dark:text-white truncate"
                              title={actorInfo.name}
                            >
                              {actorInfo.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {actorInfo.isSystem ? 'Tác vụ hệ thống' : getRoleLabel(actorInfo.role)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3.5">
                        <span
                          title={`Mã hệ thống: ${actVal}`}
                          className={`inline-flex items-center max-w-full truncate px-2.5 py-1 rounded-full text-xs font-medium border ${actStyle.bg} ${actStyle.text} ${actStyle.border}`}
                        >
                          {actLabel}
                        </span>
                      </td>

                      <td className="py-2.5 px-3.5 min-w-0">
                        <div className="min-w-0 leading-snug">
                          <div
                            className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate"
                            title={`${targetLabel} (${targetTypeVal})`}
                          >
                            {targetLabel}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                            #{targetIdVal ? String(targetIdVal).slice(-8) : '--'}
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                        {isSuccess ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            Thành công
                          </span>
                        ) : (
                          <div className="inline-flex flex-col items-center gap-0.5 max-w-[160px]">
                            <span
                              title={log.ly_do_that_bai || ''}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                            >
                              <XCircle className="w-3 h-3 text-rose-500" />
                              Thất bại
                            </span>
                            {log.ly_do_that_bai && (
                              <span className="text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-full" title={log.ly_do_that_bai}>
                                {log.ly_do_that_bai}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {hashVal && (
                            <button
                              type="button"
                              onClick={() => copyToClipboard(hashVal, log.id)}
                              title={`Sao chép mã SHA-256 (${truncateHash(hashVal, 6)})`}
                              className="p-1.5 text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                            >
                              {copiedKey === log.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLog(log);
                              setIsDetailModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 rounded-full transition-colors cursor-pointer"
                            title="Xem chi tiết sự kiện"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && logs.length > 0 && (
          <ThanhPhanTrang
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={totalRecords}
            pageSize={pageSize}
            pageSizeOptions={[10, 20, 50, 100]}
            itemLabel="sự kiện kiểm toán"
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
          />
        )}
      </div>

      <ModalNhatKyKiemToan
        selectedLog={selectedLog}
        isDetailModalOpen={isDetailModalOpen}
        onCloseDetailModal={() => setIsDetailModalOpen(false)}
        isIntegrityModalOpen={isIntegrityModalOpen}
        integrityData={integrityData}
        onCloseIntegrityModal={() => setIsIntegrityModalOpen(false)}
        onCopyToClipboard={copyToClipboard}
      />
    </div>
  );
};
