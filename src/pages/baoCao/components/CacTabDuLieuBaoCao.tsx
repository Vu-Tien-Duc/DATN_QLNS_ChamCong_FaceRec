import React, { useEffect, useState } from 'react';
import {
  Download,
  Eye,
  RefreshCw,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '@/components/chung/OTimKiem';
import { Portal } from '@/components/chung/CongDichChuyen';
import type { ExportReportDataResponse } from '@/services/baoCao.api';
import { isSystemAdminUser } from './xuatBaoCaoExcel';

interface CacTabDuLieuBaoCaoProps {
  activeTab: 'staff-summary' | 'dept-comparison';
  setActiveTab: (tab: 'staff-summary' | 'dept-comparison') => void;
  tableSearchKeyword: string;
  setTableSearchKeyword: (kw: string) => void;
  previewSheet: 'attendance' | 'leaves' | 'staff' | 'daily';
  setPreviewSheet: (sheet: 'attendance' | 'leaves' | 'staff' | 'daily') => void;
  isLoading: boolean;
  isExporting: boolean;
  filteredStaffList: any[];
  departmentStats: Array<{
    name: string;
    totalStaff: number;
    totalShifts: number;
    onTimeRate: number;
    lateShifts: number;
  }>;
  exportData: ExportReportDataResponse | null;
  onExportFullExcel: () => void;
}

export const CacTabDuLieuBaoCao: React.FC<CacTabDuLieuBaoCaoProps> = ({
  activeTab,
  setActiveTab,
  tableSearchKeyword,
  setTableSearchKeyword,
  previewSheet,
  setPreviewSheet,
  isLoading,
  isExporting,
  filteredStaffList,
  departmentStats,
  exportData,
  onExportFullExcel,
}) => {
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  useEffect(() => {
    if (!isPreviewModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsPreviewModalOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewModalOpen]);

  const clampRate = (value: unknown): number => {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return 0;
    return Math.min(100, Math.max(0, Math.round(numericValue)));
  };

  return (
    <div className="overflow-hidden">
      {/* Tab Headers */}
      <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        <div
          className="flex flex-nowrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Chế độ hiển thị báo cáo"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'staff-summary'}
            aria-controls="staff-summary-panel"
            onClick={() => setActiveTab('staff-summary')}
            className={`px-3.5 py-2 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'staff-summary'
                ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Bảng Tổng Hợp Theo Cán Bộ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dept-comparison'}
            aria-controls="dept-comparison-panel"
            onClick={() => setActiveTab('dept-comparison')}
            className={`px-3.5 py-2 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'dept-comparison'
                ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            So Sánh Giữa Các Khoa / Đơn Vị
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto lg:ml-auto">
          {activeTab === 'staff-summary' && (
            <SearchInput
              value={tableSearchKeyword}
              onChange={setTableSearchKeyword}
              debounceMs={180}
              placeholder="Tìm cán bộ trong bảng..."
              className="relative w-full sm:w-64"
            />
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsPreviewModalOpen(true)}
            disabled={isLoading}
            leftIcon={<Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
            className="w-full sm:w-auto justify-center whitespace-nowrap"
          >
            Xem trước Excel (5 trang tính)
          </Button>
        </div>
      </div>

      {/* TAB 1: BẢNG TỔNG HỢP THEO CÁN BỘ */}
      {activeTab === 'staff-summary' && (
        <div id="staff-summary-panel" role="tabpanel" className="overflow-x-auto">
          <table className="w-full min-w-[820px] xl:min-w-0 text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/50 font-bold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <th className="py-3 px-3">Cán Bộ / Giảng Viên</th>
                <th className="py-3 px-3">Khoa / Bộ Môn</th>
                <th className="py-3 px-2 text-center">Tổng Ca</th>
                <th className="py-3 px-2 text-center text-emerald-600">Đúng Giờ</th>
                <th className="py-3 px-2 text-center text-amber-600">Đi Muộn</th>
                <th className="py-3 px-2 text-center text-orange-600">Về Sớm</th>
                <th className="py-3 px-2 text-center text-blue-600">Nghỉ Phép</th>
                <th className="py-3 px-2 text-center text-rose-600">Vắng</th>
                <th className="py-3 px-2 text-center text-purple-600">Thiếu C/O</th>
                <th className="py-3 px-2 text-center text-red-600">Gian Lận</th>
                <th className="py-3 px-3">Chuyên Cần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 mx-auto animate-spin mb-2 text-brand-600" />
                    Đang tổng hợp báo cáo chuyên cần cán bộ...
                  </td>
                </tr>
              ) : filteredStaffList.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    Không tìm thấy dữ liệu thống kê cán bộ trong tháng này.
                  </td>
                </tr>
              ) : (
                filteredStaffList.map((item: any, idx: number) => {
                  const fullName = item.ho_ten || 'Cán bộ';
                  const staffCode = item.ma_can_bo || '--';
                  const email = item.email || '';
                  const departmentName = item.ten_phong_ban || 'Chưa phân bổ';
                  const avatarUrl = item.anh_dai_dien || null;

                  const totalShifts = Number(item.tong_so_ca ?? 0);
                  const onTime = Number(item.so_lan_dung_gio ?? 0);
                  const late = Number(item.so_lan_di_muon ?? 0);
                  const early = Number(item.so_lan_ve_som ?? 0);
                  const excused = Number(item.so_lan_co_phep ?? 0);
                  const absent = Number(item.so_lan_vang_mat ?? 0);
                  const thieuCheckOut = Number(item.so_lan_thieu_check_out ?? 0);
                  const fraudCount = Number(item.so_lan_gian_lan ?? 0);

                  const hasShifts = totalShifts > 0;
                  const calculatedRate = hasShifts ? Math.round(((onTime + excused) / totalShifts) * 100) : 0;
                  const rawRate = item.ty_le_chuyen_can;
                  const rate = clampRate(
                    rawRate !== undefined && rawRate !== null && hasShifts ? rawRate : calculatedRate
                  );

                  return (
                    <tr key={item.nguoi_dung_id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 max-w-[230px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            user={{
                              id: item.nguoi_dung_id,
                              ho_ten: fullName,
                              anh_dai_dien: avatarUrl,
                              ma_can_bo: staffCode,
                              vai_tro_chinh: item.vai_tro_chinh,
                            }}
                            name={fullName}
                            avatarUrl={avatarUrl}
                            staffCode={staffCode || item.nguoi_dung_id}
                            size="md"
                            shape="circle"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-slate-100 truncate" title={fullName}>
                              {fullName}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate">
                              {staffCode}{email ? ` | ${email}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-[160px] truncate" title={departmentName}>
                        {departmentName}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        {totalShifts}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-emerald-600 tabular-nums">
                        {onTime}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-amber-600 tabular-nums">
                        {late}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-orange-600 tabular-nums">
                        {early}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-blue-600 tabular-nums">
                        {excused}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-rose-600 tabular-nums">
                        {absent}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-purple-600 tabular-nums">
                        {thieuCheckOut}
                      </td>

                      <td className="py-2.5 px-2 text-center font-bold text-red-600 tabular-nums">
                        {fraudCount}
                      </td>

                      <td className="py-2.5 px-3 w-32">
                        {hasShifts ? (
                          <>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className={`font-bold ${rate >= 90 ? 'text-emerald-600' : rate >= 75 ? 'text-amber-600' : 'text-rose-600'}`}>
                                {rate}%
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {rate >= 90 ? 'Xuất sắc' : rate >= 75 ? 'Khá' : 'Cần lưu ý'}
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  rate >= 90 ? 'bg-emerald-500' : rate >= 75 ? 'bg-amber-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400 text-xs italic">Chưa có ca</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: SO SÁNH GIỮA CÁC KHOA / ĐƠN VỊ */}
      {activeTab === 'dept-comparison' && (
        <div id="dept-comparison-panel" role="tabpanel" className="p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                Bảng Xếp Hạng Chuyên Cần Theo Khoa & Phòng Ban
              </h3>
              <p className="text-xs text-slate-500">
                So sánh tỷ lệ chấp hành giờ giấc và số lượt vi phạm đi muộn giữa các đơn vị trong trường.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-500" />
              <span>Đang tải dữ liệu so sánh đơn vị...</span>
            </div>
          ) : departmentStats.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              Không có dữ liệu so sánh đơn vị trong kỳ báo cáo.
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departmentStats.map((d, idx) => (
              <div
                key={d.name}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-3 relative overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate max-w-[200px]" title={d.name}>
                    {d.name}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    Hạng #{idx + 1}
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {d.onTimeRate}%
                    </span>
                    <span className="text-xs text-slate-400 ml-1">chuyên cần</span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {d.totalStaff} nhân sự
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${d.onTimeRate}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                  <span>Tổng ca: <strong>{d.totalShifts}</strong></span>
                  <span className="text-amber-600">Muộn: <strong>{d.lateShifts}</strong></span>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* MODAL XEM TRƯỚC DỮ LIỆU EXCEL 5 SHEETS */}
      {isPreviewModalOpen && (
        <Portal>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsPreviewModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-preview-title"
              className="w-full max-w-5xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            >
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                <div>
                  <h3 id="report-preview-title" className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    Xem trước cấu trúc tệp Excel gồm 5 trang tính
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dữ liệu lấy trực tiếp từ API `/api/bao-cao/du-lieu-xuat`.
                    Chỉ hiển thị tối đa 15 dòng đầu trong mỗi trang tính.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Đóng cửa sổ xem trước"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs w-fit">
              <button
                onClick={() => setPreviewSheet('staff')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  previewSheet === 'staff' ? 'bg-white dark:bg-slate-700 text-brand-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Sheet 2: Nhân Sự
              </button>
              <button
                onClick={() => setPreviewSheet('attendance')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  previewSheet === 'attendance' ? 'bg-white dark:bg-slate-700 text-brand-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Sheet 3: Điểm Danh
              </button>
              <button
                onClick={() => setPreviewSheet('leaves')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  previewSheet === 'leaves' ? 'bg-white dark:bg-slate-700 text-brand-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Sheet 4: Đơn Nghỉ
              </button>
              <button
                onClick={() => setPreviewSheet('daily')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  previewSheet === 'daily' ? 'bg-white dark:bg-slate-700 text-brand-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Sheet 5: Theo Ngày
              </button>
            </div>

          <div className="overflow-x-auto max-h-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            {previewSheet === 'staff' && (
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">STT</th>
                    <th className="py-2.5 px-3">Mã CB</th>
                    <th className="py-2.5 px-3">Họ Tên</th>
                    <th className="py-2.5 px-3">Khoa</th>
                    <th className="py-2.5 px-3">Vai Trò</th>
                    <th className="py-2.5 px-3 text-center">Tổng Ca</th>
                    <th className="py-2.5 px-3 text-center">Đúng Giờ</th>
                    <th className="py-2.5 px-3 text-center">Muộn</th>
                    <th className="py-2.5 px-3 text-center">Về Sớm</th>
                    <th className="py-2.5 px-3 text-center">Vắng</th>
                    <th className="py-2.5 px-3 text-center text-blue-600">Nghỉ Phép</th>
                    <th className="py-2.5 px-3 text-center">Thiếu C/O</th>
                    <th className="py-2.5 px-3 text-center text-red-600">Gian Lận</th>
                    <th className="py-2.5 px-3 text-center">Tỷ Lệ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(() => {
                    const rows = (exportData?.thong_ke_nhan_su || []).filter((s: any) => !isSystemAdminUser(s)).slice(0, 15);
                    return rows.length === 0 ? (
                      <tr><td colSpan={14} className="py-8 text-center text-slate-400">Không có dữ liệu nhân sự trong kỳ báo cáo.</td></tr>
                    ) : rows.map((s: any, sIdx: number) => (
                    <tr key={s.stt || sIdx}>
                      <td className="py-2 px-3">{sIdx + 1}</td>
                      <td className="py-2 px-3 font-mono">{s.ma_can_bo}</td>
                      <td className="py-2 px-3 font-semibold">{s.ho_ten}</td>
                      <td className="py-2 px-3">{s.ten_phong_ban}</td>
                      <td className="py-2 px-3">{s.vai_tro_chinh}</td>
                      <td className="py-2 px-3 text-center">{s.tong_so_ca}</td>
                      <td className="py-2 px-3 text-center text-emerald-600 font-bold">{s.so_lan_dung_gio}</td>
                      <td className="py-2 px-3 text-center text-amber-600 font-bold">{s.so_lan_di_muon ?? 0}</td>
                      <td className="py-2 px-3 text-center text-orange-600 font-bold">{s.so_lan_ve_som ?? 0}</td>
                      <td className="py-2 px-3 text-center text-rose-600 font-bold">{s.so_lan_vang_mat ?? 0}</td>
                      <td className="py-2 px-3 text-center text-blue-600 font-bold">{s.so_lan_co_phep ?? 0}</td>
                      <td className="py-2 px-3 text-center text-purple-600 font-bold">{s.so_lan_thieu_check_out ?? 0}</td>
                      <td className="py-2 px-3 text-center text-red-600 font-bold">{s.so_lan_gian_lan ?? 0}</td>
                      <td className="py-2 px-3 text-center font-bold">{s.ty_le_chuyen_can}%</td>
                    </tr>
                    ));
                  })()}
                </tbody>
              </table>
            )}

            {previewSheet === 'attendance' && (
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">STT</th>
                    <th className="py-2.5 px-3">Cán Bộ</th>
                    <th className="py-2.5 px-3">Ngày</th>
                    <th className="py-2.5 px-3">Ca</th>
                    <th className="py-2.5 px-3">Giờ vào</th>
                    <th className="py-2.5 px-3">Giờ ra</th>
                    <th className="py-2.5 px-3">Trạng Thái</th>
                    <th className="py-2.5 px-3 text-center text-red-600">Gian Lận</th>
                    <th className="py-2.5 px-3">Chi Tiết</th>
                    <th className="py-2.5 px-3">Phương Thức</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(() => {
                    const rows = (exportData?.nhat_ky_cham_cong || []).slice(0, 15);
                    return rows.length === 0 ? (
                      <tr><td colSpan={10} className="py-8 text-center text-slate-400">Không có nhật ký điểm danh trong kỳ báo cáo.</td></tr>
                    ) : rows.map((l: any) => (
                    <tr key={l.stt}>
                      <td className="py-2 px-3">{l.stt}</td>
                      <td className="py-2 px-3 font-semibold">{l.ho_ten}</td>
                      <td className="py-2 px-3">{l.ngay}</td>
                      <td className="py-2 px-3">{l.ten_ca}</td>
                      <td className="py-2 px-3 font-mono">{l.thoi_gian_vao}</td>
                      <td className="py-2 px-3 font-mono">{l.thoi_gian_ra}</td>
                      <td className="py-2 px-3 font-bold">{l.trang_thai}</td>
                      <td className="py-2 px-3 text-center font-bold text-red-600">{l.co_gian_lan || '—'}</td>
                      <td className="py-2 px-3 text-slate-500">{l.so_phut_lech || l.ghi_chu || '—'}</td>
                      <td className="py-2 px-3">{l.phuong_thuc}</td>
                    </tr>
                    ));
                  })()}
                </tbody>
              </table>
            )}

            {previewSheet === 'leaves' && (
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">STT</th>
                    <th className="py-2.5 px-3">Mã Đơn</th>
                    <th className="py-2.5 px-3">Cán Bộ</th>
                    <th className="py-2.5 px-3">Loại Đơn</th>
                    <th className="py-2.5 px-3">Từ Ngày</th>
                    <th className="py-2.5 px-3">Đến Ngày</th>
                    <th className="py-2.5 px-3 text-center">Số Ngày</th>
                    <th className="py-2.5 px-3">Lý Do</th>
                    <th className="py-2.5 px-3">Người Duyệt</th>
                    <th className="py-2.5 px-3">Trạng Thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(() => {
                    const rows = (exportData?.don_nghi_phep || []).slice(0, 15);
                    return rows.length === 0 ? (
                      <tr><td colSpan={10} className="py-8 text-center text-slate-400">Không có đơn nghỉ phép trong kỳ báo cáo.</td></tr>
                    ) : rows.map((r: any) => (
                    <tr key={r.stt}>
                      <td className="py-2 px-3">{r.stt}</td>
                      <td className="py-2 px-3 font-mono">{r.ma_don}</td>
                      <td className="py-2 px-3 font-semibold">{r.ho_ten}</td>
                      <td className="py-2 px-3">{r.loai_don}</td>
                      <td className="py-2 px-3">{r.ngay_bat_dau}</td>
                      <td className="py-2 px-3">{r.ngay_ket_thuc}</td>
                      <td className="py-2 px-3 text-center font-bold">{r.so_ngay}</td>
                      <td className="py-2 px-3 max-w-[180px] truncate" title={r.ly_do || ''}>{r.ly_do || '—'}</td>
                      <td className="py-2 px-3">{r.nguoi_duyet || '—'}</td>
                      <td className="py-2 px-3 font-bold text-emerald-600">{r.trang_thai}</td>
                    </tr>
                    ));
                  })()}
                </tbody>
              </table>
            )}

            {previewSheet === 'daily' && (
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">STT</th>
                    <th className="py-2.5 px-3">Ngày</th>
                    <th className="py-2.5 px-3">Thứ</th>
                    <th className="py-2.5 px-3 text-center">Tổng Ca</th>
                    <th className="py-2.5 px-3 text-center text-emerald-600">Đúng Giờ</th>
                    <th className="py-2.5 px-3 text-center text-amber-600">Đi Muộn</th>
                    <th className="py-2.5 px-3 text-center text-orange-600">Về Sớm</th>
                    <th className="py-2.5 px-3 text-center text-rose-600">Vắng</th>
                    <th className="py-2.5 px-3 text-center text-purple-600">Thiếu C/O</th>
                    <th className="py-2.5 px-3 text-center text-red-600">Gian Lận</th>
                    <th className="py-2.5 px-3 text-center font-bold">Tỷ Lệ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(() => {
                    const rows = (exportData?.thong_ke_theo_ngay || []).slice(0, 15);
                    return rows.length === 0 ? (
                      <tr><td colSpan={11} className="py-8 text-center text-slate-400">Không có dữ liệu theo ngày trong kỳ báo cáo.</td></tr>
                    ) : rows.map((d: any) => (
                    <tr key={d.stt}>
                      <td className="py-2 px-3">{d.stt}</td>
                      <td className="py-2 px-3 font-mono">{d.ngay}</td>
                      <td className="py-2 px-3">{d.thu}</td>
                      <td className="py-2 px-3 text-center">{d.tong_so_ca}</td>
                      <td className="py-2 px-3 text-center text-emerald-600 font-bold">{d.so_lan_dung_gio}</td>
                      <td className="py-2 px-3 text-center text-amber-600 font-bold">{d.so_lan_di_muon}</td>
                      <td className="py-2 px-3 text-center text-orange-600 font-bold">{d.so_lan_ve_som ?? 0}</td>
                      <td className="py-2 px-3 text-center text-rose-600 font-bold">{d.so_lan_vang_mat}</td>
                      <td className="py-2 px-3 text-center text-purple-600 font-bold">{d.so_lan_thieu_check_out ?? 0}</td>
                      <td className="py-2 px-3 text-center text-red-600 font-bold">{d.so_lan_gian_lan ?? 0}</td>
                      <td className="py-2 px-3 text-center font-bold">{d.ty_le_chuyen_can}%</td>
                    </tr>
                    ));
                  })()}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsPreviewModalOpen(false)}
              className="text-xs"
            >
              Đóng
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onExportFullExcel}
              disabled={isExporting}
              className="text-xs"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Tải toàn bộ báo cáo Excel .xlsx (5 trang tính)
            </Button>
          </div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
};
