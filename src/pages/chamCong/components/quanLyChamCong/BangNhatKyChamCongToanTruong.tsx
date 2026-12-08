import React from 'react';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Edit3,
  Eye,
} from 'lucide-react';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { AnhBaoMat } from '@/components/chung/AnhBaoMat';
import { ThanhPhanTrang } from '@/components/chung/ThanhPhanTrang';
import type { AttendanceHistoryItem } from '@/services/chamCong.api';
import { hasRole } from '@/utils/phanQuyen';
import {
  STATUS_CONFIG,
  METHOD_LABELS,
  formatDateVN,
  formatTimeVN,
  formatMinutes,
  resolveMediaUrl,
} from './quanLyChamCong.helpers';

interface BangNhatKyChamCongToanTruongProps {
  user: any;
  isLoading: boolean;
  filteredRecords: AttendanceHistoryItem[];
  brokenEvidence: Record<string, boolean>;
  onMarkEvidenceBroken: (id: string) => void;
  onSelectDetail: (item: AttendanceHistoryItem) => void;
  onOpenAdjust: (item: AttendanceHistoryItem) => void;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  limit: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export const BangNhatKyChamCongToanTruong: React.FC<BangNhatKyChamCongToanTruongProps> = ({
  user,
  isLoading,
  filteredRecords,
  brokenEvidence,
  onMarkEvidenceBroken,
  onSelectDetail,
  onOpenAdjust,
  currentPage,
  totalPages,
  totalCount,
  limit,
  onPageChange,
  onPageSizeChange,
}) => {
  return (
    <>
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[820px] lg:min-w-0 text-left table-fixed border-collapse">
          <colgroup>
            <col className="w-[18%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[11%]" />
            <col className="w-[10%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
            <col className="w-[8%]" />
          </colgroup>
          <thead>
            <tr className="bg-slate-50/70 dark:bg-slate-850/60 text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 font-bold select-none">
              <th className="py-3.5 px-4 font-bold truncate">Cán Bộ / Giảng Viên</th>
              <th className="py-3.5 px-4 font-bold truncate">Ngày &amp; Ca Học</th>
              <th className="py-3.5 px-4 font-bold truncate">Giờ Vào (IN)</th>
              <th className="py-3.5 px-4 font-bold truncate">Giờ Ra (OUT)</th>
              <th className="py-3.5 px-4 font-bold truncate">Thời Lượng</th>
              <th className="py-3.5 px-4 font-bold truncate">Trạng Thái</th>
              <th className="py-3.5 px-4 font-bold truncate">Minh Chứng</th>
              <th className="py-3.5 px-4 text-center font-bold truncate">Thao Tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                  <RefreshCw className="w-6 h-6 mx-auto animate-spin mb-2 text-brand-600" />
                  Đang tải nhật ký điểm danh toàn trường từ cơ sở dữ liệu...
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                  <AlertCircle className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  Không tìm thấy bản ghi chấm công nào phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              filteredRecords.map((item) => {
                const statusKey = item.trang_thai || 'absent';
                const statusObj = STATUS_CONFIG[statusKey] || STATUS_CONFIG.absent;
                const methodKey =
                  item.luot_quet?.[0]?.phuong_thuc ||
                  item.phuong_thuc ||
                  (item.ghi_de_thu_cong ? 'thu_cong_admin' : '');
                const methodObj =
                  METHOD_LABELS[methodKey] || {
                    label: methodKey || 'Chưa rõ',
                    icon: Clock,
                    cls: 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700',
                  };
                const MethodIcon = methodObj.icon;
                const isFraud = Boolean(item.co_gian_lan);
                const deptName = item.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '';
                const snapshot =
                  item.anh_minh_chung ||
                  (item.luot_quet && item.luot_quet[0]?.anh_minh_chung);
                const userFullName = item.nguoi_dung?.ho_ten || 'Chưa định danh';
                const userStaffCode = item.nguoi_dung?.ma_can_bo || '--';
                const userAvatarUrl = item.nguoi_dung?.anh_dai_dien;
                const checkInTimeVal = item.thoi_gian_vao;
                const checkOutTimeVal = item.thoi_gian_ra;
                const lateMins = item.di_muon_phut;
                const earlyMins = item.ve_som_phut;
                const durationMins = item.thoi_luong_lam_viec_phut;
                const teachPeriods = item.so_tiet_thuc_day;
                const isClosed = Boolean(item.da_chot);
                const shiftName = item.ca?.ten_ca || 'Ca Hành Chính';
                const roomStr = item.lich_trinh?.phong_hoc;
                const subjectStr = item.lich_trinh?.mon_hoc?.ten_mon;
                const hasOverride = Boolean(item.nguoi_ghi_de_id || item.ghi_de_thu_cong);
                const hasLeaveReq = Boolean(item.don_tu_id || item.don_nghi_phep || item.don_tu);

                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group ${
                      isFraud ? 'bg-rose-50/30 dark:bg-rose-950/20' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={userFullName}
                          avatarUrl={userAvatarUrl}
                          staffCode={userStaffCode}
                          size="sm"
                          shape="circle"
                        />
                        <div className="flex flex-col min-w-0 leading-tight">
                          <span
                            className="text-xs text-slate-800 dark:text-slate-100 truncate font-semibold"
                            title={userFullName}
                          >
                            {userFullName}
                          </span>
                          <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                            <span className="font-mono text-brand-600 dark:text-brand-400 font-medium">
                              {userStaffCode}
                            </span>
                            <span>•</span>
                            <span className="truncate">{deptName || 'Nhân sự'}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex flex-col leading-tight">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {formatDateVN(item.ngay_cong)}
                        </span>
                        <span className="text-[11px] text-brand-600 dark:text-brand-400 font-medium truncate mt-0.5">
                          {shiftName}
                        </span>
                        {(roomStr || subjectStr) && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                            {[subjectStr, roomStr].filter(Boolean).join(' • ')}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex flex-col gap-1 items-start leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`tabular-nums font-mono text-xs font-semibold ${
                              checkInTimeVal
                                ? 'text-slate-800 dark:text-slate-200'
                                : 'text-slate-400 font-normal'
                            }`}
                          >
                            {formatTimeVN(checkInTimeVal)}
                          </span>
                          {lateMins && lateMins > 0 ? (
                            <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold text-[10px] tabular-nums font-mono">
                              +{lateMins}p
                            </span>
                          ) : null}
                        </div>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-slate-100/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-medium">
                          <MethodIcon className="w-2.5 h-2.5" />
                          {methodObj.label}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`tabular-nums font-mono text-xs whitespace-nowrap ${
                            checkOutTimeVal
                              ? 'font-semibold text-slate-800 dark:text-slate-200'
                              : 'text-slate-400 font-normal'
                          }`}
                        >
                          {formatTimeVN(checkOutTimeVal)}
                        </span>
                        {earlyMins && earlyMins > 0 ? (
                          <span className="px-1.5 py-0.2 rounded bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 font-semibold text-[10px] tabular-nums font-mono">
                            -{earlyMins}p
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex flex-col leading-tight">
                        <span className="text-xs text-slate-700 dark:text-slate-300 font-mono font-medium tabular-nums">
                          {durationMins != null ? formatMinutes(durationMins) : '--'}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                          {teachPeriods ? `${teachPeriods} tiết • ` : ''}
                          <span className={isClosed ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                            {isClosed ? 'Đã chốt' : 'Chưa chốt'}
                          </span>
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${statusObj.badgeCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusObj.dotColor}`} />
                          {statusObj.label}
                        </span>
                        {(isFraud || hasOverride || hasLeaveReq) && (
                          <div className="flex flex-wrap gap-1">
                            {isFraud && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                Nghi vấn
                              </span>
                            )}
                            {hasOverride && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Ghi đè
                              </span>
                            )}
                            {hasLeaveReq && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                Có đơn
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      {snapshot && !brokenEvidence[item.id] ? (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div
                            onClick={() => onSelectDetail(item)}
                            className="w-6 h-6 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 shadow-2xs border border-slate-200 dark:border-slate-700 cursor-pointer hover:ring-2 hover:ring-brand-500 transition-all flex items-center justify-center"
                            title="Xem ảnh chụp đối soát"
                          >
                            <AnhBaoMat
                              className="w-full h-full object-cover"
                              alt="Biometric camera snapshot"
                              src={resolveMediaUrl(snapshot)}
                              onError={() => onMarkEvidenceBroken(item.id)}
                            />
                          </div>
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            Match
                          </span>
                        </div>
                      ) : statusKey === 'excused_absence' ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 truncate">
                          #NP-Đã duyệt
                        </span>
                      ) : methodKey === 'gps_mobile' ? (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                          Định vị GPS
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300 dark:text-slate-600 truncate">
                          --
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3.5 text-center">
                      <div className="inline-flex items-center justify-center gap-1">
                        <button
                          onClick={() => onSelectDetail(item)}
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-brand-600 transition-colors"
                          title="Xem chi tiết"
                          type="button"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {hasRole(user, ['admin', 'bgh', 'truong_khoa']) && (
                          <button
                            onClick={() => onOpenAdjust(item)}
                            disabled={isClosed}
                            className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                              isClosed
                                ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-50'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-brand-600 cursor-pointer'
                            }`}
                            title={isClosed ? 'Bản ghi đã chốt công, không thể hiệu chỉnh' : 'Duyệt bù / Hiệu chỉnh'}
                            type="button"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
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
        totalItems={totalCount}
        pageSize={limit}
        onPageChange={onPageChange}
        onPageSizeChange={(size) => {
          onPageSizeChange(size);
          onPageChange(1);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        itemLabel="bản ghi"
      />
    </>
  );
};
