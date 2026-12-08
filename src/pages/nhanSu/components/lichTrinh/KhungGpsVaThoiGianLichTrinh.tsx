import React from 'react';
import { MapPin, Loader2, LocateFixed, Lock } from 'lucide-react';
import { ShiftItem } from '../../../../types/index';
import {
  ScheduleFormData,
  toMinutesOfDay,
  extractPeriodRangeFromShiftName,
} from './lichTrinh.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface KhungGpsVaThoiGianLichTrinhProps {
  formData: ScheduleFormData;
  setFormData: React.Dispatch<React.SetStateAction<ScheduleFormData>>;
  isLocatingGps: boolean;
  isAdministrativeScheduleForm: boolean;
  selectedShift?: ShiftItem | null;
  lockedRoomGps?: { ma_phong: string; ban_kinh_met: number } | null;
  onLocateGps: () => void;
}

export const KhungGpsVaThoiGianLichTrinh: React.FC<KhungGpsVaThoiGianLichTrinhProps> = ({
  formData,
  setFormData,
  isLocatingGps,
  isAdministrativeScheduleForm,
  selectedShift,
  lockedRoomGps = null,
  onLocateGps,
}) => {
  const isRoomGpsLocked = Boolean(lockedRoomGps) && !formData.la_truc_tuyen;
  const periodRange = !isAdministrativeScheduleForm
    ? extractPeriodRangeFromShiftName(selectedShift?.ten_ca)
    : null;
  const maxPeriodEnd = periodRange ? periodRange.tiet_bat_dau + periodRange.so_tiet - 1 : 20;

  return (
  <>
    {!isAdministrativeScheduleForm && (
      <div className="flex items-center gap-2.5 py-1">
        <input
          type="checkbox"
          id="la_truc_tuyen_cb"
          checked={Boolean(formData.la_truc_tuyen)}
          onChange={(e) => setFormData({ ...formData, la_truc_tuyen: e.target.checked })}
          className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
        />
        <label
          htmlFor="la_truc_tuyen_cb"
          className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none"
        >
          Lịch dạy trực tuyến (online) – bỏ qua kiểm tra GPS khi chấm công
        </label>
      </div>
    )}

    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-rose-500" />
          <span>Tọa độ GPS &amp; Bán kính điểm danh (Geofence)</span>
        </label>
        <div className="flex items-center gap-2">
          {isRoomGpsLocked && lockedRoomGps ? (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold"
              title="Tọa độ cố định theo Danh mục phòng học tại Cài đặt hệ thống"
            >
              <Lock className="w-3 h-3" />
              <span>Khóa theo phòng {lockedRoomGps.ma_phong}</span>
            </span>
          ) : (
            <>
              <span className="text-[10px] text-slate-400">
                Phòng mới sẽ tự lưu vào Cài đặt
              </span>
              <button
                type="button"
                onClick={onLocateGps}
                disabled={isLocatingGps}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                title="Lấy tọa độ GPS hiện tại của thiết bị điền vào Vĩ độ / Kinh độ"
              >
                {isLocatingGps ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <LocateFixed className="w-3 h-3" />
                )}
                <span>{isLocatingGps ? 'Đang định vị...' : 'Đặt vị trí hiện tại'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="space-y-0.5">
          <span className="text-[10px] text-slate-400">Vĩ độ (Lat):</span>
          <input
            type="number"
            step="any"
            readOnly={isRoomGpsLocked}
            value={formData.vi_do}
            onChange={(e) => {
              if (isRoomGpsLocked) return;
              setFormData({ ...formData, vi_do: Number(e.target.value) });
            }}
            className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 ${
              isRoomGpsLocked
                ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
            }`}
          />
        </div>
        <div className="space-y-0.5">
          <span className="text-[10px] text-slate-400">Kinh độ (Lng):</span>
          <input
            type="number"
            step="any"
            readOnly={isRoomGpsLocked}
            value={formData.kinh_do}
            onChange={(e) => {
              if (isRoomGpsLocked) return;
              setFormData({ ...formData, kinh_do: Number(e.target.value) });
            }}
            className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 ${
              isRoomGpsLocked
                ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
            }`}
          />
        </div>
        <div className="space-y-0.5">
          <span className="text-[10px] text-slate-400">Bán kính hợp lệ (mét):</span>
          <input
            type="number"
            min={10}
            max={1000}
            readOnly={isRoomGpsLocked}
            value={formData.ban_kinh_met}
            onChange={(e) => {
              if (isRoomGpsLocked) return;
              setFormData({ ...formData, ban_kinh_met: Number(e.target.value) });
            }}
            className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 ${
              isRoomGpsLocked
                ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
            }`}
          />
        </div>
      </div>
    </div>

    <div
      className={`grid grid-cols-2 ${isAdministrativeScheduleForm ? 'sm:grid-cols-2' : 'sm:grid-cols-4'} gap-3`}
    >
      <div className="space-y-1">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Giờ bắt đầu <span className="text-rose-500">*</span>
        </label>
        <input
          type="time"
          min={selectedShift?.gio_bat_dau || undefined}
          max={selectedShift?.gio_ket_thuc || undefined}
          value={formData.gio_bat_dau}
          onChange={(e) => setFormData({ ...formData, gio_bat_dau: e.target.value })}
          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Giờ kết thúc <span className="text-rose-500">*</span>
        </label>
        <input
          type="time"
          min={selectedShift?.gio_bat_dau || undefined}
          max={selectedShift?.gio_ket_thuc || undefined}
          value={formData.gio_ket_thuc}
          onChange={(e) => setFormData({ ...formData, gio_ket_thuc: e.target.value })}
          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
        />
      </div>

      {!isAdministrativeScheduleForm && (
        <>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tiết bắt đầu <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={periodRange ? periodRange.tiet_bat_dau : 1}
              max={maxPeriodEnd}
              placeholder="VD: 1"
              value={formData.tiet_bat_dau}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  tiet_bat_dau: e.target.value === '' ? '' : Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Số tiết <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={1}
              max={periodRange ? periodRange.so_tiet : 15}
              placeholder="VD: 3"
              value={formData.so_tiet}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  so_tiet: e.target.value === '' ? '' : Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
            />
          </div>
        </>
      )}
    </div>

    {isAdministrativeScheduleForm ? (
      <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl px-3 py-2 -mt-1">
        Lịch Ca Hành chính / công tác chung không yêu cầu nhập Tiết học, Năm học hay Học kỳ.
      </div>
    ) : (
      formData.tiet_bat_dau !== '' &&
      formData.so_tiet !== '' && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 -mt-2">
          {(() => {
            const sMin = toMinutesOfDay(formData.gio_bat_dau);
            const eMin = toMinutesOfDay(formData.gio_ket_thuc);
            const mins =
              formData.gio_bat_dau && formData.gio_ket_thuc && eMin > sMin ? eMin - sMin : 0;
            const endPeriod = Number(formData.tiet_bat_dau) + Number(formData.so_tiet) - 1;
            return `Khung tiết: Tiết ${formData.tiet_bat_dau} – ${endPeriod} (${formData.so_tiet} tiết)${mins > 0 ? ` • Thời lượng ca: ${mins} phút` : ''}`;
          })()}
        </div>
      )
    )}

    {!isAdministrativeScheduleForm && (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Năm học <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={formData.nam_hoc}
            onChange={(e) => setFormData({ ...formData, nam_hoc: e.target.value })}
            placeholder="VD: 2026-2027"
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Học kỳ <span className="text-rose-500">*</span>
          </label>
          <CustomSelect
            value={formData.hoc_ky}
            onChange={(e) =>
              setFormData({
                ...formData,
                hoc_ky: e.target.value === '' ? '' : Number(e.target.value),
              })
            }
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="">-- Chọn học kỳ --</option>
            <option value={1}>Học kỳ 1</option>
            <option value={2}>Học kỳ 2</option>
            <option value={3}>Học kỳ Hè</option>
          </CustomSelect>
        </div>
      </div>
    )}
  </>
  );
};
