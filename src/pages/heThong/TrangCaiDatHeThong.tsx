import React from 'react';
import {
  Settings as SettingsIcon,
  Save,
  RefreshCw,
  Download,
} from 'lucide-react';
import { SearchInput } from '@/components/chung/OTimKiem';
import { Button } from '@/components/chung/NutBam';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { useTrangCaiDatHeThong } from '@/hooks/useTrangCaiDatHeThong';
import { BangDieuKhienAiVaHangDoi } from './components/BangDieuKhienAiVaHangDoi';
import { QuanLyAiVaTaiLieuRag } from './components/QuanLyAiVaTaiLieuRag';
import {
  GROUP_METAS,
  CONFIG_TITLE_MAP,
  READONLY_CONFIG_KEYS,
  formatCurrencyVN,
  formatDateTimeVN,
} from './components/caiDatHeThong.helpers';
import { TheCauHinhInput } from './components/TheNhapCauHinh';
import { ModalSoanThaoJsonCauHinh } from './components/ModalSoanThaoJsonCauHinh';

export const Settings: React.FC = () => {
  const {
    configs,
    isLoading,
    draftValues,
    savingKeys,
    isBulkSaving,
    selectedGroup,
    setSelectedGroup,
    searchKeyword,
    setSearchKeyword,
    editingModalConfig,
    setEditingModalConfig,
    jsonText,
    setJsonText,
    jsonError,
    setJsonError,
    locatingTarget,
    selectedRoomForModalGps,
    setSelectedRoomForModalGps,
    fetchConfigs,
    filteredConfigs,
    kpis,
    hasUnsavedChanges,
    handleValueChange,
    handleUseCurrentCoordinates,
    handleSaveSingleConfig,
    handleSaveAllChanges,
    handleExportJSON,
    openJsonEditor,
    handleJsonModalSave,
  } = useTrangCaiDatHeThong();

  return (
    <div className="space-y-4">
      {/* 1. HEADER SECTION */}
      <PageHeader
        title="Cấu Hình Tham Số Hệ Thống"
        subtitle="Tham số vận hành: Ngưỡng AI, Geofence GPS, Lương cơ sở, Thuế TNCN và lưu trữ."
      />

      {/* 2. FLUX SEPARATE STATS ROW */}
      <CompactStatsBar
        items={[
          { label: 'Tổng tham số', value: kpis.totalCount, unit: '/ 19 quy định', subtext: 'Đang đồng bộ CSDL', tone: 'neutral' },
          { label: 'Lương cơ sở', value: formatCurrencyVN(kpis.baseSalary), subtext: 'Định mức chuẩn hiện hành', tone: 'warning' },
          { label: 'Ngưỡng AI', value: kpis.cosineMin, badge: kpis.aiModel, subtext: 'Cosine nhận diện 512D', tone: 'brand' },
          { label: 'Geofence GPS', value: `${kpis.gpsRadius} m`, unit: 'Haversine', subtext: 'Bán kính chấm công', tone: 'success' },
        ]}
      />

      {/* 3. MAIN SETTINGS WORKSPACE CARD (FLUX STYLE) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-3">
          {/* Search Bar & Action Buttons */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <SearchInput
              value={searchKeyword}
              onChange={setSearchKeyword}
              debounceMs={180}
              placeholder="Tìm kiếm tham số theo mã khóa, mô tả chức năng hoặc giá trị..."
              className="relative flex-1"
            />

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchConfigs}
                disabled={isLoading}
                className="flex items-center justify-center gap-1.5 w-full sm:w-auto whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Làm Mới</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportJSON}
                disabled={configs.length === 0}
                className="flex items-center justify-center gap-1.5 text-slate-700 dark:text-slate-200 w-full sm:w-auto whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Xuất JSON Backup</span>
              </Button>

              <Button
                size="sm"
                onClick={handleSaveAllChanges}
                disabled={!hasUnsavedChanges || isBulkSaving}
                className={`col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 text-white shadow-md transition-all w-full sm:w-auto whitespace-nowrap ${
                  hasUnsavedChanges
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-600/20 animate-pulse'
                    : 'bg-slate-400 cursor-not-allowed'
                }`}
              >
                <Save className={`w-4 h-4 shrink-0 ${isBulkSaving ? 'animate-spin' : ''}`} />
                <span>{isBulkSaving ? 'Đang Lưu...' : 'Lưu Toàn Bộ Thay Đổi'}</span>
              </Button>
            </div>
          </div>

          {/* Group Tabs & Info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 overflow-x-auto pb-2.5 pt-0.5">
              {Object.entries(GROUP_METAS)
                .filter(([groupKey]) => groupKey !== 'SYSTEM')
                .map(([groupKey, meta]) => {
                  const Icon = meta.icon;
                  const isSelected = selectedGroup === groupKey;

                  return (
                    <button
                      key={groupKey}
                      onClick={() => setSelectedGroup(groupKey)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 shrink-0 flex items-center gap-1.5 self-end sm:self-auto">
              <span>Hiển thị <b>{filteredConfigs.length}</b> / {configs.length} tham số</span>
            </div>
          </div>
        </div>

        {/* 4. CONFIG CARDS GRID */}
        {isLoading ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 mb-3 animate-spin">
              <RefreshCw className="w-6 h-6" />
            </div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Đang tải dữ liệu 19 tham số cấu hình hệ thống...
            </p>
          </div>
        ) : filteredConfigs.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 mb-3">
              <SettingsIcon className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
              Không tìm thấy tham số cấu hình nào
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
              Không có kết quả nào khớp với nhóm cấu hình hoặc từ khóa tìm kiếm hiện tại.
            </p>
          </div>
        ) : (
          <div className="p-4 bg-slate-50/40 dark:bg-slate-950/30 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredConfigs.map((config) => {
              const groupNorm = (config.nhom || 'SYSTEM').toUpperCase();
              const meta = GROUP_METAS[groupNorm] || GROUP_METAS.SYSTEM;
              const Icon = meta.icon;

              const isReadOnly = READONLY_CONFIG_KEYS.has(String(config.khoa_cau_hinh || '').toUpperCase());
              const currentVal = draftValues[config.khoa_cau_hinh] !== undefined ? draftValues[config.khoa_cau_hinh] : config.gia_tri;
              const isDirty = !isReadOnly && JSON.stringify(currentVal) !== JSON.stringify(config.gia_tri);
              const isSaving = savingKeys[config.khoa_cau_hinh] || false;

              return (
                <div
                  key={config.id || config.khoa_cau_hinh}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm transition-all flex flex-col justify-between ${
                    isDirty
                      ? 'border-indigo-400 dark:border-indigo-600 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${meta.bgColor} ${meta.color}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[220px]">
                            {CONFIG_TITLE_MAP[String(config.khoa_cau_hinh || '').toUpperCase()] || config.khoa_cau_hinh}
                          </h3>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <code className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded">
                              {config.khoa_cau_hinh}
                            </code>
                            <span className={`text-[10px] font-semibold px-2 py-0.2 rounded-full border ${meta.bgColor} ${meta.color} ${meta.borderColor}`}>
                              {meta.label}
                            </span>
                          </div>
                        </div>
                      </div>

                      {isDirty && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 shrink-0">
                          Chưa Lưu
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 min-h-[36px] line-clamp-2 mt-2 leading-relaxed">
                      {config.mo_ta || 'Tham số cấu hình hệ thống vận hành trường.'}
                    </p>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Giá Trị Cấu Hình:
                      </label>
                      <TheCauHinhInput
                        config={config}
                        currentVal={currentVal}
                        locatingTarget={locatingTarget}
                        onValueChange={handleValueChange}
                        onUseCurrentCoordinates={handleUseCurrentCoordinates}
                        onOpenJsonEditor={openJsonEditor}
                      />
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="text-[10px] text-slate-400 min-w-0">
                      <div className="truncate">Cập nhật: {formatDateTimeVN(config.cap_nhat_luc)}</div>
                      {(config as any).tao_luc && (
                        <div className="truncate">Tạo lúc: {formatDateTimeVN((config as any).tao_luc)}</div>
                      )}
                    </div>

                    {isReadOnly ? (
                      <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                        Hệ thống tự cập nhật
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        disabled={!isDirty || isSaving}
                        onClick={() => handleSaveSingleConfig(config)}
                        className={`text-xs px-3 py-1 flex items-center gap-1 ${
                          isDirty
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Save className={`w-3 h-3 ${isSaving ? 'animate-spin' : ''}`} />
                        <span>{isSaving ? 'Đang lưu...' : 'Lưu'}</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bảng điều khiển Vector Index AI, Hàng đợi BullMQ & Tọa độ khuôn viên */}
      <BangDieuKhienAiVaHangDoi selectedGroup={selectedGroup} />

      {/* Cấu hình liên kết Model AI (API Key) & Quản lý Kho Tài Liệu RAG */}
      {(selectedGroup === 'ALL' || selectedGroup === 'AI') && <QuanLyAiVaTaiLieuRag />}

      <ModalSoanThaoJsonCauHinh
        editingModalConfig={editingModalConfig}
        jsonText={jsonText}
        setJsonText={setJsonText}
        jsonError={jsonError}
        setJsonError={setJsonError}
        locatingTarget={locatingTarget}
        selectedRoomForModalGps={selectedRoomForModalGps}
        setSelectedRoomForModalGps={setSelectedRoomForModalGps}
        onUseCurrentCoordinates={handleUseCurrentCoordinates}
        onClose={() => setEditingModalConfig(null)}
        onSave={handleJsonModalSave}
      />
    </div>
  );
};
