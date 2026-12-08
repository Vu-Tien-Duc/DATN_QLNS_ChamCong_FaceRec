import React from 'react';
import {
  Clock,
  Camera,
  ArrowRight,
  ChevronRight,
  MapPin,
  QrCode,
} from 'lucide-react';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '@/components/chung/OTimKiem';
import { getRoleLabel } from '@/utils/phanQuyen';
import { formatTimeVN } from '@/utils/dinhDang';
import { STATUS_CONFIGS, formatShortDateDDMM } from './tongQuan.helpers';

interface TongQuanLivePunchTableProps {
  isPersonalView: boolean;
  isManagerView: boolean;
  tableDateScope: 'today' | '7days';
  setTableDateScope: (v: 'today' | '7days') => void;
  tableFilter: 'ALL' | 'face_ai' | 'qr_code' | 'GPS';
  setTableFilter: (v: 'ALL' | 'face_ai' | 'qr_code' | 'GPS') => void;
  searchPunchKeyword: string;
  setSearchPunchKeyword: (v: string) => void;
  scopedTodayCount: number;
  scopedSevenDaysCount: number;
  punchMethodCounts: { all: number; face: number; qr: number; gps: number };
  filteredPunches: any[];
  onNavigateDetail: (path: string) => void;
}

export const TongQuanLivePunchTable: React.FC<TongQuanLivePunchTableProps> = ({
  isPersonalView,
  isManagerView,
  tableDateScope,
  setTableDateScope,
  tableFilter,
  setTableFilter,
  searchPunchKeyword,
  setSearchPunchKeyword,
  scopedTodayCount,
  scopedSevenDaysCount,
  punchMethodCounts,
  filteredPunches,
  onNavigateDetail,
}) => {
  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-4 sm:p-6">
      <div className="flex flex-col gap-3.5 mb-5">
        {/* Hàng 1: Tiêu đề + Chuyển phạm vi Hôm nay / Gần đây */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
              {isPersonalView ? 'Lịch Sử Điểm Danh Của Bạn' : 'Lịch Sử Điểm Danh Sinh Trắc Học'}
            </h2>
          </div>

          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setTableDateScope('today')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tableDateScope === 'today'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Hôm nay ({scopedTodayCount})
            </button>
            <button
              type="button"
              onClick={() => setTableDateScope('7days')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tableDateScope === '7days'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              7 ngày qua ({scopedSevenDaysCount})
            </button>
          </div>
        </div>

        {/* Hàng 2: Bộ lọc phương thức chấm công + Ô tìm kiếm thẳng hàng */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-nowrap items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold gap-0.5 overflow-x-auto max-w-full">
            <button
              onClick={() => setTableFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tableFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              type="button"
            >
              Tất cả ({punchMethodCounts.all})
            </button>
            <button
              onClick={() => setTableFilter('face_ai')}
              className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tableFilter === 'face_ai'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              type="button"
            >
              Camera Face AI ({punchMethodCounts.face})
            </button>
            <button
              onClick={() => setTableFilter('qr_code')}
              className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tableFilter === 'qr_code'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              type="button"
            >
              Mã QR ({punchMethodCounts.qr})
            </button>
            <button
              onClick={() => setTableFilter('GPS')}
              className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tableFilter === 'GPS'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              type="button"
            >
              Mobile GPS ({punchMethodCounts.gps})
            </button>
          </div>

          {isManagerView && (
            <SearchInput
              value={searchPunchKeyword}
              onChange={setSearchPunchKeyword}
              debounceMs={180}
              placeholder="Lọc mã CB, họ tên..."
              className="relative w-full sm:w-64 shrink-0"
              iconClassName="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              inputClassName="w-full h-9 pl-8 pr-8 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          )}
        </div>
      </div>

      {/* Biometric Attendance List (Optimized 100% Fit - No Horizontal Scrollbar) */}
      <div className="w-full">
        {/* Mobile Card List (< sm screens) */}
        <div className="sm:hidden flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
          {filteredPunches.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">
              Chưa có lượt điểm danh nào phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            filteredPunches.map((item: any, idx) => {
              const statusInfo = STATUS_CONFIGS[item.trang_thai] || STATUS_CONFIGS.on_time;
              const userObj = item.nguoi_dung;
              const deptName = userObj?.don_vi_chinh?.ten_phong_ban || 'Ban Giám Hiệu';
              const shiftName = item.ca?.ten_ca || 'Ca Hành Chính';
              const hasCheckedIn = Boolean(item.thoi_gian_vao);
              const hasCheckedOut = Boolean(item.thoi_gian_ra);
              const roleLabel = getRoleLabel(userObj?.vai_tro_chinh);

              return (
                <div key={item.id || idx} className="py-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar user={userObj} size="sm" />
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-slate-900 dark:text-white truncate text-xs">
                          {userObj?.ho_ten || 'Cán bộ'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 truncate">
                          {userObj?.ma_can_bo || 'CB'} • {roleLabel}
                        </span>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${statusInfo.badgeCls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotCls}`}></span>
                      <span>{statusInfo.label}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg">
                    <span className="truncate max-w-[160px] font-medium text-slate-600 dark:text-slate-300">
                      {deptName}
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded">
                      {shiftName}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono pt-1">
                    <div className="flex items-center gap-3">
                      <span className={hasCheckedIn ? 'font-bold text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                        Vào: {hasCheckedIn ? formatTimeVN(item.thoi_gian_vao) : '--:--:--'}
                      </span>
                      <span className={hasCheckedOut ? 'font-medium text-slate-700 dark:text-slate-300' : 'text-slate-400'}>
                        Ra: {hasCheckedOut ? formatTimeVN(item.thoi_gian_ra) : '--:--:--'}
                      </span>
                    </div>
                    <button
                      onClick={() => onNavigateDetail('/quan-ly-cham-cong')}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5 text-[11px] font-bold"
                      type="button"
                    >
                      Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop & Tablet Table (>= sm screens, 100% Width Fit - Table Fixed - No Scrollbar) */}
        <div className="hidden sm:block w-full overflow-x-auto">
          <table className="w-full min-w-[760px] lg:min-w-0 text-left border-collapse table-fixed">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[19%]" />
              <col className="w-[15%]" />
              <col className="w-[17%]" />
              <col className="w-[14%]" />
              <col className="w-[13%]" />
              <col className="w-[4%]" />
            </colgroup>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                <th className="py-2.5 px-2.5 sm:px-3 rounded-l-xl truncate" title="Cán Bộ / Giảng Viên">Cán Bộ / GV</th>
                <th className="py-2.5 px-2 truncate">Khoa / Đơn Vị</th>
                <th className="py-2.5 px-2 truncate">Ca Làm Việc</th>
                <th className="py-2.5 px-2 truncate">Thời Gian (Vào - Ra)</th>
                <th className="py-2.5 px-2 truncate">Trạng Thái</th>
                <th className="py-2.5 px-2 truncate">Xác Thực</th>
                <th className="py-2.5 px-2 rounded-r-xl text-right">Chi Tiết</th>
              </tr>
            </thead>
            <tbody className="text-xs text-slate-800 dark:text-slate-200 divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPunches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Chưa có lượt điểm danh nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredPunches.map((item: any, idx) => {
                  const statusInfo = STATUS_CONFIGS[item.trang_thai] || STATUS_CONFIGS.on_time;
                  const userObj = item.nguoi_dung;
                  const deptName = userObj?.don_vi_chinh?.ten_phong_ban || 'Ban Giám Hiệu';
                  const shiftName = item.ca?.ten_ca || 'Ca Hành Chính';
                  const firstPunch =
                    (tableFilter === 'qr_code'
                      ? item.luot_quet?.find((lq: any) => String(lq?.phuong_thuc || '').toLowerCase().includes('qr'))
                      : tableFilter === 'GPS'
                        ? item.luot_quet?.find((lq: any) => String(lq?.phuong_thuc || '').toLowerCase().includes('gps'))
                        : tableFilter === 'face_ai'
                          ? item.luot_quet?.find((lq: any) => String(lq?.phuong_thuc || '').toLowerCase().includes('face'))
                          : null) || item.luot_quet?.[0];
                  const conf = firstPunch?.do_tin_cay_ai;
                  const distMeters = firstPunch?.khoang_cach_met;
                  const rawMethod = String(firstPunch?.phuong_thuc || '').toLowerCase();
                  const hasCheckedIn = Boolean(item.thoi_gian_vao);
                  const hasCheckedOut = Boolean(item.thoi_gian_ra);
                  const isAbsent = item.trang_thai === 'absent' || (!hasCheckedIn && !hasCheckedOut);
                  const roleLabel = getRoleLabel(userObj?.vai_tro_chinh);

                  return (
                    <tr key={item.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-2.5 sm:px-3 overflow-hidden">
                        <div className="flex items-center gap-2 min-w-0">
                          <UserAvatar user={userObj} size="sm" className="scale-90 origin-left" />
                          <div className="flex flex-col min-w-0 overflow-hidden">
                            <span className="font-bold text-slate-900 dark:text-white truncate text-xs block" title={userObj?.ho_ten || 'Cán bộ'}>
                              {userObj?.ho_ten || 'Cán bộ'}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 truncate block">
                              {userObj?.ma_can_bo || 'CB'} • {roleLabel}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-400 font-medium overflow-hidden">
                        <span className="truncate block text-xs" title={deptName}>
                          {deptName}
                        </span>
                      </td>

                      <td className="py-2.5 px-2 overflow-hidden">
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md inline-block truncate max-w-full" title={shiftName}>
                          {shiftName}
                        </span>
                      </td>

                      <td className="py-2.5 px-2 font-mono overflow-hidden">
                        <div className="flex flex-col text-[11px] leading-tight">
                          {tableDateScope === '7days' && item.ngay_cong && (
                            <span className="text-[10px] font-semibold text-slate-400 mb-0.5">
                              {formatShortDateDDMM(item.ngay_cong)}
                            </span>
                          )}
                          <div className="flex items-center gap-1 truncate">
                            <span className="text-[10px] font-bold text-slate-400 uppercase w-5 shrink-0">Vào</span>
                            <span className={hasCheckedIn ? 'font-bold text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                              {hasCheckedIn ? formatTimeVN(item.thoi_gian_vao) : '--:--:--'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 truncate mt-0.5">
                            <span className="text-[10px] font-bold text-slate-400 uppercase w-5 shrink-0">Ra</span>
                            <span className={hasCheckedOut ? 'font-medium text-slate-700 dark:text-slate-300' : 'text-slate-400'}>
                              {hasCheckedOut ? formatTimeVN(item.thoi_gian_ra) : '--:--:--'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-2 overflow-hidden">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold truncate max-w-full ${statusInfo.badgeCls}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dotCls}`}></span>
                          <span className="truncate">{statusInfo.label}</span>
                        </span>
                      </td>

                      <td className="py-2.5 px-2 overflow-hidden">
                        {isAbsent ? (
                          <span className="text-slate-400 dark:text-slate-500 text-[11px] font-mono">—</span>
                        ) : rawMethod.includes('gps') ? (
                          <div
                            className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 truncate"
                            title={distMeters != null ? `Mobile GPS (${Math.round(Number(distMeters))}m)` : 'Mobile GPS'}
                          >
                            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">
                              {distMeters != null ? `GPS (${Math.round(Number(distMeters))}m)` : 'Mobile GPS'}
                            </span>
                          </div>
                        ) : rawMethod.includes('qr') ? (
                          <div className="flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 truncate" title="Mã QR động">
                            <QrCode className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span className="truncate">Mã QR</span>
                          </div>
                        ) : rawMethod.includes('thu_cong') || rawMethod.includes('manual') ? (
                          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate" title="Thủ công (Admin)">
                            <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="truncate">Thủ công</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 truncate" title={`Face AI Kiosk${conf ? ` (${conf.toFixed(2)} cos)` : ''}`}>
                            <Camera className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span className="truncate">Face AI{conf ? ` (${conf.toFixed(2)})` : ''}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right">
                        <button
                          onClick={() => onNavigateDetail(isPersonalView ? '/cham-cong-ca-nhan' : '/quan-ly-cham-cong')}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                          type="button"
                          title="Xem chi tiết"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table Footer */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
        <span>
          Hiển thị <b>{filteredPunches.length}</b> lượt điểm danh {tableDateScope === 'today' ? 'hôm nay' : 'trong 7 ngày qua'}
        </span>
        <button
          onClick={() => onNavigateDetail(isPersonalView ? '/cham-cong-ca-nhan' : '/quan-ly-cham-cong')}
          className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>{isPersonalView ? 'Xem lịch sử chấm công cá nhân' : 'Xem toàn bộ dữ liệu chấm công chi tiết'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};
