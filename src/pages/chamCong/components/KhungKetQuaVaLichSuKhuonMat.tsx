import React from 'react';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { AttendancePunchResult, AttendanceHistoryItem } from '@/services/chamCong.api';
import UserAvatar from '@/components/chung/AnhDaiDienNguoiDung';

interface KhungKetQuaVaLichSuKhuonMatProps {
  authUser: any;
  lastResult: AttendancePunchResult | null;
  capturedPreview: string | null;
  recentPunches: AttendanceHistoryItem[];
  onRefreshHistory: () => void;
}

export const KhungKetQuaVaLichSuKhuonMat: React.FC<KhungKetQuaVaLichSuKhuonMatProps> = ({
  authUser,
  lastResult,
  capturedPreview,
  recentPunches,
  onRefreshHistory,
}) => {
  return (
    <div className="xl:col-span-2 lg:col-span-1 space-y-4 min-w-0">
      {/* 1. THẺ KẾT QUẢ VỪA ĐIỂM DANH */}
      {lastResult ? (
        <div className="p-4 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-3 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Xác Thực Thành Công
            </span>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
              {new Date().toLocaleTimeString('vi-VN')}
            </span>
          </div>

          <div className="flex items-center gap-3.5 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/80 shadow-xs">
            <UserAvatar
              user={{
                ho_ten: lastResult.user?.ho_ten,
                anh_dai_dien: capturedPreview || lastResult.user?.anh_dai_dien,
                ma_can_bo: lastResult.user?.ma_can_bo,
              }}
              size="lg"
              shape="circle"
              className="shrink-0 ring-2 ring-emerald-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900"
            />
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate">
                {lastResult.user?.ho_ten || 'Cán bộ'}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {lastResult.user?.ma_can_bo ? `${lastResult.user.ma_can_bo} • ` : ''}
                {(lastResult.user?.vai_tro_chinh || 'GIẢNG VIÊN').toUpperCase()}
              </p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {(() => {
                  const st = lastResult.record?.trang_thai;
                  const label =
                    st === 'on_time'
                      ? 'ĐÚNG GIỜ'
                      : st === 'late'
                        ? `ĐI MUỘN${lastResult.record?.di_muon_phut ? ` (${lastResult.record.di_muon_phut}p)` : ''}`
                        : st === 'early_leave'
                          ? `VỀ SỚM${lastResult.record?.ve_som_phut ? ` (${lastResult.record.ve_som_phut}p)` : ''}`
                          : st === 'thieu_check_out'
                            ? 'THIẾU CHECK-OUT'
                            : 'GHI NHẬN';
                  const cls =
                    st === 'on_time'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : st === 'late' || st === 'early_leave'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        : st === 'thieu_check_out'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                          : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300';
                  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cls}`}>{label}</span>;
                })()}
                {lastResult.diem_tin_cay !== undefined && lastResult.diem_tin_cay !== null && (
                  <span className="text-[10px] text-slate-400 font-medium">
                    Độ tin cậy: {(lastResult.diem_tin_cay * 100).toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Khi chưa có lượt quét mới: hiển thị thẻ thông tin cán bộ đăng nhập */
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
            Cán Bộ Vận Hành
          </span>
          <div className="flex items-center gap-3">
            <UserAvatar
              user={{
                ho_ten: authUser?.ho_ten,
                anh_dai_dien: authUser?.anh_dai_dien,
                ma_can_bo: authUser?.ma_can_bo,
              }}
              size="md"
              shape="circle"
              className="shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                {authUser?.ho_ten || 'Cán Bộ Hệ Thống'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {authUser?.ma_can_bo ? `${authUser.ma_can_bo} • ` : ''}
                {authUser?.email || 'admin@university.edu.vn'}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Sẵn sàng nhận diện khuôn mặt mọi cán bộ đứng trước camera</span>
          </p>
        </div>
      )}

      {/* 2. THẺ LỊCH SỬ CHẤM CÔNG HÔM NAY */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Lượt Chấm Công Hôm Nay
            </h3>
            {recentPunches.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold">
                {recentPunches.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onRefreshHistory}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
            title="Làm mới lịch sử"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentPunches.length === 0 ? (
          <div className="py-8 text-center text-slate-400 dark:text-slate-500 space-y-1">
            <Clock className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
            <p className="text-xs font-medium">Chưa có dữ liệu chấm công hôm nay</p>
            <p className="text-[11px] text-slate-400">Các lượt quẹt thẻ khuôn mặt thành công sẽ hiển thị ở đây.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar text-xs">
            {recentPunches.map((item) => {
              const timeStr = item.thoi_gian_vao
                ? new Date(item.thoi_gian_vao).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '--:--';
              const statusMap: Record<string, { label: string; cls: string }> = {
                on_time: { label: 'ĐÚNG GIỜ', cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400' },
                late: { label: 'ĐI MUỘN', cls: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400' },
                early_leave: { label: 'VỀ SỚM', cls: 'bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-400' },
                excused_absence: { label: 'NGHỈ PHÉP', cls: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400' },
                thieu_check_out: { label: 'THIẾU CHECK-OUT', cls: 'bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400' },
                absent: { label: 'VẮNG MẶT', cls: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400' },
              };
              const stMeta = statusMap[item.trang_thai || ''] || {
                label: String(item.trang_thai || 'GHI NHẬN').toUpperCase(),
                cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
              };

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-slate-100/70"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <UserAvatar
                      user={{
                        ho_ten: item.nguoi_dung?.ho_ten,
                        anh_dai_dien: item.nguoi_dung?.anh_dai_dien,
                        ma_can_bo: item.nguoi_dung?.ma_can_bo,
                      }}
                      size="sm"
                      shape="circle"
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.nguoi_dung?.ho_ten || 'Cán bộ'}
                      </p>
                      <span className="text-[10px] text-slate-400 block truncate">
                        {item.ca?.ten_ca || 'Ca hành chính'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-2">
                    <span className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                      {timeStr}
                    </span>
                    <div>
                      <span className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-bold ${stMeta.cls}`}>
                        {stMeta.label}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
