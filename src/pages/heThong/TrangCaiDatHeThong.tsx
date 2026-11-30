import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { SearchInput } from '../../components/chung/OTimKiem';
import {
  Settings as SettingsIcon,
  Save,
  RefreshCw,
  Search,
  Filter,
  Download,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  MapPin,
  DollarSign,
  Receipt,
  GraduationCap,
  Briefcase,
  Clock,
  Server,
  Layers,
  Edit3,
  X,
  Code2,
  Copy,
  Check,
  Info,
  ShieldAlert,
  FileSpreadsheet,
  LocateFixed,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { BangDieuKhienAiVaHangDoi } from './components/BangDieuKhienAiVaHangDoi';
import { QuanLyAiVaTaiLieuRag } from './components/QuanLyAiVaTaiLieuRag';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/useXacThucStore';
import { Button } from '../../components/chung/NutBam';
import { Portal } from '../../components/chung/CongDichChuyen';
import { Badge } from '../../components/chung/NhanTrangThai';
import { PageHeader } from '../../components/chung/TieuDeTrang';
import { CompactStatsBar } from '../../components/chung/ThanhThongKeGon';
import {
  systemConfigApi,
  SystemConfigItem,
} from '../../api/cauHinhHeThong.api';

// =============================================================================
// GROUP METADATA & HELPER FORMATTERS
// =============================================================================

interface GroupMeta {
  label: string;
  icon: any;
  color: string;
  bgColor: string;
  borderColor: string;
}

const GROUP_METAS: Record<string, GroupMeta> = {
  ALL: {
    label: 'Tất Cả Tham Số',
    icon: Layers,
    color: 'text-indigo-600',
    bgColor: 'bg-indigo-50 dark:bg-indigo-950/40',
    borderColor: 'border-indigo-200 dark:border-indigo-800',
  },
  AI: {
    label: 'Trí Tuệ Nhân Tạo (AI)',
    icon: Cpu,
    color: 'text-purple-600',
    bgColor: 'bg-purple-50 dark:bg-purple-950/40',
    borderColor: 'border-purple-200 dark:border-purple-800',
  },
  GPS: {
    label: 'Định Vị & Geofence',
    icon: MapPin,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-50 dark:bg-emerald-950/40',
    borderColor: 'border-emerald-200 dark:border-emerald-800',
  },
  TIEN_LUONG: {
    label: 'Tài Chính & Lương',
    icon: DollarSign,
    color: 'text-amber-600',
    bgColor: 'bg-amber-50 dark:bg-amber-950/40',
    borderColor: 'border-amber-200 dark:border-amber-800',
  },
  THUE: {
    label: 'Thuế TNCN',
    icon: Receipt,
    color: 'text-rose-600',
    bgColor: 'bg-rose-50 dark:bg-rose-950/40',
    borderColor: 'border-rose-200 dark:border-rose-800',
  },
  DAO_TAO: {
    label: 'Đào Tạo & Học Kỳ',
    icon: GraduationCap,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50 dark:bg-blue-950/40',
    borderColor: 'border-blue-200 dark:border-blue-800',
  },
  CHUC_VU: {
    label: 'Chức Vụ & Phụ Cấp',
    icon: Briefcase,
    color: 'text-teal-600',
    bgColor: 'bg-teal-50 dark:bg-teal-950/40',
    borderColor: 'border-teal-200 dark:border-teal-800',
  },
  CHAM_CONG: {
    label: 'Quy Chế Điểm Danh',
    icon: Clock,
    color: 'text-orange-600',
    bgColor: 'bg-orange-50 dark:bg-orange-950/40',
    borderColor: 'border-orange-200 dark:border-orange-800',
  },
  HE_THONG: {
    label: 'Hạ Tầng & Vận Hành',
    icon: Server,
    color: 'text-slate-600',
    bgColor: 'bg-slate-100 dark:bg-slate-800',
    borderColor: 'border-slate-200 dark:border-slate-700',
  },
  SYSTEM: {
    label: 'Hệ Thống Chung',
    icon: Server,
    color: 'text-slate-600',
    bgColor: 'bg-slate-100 dark:bg-slate-800',
    borderColor: 'border-slate-200 dark:border-slate-700',
  },
};

const HIDDEN_dedicated_AI_KEYS = new Set([
  'AI_DEFAULT_PROVIDER',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_MODEL',
]);

const CONFIG_TITLE_MAP: Record<string, string> = {
  HOC_KY: 'Cấu Hình Học Kỳ Hiện Hành',
  DINH_MUC_GIO_CHUAN: 'Định Mức Giờ Chuẩn Giảng Dạy',
  HE_SO_QUY_DOI_GIO: 'Hệ Số Quy Đổi Giờ Chuẩn',
  GEOFENCE_TRUONG: 'Tọa Độ Geofence Khuôn Viên Trường',
  CAMPUS_GPS_RADIUS_METERS: 'Bán Kính GPS Khuôn Viên (Mét)',
  DANH_SACH_PHONG_HOC: 'Tọa Độ Phòng Học / Cơ Sở Phụ (Bổ Sung GPS)',
  LUONG_CO_SO: 'Mức Lương Cơ Sở Nhà Nước',
  TY_LE_BAO_HIEM: 'Tỷ Lệ Trích Đóng Bảo Hiểm (NLĐ)',
  DON_GIA_GIO: 'Đơn Giá Tiết Dạy Vượt Giờ',
  DON_GIA_GIO_VUOT: 'Đơn Giá Tiết Dạy Vượt Định Mức',
  TY_LE_UU_DAI: 'Tỷ Lệ Phụ Cấp Ưu Đãi Nghề',
  GIAM_TRU: 'Mức Giảm Trừ Gia Cảnh Thuế TNCN',
  BIEU_THUE_5_BAC: 'Biểu Thuế Lũy Tiến Từng Phần (5 Bậc)',
  CHUC_VU: 'Hệ Số Phụ Cấp Chức Vụ & Giảm Định Mức',
  NGUONG_AI: 'Tham Số Mô Hình Nhận Diện Khuôn Mặt',
  FACE_SIMILARITY_THRESHOLD: 'Ngưỡng Tương Đồng Khuôn Mặt (Cosine)',
  MARGIN_TOP1_TOP2: 'Biên Độ Chênh Lệch Top-1 / Top-2',
  COOLDOWN_QUET_GIAY: 'Thời Gian Chờ Giữa 2 Lượt Quét',
  DEFAULT_LATE_THRESHOLD_MINUTES: 'Ngưỡng Đi Muộn Mặc Định',
  QUY_TAC_DIEM_DANH: 'Quy Tắc Cửa Sổ Check-in & Tính Công',
  RETENTION_ANH_NAM: 'Thời Hạn Lưu Trữ Ảnh Minh Chứng',
  RETENTION_METADATA_NAM: 'Thời Hạn Lưu Trữ Nhật Ký Hệ Thống',
  CRON_LAST_RUN: 'Trạng Thái Tiến Trình Tự Động (Cron)',
  SYSTEM_MAINTENANCE_MODE: 'Chế Độ Bảo Trì Hệ Thống',
};

const SUBFIELD_LABEL_MAP: Record<string, string> = {
  nam_hoc: 'Năm học',
  hoc_ky: 'Học kỳ',
  ngay_bat_dau: 'Ngày bắt đầu',
  so_tuan: 'Số tuần học',
  ten_co_so: 'Tên cơ sở',
  name: 'Tên cơ sở',
  lat: 'Vĩ độ (Lat)',
  lng: 'Kinh độ (Lng)',
  ban_kinh_met: 'Bán kính (mét)',
  radiusMeters: 'Bán kính (mét)',
  ban_than: 'Giảm trừ bản thân (VNĐ)',
  phu_thuoc: 'Người phụ thuộc (VNĐ)',
  bhxh: 'BHXH (tỷ lệ)',
  bhyt: 'BHYT (tỷ lệ)',
  bhtn: 'BHTN (tỷ lệ)',
  giang_vien: 'Giảng viên (tỷ lệ)',
  hanh_chinh: 'Hành chính (tỷ lệ)',
  mo_hinh: 'Mô hình AI',
  so_chieu: 'Số chiều Vector',
  cosine_min: 'Ngưỡng Cosine tối thiểu',
  liveness_min: 'Ngưỡng Liveness tối thiểu',
  cua_so_checkin_truoc_phut: 'Check-in sớm trước ca (phút)',
  ty_le_du_gio: 'Tỷ lệ tính đủ công',
  ty_le_nua_gio: 'Tỷ lệ tính nửa công',
  lam_tron_tiet: 'Quy tắc làm tròn tiết',
  nguong_gop_khoi_phut: 'Ngưỡng gộp ca liên tiếp (phút)',
  thoi_gian_chay: 'Thời điểm chạy gần nhất',
  trang_thai: 'Trạng thái',
};

function formatCurrencyVN(val?: number): string {
  if (val === undefined || val === null || isNaN(val)) return '--';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}

function formatDateTimeVN(isoStr?: string): string {
  if (!isoStr) return '--';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// =============================================================================
// MAIN COMPONENT: Settings
// =============================================================================

export const Settings: React.FC = () => {
  const { user } = useAuthStore();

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

  // =============================================================================
  // DATA FETCHING
  // =============================================================================

  const fetchConfigs = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await systemConfigApi.getConfigs();
      setConfigs(data || []);

      // Khởi tạo draftValues từ server data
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

  // =============================================================================
  // FILTERED CONFIGS & KPIS
  // =============================================================================

  const filteredConfigs = useMemo(() => {
    return configs.filter((c) => {
      const upperKey = String(c.khoa_cau_hinh || '').toUpperCase();
      if (HIDDEN_dedicated_AI_KEYS.has(upperKey)) return false;

      // Group filter
      if (selectedGroup !== 'ALL') {
        const rawGroup = (c.nhom || 'HE_THONG').toUpperCase();
        const groupNorm = rawGroup === 'SYSTEM' ? 'HE_THONG' : rawGroup;
        if (groupNorm !== selectedGroup) return false;
      }

      // Keyword search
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

  // KPIs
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

  // Kiểm tra xem có cấu hình nào bị sửa đổi so với server không
  const hasUnsavedChanges = useMemo(() => {
    return configs.some((c) => {
      return JSON.stringify(draftValues[c.khoa_cau_hinh]) !== JSON.stringify(c.gia_tri);
    });
  }, [configs, draftValues]);

  // =============================================================================
  // HANDLERS: UPDATE CONFIG
  // =============================================================================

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
      // Cập nhật lại trong mảng configs cục bộ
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

  const sanitizeExcelCell = (value: unknown): string => {
    const str = String(value ?? '');
    return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  };

  const getVietnamDateSlug = (): string =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

  // Xuất cấu hình hệ thống ra file Excel (.xlsx) chuẩn hóa phục vụ bàn giao và kiểm toán (loại bỏ các khóa bí mật AI)
  const handleExportExcel = () => {
    const exportableConfigs = configs.filter(
      (c) => !HIDDEN_dedicated_AI_KEYS.has(String(c.khoa_cau_hinh || '').toUpperCase())
    );
    if (exportableConfigs.length === 0) {
      toast.error('Không có dữ liệu cấu hình để xuất file Excel.');
      return;
    }

    try {
      const dataRows = exportableConfigs.map((c, idx) => {
        const val = draftValues[c.khoa_cau_hinh] !== undefined ? draftValues[c.khoa_cau_hinh] : c.gia_tri;
        const groupMeta = (c.nhom ? GROUP_METAS[c.nhom] : undefined) || GROUP_METAS.SYSTEM;
        const valString = typeof val === 'object' ? JSON.stringify(val) : String(val ?? '');

        return {
          'STT': idx + 1,
          'Mã Cấu Hình': sanitizeExcelCell(c.khoa_cau_hinh),
          'Nhóm Tham Số': sanitizeExcelCell(groupMeta.label),
          'Mô Tả / Ý Nghĩa': sanitizeExcelCell(c.mo_ta || '--'),
          'Giá Trị Thiết Lập': sanitizeExcelCell(valString),
          'Kiểu Dữ Liệu': typeof val === 'object' ? (Array.isArray(val) ? 'Mảng (Array)' : 'Đối tượng (Object)') : typeof val,
          'Người Cập Nhật': sanitizeExcelCell((c as any).nguoi_cap_nhat?.ho_ten || 'Quản trị hệ thống'),
          'Thời Điểm Cập Nhật': c.cap_nhat_luc ? formatDateTimeVN(c.cap_nhat_luc) : '--',
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 28 },
        { wch: 24 },
        { wch: 35 },
        { wch: 45 },
        { wch: 18 },
        { wch: 24 },
        { wch: 22 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Tham Số Cấu Hình');

      const fileName = `Cau_Hinh_He_Thong_NTU_${getVietnamDateSlug()}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Báo cáo Cấu hình (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất file Excel:', err);
      toast.error('Không thể xuất file báo cáo cấu hình.');
    }
  };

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

  // =============================================================================
  // JSON MODAL EDITOR
  // =============================================================================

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

  // =============================================================================
  // RENDER CONFIG INPUT ITEM
  // =============================================================================

  const renderConfigEditor = (config: SystemConfigItem) => {
    const currentVal = draftValues[config.khoa_cau_hinh] !== undefined ? draftValues[config.khoa_cau_hinh] : config.gia_tri;
    const isDirty = JSON.stringify(currentVal) !== JSON.stringify(config.gia_tri);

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
              onChange={(e) => handleValueChange(config.khoa_cau_hinh, e.target.checked)}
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
      if (config.khoa_cau_hinh.includes('LUONG') || config.khoa_cau_hinh.includes('GIO') && !config.khoa_cau_hinh.includes('CHUAN')) unit = 'VNĐ';
      else if (config.khoa_cau_hinh.includes('CHUAN')) unit = 'tiết';
      else if (config.khoa_cau_hinh.includes('RADIUS') || config.khoa_cau_hinh.includes('MET')) unit = 'mét';
      else if (config.khoa_cau_hinh.includes('PHUT') || config.khoa_cau_hinh.includes('MINUTES')) unit = 'phút';
      else if (config.khoa_cau_hinh.includes('GIAY')) unit = 'giây';
      else if (config.khoa_cau_hinh.includes('NAM')) unit = 'năm';

      return (
        <div className="space-y-1.5">
          <div className="relative">
            <input
              type="number"
              step={config.khoa_cau_hinh.includes('THRESHOLD') || config.khoa_cau_hinh.includes('MARGIN') ? '0.01' : '1'}
              value={numericVal}
              onChange={(e) => handleValueChange(config.khoa_cau_hinh, parseFloat(e.target.value) || 0)}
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
          onChange={(e) => handleValueChange(config.khoa_cau_hinh, e.target.value)}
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
                handleValueChange(config.khoa_cau_hinh, {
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
                handleValueChange(config.khoa_cau_hinh, {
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
                handleValueChange(config.khoa_cau_hinh, {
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
                handleUseCurrentCoordinates('GEOFENCE_TRUONG', (lng, lat, accuracy) => {
                  handleValueChange(config.khoa_cau_hinh, {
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
                handleValueChange(config.khoa_cau_hinh, {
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

    // 4. Object phẳng (HOC_KY, GIAM_TRU, TY_LE_BAO_HIEM, TY_LE_UU_DAI, NGUONG_AI, QUY_TAC_DIEM_DANH, GEOFENCE_TRUONG)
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
                    handleValueChange(config.khoa_cau_hinh, {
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

    // 5. Array hoặc Object đa tầng (BIEU_THUE_5_BAC, CHUC_VU, DANH_SACH_PHONG_HOC, HE_SO_QUY_DOI_GIO)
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
                              handleUseCurrentCoordinates(rowLocatingKey, (lng, lat) => {
                                const updatedRows = currentVal.map((item: any, idx: number) =>
                                  idx === rIdx ? { ...item, toa_do: [lng, lat] } : item
                                );
                                handleValueChange(config.khoa_cau_hinh, updatedRows);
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
          onClick={() => openJsonEditor(config)}
          className="w-full text-xs flex items-center justify-center gap-1.5 border-dashed"
        >
          <Edit3 className="w-3.5 h-3.5 text-indigo-500" />
          <span>Chỉnh Sửa Bảng Tham Số Chi Tiết</span>
        </Button>
      </div>
    );
  };

  // =============================================================================
  // RENDER
  // =============================================================================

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

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchConfigs}
              disabled={isLoading}
              className="flex items-center gap-1.5"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Làm Mới</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={configs.length === 0}
              className="flex items-center gap-1.5 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-semibold"
              title="Xuất bảng danh mục tham số hệ thống ra file Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Xuất Excel (.xlsx)</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJSON}
              disabled={configs.length === 0}
              className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
            >
              <Download className="w-4 h-4" />
              <span>Xuất JSON Backup</span>
            </Button>

            <Button
              size="sm"
              onClick={handleSaveAllChanges}
              disabled={!hasUnsavedChanges || isBulkSaving}
              className={`flex items-center gap-1.5 text-white shadow-md transition-all ${
                hasUnsavedChanges
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-600/20 animate-pulse'
                  : 'bg-slate-400 cursor-not-allowed'
              }`}
            >
              <Save className={`w-4 h-4 ${isBulkSaving ? 'animate-spin' : ''}`} />
              <span>{isBulkSaving ? 'Đang Lưu...' : 'Lưu Toàn Bộ Thay Đổi'}</span>
            </Button>
          </div>
        </div>

        {/* Group Tabs & Info (Có thanh kéo ngang rõ ràng) */}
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

            const currentVal = draftValues[config.khoa_cau_hinh] !== undefined ? draftValues[config.khoa_cau_hinh] : config.gia_tri;
            const isDirty = JSON.stringify(currentVal) !== JSON.stringify(config.gia_tri);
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
                  {/* Card Header */}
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

                  {/* Mô tả chức năng */}
                  <p className="text-xs text-slate-600 dark:text-slate-400 min-h-[36px] line-clamp-2 mt-2 leading-relaxed">
                    {config.mo_ta || 'Tham số cấu hình hệ thống vận hành trường.'}
                  </p>

                  {/* Input Editor */}
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Giá Trị Cấu Hình:
                    </label>
                    {renderConfigEditor(config)}
                  </div>
                </div>

                {/* Card Footer: Metadata & Save button */}
                <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="text-[10px] text-slate-400 min-w-0">
                    <div className="truncate">Cập nhật: {formatDateTimeVN(config.cap_nhat_luc)}</div>
                    {(config as any).tao_luc && (
                      <div className="truncate">Tạo lúc: {formatDateTimeVN((config as any).tao_luc)}</div>
                    )}
                  </div>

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
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {/* Bảng điều khiển Vector Index AI, Hàng đợi BullMQ & Tọa độ khuôn viên (Hiển thị theo đúng nhóm lọc) */}
      <BangDieuKhienAiVaHangDoi selectedGroup={selectedGroup} />

      {/* Cấu hình liên kết Model AI (API Key) & Quản lý Kho Tài Liệu RAG (Chỉ hiển thị ở Tất Cả hoặc nhóm AI) */}
      {(selectedGroup === 'ALL' || selectedGroup === 'AI') && <QuanLyAiVaTaiLieuRag />}

      {/* ============================================================================= */}
      {/* 5. MODAL: TRÌNH SOẠN THẢO JSON CHI TIẾT */}
      {/* ============================================================================= */}
      {editingModalConfig && (
        <Portal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-black/50 ring-1 ring-black/10 dark:ring-white/10 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <Code2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    Trình Soạn Thảo JSON: <code className="font-mono text-indigo-600 dark:text-indigo-400">{editingModalConfig.khoa_cau_hinh}</code>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {editingModalConfig.mo_ta}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingModalConfig(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-3 overflow-y-auto">
              {editingModalConfig.khoa_cau_hinh === 'DANH_SACH_PHONG_HOC' && (
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <LocateFixed className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-medium text-emerald-900 dark:text-emerald-200">
                      Đặt vị trí hiện tại cho phòng:
                    </span>
                    <input
                      type="text"
                      value={selectedRoomForModalGps}
                      onChange={(e) => setSelectedRoomForModalGps(e.target.value)}
                      placeholder="VD: A101 (để trống = copy tọa độ)"
                      className="px-2 py-1 text-xs font-mono rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-slate-800 dark:text-slate-100 w-44"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={locatingTarget === 'MODAL_ROOM_GPS'}
                    onClick={() =>
                      handleUseCurrentCoordinates('MODAL_ROOM_GPS', (lng, lat) => {
                        const targetCode = selectedRoomForModalGps.trim();
                        if (targetCode) {
                          try {
                            const parsed = JSON.parse(jsonText);
                            if (Array.isArray(parsed)) {
                              const idx = parsed.findIndex(
                                (r: any) =>
                                  String(r?.ma_phong || '').trim().toLowerCase() === targetCode.toLowerCase()
                              );
                              if (idx >= 0) {
                                parsed[idx] = { ...parsed[idx], toa_do: [lng, lat] };
                              } else {
                                parsed.push({ ma_phong: targetCode, toa_do: [lng, lat], ban_kinh_met: 30 });
                              }
                              setJsonText(JSON.stringify(parsed, null, 2));
                              setJsonError(null);
                              toast.success(`Đã cập nhật tọa độ [${lng}, ${lat}] cho phòng ${targetCode}!`);
                              return;
                            }
                          } catch {
                            // fallback below
                          }
                        }
                        navigator.clipboard?.writeText(JSON.stringify([lng, lat])).catch(() => {});
                        toast.success(`Tọa độ [lng, lat]: [${lng}, ${lat}] (đã sao chép)`);
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {locatingTarget === 'MODAL_ROOM_GPS' ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" />
                    )}
                    <span>Lấy GPS hiện tại</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Chỉnh sửa cấu trúc JSON hợp lệ:</span>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const formatted = JSON.stringify(JSON.parse(jsonText), null, 2);
                      setJsonText(formatted);
                      setJsonError(null);
                    } catch (e: any) {
                      setJsonError(`Lỗi cú pháp: ${e.message}`);
                    }
                  }}
                  className="text-indigo-600 hover:text-indigo-700 font-semibold cursor-pointer"
                >
                  Tự động căn chỉnh JSON
                </button>
              </div>

              <textarea
                rows={14}
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  try {
                    JSON.parse(e.target.value);
                    setJsonError(null);
                  } catch (err: any) {
                    setJsonError(err.message);
                  }
                }}
                className={`w-full p-3 font-mono text-xs rounded-xl bg-slate-900 text-slate-100 border focus:outline-none ${
                  jsonError ? 'border-rose-500' : 'border-slate-800 focus:border-indigo-500'
                }`}
              />

              {jsonError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{jsonError}</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <Button variant="outline" onClick={() => setEditingModalConfig(null)}>
                Hủy Bỏ
              </Button>
              <Button
                disabled={Boolean(jsonError)}
                onClick={handleJsonModalSave}
                className="bg-indigo-600 hover:bg-indigo-700 text-white min-w-[120px]"
              >
                Áp Dụng Thay Đổi
              </Button>
            </div>
          </div>
        </div>
      </Portal>
    )}
    </div>
  );
};
