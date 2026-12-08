import React from 'react';
import {
  Clock,
  MapPin,
  Building2,
  Eye,
  Edit,
  AlertTriangle,
  Trash2,
  Loader2,
  Table as TableIcon,
} from 'lucide-react';
import { ThanhPhanTrang } from '../../../../components/chung/ThanhPhanTrang';
import {
  ScheduleItem,
  ShiftItem,
  SubjectItem,
  UserProfile,
} from '../../../../types/index';
import {
  WEEKDAYS,
  toIsoDateString,
  getScheduleLecturer,
  getScheduleShift,
  resolveSubject,
  getActiveOrUpcomingExceptions,
  getNoSubjectWorkLabel,
} from './lichTrinh.helpers';

interface LichTrinhTableViewProps {
  loading: boolean;
  paginatedSchedules: ScheduleItem[];
  totalItems: number;
  tablePage: number;
  totalPages: number;
  tablePageSize: number;
  subjects: SubjectItem[];
  shifts: ShiftItem[];
  lecturers: UserProfile[];
  canModifyScheduleItem: (item: ScheduleItem) => boolean;
  adminFallbackMessage?: string;
  getUserDepartmentName: (u: any) => string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (newSize: number) => void;
  onOpenDetail: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenEdit: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenException: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onDelete: (id: string, e?: React.MouseEvent) => void;
}

export const LichTrinhTableView: React.FC<LichTrinhTableViewProps> = ({
  loading,
  paginatedSchedules,
  totalItems,
  tablePage,
  totalPages,
  tablePageSize,
  subjects,
  shifts,
  lecturers,
  canModifyScheduleItem,
  adminFallbackMessage,
  getUserDepartmentName,
  onPageChange,
  onPageSizeChange,
  onOpenDetail,
  onOpenEdit,
  onOpenException,
  onDelete,
}) => (
  <div className="w-full overflow-hidden">
    <div className="overflow-x-auto custom-scrollbar">
      <table className="w-full min-w-[880px] text-left text-xs border-collapse">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-850/80 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-extrabold uppercase tracking-wider text-[11px]">
            <th className="p-3.5 w-12 text-center">#</th>
            <th className="p-3.5">Học phần / Môn học</th>
            <th className="p-3.5">Giảng viên / Cán bộ</th>
            <th className="p-3.5">Ngành / Đơn vị</th>
            <th className="p-3.5">Lịch giảng dạy</th>
            <th className="p-3.5">Ca làm việc</th>
            <th className="p-3.5">Địa điểm</th>
            <th className="p-3.5 text-center">Loại lịch</th>
            <th className="p-3.5 text-right w-28">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
          {loading ? (
            <tr>
              <td colSpan={9} className="p-16 text-center text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
                Đang tải bảng danh sách...
              </td>
            </tr>
          ) : paginatedSchedules.length === 0 ? (
            <tr>
              <td colSpan={9} className="p-16 text-center text-slate-400">
                <TableIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {adminFallbackMessage ? 'Không có tiết giảng dạy trong khoảng này' : 'Không tìm thấy phân công lịch nào'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {adminFallbackMessage || 'Vui lòng thử tìm kiếm khác hoặc xóa bộ lọc.'}
                </p>
              </td>
            </tr>
          ) : (
            paginatedSchedules.map((item, idx) => {
              const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
              const lec = getScheduleLecturer(item, lecturers);
              const sh = getScheduleShift(item, shifts);
              const teacherName = lec?.ho_ten || 'Chưa phân công';
              const deptName = getUserDepartmentName(lec);
              const roomName = item.phong_hoc || 'Phòng học';
              const subName = subInfo?.name || getNoSubjectWorkLabel(item, shifts, lecturers);
              const subCode = subInfo?.code;
              const shiftName = sh?.ten_ca || 'Ca học tiêu chuẩn';
              const weekdayObj = WEEKDAYS.find((w) => w.value === item.thu_trong_tuan);

              return (
                <tr
                  key={item.id}
                  onClick={() => onOpenDetail(item)}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <td className="p-3.5 text-center font-mono text-slate-400 font-bold">
                    {(tablePage - 1) * tablePageSize + idx + 1}
                  </td>

                  {/* Subject */}
                  <td className="p-3.5">
                    <div className="font-bold text-blue-600 dark:text-blue-400">{subName}</div>
                    {subCode && (
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">Mã: {subCode}</div>
                    )}
                  </td>

                  {/* Lecturer */}
                  <td className="p-3.5">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{teacherName}</div>
                    {lec?.ma_can_bo && (
                      <div className="text-[10px] font-mono text-slate-400">{lec.ma_can_bo}</div>
                    )}
                  </td>

                  {/* Department */}
                  <td className="p-3.5">
                    <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {deptName}
                    </span>
                  </td>

                  {/* Day & Time */}
                  <td className="p-3.5">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      {weekdayObj?.label || 'THỨ HAI'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      {item.gio_bat_dau} - {item.gio_ket_thuc}
                    </div>
                  </td>

                  {/* Shift */}
                  <td className="p-3.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {shiftName}
                    </span>
                  </td>

                  {/* Room */}
                  <td className="p-3.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                      <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                      {roomName}
                    </span>
                  </td>

                  {/* Type */}
                  <td className="p-3.5 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.loai_lich === 'day_bu'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                        }`}
                      >
                        {item.loai_lich === 'day_bu' ? 'Dạy bù' : 'Chính khóa'}
                      </span>
                      {(() => {
                        const activeExceptions = getActiveOrUpcomingExceptions(item, toIsoDateString(new Date()));
                        return activeExceptions.length > 0 ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {activeExceptions.length} ngoại lệ
                          </span>
                        ) : null;
                      })()}
                    </div>
                  </td>

                  {/* Action buttons */}
                  <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                    {canModifyScheduleItem(item) ? (
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          title="Chỉnh sửa"
                          onClick={(e) => onOpenEdit(item, e)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Báo nghỉ / bù"
                          onClick={(e) => onOpenException(item, e)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Xóa"
                          onClick={(e) => onDelete(item.id, e)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        title="Xem chi tiết (Chỉ xem)"
                        onClick={(e) => onOpenDetail(item, e)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>

    {/* Pagination Footer */}
    <ThanhPhanTrang
      currentPage={tablePage}
      totalPages={totalPages}
      totalItems={totalItems}
      pageSize={tablePageSize}
      pageSizeOptions={[10, 25, 50]}
      itemLabel="lịch phân công"
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  </div>
);
