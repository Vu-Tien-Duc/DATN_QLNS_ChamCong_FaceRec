import React from 'react';
import {
  MapPin,
  Navigation,
  RefreshCw,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { ShiftItem } from '../../../services/caLamViec.api';
import { UserProfile } from '../../../types/index';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { CampusConfig } from '../../../hooks/useDiemDanhTrucTuyenVaQr';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface KhungDiemDanhGpsProps {
  embedded: boolean;
  actionType: 'check_in' | 'check_out';
  onChangeActionType: (next: 'check_in' | 'check_out') => void;
  now: Date;
  authUser: UserProfile | null;
  campus: CampusConfig | null;
  campusConfigError: string;
  coords: { lat: number; lng: number; accuracy?: number } | null;
  gpsLoading: boolean;
  gpsError: string;
  distanceMeters: number | null;
  isInsideCampus: boolean | null;
  shifts: ShiftItem[];
  selectedShiftId: string;
  setSelectedShiftId: (val: string) => void;
  isSubmitting: boolean;
  onRefreshLocation: () => void;
  onSubmitOnline: () => void;
}

export const KhungDiemDanhGps: React.FC<KhungDiemDanhGpsProps> = ({
  embedded,
  actionType,
  onChangeActionType,
  now,
  authUser,
  campus,
  campusConfigError,
  coords,
  gpsLoading,
  gpsError,
  distanceMeters,
  isInsideCampus,
  shifts,
  selectedShiftId,
  setSelectedShiftId,
  isSubmitting,
  onRefreshLocation,
  onSubmitOnline,
}) => (
  <div
    className={
      embedded
        ? 'space-y-4'
        : 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-5'
    }
  >
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div className="inline-flex p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
        <button
          type="button"
          onClick={() => onChangeActionType('check_in')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            actionType === 'check_in'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>Vào Ca (Check-in)</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeActionType('check_out')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            actionType === 'check_out'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Tan Ca (Check-out)</span>
        </button>
      </div>

      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
        <Clock className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
        <span>{now.toLocaleTimeString('vi-VN')}</span>
        <span className="text-slate-300 dark:text-slate-600">|</span>
        <span className="text-slate-500 dark:text-slate-400 font-sans font-medium">
          {now.toLocaleDateString('vi-VN')}
        </span>
      </div>
    </div>

    <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
      <UserAvatar
        user={authUser}
        name={authUser?.ho_ten}
        staffCode={authUser?.ma_can_bo}
        size="md"
        shape="circle"
      />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
          {authUser?.ho_ten || 'Cán bộ / Giảng viên'}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
          {authUser?.ma_can_bo || '—'} • {authUser?.email || ''}
        </div>
      </div>
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300 border border-brand-200/70 dark:border-brand-800/60 shrink-0">
        <ShieldCheck className="w-3.5 h-3.5" />
        GPS Geofence
      </span>
    </div>

    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
              isInsideCampus === true
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                : isInsideCampus === false
                  ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <MapPin className="w-4 h-4" />
          </div>
          {campus ? (
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Xác thực vị trí khuôn viên ({campus.name})
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Bán kính hợp lệ: <strong>{campus.radiusMeters} m</strong>
              </div>
              {campus.isFallback && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300">
                  Đang dùng cấu hình dự phòng của máy chủ; cần xác minh tọa độ môi trường.
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Chưa có cấu hình cơ sở
              </div>
              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                {campusConfigError || 'Đang tải cấu hình cơ sở...'}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRefreshLocation}
          disabled={gpsLoading}
          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
          <span>Định vị lại</span>
        </button>
      </div>

      {gpsError && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{gpsError}</span>
        </div>
      )}

      {coords ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-medium text-slate-400 uppercase">Tọa độ hiện tại</div>
            <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </div>
            {typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy) && (
              <div className="text-[10px] text-slate-400 mt-0.5">
                Sai số ±{Math.round(coords.accuracy)} m
              </div>
            )}
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-medium text-slate-400 uppercase">Khoảng cách tới cơ sở</div>
            <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
              {distanceMeters !== null
                ? distanceMeters >= 1000
                  ? `Cách ${(distanceMeters / 1000).toFixed(2)} km`
                  : `Cách ${distanceMeters} m`
                : '—'}
            </div>
            {campus && distanceMeters !== null && (
              <div className="text-[10px] text-slate-400 mt-0.5">
                Giới hạn {campus.radiusMeters} m
              </div>
            )}
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-medium text-slate-400 uppercase">Trạng thái vị trí</div>
            <div
              className={`text-xs font-bold mt-0.5 flex items-center gap-1 ${
                isInsideCampus
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isInsideCampus ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Trong khuôn viên
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Ngoài vùng GPS
                </>
              )}
            </div>
          </div>
        </div>
      ) : !gpsError ? (
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 py-1">
          <Navigation className="w-3.5 h-3.5 animate-pulse text-brand-500" />
          <span>Đang lấy tọa độ GPS từ thiết bị...</span>
        </div>
      ) : null}
    </div>

    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
        Ca làm việc áp dụng
      </label>
      <CustomSelect
        value={selectedShiftId}
        onChange={(e) => setSelectedShiftId(e.target.value)}
        className="w-full h-9 px-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-500 cursor-pointer"
      >
        <option value="">Tự động nhận diện ca theo lịch / khung giờ hiện tại</option>
        {shifts.map((s) => (
          <option key={s.id} value={s.id}>
            {s.ten_ca} ({s.gio_bat_dau} – {s.gio_ket_thuc})
          </option>
        ))}
      </CustomSelect>
    </div>

    <button
      type="button"
      onClick={onSubmitOnline}
      disabled={isSubmitting || gpsLoading || !coords}
      className={`w-full h-11 rounded-xl font-bold text-sm text-white shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        actionType === 'check_out' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-brand-600 hover:bg-brand-700'
      }`}
    >
      {isSubmitting ? (
        <>
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Đang ghi nhận điểm danh...</span>
        </>
      ) : gpsLoading ? (
        <>
          <Navigation className="w-4 h-4 animate-pulse" />
          <span>Đang lấy tọa độ GPS...</span>
        </>
      ) : !coords ? (
        <>
          <MapPin className="w-4 h-4" />
          <span>Chưa lấy được vị trí GPS</span>
        </>
      ) : actionType === 'check_out' ? (
        <>
          <LogOut className="w-4 h-4" />
          <span>Xác Nhận Tan Ca Trực Tuyến</span>
        </>
      ) : (
        <>
          <LogIn className="w-4 h-4" />
          <span>Xác Nhận Vào Ca Trực Tuyến</span>
        </>
      )}
    </button>
  </div>
);
