import React from 'react';
import {
  FileText,
  RotateCcw,
  Eye,
  Check,
  X,
  Loader2,
  Paperclip,
} from 'lucide-react';
import { UserAvatar } from '@/components/chung/AnhDaiDienNguoiDung';
import { ThanhPhanTrang } from '@/components/chung/ThanhPhanTrang';
import type { LeaveRequestData } from '@/services/donNghiPhep.api';
import { formatDateVN } from '@/utils/dinhDang';
import { getLeaveTypeMeta, getLeaveStatusMeta } from './donNghiPhep.helpers';

interface BangDanhSachDonNghiPhepProps {
  loading: boolean;
  error?: string | null;
  onlyMyApproval: boolean;
  filteredCount: number;
  paginatedRequests: LeaveRequestData[];
  currentPage: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (newSize: number) => void;
  resolveDeptName: (deptRef: any) => string;
  isValidAttachmentUrl: (url?: string | null) => boolean;
  canApproveRequest: (req: LeaveRequestData) => boolean;
  canCancelRequest: (req: LeaveRequestData) => boolean;
  getApproverDisplayName: (item: LeaveRequestData) => string;
  getStep1ApproverName: (item: LeaveRequestData) => string;
  getExpectedVersion: (req?: LeaveRequestData | null) => number | undefined;
  onOpenDetail: (req: LeaveRequestData) => void;
  onOpenApproval: (req: LeaveRequestData, action: 'APPROVE' | 'REJECT') => void;
  onCancelRequest: (requestId: string, expectedVersion?: number) => void;
}

export const BangDanhSachDonNghiPhep: React.FC<BangDanhSachDonNghiPhepProps> = ({
  loading,
  error,
  onlyMyApproval,
  filteredCount,
  paginatedRequests,
  currentPage,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  resolveDeptName,
  isValidAttachmentUrl,
  canApproveRequest,
  canCancelRequest,
  getApproverDisplayName,
  getStep1ApproverName,
  getExpectedVersion,
  onOpenDetail,
  onOpenApproval,
  onCancelRequest,
}) => {
  return (
    <>
      {/* Responsive Table cố định tỷ lệ cột để vừa gọn màn hình Desktop không cần cuộn ngang */}
      <div className="w-full overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[820px] table-fixed text-left border-collapse">
          <colgroup>
            <col style={{ width: '22%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '21%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '12%' }} />
          </colgroup>
          <thead className="bg-slate-50/70 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px] font-bold tracking-wider border-b border-slate-100 dark:border-slate-800 select-none">
            <tr>
              <th className="py-3 pl-3.5 pr-2.5 text-left align-middle truncate font-bold">Cán bộ / Giảng viên</th>
              <th className="py-3 px-2.5 text-left align-middle truncate font-bold">Loại phép</th>
              <th className="py-3 px-2.5 text-left align-middle truncate font-bold">Thời gian nghỉ</th>
              <th className="py-3 px-2.5 text-left align-middle truncate font-bold">Lý do &amp; Bù lịch</th>
              <th className="py-3 px-2.5 text-center align-middle truncate font-bold">Trạng thái</th>
              <th className="py-3 pl-2 pr-3 text-center align-middle truncate font-bold">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
            {loading && paginatedRequests.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-12 text-center text-sm text-slate-400">
                  <Loader2 className="w-7 h-7 animate-spin text-brand-600 mx-auto mb-2" />
                  <span>Đang tải danh sách đơn xin nghỉ phép...</span>
                </td>
              </tr>
            ) : error && paginatedRequests.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-12 text-center text-sm text-rose-600 dark:text-rose-400">
                  {error}
                </td>
              </tr>
            ) : paginatedRequests.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-12 text-center text-slate-400">
                  <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Không tìm thấy đơn xin nghỉ phép nào
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">
                    {onlyMyApproval
                      ? 'Hiện tại không có đơn nào đang chờ bạn xét duyệt.'
                      : 'Không có bản ghi nào khớp với điều kiện tra cứu hiện tại.'}
                  </p>
                </td>
              </tr>
            ) : (
              paginatedRequests.map((item) => {
                const applicant = item.nguoi_dung;
                const typeMeta = getLeaveTypeMeta(item.loai_don);
                const statusMeta = getLeaveStatusMeta(item.trang_thai);

                // Parse raw ho_ten
                const rawName = applicant?.ho_ten || 'Cán Bộ';
                const parenMatch = rawName.match(/^(.*?)\s*\((.*?)\)$/);
                const displayName = parenMatch ? parenMatch[1].trim() : rawName;
                const deptTitle = applicant?.don_vi_chinh?.ten_phong_ban || resolveDeptName(applicant?.don_vi_chinh_id);
                const staffCodeDisplay = applicant?.ma_can_bo || 'CB';

                const canApprove = canApproveRequest(item);
                const canCancel = canCancelRequest(item);

                const daysCount = item.so_ngay ?? 1;
                const itemAttachment = item.tep_dinh_kem;
                const hasValidAttachment = isValidAttachmentUrl(itemAttachment);
                const itemId = item.id || '';

                return (
                  <tr
                    key={itemId}
                    onClick={() => onOpenDetail(item)}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group cursor-pointer"
                    title="Nhấp để xem chi tiết hồ sơ đơn & minh chứng đính kèm"
                  >
                    {/* Cột 1: Cán bộ / Giảng viên */}
                    <td className="py-2.5 pl-3.5 pr-2.5 align-middle">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={displayName}
                          avatarUrl={applicant?.anh_dai_dien}
                          staffCode={staffCodeDisplay}
                          size="sm"
                          shape="circle"
                        />
                        <div className="flex flex-col min-w-0 leading-tight">
                          <span
                            className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate group-hover:text-brand-600 transition-colors"
                            title={displayName}
                          >
                            {displayName}
                          </span>
                          <span
                            className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5"
                            title={`${staffCodeDisplay} • ${deptTitle}`}
                          >
                            {staffCodeDisplay} • {deptTitle}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Cột 2: Loại phép */}
                    <td className="py-2.5 px-2.5 align-middle">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold max-w-full ${typeMeta.badgeClass}`}
                        title={typeMeta.label}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${typeMeta.dotColor}`} />
                        <span className="truncate">{typeMeta.label}</span>
                      </span>
                    </td>

                    {/* Cột 3: Thời gian nghỉ */}
                    <td className="py-2.5 px-2.5 align-middle">
                      <div className="flex flex-col leading-tight min-w-0">
                        <span
                          className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums truncate"
                          title={`${formatDateVN(item.ngay_bat_dau)}${item.ngay_ket_thuc && item.ngay_ket_thuc !== item.ngay_bat_dau ? ` → ${formatDateVN(item.ngay_ket_thuc)}` : ''}`}
                        >
                          {formatDateVN(item.ngay_bat_dau)}
                          {item.ngay_ket_thuc && item.ngay_ket_thuc !== item.ngay_bat_dau ? ` → ${formatDateVN(item.ngay_ket_thuc)}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums font-mono">
                            {daysCount} ngày
                          </span>
                          {Number(daysCount) === 0.5 && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                              Nửa ngày
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Cột 4: Lý do & Bù lịch */}
                    <td className="py-2.5 px-2.5 align-middle">
                      <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                        <span
                          className="text-xs text-slate-700 dark:text-slate-300 font-medium truncate"
                          title={item.ly_do || 'Nghỉ theo kế hoạch'}
                        >
                          {item.ly_do || 'Nghỉ theo kế hoạch'}
                        </span>

                        {(Number(item.so_tiet_nghi || 0) > 0 ||
                          item.giang_vien_day_thay ||
                          item.ngay_day_bu ||
                          hasValidAttachment ||
                          item.lich_trinh?.mon_hoc?.ten_mon) && (
                          <div
                            className="flex items-center gap-1.5 min-w-0 text-[10.5px] text-slate-400 dark:text-slate-500"
                            title={[
                              Number(item.so_tiet_nghi || 0) > 0 ? `${item.so_tiet_nghi} tiết` : '',
                              item.lich_trinh?.mon_hoc?.ten_mon || item.lich_trinh?.phong_hoc || '',
                              item.ca_thay_the?.ten_ca ? `Ca thay: ${item.ca_thay_the.ten_ca}` : '',
                              item.giang_vien_day_thay?.ho_ten ? `Dạy thay: ${item.giang_vien_day_thay.ho_ten}` : '',
                              item.ngay_day_bu ? `Dạy bù: ${formatDateVN(item.ngay_day_bu)}` : '',
                              hasValidAttachment ? 'Có tệp minh chứng' : '',
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          >
                            {Number(item.so_tiet_nghi || 0) > 0 && (
                              <span className="shrink-0 font-mono text-slate-500 dark:text-slate-400">
                                {item.so_tiet_nghi} tiết
                              </span>
                            )}

                            {item.giang_vien_day_thay ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                                {Number(item.so_tiet_nghi || 0) > 0 ? '• ' : ''}Thay: {item.giang_vien_day_thay.ho_ten || 'Đã phân công'}
                              </span>
                            ) : item.ngay_day_bu ? (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold truncate">
                                {Number(item.so_tiet_nghi || 0) > 0 ? '• ' : ''}Bù: {formatDateVN(item.ngay_day_bu)}
                              </span>
                            ) : item.lich_trinh?.mon_hoc?.ten_mon ? (
                              <span className="truncate">
                                {Number(item.so_tiet_nghi || 0) > 0 ? '• ' : ''}
                                {item.lich_trinh.mon_hoc.ten_mon}
                              </span>
                            ) : null}

                            {hasValidAttachment && (
                              <span
                                className="inline-flex items-center gap-0.5 font-semibold text-brand-600 dark:text-brand-400 shrink-0"
                                title="Có tệp minh chứng đính kèm"
                              >
                                <Paperclip className="w-2.5 h-2.5 shrink-0" />
                                <span>Tệp</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Cột 5: Trạng thái duyệt */}
                    <td className="py-2.5 px-2.5 align-middle text-center">
                      <div className="flex flex-col items-center gap-0.5 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold max-w-full ${statusMeta.badgeClass}`}
                          title={statusMeta.label}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotColor} ${
                              statusMeta.isPulse ? 'animate-pulse' : ''
                            }`}
                          />
                          <span className="truncate">{statusMeta.label}</span>
                        </span>
                        {item.trang_thai === 'approved' && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-full mt-0.5" title={`Duyệt bởi: ${getApproverDisplayName(item)}`}>
                            {getApproverDisplayName(item)}
                          </span>
                        )}
                        {item.trang_thai === 'pending_bgh' && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-full mt-0.5" title={`Khoa đã thông qua: ${getStep1ApproverName(item)}`}>
                            Khoa: {getStep1ApproverName(item)}
                          </span>
                        )}
                        {item.trang_thai === 'rejected' && (
                          <span className="text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-full mt-0.5" title={`Từ chối bởi ${getApproverDisplayName(item)}: ${item.ly_do_tu_choi || ''}`}>
                            {getApproverDisplayName(item)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Cột 6: Thao tác */}
                    <td className="py-2.5 pl-2 pr-3 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center justify-center gap-1">
                        {canApprove && (
                          <>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenApproval(item, 'APPROVE');
                              }}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                              title="Phê duyệt đơn"
                              type="button"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenApproval(item, 'REJECT');
                              }}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                              title="Từ chối đơn"
                              type="button"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {canCancel && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onCancelRequest(itemId, getExpectedVersion(item));
                            }}
                            className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
                            title="Hủy đơn xin nghỉ"
                            type="button"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDetail(item);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Xem chi tiết đơn"
                          type="button"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Table Bottom Pagination & Summary Bar */}
      <ThanhPhanTrang
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={filteredCount}
        pageSize={pageSize}
        itemLabel="đơn xin nghỉ phép"
        onPageChange={onPageChange}
        onPageSizeChange={(newSize) => {
          onPageSizeChange(newSize);
          onPageChange(1);
        }}
      />
    </>
  );
};
