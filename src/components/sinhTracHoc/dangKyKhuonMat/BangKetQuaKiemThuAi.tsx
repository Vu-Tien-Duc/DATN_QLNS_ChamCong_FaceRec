import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanFace,
  User,
  Zap,
} from 'lucide-react';
import { AnhBaoMat } from '@/components/chung/AnhBaoMat';
import { FaceTestResult } from './veKhungHudDangKy';

interface BangKetQuaKiemThuAiProps {
  isTestingRecognition: boolean;
  testResult: FaceTestResult | null;
  currentEmployee: any;
  isCameraActive: boolean;
  onRetryTest: () => void;
  onExecuteTestRecognition: () => void;
  onSwitchToEnroll: () => void;
}

export const BangKetQuaKiemThuAi: React.FC<BangKetQuaKiemThuAiProps> = ({
  isTestingRecognition,
  testResult,
  currentEmployee,
  isCameraActive,
  onRetryTest,
  onExecuteTestRecognition,
  onSwitchToEnroll,
}) => (
  <div className="space-y-3">
    {isTestingRecognition ? (
      <div className="p-6 rounded-2xl border border-brand-200/80 dark:border-brand-800/60 bg-brand-50/40 dark:bg-brand-950/20 flex flex-col items-center justify-center text-center gap-3 py-10">
        <Loader2 className="w-8 h-8 text-brand-600 dark:text-brand-400 animate-spin" />
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-white">Đang đối soát khuôn mặt...</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Trích xuất vector 512D &amp; tính độ tương đồng Cosine
          </p>
        </div>
      </div>
    ) : testResult ? (
      testResult.khop_khuon_mat ? (
        (() => {
          const isMatchCurrent =
            !currentEmployee?.id ||
            String(testResult.nguoi_dung?.id) === String(currentEmployee.id);
          return (
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                isMatchCurrent
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                  : 'border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${
                    isMatchCurrent
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {isMatchCurrent ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                  {isMatchCurrent ? 'Khớp đúng nhân sự' : 'Khớp nhân sự khác'}
                </span>
                {testResult.latencyMs && (
                  <span className="text-[11px] font-mono text-slate-500">
                    {testResult.latencyMs}ms
                  </span>
                )}
              </div>

              {!isMatchCurrent && currentEmployee?.ho_ten && (
                <div className="p-2.5 rounded-xl bg-amber-100/70 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                  Đang kiểm thử hồ sơ <strong>{currentEmployee.ho_ten}</strong>, nhưng AI nhận diện người trước camera là <strong>{testResult.nguoi_dung?.ho_ten}</strong>.
                </div>
              )}

              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                  {testResult.nguoi_dung?.anh_dai_dien ? (
                    <AnhBaoMat
                      src={testResult.nguoi_dung.anh_dai_dien}
                      alt="Avatar"
                      className="w-full h-full object-cover"
                      fallback={<User className="w-5 h-5 text-slate-400" />}
                    />
                  ) : (
                    <User className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {testResult.nguoi_dung?.ho_ten || 'Cán bộ'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
                      {testResult.nguoi_dung?.ma_can_bo || '--'}
                    </span>
                    {' · '}
                    {testResult.nguoi_dung?.ten_phong_ban || 'Nhà trường'}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Độ tương đồng Cosine</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {(testResult.do_tuong_dong ?? testResult.do_tin_cay) !== undefined
                      ? `${Math.round(Number(testResult.do_tuong_dong ?? testResult.do_tin_cay) * 1000) / 10}%`
                      : '--'}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(10, Math.round(Number(testResult.do_tuong_dong ?? testResult.do_tin_cay ?? 0) * 100)))}%`,
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={onRetryTest}
                className="w-full h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Quét thử tiếp</span>
              </button>
            </div>
          );
        })()
      ) : (
        <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 space-y-3">
          <div className="flex items-center justify-between">
            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              Chưa trùng khớp
            </span>
            {testResult.latencyMs && (
              <span className="text-[11px] font-mono text-slate-500">{testResult.latencyMs}ms</span>
            )}
          </div>
          <p className="text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
            {testResult.message || 'Không tìm thấy khuôn mặt trùng khớp trong CSDL (ngưỡng < 0.45).'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRetryTest}
              className="flex-1 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToEnroll}
              className="flex-1 h-8 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Đăng ký 5 góc</span>
            </button>
          </div>
        </div>
      )
    ) : (
      <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
        <div className="flex flex-col items-center justify-center text-center py-2 gap-1.5">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200/70 dark:border-brand-800 flex items-center justify-center text-brand-600 dark:text-brand-400">
            <ScanFace className="w-5 h-5" />
          </div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1">Sẵn sàng nhận diện</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Hướng khuôn mặt thẳng vào camera. Hệ thống sẽ tự động đối soát sau khi giữ ổn định 1 giây.
          </p>
        </div>

        <button
          type="button"
          onClick={onExecuteTestRecognition}
          disabled={!isCameraActive || isTestingRecognition}
          className="w-full h-9 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs transition-colors shadow-xs cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Bấm quét nhận diện ngay</span>
        </button>
      </div>
    )}
  </div>
);
