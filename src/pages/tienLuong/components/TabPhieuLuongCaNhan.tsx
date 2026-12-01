import React from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Printer,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import { PayrollRecord } from '../../../services/phieuLuong.api';
import { STATUS_CONFIG } from './phieuLuong.helpers';
import { ChiTietBangLuong } from './ChiTietBangLuong';

// =============================================================================
// PROPS
// =============================================================================

export interface TabPhieuLuongCaNhanProps {
  selectedMonth: number;
  selectedYear: number;
  isLoading: boolean;
  myPayroll: PayrollRecord | null;
  hasSelectedPayrollDetail: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  onPrintPayslip: (payroll: PayrollRecord) => void;
  onRefresh: () => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

export const TabPhieuLuongCaNhan: React.FC<TabPhieuLuongCaNhanProps> = ({
  selectedMonth,
  selectedYear,
  isLoading,
  myPayroll,
  hasSelectedPayrollDetail,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  onPrintPayslip,
  onRefresh,
}) => {
  return (
    <div className="flex flex-col">
      {/* Month selector for My Payroll */}
      <div className="p-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-50 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-200 dark:border-slate-700 h-8">
            <button
              onClick={onPrevMonth}
              className="w-6 h-7 flex items-center justify-center rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
              type="button"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-2 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                Tháng {selectedMonth} / {selectedYear}
              </span>
            </div>
            <button
              onClick={onNextMonth}
              className="w-6 h-7 flex items-center justify-center rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
              type="button"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={onCurrentMonth}
            className="px-2.5 h-8 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
            type="button"
          >
            Tháng Hiện Tại
          </button>
        </div>

        <div className="flex items-center gap-2">
          {myPayroll && (
            <button
              onClick={() => onPrintPayslip(myPayroll)}
              className="h-8 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 font-semibold transition-colors cursor-pointer shadow-xs"
              type="button"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>In Phiếu Lương</span>
            </button>
          )}
          <button
            onClick={onRefresh}
            className="h-8 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 font-semibold transition-colors cursor-pointer"
            type="button"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Làm Mới</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-slate-400">
          <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
          <span className="text-xs">Đang tải phiếu lương cá nhân...</span>
        </div>
      ) : !myPayroll ? (
        <div className="p-12 text-center text-slate-400">
          <Receipt className="w-10 h-10 text-slate-300 dark:text-slate-600 stroke-[1.5] mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Chưa có phiếu lương</h3>
          <p className="text-xs text-slate-400 mt-1">
            Phiếu lương Tháng {selectedMonth}/{selectedYear} của bạn chưa được tính toán hoặc chưa ban hành.
          </p>
        </div>
      ) : (
        <div id={hasSelectedPayrollDetail ? undefined : 'printable-payslip'} className="p-6 max-w-3xl mx-auto w-full space-y-6">
          {/* Header phiếu lương */}
          <div className="text-center pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center">
                NTU
              </div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                ĐẠI HỌC NGUYỄN TRÃI - PHIẾU LƯƠNG CÁ NHÂN
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-1">
              Kỳ thanh toán: Tháng {myPayroll.thang} / Năm {myPayroll.nam}
            </p>
            <div className="mt-2">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  (STATUS_CONFIG[myPayroll.trang_thai || 'nhap'] || STATUS_CONFIG.nhap).badgeCls
                }`}
              >
                <span>{(STATUS_CONFIG[myPayroll.trang_thai || 'nhap'] || STATUS_CONFIG.nhap).label}</span>
              </span>
            </div>
          </div>

          {/* Thông tin nhân viên */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-slate-400 block mb-0.5">Họ và tên cán bộ:</span>
              <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">{myPayroll.nguoi_dung?.ho_ten}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Mã cán bộ / Email:</span>
              <span className="font-mono text-slate-700 dark:text-slate-300 break-all">
                {myPayroll.nguoi_dung?.ma_can_bo || '—'} • {myPayroll.nguoi_dung?.email}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Đơn vị / Hệ số lương:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {myPayroll.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '—'} • HS {myPayroll.he_so_luong}
              </span>
            </div>
          </div>

          <ChiTietBangLuong payroll={myPayroll} />
        </div>
      )}
    </div>
  );
};
