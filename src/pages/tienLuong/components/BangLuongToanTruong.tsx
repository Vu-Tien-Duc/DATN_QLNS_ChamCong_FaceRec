import React from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Lock,
  Unlock,
  Eye,
  FileText,
  CreditCard,
} from 'lucide-react';
import { DepartmentSelect, DepartmentItem } from '../../../components/chung/ChonDonVi';
import { PayrollRecord } from '../../../services/phieuLuong.api';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '../../../components/chung/OTimKiem';
import { ThanhPhanTrang } from '../../../components/chung/ThanhPhanTrang';
import { formatVND } from '../../../utils/dinhDang';
import {
  STATUS_CONFIG,
  getAllowanceRows,
  getInsuranceDetail,
  getTaxAmount,
} from './phieuLuong.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface BangLuongToanTruongProps {
  selectedMonth: number;
  selectedYear: number;
  searchKeyword: string;
  setSearchKeyword: (val: string) => void;
  selectedDepartment: string;
  setSelectedDepartment: (val: string) => void;
  selectedStatus: string;
  setSelectedStatus: (val: string) => void;
  departments: DepartmentItem[];
  isLoading: boolean;
  paginatedPayrolls: PayrollRecord[];
  filteredCount: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
  canGeneratePayroll: boolean;
  canLockOrUnlock: boolean;
  isSubmitting: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  onRefresh: () => void;
  onViewDetail: (payroll: PayrollRecord) => void;
  onRecalculateSingle: (payroll: PayrollRecord) => void;
  onLockSingle: (payroll: PayrollRecord) => void;
  onOpenUnlockSingle: (payroll: PayrollRecord) => void;
  onMarkPaid: (payrollId: string) => void;
}

export const BangLuongToanTruong: React.FC<BangLuongToanTruongProps> = ({
  selectedMonth,
  selectedYear,
  searchKeyword,
  setSearchKeyword,
  selectedDepartment,
  setSelectedDepartment,
  selectedStatus,
  setSelectedStatus,
  departments,
  isLoading,
  paginatedPayrolls,
  filteredCount,
  currentPage,
  totalPages,
  pageSize,
  setCurrentPage,
  setPageSize,
  canGeneratePayroll,
  canLockOrUnlock,
  isSubmitting,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  onRefresh,
  onViewDetail,
  onRecalculateSingle,
  onLockSingle,
  onOpenUnlockSingle,
  onMarkPaid,
}) => (
  <div className="flex flex-col">
    {/* Compact 1-Row Filter Toolbar */}
    <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-2 flex-wrap">
      <div className="flex items-center bg-slate-50/80 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-200/80 dark:border-slate-700 h-9">
        <button
          onClick={onPrevMonth}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
          type="button"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="px-2 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap">
          <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          <span>
            T{selectedMonth}/{selectedYear}
          </span>
        </div>
        <button
          onClick={onNextMonth}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
          type="button"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <button
        onClick={onCurrentMonth}
        className="px-3 h-9 rounded-xl bg-slate-50/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors border border-slate-200/80 dark:border-slate-700 cursor-pointer"
        type="button"
      >
        Tháng này
      </button>

      <SearchInput
        value={searchKeyword}
        onChange={(next) => {
          setSearchKeyword(next);
          setCurrentPage(1);
        }}
        debounceMs={180}
        placeholder="Tìm tên, mã nhân viên..."
        className="relative flex-1 min-w-[180px]"
      />

      <div className="w-full sm:w-52 shrink-0">
        <DepartmentSelect
          departments={departments}
          value={selectedDepartment}
          onChange={(deptId) => {
            setSelectedDepartment(deptId);
            setCurrentPage(1);
          }}
          allowAll={true}
          allLabel="Tất cả đơn vị / khoa"
          placeholder="Chọn đơn vị / khoa..."
          size="sm"
        />
      </div>

      <div className="relative shrink-0">
        <CustomSelect
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="h-9 pl-3 pr-7 bg-slate-50/80 dark:bg-slate-800/80 rounded-xl text-slate-700 dark:text-slate-200 text-xs font-medium appearance-none border border-slate-200/80 dark:border-slate-700 focus:outline-none focus:border-brand-500 cursor-pointer"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="nhap">Bản nháp</option>
          <option value="cho_duyet">Chờ duyệt</option>
          <option value="da_duyet">Đã duyệt / Khóa sổ</option>
          <option value="da_chi_tra">Đã chi trả</option>
        </CustomSelect>
      </div>

      <button
        onClick={onRefresh}
        className="w-9 h-9 rounded-xl bg-slate-50/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
        title="Làm mới dữ liệu"
        type="button"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </div>

    {/* Main Data Table Container */}
    <div className="flex flex-col">
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[1040px] table-fixed text-left border-collapse">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '11.5%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '11.5%' }} />
            <col style={{ width: '10.5%' }} />
            <col style={{ width: '11.5%' }} />
            <col style={{ width: '9.5%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '7.5%' }} />
          </colgroup>
          <thead>
            <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider select-none border-b border-slate-200/70 dark:border-slate-800 whitespace-nowrap">
              <th className="py-3 px-1.5 text-center">#</th>
              <th className="py-2.5 px-2.5">Cán bộ / Giảng viên</th>
              <th className="py-2.5 px-2.5">Lương chính</th>
              <th className="py-2.5 px-2.5">Phụ cấp</th>
              <th className="py-2.5 px-2.5">Vượt giờ</th>
              <th className="py-2.5 px-2.5">Thu nhập Gross</th>
              <th className="py-2.5 px-2.5">BH &amp; Thuế</th>
              <th className="py-2.5 px-2.5">Thực lĩnh</th>
              <th className="py-3 px-2 text-center">Trạng thái</th>
              <th className="py-3 px-1.5 text-center">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-xs text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
                    <span>Đang tải bảng lương...</span>
                  </div>
                </td>
              </tr>
            ) : paginatedPayrolls.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <FileText className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Không có dữ liệu bảng lương trong Tháng {selectedMonth}/{selectedYear}
                    </span>
                    <p className="text-xs text-slate-400">
                      Hãy nhấn nút &quot;Khởi tạo lương&quot; để hệ thống tự động tính toán bảng lương cho tháng này.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedPayrolls.map((p, idx) => {
                const u = p.nguoi_dung || ({} as any);
                const deptName = u.don_vi_chinh?.ten_phong_ban || '—';
                const stt = (currentPage - 1) * pageSize + idx + 1;
                const ins = getInsuranceDetail(p);
                const tax = getTaxAmount(p);
                const primarySalary =
                  p.luong_chinh ??
                  Math.max(0, Math.round((p.luong_co_ban || 0) * (p.he_so_luong ?? 0)) - (p.tong_giam_tru || 0));
                const overtimePay = p.gio_giang?.thu_lao_vuot_gio ?? p.tien_vuot_gio ?? 0;
                const overtimeHours = p.gio_giang?.gio_vuot_dinh_muc ?? p.so_tiet_vuot_gio ?? 0;
                const accumulatedHours = p.gio_giang?.gio_quy_doi_tich_luy ?? p.so_tiet_thuc_day ?? 0;
                const quotaHours = p.gio_giang?.dinh_muc_goc ?? p.so_tiet_nghia_vu ?? 0;
                const grossIncome = p.tong_thu_nhap_gross ?? primarySalary + (p.tong_phu_cap || 0) + overtimePay;
                const netSalary = p.thuc_linh_net ?? p.thuc_linh ?? 0;
                const computedAllowances = getAllowanceRows(p).reduce((sum, item) => sum + item.amount, 0);
                const allowancesTotal = Number(p.tong_phu_cap || 0) || computedAllowances;
                const roleStr = String(u.vai_tro_chinh || '').toLowerCase();
                const staffTypeStr = String(u.ho_so?.loai_nhan_su || '').toLowerCase();
                const isFacultyRow =
                  staffTypeStr === 'giang_vien' ||
                  staffTypeStr === 'thinh_giang' ||
                  quotaHours > 0 ||
                  ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(roleStr);
                const statusInfo = STATUS_CONFIG[p.trang_thai || 'nhap'] || STATUS_CONFIG.nhap;

                return (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors whitespace-nowrap group"
                  >
                    <td className="py-3 px-1.5 text-center text-sm tabular-nums text-slate-400">
                      {stt}
                    </td>

                    <td className="py-2.5 px-2.5 truncate">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          user={u}
                          name={u.ho_ten}
                          avatarUrl={u.anh_dai_dien}
                          staffCode={u.ma_can_bo || u.id}
                          size="sm"
                          shape="circle"
                        />
                        <div className="min-w-0 truncate leading-snug">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate block">
                            {u.ho_ten || '—'}
                          </span>
                          <span
                            className="text-[11px] text-slate-500 dark:text-slate-400 block truncate"
                            title={`${u.ma_can_bo || '—'} • ${deptName}`}
                          >
                            {u.ma_can_bo || '—'} • {deptName}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-2.5 truncate tabular-nums text-slate-800 dark:text-slate-200">
                      <span className="text-sm font-semibold block truncate">{formatVND(primarySalary)}</span>
                      <span className="text-slate-400 text-[11px] font-normal block truncate">
                        HS {p.he_so_luong ?? 0} • {p.so_cong_thuc_te ?? 0}/{p.so_cong_chuan ?? 22} công
                      </span>
                    </td>

                    <td className="py-2.5 px-2.5 truncate text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {formatVND(allowancesTotal)}
                    </td>

                    <td className="py-2.5 px-2.5 truncate tabular-nums text-amber-700 dark:text-amber-400">
                      <span className="text-sm font-semibold block truncate">+{formatVND(overtimePay)}</span>
                      <span className="text-slate-400 text-[11px] font-normal block truncate">
                        {isFacultyRow
                          ? `${accumulatedHours}/${quotaHours}h (+${overtimeHours}h vượt)`
                          : 'Khối hành chính'}
                      </span>
                    </td>

                    <td className="py-2.5 px-2.5 truncate text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVND(grossIncome)}
                    </td>

                    <td className="py-2.5 px-2.5 truncate text-[11px] tabular-nums text-slate-500 dark:text-slate-400 leading-snug">
                      <span className="block truncate">BH: {formatVND(ins.total)}</span>
                      <span className="block truncate">Thuế: {formatVND(tax)}</span>
                    </td>

                    <td className="py-2.5 px-2.5 truncate text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatVND(netSalary)}
                    </td>

                    <td className="py-3 px-1.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${statusInfo.badgeCls}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dotColor}`}></span>
                        <span>{statusInfo.label}</span>
                      </span>
                    </td>

                    <td className="py-2.5 px-1.5 text-center">
                      <div className="inline-flex items-center justify-center gap-1">
                        <button
                          onClick={() => onViewDetail(p)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
                          title="Xem chi tiết phiếu lương"
                          type="button"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canGeneratePayroll && p.trang_thai === 'nhap' && (
                          <button
                            onClick={() => onRecalculateSingle(p)}
                            disabled={isSubmitting}
                            className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/50 text-blue-600 dark:text-blue-400 transition-colors cursor-pointer disabled:opacity-40"
                            title="Tính lại riêng phiếu lương này"
                            type="button"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canLockOrUnlock && p.trang_thai === 'nhap' && (
                          <button
                            onClick={() => onLockSingle(p)}
                            disabled={isSubmitting}
                            className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 text-amber-600 dark:text-amber-400 transition-colors cursor-pointer disabled:opacity-40"
                            title="Khóa sổ riêng phiếu lương này"
                            type="button"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canLockOrUnlock && p.trang_thai === 'da_duyet' && (
                          <>
                            <button
                              onClick={() => onOpenUnlockSingle(p)}
                              disabled={isSubmitting}
                              className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 text-amber-600 dark:text-amber-400 transition-colors cursor-pointer disabled:opacity-40"
                              title="Mở khóa riêng phiếu lương này"
                              type="button"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onMarkPaid(p.id)}
                              disabled={isSubmitting}
                              className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 transition-colors cursor-pointer disabled:opacity-40"
                              title="Xác nhận đã chuyển lương cho người này"
                              type="button"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                            </button>
                          </>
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
        totalItems={filteredCount}
        pageSize={pageSize}
        itemLabel="cán bộ giảng viên"
        onPageChange={setCurrentPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
      />
    </div>
  </div>
);
