import React from 'react';
import {
  AlertCircle,
  RefreshCw,
  MapPin,
  Eye,
} from 'lucide-react';
import { AnhBaoMat } from '@/components/chung/AnhBaoMat';
import type { AttendanceHistoryItem } from '@/services/chamCong.api';
import {
  STATUS_CONFIG,
  METHOD_CONFIG,
  formatShortTime,
  formatMinutes,
  formatDateOnlyVN,
  getWeekdayLongVN,
  cleanShiftName,
  resolveMediaUrl,
} from './chamCongCaNhan.helpers';

interface BangVaLichChamCongCaNhanProps {
  viewMode: 'table' | 'calendar';
  isLoading: boolean;
  today: Date;
  filteredRecords: AttendanceHistoryItem[];
  calendarDays: Array<{
    dateStr: string;
    dayNum: number;
    isCurrentMonth: boolean;
    isToday: boolean;
    isSunday: boolean;
    records: AttendanceHistoryItem[];
  }>;
  onSelectLog: (log: AttendanceHistoryItem) => void;
  onPreviewImage: (url: string) => void;
}

export const BangVaLichChamCongCaNhan: React.FC<BangVaLichChamCongCaNhanProps> = ({
  viewMode,
  isLoading,
  today,
  filteredRecords,
  calendarDays,
  onSelectLog,
  onPreviewImage,
}) => {
  if (viewMode === 'calendar') {
    return (
      <div className="p-5 space-y-4">
        {/* Tiêu đề thứ trong tuần */}
        <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>Thứ Hai</div>
          <div>Thứ Ba</div>
          <div>Thứ Tư</div>
          <div>Thứ Năm</div>
          <div>Thứ Sáu</div>
          <div>Thứ Bảy</div>
          <div className="text-rose-500">Chủ Nhật</div>
        </div>

        {/* Lưới các ô ngày trong tháng */}
        <div className="grid grid-cols-7 gap-2">
          {calendarDays.map((cell, idx) => {
            const hasRecords = cell.records.length > 0;
            const primaryRecord = cell.records[0];
            const statusCfg = primaryRecord
              ? STATUS_CONFIG[primaryRecord.trang_thai || ''] || STATUS_CONFIG.on_time
              : null;
            const calCheckIn = primaryRecord?.thoi_gian_vao;
            const calCheckOut = primaryRecord?.thoi_gian_ra;
            const calDuration = primaryRecord?.thoi_luong_lam_viec_phut;

            return (
              <div
                key={idx}
                onClick={() => {
                  if (primaryRecord) onSelectLog(primaryRecord);
                }}
                className={`min-h-[95px] p-2 rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                  cell.isCurrentMonth
                    ? cell.isToday
                      ? 'bg-indigo-50/50 border-indigo-400 dark:bg-indigo-950/30 dark:border-indigo-600 shadow-sm'
                      : cell.isSunday
                      ? 'bg-slate-50/50 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/60'
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                    : 'bg-slate-100/40 dark:bg-slate-950/40 border-slate-100 dark:border-slate-900 opacity-40'
                } ${hasRecords ? 'cursor-pointer hover:shadow-md' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono font-bold ${
                      cell.isToday
                        ? 'w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs'
                        : cell.isSunday
                        ? 'text-rose-500'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {hasRecords && cell.records.length > 1 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {cell.records.length} ca
                    </span>
                  )}
                </div>

                {hasRecords && statusCfg ? (
                  <div className="space-y-1 my-1">
                    <div className={`px-2 py-1 rounded-xl text-[11px] font-bold border truncate ${statusCfg.badgeCls}`}>
                      {statusCfg.label}
                    </div>
                    <div className="text-[10px] font-mono text-slate-600 dark:text-slate-400 truncate flex items-center justify-between">
                      <span>Vào: {formatShortTime(calCheckIn)}</span>
                      <span>Ra: {formatShortTime(calCheckOut)}</span>
                    </div>
                  </div>
                ) : cell.isSunday ? (
                  <span className="text-[10px] text-slate-400 italic">Nghỉ tuần</span>
                ) : (
                  <div />
                )}

                {hasRecords && calDuration != null ? (
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 self-end">
                    {formatMinutes(calDuration)}
                  </span>
                ) : (
                  <div />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left border-collapse table-auto">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 backdrop-blur-xs text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-3 px-2.5 w-10 text-center">#</th>
              <th className="py-2.5 px-3.5 w-[150px]">Ngày Điểm Danh</th>
              <th className="py-2.5 px-3.5">Ca Làm Việc & Địa Điểm</th>
              <th className="py-2.5 px-3.5 w-[95px] whitespace-nowrap">Giờ Vào</th>
              <th className="py-2.5 px-3.5 w-[110px] whitespace-nowrap">Giờ Ra</th>
              <th className="py-2.5 px-3.5 w-[85px] whitespace-nowrap">Thời Lượng</th>
              <th className="py-2.5 px-3.5 w-[115px] whitespace-nowrap">Trạng Thái</th>
              <th className="py-2.5 px-3.5 w-[125px] whitespace-nowrap">Phương Thức</th>
              <th className="py-3 px-3 text-center w-[76px] whitespace-nowrap">Chi Tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {isLoading ? (
              <tr>
                <td colSpan={9} className="py-16 text-center">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <RefreshCw className="w-8 h-8 text-brand-500 animate-spin" />
                    <p className="text-xs font-medium text-slate-500">Đang tải lịch sử chấm công...</p>
                  </div>
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-16 text-center">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <AlertCircle className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Chưa có bản ghi chấm công nào phù hợp
                    </p>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Thử đổi bộ lọc hoặc chọn tháng khác để xem lịch sử làm việc.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredRecords.map((r, idx) => {
                const statusKey = r.trang_thai || 'on_time';
                const statusCfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG.on_time;
                const methodKey =
                  r.luot_quet?.[0]?.phuong_thuc ||
                  r.phuong_thuc ||
                  (r.ghi_de_thu_cong ? 'thu_cong_admin' : 'system_auto');
                const methodCfg = METHOD_CONFIG[methodKey] || METHOD_CONFIG.system_auto;
                const logDate = r.ngay_cong;
                const todayLocalStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                const isTodayRecord = logDate === todayLocalStr;
                const checkInVal = r.thoi_gian_vao;
                const checkOutVal = r.thoi_gian_ra;
                const hasPunched = Boolean(checkInVal);
                const shiftName = cleanShiftName(r.ca?.ten_ca);
                const shiftStart = r.ca?.gio_bat_dau;
                const shiftEnd = r.ca?.gio_ket_thuc;
                const roomName = r.lich_trinh?.phong_hoc;
                const subjectName = r.lich_trinh?.mon_hoc?.ten_mon;
                const lateMins = r.di_muon_phut;
                const earlyMins = r.ve_som_phut;
                const durationMins = r.thoi_luong_lam_viec_phut;
                const teachPeriods = r.so_tiet_thuc_day;
                const capImg = r.anh_minh_chung;

                return (
                  <tr
                    key={r.id || idx}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors text-xs ${
                      isTodayRecord ? 'bg-brand-50/25 dark:bg-brand-950/20 font-medium' : ''
                    }`}
                  >
                    <td className="py-3 px-2.5 text-center font-mono text-[11px] text-slate-400">
                      {idx + 1}
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 text-xs">
                            {formatDateOnlyVN(logDate)}
                          </span>
                          {isTodayRecord && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 border border-brand-200 dark:border-brand-800">
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" />
                              Hôm nay
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium mt-0.5">
                          {getWeekdayLongVN(logDate)}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span
                          className="font-semibold text-slate-800 dark:text-slate-200 text-xs truncate max-w-[200px] md:max-w-[260px] lg:max-w-[340px]"
                          title={shiftName}
                        >
                          {shiftName || 'Ca làm việc tiêu chuẩn'}
                        </span>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                          {roomName && (
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded text-[10px]">
                              <MapPin className="w-2.5 h-2.5 text-brand-500" />
                              {roomName}
                            </span>
                          )}
                          {shiftStart && (
                            <span className="font-mono text-slate-400 text-[10px]">
                              {shiftStart} - {shiftEnd}
                            </span>
                          )}
                          {subjectName && (
                            <span
                              className="text-slate-400 text-[10px] truncate max-w-[140px]"
                              title={subjectName}
                            >
                              • {subjectName}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      {checkInVal ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            {formatShortTime(checkInVal)}
                          </span>
                          {lateMins && lateMins > 0 ? (
                            <span
                              className="px-1 py-0.2 rounded text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                              title={`Muộn ${lateMins} phút`}
                            >
                              +{lateMins}p
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      {checkOutVal ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            {formatShortTime(checkOutVal)}
                          </span>
                          {earlyMins && earlyMins > 0 ? (
                            <span
                              className="px-1 py-0.2 rounded text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800"
                              title={`Về sớm ${earlyMins} phút`}
                            >
                              -{earlyMins}p
                            </span>
                          ) : null}
                        </div>
                      ) : checkInVal ? (
                        isTodayRecord ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                            Đang làm việc
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            Chưa check-out
                          </span>
                        )
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      {hasPunched && durationMins != null ? (
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                            {formatMinutes(durationMins)}
                          </span>
                          {teachPeriods ? (
                            <span className="text-[10px] text-brand-600 dark:text-brand-400 font-medium">
                              {teachPeriods} tiết
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-0.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusCfg.badgeCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dotColor}`} />
                          {statusCfg.label}
                        </span>
                        {r.ghi_de_thu_cong && (
                          <span className="text-[10px] text-purple-600 dark:text-purple-400 font-medium">
                            Quản trị sửa
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      {hasPunched ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${methodCfg.bg} ${methodCfg.color}`}
                          >
                            <methodCfg.icon className="w-3 h-3" />
                            {methodCfg.label}
                          </span>
                          {capImg && (
                            <button
                              onClick={() => onPreviewImage(resolveMediaUrl(capImg))}
                              className="w-6 h-6 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-brand-500 transition-all flex-shrink-0 relative group bg-slate-100 flex items-center justify-center shadow-2xs"
                              title="Xem ảnh chụp đối soát"
                            >
                              <AnhBaoMat
                                src={resolveMediaUrl(capImg)}
                                alt="Minh chứng"
                                className="w-full h-full object-cover"
                              />
                              <Eye className="w-2.5 h-2.5 text-slate-400 absolute opacity-0 group-hover:opacity-100 transition-opacity" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 font-mono text-sm">—</span>
                      )}
                    </td>

                    <td className="py-3 px-2 text-center whitespace-nowrap">
                      <button
                        onClick={() => onSelectLog(r)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                        title="Xem chi tiết lượt chấm"
                      >
                        <Eye className="w-4 h-4" />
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
  );
};
