import React from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  X,
  ShieldCheck,
  Building,
  Clock,
  Calendar,
} from 'lucide-react';
import {
  AttendanceSuccessInfo,
  getRoleBadgeStyle,
} from './veKhungHudQuetChamCong';

interface PopupXacNhanChamCongProps {
  successInfo: AttendanceSuccessInfo;
  isCheckIn: boolean;
  confirming: boolean;
  countdown: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PopupXacNhanChamCong: React.FC<PopupXacNhanChamCongProps> = ({
  successInfo,
  isCheckIn,
  confirming,
  countdown,
  onCancel,
  onConfirm,
}) => {
  return (
    <div className="bg-slate-900 border border-indigo-500/30 rounded-3xl p-6 text-white shadow-2xl shadow-black/60 ring-1 ring-white/10 max-w-lg w-full relative overflow-hidden flex flex-col items-center text-center gap-4 max-h-[92vh] overflow-y-auto custom-scrollbar animate-in zoom-in-95 duration-200">
      {/* Glow trang trí */}
      <div
        className={`absolute top-0 right-0 w-56 h-56 rounded-full blur-3xl pointer-events-none ${
          isCheckIn ? 'bg-emerald-500/20' : 'bg-amber-500/20'
        }`}
      />

      {/* Header Popup */}
      <div className="w-full flex items-center justify-between pb-2 border-b border-white/10 relative z-10">
        <span
          className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${
            isCheckIn
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
          }`}
        >
          {isCheckIn ? 'Xác nhận Vào Ca (Check-in)' : 'Xác nhận Tan Ca (Check-out)'}
        </span>

        <button
          onClick={onCancel}
          disabled={confirming}
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-bold border border-white/10 hover:border-rose-500/30 disabled:opacity-50"
          title="Tắt popup (Hủy - Không chấm công)"
        >
          <X className="w-4 h-4" />
          <span>Tắt popup</span>
        </button>
      </div>

      {/* Frame ảnh thực tế chụp từ camera */}
      <div className="relative mx-auto my-1">
        <div
          className={`relative w-36 h-36 rounded-3xl overflow-hidden border-2 shadow-2xl ${
            isCheckIn
              ? 'border-emerald-400 shadow-emerald-500/30 ring-4 ring-emerald-500/20'
              : 'border-amber-400 shadow-amber-500/30 ring-4 ring-amber-500/20'
          }`}
        >
          <img
            src={successInfo.snapshotUrl || ''}
            alt={successInfo.user.ho_ten}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
          <div className="absolute bottom-1.5 inset-x-0 flex items-center justify-center">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-black/70 backdrop-blur-xs text-white border border-white/20 flex items-center gap-1">
              <Camera className="w-2.5 h-2.5 text-cyan-300" /> Ảnh quét Face AI
            </span>
          </div>
        </div>

        <div
          className={`absolute -top-2 -right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-lg border-2 border-slate-900 ${
            isCheckIn ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'
          }`}
        >
          <CheckCircle2 className="w-5 h-5" />
        </div>
      </div>

      {/* Họ tên & Email */}
      <div className="space-y-0.5">
        <h3 className="text-2xl font-black text-white">{successInfo.user.ho_ten}</h3>
        {successInfo.user.email && (
          <p className="text-xs text-indigo-200/70">{successInfo.user.email}</p>
        )}
      </div>

      {/* Card chi tiết: ROLE, PHÒNG BAN, THỜI GIAN */}
      <div className="w-full bg-slate-950/70 p-4 rounded-2xl border border-white/10 space-y-3 text-xs text-left">
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <span className="text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-400" /> Vai trò (Role):
          </span>
          <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${getRoleBadgeStyle(successInfo.user.role)}`}>
            {successInfo.user.role}
          </span>
        </div>

        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <span className="text-slate-400 flex items-center gap-2">
            <Building className="w-4 h-4 text-emerald-400" /> Đơn vị:
          </span>
          <span className="font-bold text-white">{successInfo.user.department}</span>
        </div>

        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <span className="text-slate-400 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" /> Giờ quét:
          </span>
          <span className="font-mono font-bold text-white text-sm">{successInfo.timeStr}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-cyan-400" /> Ngày:
          </span>
          <span className="font-medium text-slate-300">{successInfo.dateStr}</span>
        </div>
      </div>

      {/* Nút hành động */}
      <div className="w-full flex items-center gap-3 pt-2">
        <button
          onClick={onCancel}
          disabled={confirming}
          className="flex-1 py-3 px-4 rounded-xl font-bold bg-white/10 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 transition-all cursor-pointer text-xs border border-white/10 flex items-center justify-center gap-1.5 disabled:opacity-50"
          title="Hủy bỏ mà không tính công"
        >
          <X className="w-4 h-4" />
          <span>Hủy Bỏ</span>
        </button>

        <button
          onClick={onConfirm}
          disabled={confirming}
          className={`flex-1 py-3 px-4 rounded-xl font-black text-xs transition-all shadow-lg cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 ${
            isCheckIn
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
              : 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/30'
          }`}
        >
          {confirming ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tính công...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Xác nhận {isCheckIn ? 'Vào Ca' : 'Tan Ca'} ({countdown}s)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
