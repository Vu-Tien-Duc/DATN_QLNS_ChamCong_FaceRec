import React from 'react';
import {
  Download,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { SearchInput } from '@/components/chung/OTimKiem';
import type { ExportReportDataResponse } from '@/services/baoCao.api';
import { isSystemAdminUser } from './xuatBaoCaoExcel';

interface CacTabDuLieuBaoCaoProps {
  activeTab: 'staff-summary' | 'dept-comparison' | 'export-preview';
  setActiveTab: (tab: 'staff-summary' | 'dept-comparison' | 'export-preview') => void;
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
  return (
    <div className="overflow-hidden">
      {/* Tab Headers */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('staff-summary')}
            className={`px-3.5 py-2 rounded-lg transition-all ${
              activeTab === 'staff-summary'
                ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Bảng Tổng Hợp Theo Cán Bộ
          </button>
          <button
            onClick={() => setActiveTab('dept-comparison')}
            className={`px-3.5 py-2 rounded-lg transition-all ${
              activeTab === 'dept-comparison'
                ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            So Sánh Giữa Các Khoa / Đơn Vị
          </button>
          <button
            onClick={() => setActiveTab('export-preview')}
            className={`px-3.5 py-2 rounded-lg transition-all ${
              activeTab === 'export-preview'
                ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Xem Trước Dữ Liệu Excel (5 Sheets)
          </button>
        </div>

        {activeTab === 'staff-summary' && (
          <SearchInput
            value={tableSearchKeyword}
            onChange={setTableSearchKeyword}
            debounceMs={180}
            placeholder="Tìm cán bộ trong bảng..."
            className="relative w-64"
          />
        )}
      </div>

      {/* TAB 1: BẢNG TỔNG HỢP THEO CÁN BỘ */}
      {activeTab === 'staff-summary' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/50 font-bold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Cán Bộ / Giảng Viên</th>
                <th className="py-3 px-4">Khoa / Bộ Môn</th>
                <th className="py-3 px-4 text-center">Tổng Ca</th>
                <th className="py-3 px-4 text-center text-emerald-600">Đúng Giờ</th>
                <th className="py-3 px-4 text-center text-amber-600">Đi Muộn</th>
                <th className="py-3 px-4 text-center text-orange-600">Về Sớm</th>
                <th className="py-3 px-4 text-center text-blue-600">Nghỉ Phép</th>
                <th className="py-3 px-4 text-center text-rose-600">Vắng</th>
                <th className="py-3 px-4 text-center text-purple-600">Thiếu C/O</th>
                <th className="py-3 px-4 text-center text-red-600">Gian Lận</th>
                <th className="py-3 px-4">Tỷ Lệ Chuyên Cần</th>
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
                  const rate = rawRate !== undefined && hasShifts ? Number(rawRate) : calculatedRate;

                  return (
                    <tr key={item.nguoi_dung_id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={fullName}
                            avatarUrl={avatarUrl}
                            staffCode={staffCode}
                            size="sm"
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

                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        {departmentName}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-slate-800 dark:text-slate-200">
                        {totalShifts}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-emerald-600">
                        {onTime}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-amber-600">
                        {late}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-orange-600">
                        {early}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-blue-600">
                        {excused}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-rose-600">
                        {absent}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-purple-600">
                        {thieuCheckOut}
                      </td>

                      <td className="py-2.5 px-4 text-center font-bold text-red-600">
                        {fraudCount}
                      </td>

                      <td className="py-2.5 px-4 w-44">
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
        <div className="p-5 space-y-4">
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
        </div>
      )}

      {/* TAB 3: XEM TRƯỚC DỮ LIỆU EXCEL 5 SHEETS */}
      {activeTab === 'export-preview' && (
        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Xem Trước Cấu Trúc File Excel 5 Sheets
              </h3>
              <p className="text-xs text-slate-500">
                Dữ liệu trích xuất trực tiếp từ API `/api/bao-cao/du-lieu-xuat` theo CSDL v2.5.
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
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
          </div>

          <div className="overflow-x-auto max-h-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            {previewSheet === 'staff' && (
              <table className="w-full text-left text-xs">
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
                    <th className="py-2.5 px-3 text-center">Thiếu C/O</th>
                    <th className="py-2.5 px-3 text-center text-red-600">Gian Lận</th>
                    <th className="py-2.5 px-3 text-center">Tỷ Lệ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(exportData?.thong_ke_nhan_su || []).filter((s: any) => !isSystemAdminUser(s)).slice(0, 15).map((s: any, sIdx: number) => (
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
                      <td className="py-2 px-3 text-center text-purple-600 font-bold">{s.so_lan_thieu_check_out ?? 0}</td>
                      <td className="py-2 px-3 text-center text-red-600 font-bold">{s.so_lan_gian_lan ?? 0}</td>
                      <td className="py-2 px-3 text-center font-bold">{s.ty_le_chuyen_can}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {previewSheet === 'attendance' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">STT</th>
                    <th className="py-2.5 px-3">Cán Bộ</th>
                    <th className="py-2.5 px-3">Ngày</th>
                    <th className="py-2.5 px-3">Ca</th>
                    <th className="py-2.5 px-3">Check-in</th>
                    <th className="py-2.5 px-3">Check-out</th>
                    <th className="py-2.5 px-3">Trạng Thái</th>
                    <th className="py-2.5 px-3 text-center text-red-600">Gian Lận</th>
                    <th className="py-2.5 px-3">Chi Tiết</th>
                    <th className="py-2.5 px-3">Phương Thức</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(exportData?.nhat_ky_cham_cong || []).slice(0, 15).map((l: any) => (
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
                  ))}
                </tbody>
              </table>
            )}

            {previewSheet === 'leaves' && (
              <table className="w-full text-left text-xs">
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
                  {(exportData?.don_nghi_phep || []).slice(0, 15).map((r: any) => (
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
                  ))}
                </tbody>
              </table>
            )}

            {previewSheet === 'daily' && (
              <table className="w-full text-left text-xs">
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
                  {(exportData?.thong_ke_theo_ngay || []).slice(0, 15).map((d: any) => (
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
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button
              variant="primary"
              size="sm"
              onClick={onExportFullExcel}
              disabled={isExporting}
              className="text-xs"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Tải Toàn Bộ Gói Báo Cáo Excel .xlsx (5 Sheets)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
