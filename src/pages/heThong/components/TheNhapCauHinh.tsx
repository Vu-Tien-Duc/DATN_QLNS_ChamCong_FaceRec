import React from 'react';
import { RefreshCw, Edit3, LocateFixed } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/chung/NutBam';
import type { SystemConfigItem } from '@/services/cauHinhHeThong.api';
import { SUBFIELD_LABEL_MAP, formatCurrencyVN, formatDateTimeVN } from './caiDatHeThong.helpers';

interface TheCauHinhInputProps {
  config: SystemConfigItem;
  currentVal: any;
  locatingTarget: string | null;
  onValueChange: (key: string, newValue: any) => void;
  onUseCurrentCoordinates: (
    targetId: string,
    onSuccess: (lng: number, lat: number, accuracy?: number) => void
  ) => void;
  onOpenJsonEditor: (config: SystemConfigItem) => void;
}

export const TheCauHinhInput: React.FC<TheCauHinhInputProps> = ({
  config,
  currentVal,
  locatingTarget,
  onValueChange,
  onUseCurrentCoordinates,
  onOpenJsonEditor,
}) => {
  // 1. Boolean (Switch)
  if (typeof currentVal === 'boolean') {
    return (
      <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          {currentVal ? 'BẬT (True / Kích Hoạt)' : 'TẮT (False / Vô Hiệu Hóa)'}
        </span>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={currentVal}
            onChange={(e) => onValueChange(config.khoa_cau_hinh, e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
        </label>
      </div>
    );
  }

  // 2. Number hoặc chuỗi số đơn giản
  const isNumericString =
    typeof currentVal === 'string' &&
    currentVal.trim() !== '' &&
    !Number.isNaN(Number(currentVal)) &&
    /^-?\d+(\.\d+)?$/.test(currentVal.trim());

  if (typeof currentVal === 'number' || isNumericString) {
    const numericVal = typeof currentVal === 'number' ? currentVal : Number(currentVal);
    let unit = '';
    if (config.khoa_cau_hinh.includes('LUONG') || (config.khoa_cau_hinh.includes('GIO') && !config.khoa_cau_hinh.includes('CHUAN'))) unit = 'VNĐ';
    else if (config.khoa_cau_hinh.includes('CHUAN')) unit = 'tiết';
    else if (config.khoa_cau_hinh.includes('RADIUS') || /(^|_)MET($|_)/.test(config.khoa_cau_hinh)) unit = 'mét';
    else if (config.khoa_cau_hinh.includes('PHUT') || config.khoa_cau_hinh.includes('MINUTES')) unit = 'phút';
    else if (config.khoa_cau_hinh.includes('GIAY')) unit = 'giây';
    else if (config.khoa_cau_hinh.includes('NAM')) unit = 'năm';
    else if (config.khoa_cau_hinh.includes('THANG')) unit = 'tháng';

    return (
      <div className="space-y-1.5">
        <div className="relative">
          <input
            type="number"
            step={config.khoa_cau_hinh.includes('THRESHOLD') || config.khoa_cau_hinh.includes('MARGIN') ? '0.01' : '1'}
            value={numericVal}
            onChange={(e) => onValueChange(config.khoa_cau_hinh, parseFloat(e.target.value) || 0)}
            className="w-full px-3.5 py-2 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
          />
          {unit && (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
              {unit}
            </span>
          )}
        </div>
        {unit === 'VNĐ' && (
          <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold pl-1">
            ≈ {formatCurrencyVN(numericVal)}
          </p>
        )}
      </div>
    );
  }

  // 3. String đơn giản
  if (typeof currentVal === 'string') {
    return (
      <input
        type="text"
        value={currentVal}
        onChange={(e) => onValueChange(config.khoa_cau_hinh, e.target.value)}
        className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
      />
    );
  }

  // 4a. Cấu trúc đặc thù GEOFENCE_TRUONG (toa_do: [lng, lat])
  if (
    config.khoa_cau_hinh === 'GEOFENCE_TRUONG' &&
    currentVal &&
    typeof currentVal === 'object' &&
    Array.isArray(currentVal.toa_do)
  ) {
    const lngVal = Number(currentVal.toa_do[0] ?? 105.7628);
    const latVal = Number(currentVal.toa_do[1] ?? 20.9752);
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 truncate">
            Tên cơ sở
          </label>
          <input
            type="text"
            value={String(currentVal.ten_co_so ?? '')}
            onChange={(e) =>
              onValueChange(config.khoa_cau_hinh, {
                ...currentVal,
                ten_co_so: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 truncate">
            Vĩ độ (Lat)
          </label>
          <input
            type="number"
            step="any"
            value={String(latVal)}
            onChange={(e) =>
              onValueChange(config.khoa_cau_hinh, {
                ...currentVal,
                toa_do: [lngVal, e.target.value === '' ? 0 : Number(e.target.value)],
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 truncate">
            Kinh độ (Lng)
          </label>
          <input
            type="number"
            step="any"
            value={String(lngVal)}
            onChange={(e) =>
              onValueChange(config.khoa_cau_hinh, {
                ...currentVal,
                toa_do: [e.target.value === '' ? 0 : Number(e.target.value), latVal],
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="button"
            disabled={locatingTarget === 'GEOFENCE_TRUONG'}
            onClick={() =>
              onUseCurrentCoordinates('GEOFENCE_TRUONG', (lng, lat, accuracy) => {
                onValueChange(config.khoa_cau_hinh, {
                  ...currentVal,
                  toa_do: [lng, lat],
                });
                toast.success(
                  `Đã đặt vị trí hiện tại: ${lat}, ${lng}${accuracy ? ` (sai số ~${Math.round(accuracy)}m)` : ''}. Nhớ bấm Lưu!`
                );
              })
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {locatingTarget === 'GEOFENCE_TRUONG' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
            <span>Đặt vị trí hiện tại làm tọa độ</span>
          </button>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 truncate">
            Bán kính (mét)
          </label>
          <input
            type="number"
            step="any"
            value={String(currentVal.ban_kinh_met ?? 150)}
            onChange={(e) =>
              onValueChange(config.khoa_cau_hinh, {
                ...currentVal,
                ban_kinh_met: e.target.value === '' ? 0 : Number(e.target.value),
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
          />
        </div>
      </div>
    );
  }

  // 4b. Trạng thái hệ thống chỉ xem: CRON_LAST_RUN
  if (
    String(config.khoa_cau_hinh || '').toUpperCase() === 'CRON_LAST_RUN' &&
    currentVal &&
    typeof currentVal === 'object' &&
    !Array.isArray(currentVal)
  ) {
    const rawStatus = String(currentVal.trang_thai || 'chua_chay');
    const statusMap: Record<string, { label: string; cls: string }> = {
      thanh_cong: {
        label: 'Thành công',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      },
      loi: {
        label: 'Có lỗi',
        cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      },
      chua_chay: {
        label: 'Chưa chạy',
        cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      },
    };
    const st = statusMap[rawStatus] || {
      label: rawStatus,
      cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    };
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Thời điểm chạy gần nhất
          </span>
          <div className="px-2.5 py-1.5 text-xs font-mono rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
            {currentVal.thoi_gian_chay ? formatDateTimeVN(String(currentVal.thoi_gian_chay)) : 'Chưa có lượt chạy'}
          </div>
        </div>
        <div>
          <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Trạng thái
          </span>
          <div className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border ${st.cls}`}>
            {st.label}
          </div>
        </div>
      </div>
    );
  }

  // 4. Object phẳng
  if (
    currentVal &&
    typeof currentVal === 'object' &&
    !Array.isArray(currentVal) &&
    Object.values(currentVal).every((v) => v === null || typeof v !== 'object')
  ) {
    const entries = Object.entries(currentVal);
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {entries.map(([subKey, subVal]) => {
          const label = SUBFIELD_LABEL_MAP[subKey] || subKey;
          const isNum = typeof subVal === 'number';
          return (
            <div key={subKey} className={entries.length === 1 || String(subVal ?? '').length > 24 ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 truncate">
                {label}
              </label>
              <input
                type={isNum ? 'number' : 'text'}
                step={isNum ? 'any' : undefined}
                value={String(subVal ?? '')}
                onChange={(e) => {
                  const nextVal = isNum ? (e.target.value === '' ? 0 : Number(e.target.value)) : e.target.value;
                  onValueChange(config.khoa_cau_hinh, {
                    ...currentVal,
                    [subKey]: nextVal,
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>
          );
        })}
      </div>
    );
  }

  // 5. Array hoặc Object đa tầng
  const isRoomGpsList = config.khoa_cau_hinh === 'DANH_SACH_PHONG_HOC';
  return (
    <div className="space-y-2">
      {Array.isArray(currentVal) && currentVal.length > 0 && typeof currentVal[0] === 'object' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto max-h-40">
          <table className="w-full text-[11px] text-left">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                {Object.keys(currentVal[0]).map((col) => (
                  <th key={col} className="px-2 py-1 font-semibold whitespace-nowrap">
                    {col}
                  </th>
                ))}
                {isRoomGpsList && (
                  <th className="px-2 py-1 font-semibold whitespace-nowrap text-right">Vị trí GPS</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {currentVal.map((row: any, rIdx: number) => {
                const rowLocatingKey = `ROOM_${rIdx}`;
                return (
                  <tr key={rIdx} className="bg-white dark:bg-slate-900">
                    {Object.keys(currentVal[0]).map((col) => (
                      <td key={col} className="px-2 py-1 font-mono text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {typeof row[col] === 'object' ? JSON.stringify(row[col]) : String(row[col] ?? '—')}
                      </td>
                    ))}
                    {isRoomGpsList && (
                      <td className="px-2 py-1 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={locatingTarget === rowLocatingKey}
                          onClick={() =>
                            onUseCurrentCoordinates(rowLocatingKey, (lng, lat) => {
                              const updatedRows = currentVal.map((item: any, idx: number) =>
                                idx === rIdx ? { ...item, toa_do: [lng, lat] } : item
                              );
                              onValueChange(config.khoa_cau_hinh, updatedRows);
                              toast.success(
                                `Đã đặt vị trí hiện tại cho phòng ${row.ma_phong || `#${rIdx + 1}`}: ${lat}, ${lng}. Nhớ bấm Lưu!`
                              );
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold cursor-pointer disabled:opacity-60"
                          title="Đặt vị trí hiện tại làm tọa độ phòng này"
                        >
                          {locatingTarget === rowLocatingKey ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <LocateFixed className="w-3 h-3" />
                          )}
                          <span>Đặt vị trí</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-mono text-xs overflow-x-auto max-h-32 border border-slate-200 dark:border-slate-700">
          <pre className="whitespace-pre-wrap">{JSON.stringify(currentVal, null, 2)}</pre>
        </div>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onOpenJsonEditor(config)}
        className="w-full text-xs flex items-center justify-center gap-1.5 border-dashed"
      >
        <Edit3 className="w-3.5 h-3.5 text-indigo-500" />
        <span>Chỉnh Sửa Bảng Tham Số Chi Tiết</span>
      </Button>
    </div>
  );
};
