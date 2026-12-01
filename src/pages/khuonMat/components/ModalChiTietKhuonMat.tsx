import React from 'react';
import {
  Camera,
  Check,
  RefreshCw,
  ScanFace,
  Trash2,
  X,
} from 'lucide-react';
import { Portal } from '../../../components/chung/CongDichChuyen';
import { UserAvatar } from '../../../components/chung/AnhDaiDienNguoiDung';
import { AnhBaoMat } from '../../../components/chung/AnhBaoMat';
import { DepartmentItem } from '../../../components/chung/ChonDonVi';
import { RegistrationStatusResponse } from '../../../services/khuonMat.api';
import { formatNameAndTitle, getEmpDepartmentName } from './dangKyKhuonMat.helpers';

// =============================================================================
// PROPS
// =============================================================================

export interface ModalChiTietKhuonMatProps {
  detailEmployee: any;
  detailFaceStatus: RegistrationStatusResponse['data'] | null;
  loadingDetailFace: boolean;
  authUserId?: string;
  departments: DepartmentItem[];
  onClose: () => void;
  onOpenEnroll: (emp: any) => void;
  onDeleteFace: (id: string, name: string) => void;
}

// =============================================================================
// MODAL COMPONENT
// =============================================================================

const POSE_NAMES: Record<string, string> = {
  chinh_dien: 'Chính diện',
  nghieng_trai: 'Nghiêng trái',
  nghieng_phai: 'Nghiêng phải',
  ngua_len: 'Ngửa lên',
  cui_xuong: 'Cúi xuống',
};

export const ModalChiTietKhuonMat: React.FC<ModalChiTietKhuonMatProps> = ({
  detailEmployee,
  detailFaceStatus,
  loadingDetailFace,
  authUserId,
  departments,
  onClose,
  onOpenEnroll,
  onDeleteFace,
}) => {
  if (!detailEmployee) return null;

  const isReg = detailFaceStatus ? Boolean(detailFaceStatus.da_dang_ky_face) : Boolean(detailEmployee.da_dang_ky_face);
  const faceImgUrl = detailFaceStatus?.anh_dai_dien || detailEmployee.anh_khuon_mat || null;
  const sampleQty = detailFaceStatus?.so_luong_mau ?? detailEmployee.so_luong_mau ?? (isReg ? 5 : 0);
  const aiModelName = detailFaceStatus?.mo_hinh_ai || detailEmployee.mo_hinh_ai || 'buffalo_s';
  const vectorDim = detailFaceStatus?.so_chieu_vector ?? (detailEmployee as any).so_chieu_vector ?? 512;
  const isDefaultFace = detailFaceStatus?.mac_dinh ?? (detailEmployee as any).mac_dinh ?? true;
  const faceStatusVal = detailFaceStatus?.trang_thai_khuon_mat || (detailEmployee as any).trang_thai_khuon_mat || (isReg ? 'hoat_dong' : null);
  const registeredAtRaw = detailFaceStatus?.ngay_dang_ky || detailEmployee.ngay_dang_ky_face || null;
  const registeredAtText = registeredAtRaw ? new Date(registeredAtRaw).toLocaleString('vi-VN') : 'Chưa cập nhật';
  const angles = detailFaceStatus?.cac_goc_chup?.length
    ? detailFaceStatus.cac_goc_chup
    : isReg
      ? ['chinh_dien', 'nghieng_trai', 'nghieng_phai', 'ngua_len', 'cui_xuong'].slice(0, sampleQty || 5)
      : [];
  const deptName = getEmpDepartmentName(detailEmployee, departments);
  const parsedName = formatNameAndTitle(detailEmployee.ho_ten || '');

  return (
    <Portal>
      <div
        onClick={onClose}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        >
          {/* Header sáng gọn đồng bộ với trang */}
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar
                name={detailEmployee.ho_ten}
                avatarUrl={detailEmployee.anh_dai_dien}
                staffCode={detailEmployee.ma_can_bo || detailEmployee.id}
                size="md"
                shape="circle"
              />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {parsedName.name}
                </h3>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  <span className="font-mono font-semibold text-brand-600 dark:text-brand-400 shrink-0">
                    {detailEmployee.ma_can_bo || 'CHƯA CẤP MÃ'}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="truncate">
                    {parsedName.title || deptName}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${
                  isReg
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {isReg ? (
                  <>
                    <Check className="w-3 h-3 shrink-0" />
                    <span>Đã có Face ID</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span>Chưa đăng ký</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Nội dung chi tiết */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
            {/* Hàng trên: Ảnh mẫu + Lưới 4 thông số AI */}
            <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-stretch">
              <div className="w-32 h-32 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                {loadingDetailFace ? (
                  <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
                ) : isReg && faceImgUrl ? (
                  <AnhBaoMat
                    src={faceImgUrl}
                    alt={detailEmployee.ho_ten}
                    className="w-full h-full object-cover"
                    fallback={
                      <div className="flex flex-col items-center gap-1 text-slate-400 p-3 text-center">
                        <ScanFace className="w-8 h-8 opacity-40" />
                        <span className="text-[10.5px] font-medium">Không tải được ảnh</span>
                      </div>
                    }
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400 p-3 text-center">
                    <ScanFace className="w-8 h-8 opacity-40" />
                    <span className="text-[10.5px] font-medium">
                      {isReg ? 'Chưa có ảnh xem trước' : 'Chưa có dữ liệu'}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 w-full grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3 py-2.5 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">Trạng thái kích hoạt</span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 truncate">
                    {isReg
                      ? `${faceStatusVal === 'bi_khoa' ? 'Tạm khóa' : 'Đã kích hoạt'} (${sampleQty} mẫu)`
                      : 'Chưa đăng ký mẫu'}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3 py-2.5 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">Mô hình &amp; Vector AI</span>
                  <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 mt-0.5 truncate">
                    {isReg ? `${aiModelName} · ${vectorDim}D` : 'Chưa kích hoạt'}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3 py-2.5 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">Thời gian đăng ký</span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                    {isReg ? registeredAtText : 'Chưa đăng ký'}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3 py-2.5 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">Chuẩn mã hóa</span>
                  <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 mt-0.5 truncate">
                    {isReg ? 'AES-256-GCM' : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Hàng 5 góc mặt: 1 hàng đều nhau */}
            {isReg && angles.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Các góc khuôn mặt đã thu thập
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {angles.length}/5 góc
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {angles.map((angle, i) => (
                    <span
                      key={i}
                      className="h-7 px-2 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>{POSE_NAMES[angle] || angle}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Thông tin liên hệ nhân sự */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-400 dark:text-slate-500 block">Đơn vị công tác</span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block truncate" title={deptName}>
                  {deptName}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-400 dark:text-slate-500 block">Email công vụ</span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block truncate" title={detailEmployee.email || ''}>
                  {detailEmployee.email || '—'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-400 dark:text-slate-500 block">Mẫu mặc định</span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block">
                  {isReg ? (isDefaultFace ? 'Đang sử dụng' : 'Mẫu phụ') : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Footer nút thao tác */}
          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              {(!authUserId || String(detailEmployee.id) !== String(authUserId)) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailEmployee;
                      onClose();
                      onOpenEnroll(target);
                    }}
                    className="h-8 px-3.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isReg ? 'Chụp lại 5 góc' : 'Đăng ký Face ID'}</span>
                  </button>
                  {isReg && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailEmployee;
                        onClose();
                        onDeleteFace(target.id, target.ho_ten);
                      }}
                      className="h-8 px-3 rounded-lg border border-rose-200/90 dark:border-rose-800/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa mẫu Face ID</span>
                    </button>
                  )}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer ml-auto"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
