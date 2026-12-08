import React from 'react';
import {
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  User,
  Video,
} from 'lucide-react';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { canApproveLeaveRequest, hasRole } from '../../../utils/phanQuyen';
import type { LeaveRequestData } from '@/services/donNghiPhep.api';
import type { ScheduleItem, UserProfile } from '@/types/index';
import type { NhanSuTongQuan } from '@/utils/thongKeTongQuan.utils';
import { LEAVE_TYPE_META, formatRoomDisplay, formatShortDateDDMM } from './tongQuan.helpers';

// =============================================================================
// PROPS
// =============================================================================

export interface TongQuanBottomSectionProps {
  user: UserProfile | null;
  isPersonalView: boolean;
  selectedDepartment?: { id: string; ten_phong_ban: string; loai_don_vi?: string } | null;
  currentDateStr: string;
  todaySchedules: ScheduleItem[];
  pendingLeaveList: LeaveRequestData[];
  pendingLeaveCount: number;
  allUsersList: NhanSuTongQuan[];
  isApprovingId: string | null;
  onQuickApproveLeave: (id: string) => void;
  onNavigateSchedules: () => void;
  onNavigateLeaveRequests: () => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

export const TongQuanBottomSection: React.FC<TongQuanBottomSectionProps> = ({
  user,
  isPersonalView,
  selectedDepartment = null,
  currentDateStr,
  todaySchedules,
  pendingLeaveList,
  pendingLeaveCount,
  allUsersList,
  isApprovingId,
  onQuickApproveLeave,
  onNavigateSchedules,
  onNavigateLeaveRequests,
}) => {
  const isPureAdminStaff =
    Boolean(user) &&
    !hasRole(user, ['admin', 'bgh', 'giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
  const isHybridFacultyLeader =
    Boolean(user) &&
    hasRole(user, ['truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
  const isSelectedAdminDept =
    !isPersonalView &&
    Boolean(selectedDepartment) &&
    String(selectedDepartment?.loai_don_vi || '').toLowerCase() === 'phong_ban';
  const todayDow = new Date().getDay();
  const isAdminWorkday = todayDow >= 1 && todayDow <= 5;
  const showAutoAdminShift =
    todaySchedules.length === 0 &&
    isAdminWorkday &&
    ((isPersonalView && (isPureAdminStaff || isHybridFacultyLeader)) || isSelectedAdminDept);
  const autoAdminShiftUnitLabel = isSelectedAdminDept
    ? selectedDepartment?.ten_phong_ban || 'Phòng ban hành chính'
    : (user as { don_vi_chinh?: { ten_phong_ban?: string } } | null)?.don_vi_chinh?.ten_phong_ban || 'Khối hành chính';
  const effectiveScheduleCount = showAutoAdminShift ? 1 : todaySchedules.length;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left (7 cols): Lịch Họp Giao Ban & Sự Kiện Trọng Tâm Hôm Nay */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <CalendarDays className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {isPersonalView
                    ? isPureAdminStaff
                      ? 'Lịch Làm Việc Của Tôi'
                      : 'Lịch Giảng Dạy & Công Tác Của Tôi'
                    : 'Lịch Giảng Dạy Hôm Nay'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{currentDateStr}</p>
              </div>
            </div>
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 px-2.5 py-1 rounded-full shrink-0">
              {showAutoAdminShift ? '1 ca hành chính' : `${effectiveScheduleCount} lịch trình`}
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {todaySchedules.length > 0 ? (
              todaySchedules.slice(0, 4).map((sched: any, sIdx) => {
                const subjectName = sched.mon_hoc?.ten_mon || 'Lịch giảng dạy';
                const subjectCode = sched.mon_hoc?.ma_mon || '';
                const shiftName = sched.ca?.ten_ca || '';
                const teacherName = sched.nguoi_dung?.ho_ten || '';
                const isMakeup = sched.loai_lich === 'day_bu';
                const isOnline = Boolean(sched.la_truc_tuyen);
                const startHHMM = String(sched.gio_bat_dau || '').slice(0, 5);
                const endHHMM = String(sched.gio_ket_thuc || '').slice(0, 5);

                const accentBorder = isMakeup
                  ? 'border-l-amber-500'
                  : isOnline
                    ? 'border-l-sky-500'
                    : 'border-l-indigo-500';
                const timePillCls = isMakeup
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60'
                  : isOnline
                    ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60'
                    : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/60';
                const badgeCls = isMakeup
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60'
                  : isOnline
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-800/60'
                    : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/60';
                const badgeLabel = isMakeup ? 'Dạy bù' : isOnline ? 'Trực tuyến' : 'Chính khóa';

                return (
                  <div
                    key={sched.id || sIdx}
                    className={`group p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 border-l-4 ${accentBorder} transition-all flex items-center justify-between gap-3`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Khung giờ dạy trực quan thay cho ô ngày lặp lại */}
                      <div className={`w-16 py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center shrink-0 font-mono ${timePillCls}`}>
                        <span className="text-xs font-extrabold leading-tight">{startHHMM || '--:--'}</span>
                        <span className="text-[10px] opacity-75 leading-tight">{endHHMM || '--:--'}</span>
                      </div>

                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {subjectCode && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0">
                              {subjectCode}
                            </span>
                          )}
                          <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {subjectName}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {teacherName && (
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 truncate">
                              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{teacherName}</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 truncate">
                            {isOnline ? (
                              <Video className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            ) : (
                              <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            )}
                            <span>{formatRoomDisplay(sched.phong_hoc)}</span>
                          </span>
                          {shiftName && (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
                              • {shiftName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${badgeCls}`}>
                      {badgeLabel}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-10 text-center flex flex-col items-center justify-center text-slate-400">
              {showAutoAdminShift ? (
                <div className="w-full p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/70 border-l-4 border-l-emerald-500 flex items-center justify-between gap-3 text-left">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 py-1.5 px-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white/80 dark:bg-slate-900/60 text-emerald-700 dark:text-emerald-300 flex flex-col items-center justify-center shrink-0 font-mono">
                      <span className="text-xs font-extrabold leading-tight">08:00</span>
                      <span className="text-[10px] opacity-75 leading-tight">17:00</span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                        Ca Hành chính
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                        {isPersonalView && isHybridFacultyLeader
                          ? `${autoAdminShiftUnitLabel} • Không có tiết dạy hôm nay (Trực hành chính T2–T6)`
                          : `${autoAdminShiftUnitLabel} • Thứ 2 – Thứ 6 (trừ ngày lễ)`}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                    Tự động
                  </span>
                </div>
              ) : (
                <>
                  <Calendar className="w-8 h-8 mb-2 stroke-[1.5] text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isPersonalView && isPureAdminStaff
                    ? 'Hôm nay là cuối tuần — Nghỉ theo lịch hành chính (Thứ 2 – Thứ 6).'
                    : 'Hôm nay chưa có lịch giảng dạy hoặc hội họp nào.'}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  Lịch công tác được cập nhật tự động khi có phân công thời khóa biểu.
                </p>
                </>
              )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {todaySchedules.length > 4
              ? `Đang hiển thị 4 / ${todaySchedules.length} lịch hôm nay`
              : showAutoAdminShift
                ? '1 ca hành chính hôm nay'
                : `Tổng ${effectiveScheduleCount} lịch trong ngày`}
          </span>
          <button
            onClick={onNavigateSchedules}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
            type="button"
          >
            <span>{isPersonalView ? 'Xem lịch biểu cá nhân' : 'Xem lịch biểu toàn trường'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right (5 cols): Duyệt Nhanh Đơn Công Tác & Nghỉ Phép */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {isPersonalView ? 'Đơn Từ Cá Nhân Đang Chờ' : 'Đơn Chờ Phê Duyệt'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isPersonalView ? 'Các đơn nghỉ phép, dạy bù bạn đã gửi' : 'Nghỉ phép, dạy bù & giải trình công'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 text-xs font-bold border border-rose-200/80 dark:border-rose-800/70 shrink-0">
              {pendingLeaveCount} đang chờ
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {pendingLeaveList.length > 0 ? (
              pendingLeaveList.slice(0, 4).map((reqItem) => {
                const staffName = reqItem.nguoi_dung?.ho_ten || 'Cán bộ';
                const staffCode = reqItem.nguoi_dung?.ma_can_bo || 'CB';
                const matchedUser = allUsersList.find((u) => String(u.id) === String(reqItem.nguoi_dung?.id || reqItem.nguoi_dung_id));
                const staffAvatar = reqItem.nguoi_dung?.anh_dai_dien || matchedUser?.anh_dai_dien || null;
                const isApproving = isApprovingId === reqItem.id;
                const typeMeta = LEAVE_TYPE_META[reqItem.loai_don] || {
                  label: 'Đơn từ',
                  badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const startShort = formatShortDateDDMM(reqItem.ngay_bat_dau);
                const endShort = formatShortDateDDMM(reqItem.ngay_ket_thuc);
                const dateSpan =
                  startShort && endShort && startShort !== endShort
                    ? `${startShort}–${endShort}`
                    : startShort;
                const stageLabel =
                  reqItem.trang_thai === 'pending_dean'
                    ? 'Chờ Khoa'
                    : reqItem.trang_thai === 'pending_bgh'
                      ? 'Chờ BGH'
                      : 'Chờ duyệt';

                return (
                  <div
                    key={reqItem.id}
                    className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 transition-all flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <UserAvatar
                        name={staffName}
                        avatarUrl={staffAvatar}
                        staffCode={reqItem.nguoi_dung?.ma_can_bo || matchedUser?.ma_can_bo || reqItem.nguoi_dung?.id || reqItem.nguoi_dung_id || staffName}
                        size="md"
                        className="mt-0.5"
                      />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {staffName}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {staffCode}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none ${typeMeta.badgeCls}`}>
                            {typeMeta.label}
                          </span>
                          {dateSpan && (
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {dateSpan}
                              {Number(reqItem.so_ngay) > 0 ? ` (${reqItem.so_ngay}d)` : ''}
                            </span>
                          )}
                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            • {stageLabel}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1" title={reqItem.ly_do || ''}>
                          {reqItem.ly_do || 'Đề xuất theo lịch công tác cá nhân'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                      {canApproveLeaveRequest(user, reqItem) && (
                        <button
                          disabled={isApproving}
                          onClick={() => onQuickApproveLeave(reqItem.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                          type="button"
                        >
                          {isApproving ? '...' : 'Duyệt'}
                        </button>
                      )}
                      <button
                        onClick={onNavigateLeaveRequests}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        type="button"
                      >
                        Xem
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-10 text-center flex flex-col items-center justify-center text-slate-400">
                <CheckCircle2 className="w-8 h-8 mb-2 stroke-[1.5] text-emerald-500/80" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isPersonalView
                    ? 'Bạn chưa có đơn từ nào đang chờ duyệt.'
                    : 'Không có đơn xin nghỉ phép nào đang chờ duyệt.'}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  {isPersonalView
                    ? 'Khi bạn gửi đơn nghỉ phép hoặc dạy bù, trạng thái sẽ hiển thị tại đây.'
                    : 'Tất cả đề xuất đã được giải quyết hoặc chưa phát sinh đơn mới.'}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isPersonalView
              ? pendingLeaveCount > 0
                ? `Bạn có ${pendingLeaveCount} đơn đang chờ duyệt`
                : 'Không có đơn đang chờ'
              : pendingLeaveCount > 0
                ? `Còn ${pendingLeaveCount} đơn cần xử lý`
                : 'Đã xử lý sạch đơn chờ'}
          </span>
          <button
            onClick={onNavigateLeaveRequests}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
            type="button"
          >
            <span>
              {isPersonalView ? 'Quản lý đơn từ của tôi' : `Quản lý tất cả đơn (${pendingLeaveCount})`}
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
