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
import type { GpsPermissionState } from '../../../utils/attendanceGps';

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
  gpsPermission?: GpsPermissionState;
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
  gpsPermission = 'unknown',
  distanceMeters,
  isInsideCampus,
  shifts,
  selectedShiftId,
  setSelectedShiftId,
  isSubmitting,
  onRefreshLocation,
  onSubmitOnline,
}) => {
  const isGpsReady = Boolean(coords) && !gpsError;

  return (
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

      {gpsError ? (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/70 space-y-2.5"
        >
          <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1 flex-1">
              <div className="font-bold">
                Yêu cầu bật GPS & cấp quyền truy cập vị trí
              </div>
              <p className="leading-relaxed text-amber-800 dark:text-amber-300">{gpsError}</p>
              {gpsPermission === 'denied' && (
                <p className="text-[11px] text-amber-700/90 dark:text-amber-400">
                  Mẹo: Bấm biểu tượng ổ khóa 🔒 cạnh thanh địa chỉ trình duyệt → mục Vị trí (Location) → chọn &quot;Cho phép&quot;, sau đó nhấn nút bên dưới.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshLocation}
            disabled={gpsLoading}
            className="w-full h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Navigation className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
            <span>{gpsLoading ? 'Đang yêu cầu mở GPS...' : 'Bật GPS & Lấy Vị Trí Ngay'}</span>
          </button>
        </div>
      ) : coords ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-medium text-slate-400 uppercase">Tọa độ hiện tại</div>
            <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-medium text-slate-400 uppercase">Khoảng cách</div>
            <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
              {distanceMeters !== null
                ? distanceMeters >= 1000
                  ? `${(distanceMeters / 1000).toFixed(2)} km`
                  : `${distanceMeters} m`
                : '—'}
            </div>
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
      ) : (
        <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 space-y-2.5">
          <div className="flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
            <Navigation className={`w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400 ${gpsLoading ? 'animate-pulse' : ''}`} />
            <div className="space-y-0.5 flex-1">
              <div className="font-bold">
                {gpsLoading ? 'Đang yêu cầu mở GPS từ thiết bị...' : 'Yêu cầu mở GPS để chấm công trực tuyến'}
              </div>
              <p className="text-[11px] text-blue-700 dark:text-blue-300">
                {gpsPermission === 'prompt'
                  ? 'Vui lòng chọn "Cho phép / Allow" trên hộp thoại trình duyệt và đảm bảo GPS trên thiết bị đang bật.'
                  : 'Hệ thống cần xác thực tọa độ GPS hiện tại của bạn trước khi cho phép điểm danh.'}
              </p>
            </div>
          </div>
          {!gpsLoading && (
            <button
              type="button"
              onClick={onRefreshLocation}
              className="w-full h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Bật GPS & Cấp Quyền Định Vị</span>
            </button>
          )}
        </div>
      )}
    </div>

    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
        Ca làm việc áp dụng
      </label>
      <select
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
      </select>
    </div>

    {!isGpsReady && (
      <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 text-center">
        Vui lòng bật GPS và cho phép trình duyệt lấy vị trí chính xác để mở khóa chấm công trực tuyến.
      </p>
    )}

    <button
      type="button"
      onClick={onSubmitOnline}
      disabled={isSubmitting || gpsLoading || !isGpsReady}
      className={`w-full h-11 rounded-xl font-bold text-sm text-white shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        actionType === 'check_out' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-brand-600 hover:bg-brand-700'
      }`}
    >
      {isSubmitting ? (
        <>
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Đang ghi nhận điểm danh...</span>
        </>
      ) : !isGpsReady ? (
        <>
          <Navigation className="w-4 h-4" />
          <span>{gpsLoading ? 'Đang lấy tọa độ GPS...' : 'Cần Bật GPS Để Xác Nhận'}</span>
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
};
