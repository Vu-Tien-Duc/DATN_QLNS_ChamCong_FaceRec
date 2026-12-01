import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import { systemConfigApi, SystemConfigItem } from '@/services/cauHinhHeThong.api';
import {
  CONFIG_TITLE_MAP,
  HIDDEN_dedicated_AI_KEYS,
  exportSystemConfigExcel,
  getVietnamDateSlug,
} from '@/pages/heThong/components/caiDatHeThong.helpers';

export function useTrangCaiDatHeThong() {
  useAuthStore();

  // Data States
  const [configs, setConfigs] = useState<SystemConfigItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Draft edits map: key -> modified value
  const [draftValues, setDraftValues] = useState<Record<string, any>>({});
  const [savingKeys, setSavingKeys] = useState<Record<string, boolean>>({});
  const [isBulkSaving, setIsBulkSaving] = useState<boolean>(false);

  // Filters
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // JSON Modal State
  const [editingModalConfig, setEditingModalConfig] = useState<SystemConfigItem | null>(null);
  const [jsonText, setJsonText] = useState<string>('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [locatingTarget, setLocatingTarget] = useState<string | null>(null);
  const [selectedRoomForModalGps, setSelectedRoomForModalGps] = useState<string>('');

  const fetchConfigs = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await systemConfigApi.getConfigs();
      setConfigs(data || []);

      const initialDraft: Record<string, any> = {};
      (data || []).forEach((c) => {
        initialDraft[c.khoa_cau_hinh] = c.gia_tri;
      });
      setDraftValues(initialDraft);
    } catch (err: any) {
      console.error('Lỗi khi tải cấu hình hệ thống:', err);
      toast.error(err.response?.data?.message || 'Không thể tải danh sách cấu hình hệ thống.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfigs();
  }, [fetchConfigs]);

  const filteredConfigs = useMemo(() => {
    return configs.filter((c) => {
      const upperKey = String(c.khoa_cau_hinh || '').toUpperCase();
      if (HIDDEN_dedicated_AI_KEYS.has(upperKey)) return false;

      if (selectedGroup !== 'ALL') {
        const rawGroup = (c.nhom || 'HE_THONG').toUpperCase();
        const groupNorm = rawGroup === 'SYSTEM' ? 'HE_THONG' : rawGroup;
        if (groupNorm !== selectedGroup) return false;
      }

      if (searchKeyword.trim()) {
        const kw = searchKeyword.toLowerCase().trim();
        const matchKey = (c.khoa_cau_hinh || '').toLowerCase().includes(kw);
        const matchTitle = (CONFIG_TITLE_MAP[upperKey] || '').toLowerCase().includes(kw);
        const matchDesc = (c.mo_ta || '').toLowerCase().includes(kw);
        const matchVal = JSON.stringify(c.gia_tri || '').toLowerCase().includes(kw);
        if (!matchKey && !matchTitle && !matchDesc && !matchVal) return false;
      }

      return true;
    });
  }, [configs, selectedGroup, searchKeyword]);

  const kpis = useMemo(() => {
    const visibleConfigs = configs.filter((c) => !HIDDEN_dedicated_AI_KEYS.has(String(c.khoa_cau_hinh || '').toUpperCase()));
    const totalCount = visibleConfigs.length;
    let baseSalary = 2530000;
    let gpsRadius = 150;
    let aiModel = 'buffalo_s';
    let cosineMin = 0.45;

    configs.forEach((c) => {
      const numVal = Number(c.gia_tri);
      if (c.khoa_cau_hinh === 'LUONG_CO_SO' && Number.isFinite(numVal) && numVal > 0) {
        baseSalary = numVal;
      } else if (c.khoa_cau_hinh === 'GEOFENCE_TRUONG') {
        if (c.gia_tri?.ban_kinh_met) gpsRadius = Number(c.gia_tri.ban_kinh_met);
      } else if (c.khoa_cau_hinh === 'NGUONG_AI' && c.gia_tri && typeof c.gia_tri === 'object') {
        if (c.gia_tri.mo_hinh) aiModel = c.gia_tri.mo_hinh;
        if (c.gia_tri.cosine_min !== undefined) {
          cosineMin = Number(c.gia_tri.cosine_min);
        }
      }
    });

    return {
      totalCount,
      baseSalary,
      gpsRadius,
      aiModel,
      cosineMin,
    };
  }, [configs]);

  const hasUnsavedChanges = useMemo(() => {
    return configs.some((c) => {
      return JSON.stringify(draftValues[c.khoa_cau_hinh]) !== JSON.stringify(c.gia_tri);
    });
  }, [configs, draftValues]);

  const handleValueChange = (key: string, newValue: any) => {
    setDraftValues((prev) => ({
      ...prev,
      [key]: newValue,
    }));
  };

  const handleUseCurrentCoordinates = (
    targetId: string,
    onSuccess: (lng: number, lat: number, accuracy?: number) => void
  ) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Trình duyệt hiện tại không hỗ trợ định vị GPS.');
      return;
    }

    setLocatingTarget(targetId);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocatingTarget(null);
        onSuccess(lng, lat, pos.coords.accuracy);
      },
      (err) => {
        setLocatingTarget(null);
        if (err.code === err.PERMISSION_DENIED) {
          toast.error('Bạn đã từ chối quyền truy cập vị trí. Vui lòng cấp quyền GPS trên trình duyệt.');
        } else if (err.code === err.TIMEOUT) {
          toast.error('Hết thời gian chờ lấy tọa độ GPS. Vui lòng thử lại.');
        } else {
          toast.error('Không thể xác định tọa độ GPS hiện tại.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSaveSingleConfig = async (config: SystemConfigItem) => {
    const key = config.khoa_cau_hinh;
    const value = draftValues[key];

    setSavingKeys((prev) => ({ ...prev, [key]: true }));
    try {
      await systemConfigApi.updateConfig(key, value);
      toast.success(`Cập nhật cấu hình "${key}" thành công!`);
      setConfigs((prev) =>
        prev.map((c) => (c.khoa_cau_hinh === key ? { ...c, gia_tri: value, cap_nhat_luc: new Date().toISOString() } : c))
      );
    } catch (err: any) {
      console.error(`Lỗi khi lưu cấu hình ${key}:`, err);
      toast.error(err.response?.data?.message || `Không thể lưu cấu hình "${key}".`);
    } finally {
      setSavingKeys((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleSaveAllChanges = async () => {
    const changedConfigs: Array<{ khoa_cau_hinh: string; gia_tri: any }> = [];

    configs.forEach((c) => {
      if (JSON.stringify(draftValues[c.khoa_cau_hinh]) !== JSON.stringify(c.gia_tri)) {
        changedConfigs.push({ khoa_cau_hinh: c.khoa_cau_hinh, gia_tri: draftValues[c.khoa_cau_hinh] });
      }
    });

    if (changedConfigs.length === 0) {
      toast('Không có thay đổi nào cần lưu.', { icon: 'ℹ️' });
      return;
    }

    setIsBulkSaving(true);
    try {
      await systemConfigApi.bulkUpdateConfigs(changedConfigs);
      toast.success(`Đã lưu thành công ${changedConfigs.length} cấu hình hệ thống!`);
      fetchConfigs();
    } catch (err: any) {
      console.error('Lỗi khi lưu hàng loạt cấu hình:', err);
      toast.error(err.response?.data?.message || 'Không thể lưu thay đổi cấu hình.');
    } finally {
      setIsBulkSaving(false);
    }
  };

  const handleExportExcel = () => exportSystemConfigExcel(configs, draftValues);

  const handleExportJSON = () => {
    const exportData = configs.reduce((acc: any, cur) => {
      const upperKey = String(cur.khoa_cau_hinh || '').toUpperCase();
      if (HIDDEN_dedicated_AI_KEYS.has(upperKey)) {
        return acc;
      }
      acc[cur.khoa_cau_hinh] = {
        value: draftValues[cur.khoa_cau_hinh] !== undefined ? draftValues[cur.khoa_cau_hinh] : cur.gia_tri,
        group: cur.nhom,
        description: cur.mo_ta,
      };
      return acc;
    }, {});

    const jsonString = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `SystemConfig_Backup_${getVietnamDateSlug()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Đã xuất file cấu hình JSON thành công!');
  };

  const openJsonEditor = (config: SystemConfigItem) => {
    setEditingModalConfig(config);
    const val = draftValues[config.khoa_cau_hinh] !== undefined ? draftValues[config.khoa_cau_hinh] : config.gia_tri;
    setJsonText(JSON.stringify(val, null, 2));
    setJsonError(null);
  };

  const handleJsonModalSave = () => {
    if (!editingModalConfig) return;
    try {
      const parsed = JSON.parse(jsonText);
      handleValueChange(editingModalConfig.khoa_cau_hinh, parsed);
      setEditingModalConfig(null);
      toast.success(`Đã cập nhật giá trị JSON cho "${editingModalConfig.khoa_cau_hinh}". Hãy nhấn Lưu Cấu Hình để hoàn tất.`);
    } catch (e: any) {
      setJsonError(`Lỗi cú pháp JSON: ${e.message}`);
    }
  };

  return {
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
    handleExportExcel,
    handleExportJSON,
    openJsonEditor,
    handleJsonModalSave,
  };
}
