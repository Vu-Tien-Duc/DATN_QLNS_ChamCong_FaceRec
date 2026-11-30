import React from 'react';
import {
  Users as UsersIcon,
  Edit3,
  Trash2,
  Mail,
  Phone,
  Building2,
  ScanFace,
  X,
} from 'lucide-react';
import { UserProfile, DepartmentItem } from '../../../../types/index';
import { normalizeRoleKey } from '../../../../utils/phanQuyen';
import { Portal } from '../../../../components/chung/CongDichChuyen';
import { HoSoBenTrai, ThanhTabHoSo, TruongThongTin } from '../../../../components/chung/HoSoBenTrai';
import { AnhBaoMat } from '../../../../components/chung/AnhBaoMat';
import {
  GLOBAL_SCOPE_ROLES,
  DEPUTY_DELEGATION_ROLES,
  ACADEMIC_RANK_OPTIONS,
  DEGREE_OPTIONS,
  STAFF_TYPE_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  toDateInputValue,
  formatDateVN,
  getTodayVietnamIso,
  getRoleMeta,
  getDepartmentName,
  getDepartmentIdValue,
  formatNameAndTitle,
  StaffAvatar,
} from './nguoiDung.helpers';

interface ModalChiTietNguoiDungProps {
  detailUser: UserProfile | null;
  detailTab: 'chi_tiet' | 'face' | 'role';
  setDetailTab: (tab: 'chi_tiet' | 'face' | 'role') => void;
  departments: DepartmentItem[];
  canEdit: boolean;
  canCreateOrDelete: boolean;
  onClose: () => void;
  onOpenEdit: (u: UserProfile) => void;
  onNavigateFaceRegister: () => void;
  onDeleteFaceData: (u: UserProfile) => void;
}

export const ModalChiTietNguoiDung: React.FC<ModalChiTietNguoiDungProps> = ({
  detailUser,
  detailTab,
  setDetailTab,
  departments,
  canEdit,
  canCreateOrDelete,
  onClose,
  onOpenEdit,
  onNavigateFaceRegister,
  onDeleteFaceData,
}) => {
  if (!detailUser) return null;

  const isAccountLocked = detailUser.kich_hoat === false;
  const workStatusLabel = isAccountLocked
    ? 'Tài khoản đã khóa'
    : EMPLOYMENT_STATUS_OPTIONS.find((s) => s.value === detailUser.trang_thai_lam_viec)?.label ||
      'Đang làm việc';
  const isWorkingActive = !isAccountLocked && detailUser.trang_thai_lam_viec !== 'da_nghi_viec';
  const primaryCode = normalizeRoleKey(detailUser.vai_tro_chinh);
  const primaryDeptId = GLOBAL_SCOPE_ROLES.has(primaryCode)
    ? null
    : (getDepartmentIdValue(detailUser) || null);
  const todayIso = getTodayVietnamIso();
  const secondaryActiveCount = (Array.isArray(detailUser.danh_sach_vai_tro)
    ? detailUser.danh_sach_vai_tro
    : []
  ).filter((r: any) => {
    if (!r) return false;
    const code = normalizeRoleKey(r?.ma_vai_tro);
    const rawDept =
      r?.don_vi_id && typeof r.don_vi_id === 'object'
        ? String(r.don_vi_id.id || '')
        : r?.don_vi_id
          ? String(r.don_vi_id)
          : '';
    const effDept = GLOBAL_SCOPE_ROLES.has(code) ? null : (rawDept || null);
    const isPrimary =
      code === primaryCode &&
      String(effDept || '') === String(primaryDeptId || '');
    if (isPrimary) return false;
    const endIso = toDateInputValue(r?.den_ngay);
    return !endIso || endIso >= todayIso;
  }).length;

  return (
    <Portal>
      <div
        onClick={onClose}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        >
          {/* Header */}
          <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Hồ sơ nhân viên</h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-1 min-h-0 flex-col md:flex-row">
            <HoSoBenTrai
              className="md:w-64 md:shrink-0 md:border-r border-b md:border-b-0 bg-slate-50/60 dark:bg-slate-900/80 max-h-60 md:max-h-none"
              anhDaiDien={
                <StaffAvatar
                  user={detailUser}
                  size="xl"
                />
              }
              maCanBo={detailUser.ma_can_bo || 'CHƯA CẤP MÃ'}
              trangThai={workStatusLabel}
              trangThaiHoatDong={isWorkingActive}
              hoTen={formatNameAndTitle(detailUser.ho_ten).name}
              thongTinChinh={[
                {
                  icon: <Building2 className="w-3.5 h-3.5" />,
                  text: getDepartmentName(detailUser, departments),
                },
                {
                  icon: <UsersIcon className="w-3.5 h-3.5" />,
                  text:
                    detailUser.chuc_vu ||
                    formatNameAndTitle(detailUser.ho_ten).title ||
                    getRoleMeta(detailUser.vai_tro_chinh).label,
                },
              ]}
              lienHe={[
                { icon: <Phone className="w-3.5 h-3.5" />, text: detailUser.so_dien_thoai || 'Chưa cập nhật' },
                { icon: <Mail className="w-3.5 h-3.5" />, text: detailUser.email },
              ]}
              cacNhomPhu={[
                {
                  tieuDe: 'Ngày vào trường',
                  noiDung: formatDateVN(detailUser.ngay_vao_lam),
                },
                { tieuDe: 'Vai trò chính', noiDung: getRoleMeta(detailUser.vai_tro_chinh).label },
                ...(secondaryActiveCount > 0
                  ? [{ tieuDe: 'Kiêm nhiệm', noiDung: `${secondaryActiveCount} chức vụ đang hiệu lực` }]
                  : []),
              ]}
            />

            <div className="flex-1 min-w-0 flex flex-col min-h-0">
              <ThanhTabHoSo
                active={detailTab}
                onChange={(id) => setDetailTab(id as 'chi_tiet' | 'face' | 'role')}
                tabs={[
                  { id: 'chi_tiet', label: 'Chi tiết hồ sơ' },
                  { id: 'face', label: 'Sinh trắc học Face ID' },
                  { id: 'role', label: 'Phân quyền & Tài khoản' },
                ]}
              />

              <div className="p-5 sm:p-6 overflow-y-auto flex-1 text-xs">
                {(() => {
                  const Field = TruongThongTin;
                  const grid = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4';

                  if (detailTab === 'chi_tiet') {
                    const academicRankLabel =
                      detailUser.hoc_ham && detailUser.hoc_ham !== 'khong'
                        ? ACADEMIC_RANK_OPTIONS.find((a) => a.value === detailUser.hoc_ham)?.label || ''
                        : '';
                    const degreeLabel = detailUser.hoc_vi
                      ? DEGREE_OPTIONS.find((d) => d.value === detailUser.hoc_vi)?.label || ''
                      : '';
                    const academicSummary = [academicRankLabel, degreeLabel].filter(Boolean).join(' • ') || 'Chưa cập nhật';
                    const isLecturerDetail =
                      detailUser.loai_nhan_su === 'giang_vien' || Boolean(detailUser.ngay_bat_dau_giang_day);
                    const contractExpiryDisplay = detailUser.ngay_het_han_hop_dong
                      ? formatDateVN(detailUser.ngay_het_han_hop_dong)
                      : detailUser.loai_hop_dong === 'toan_thoi_gian'
                        ? 'Không thời hạn'
                        : 'Chưa cập nhật';

                    return (
                      <div className="space-y-5">
                        <div>
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-3">
                            1. Thông tin cá nhân &amp; định danh
                          </h4>
                          <div className={grid}>
                            <Field label="Họ và tên" value={formatNameAndTitle(detailUser.ho_ten).name} />
                            <Field label="Mã cán bộ" value={detailUser.ma_can_bo || '—'} mono />
                            <Field
                              label="Giới tính"
                              value={
                                detailUser.gioi_tinh === 'nu' ? 'Nữ' : detailUser.gioi_tinh === 'khac' ? 'Khác' : 'Nam'
                              }
                            />
                            <Field label="Ngày sinh" value={formatDateVN(detailUser.ngay_sinh)} />
                            <Field label="Số CCCD / CMND" value={detailUser.so_cccd || 'Chưa cập nhật'} mono />
                            <Field label="Địa chỉ" value={detailUser.dia_chi || 'Chưa cập nhật'} />
                          </div>
                        </div>

                        <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-3">
                            2. Công tác, học thuật &amp; hợp đồng
                          </h4>
                          <div className={grid}>
                            <Field label="Đơn vị công tác" value={getDepartmentName(detailUser, departments)} />
                            <Field label="Chức vụ" value={detailUser.chuc_vu || 'Chưa cập nhật'} />
                            <Field
                              label="Phân loại nhân sự"
                              value={
                                STAFF_TYPE_OPTIONS.find((s) => s.value === detailUser.loai_nhan_su)?.label ||
                                'Chưa cập nhật'
                              }
                            />
                            <Field label="Học hàm & Học vị" value={academicSummary} />
                            <Field
                              label="Loại hợp đồng"
                              value={
                                CONTRACT_TYPE_OPTIONS.find((c) => c.value === detailUser.loai_hop_dong)?.label ||
                                'Chưa cập nhật'
                              }
                            />
                            <Field
                              label="Trạng thái công tác"
                              value={
                                EMPLOYMENT_STATUS_OPTIONS.find((s) => s.value === detailUser.trang_thai_lam_viec)?.label ||
                                'Đang làm việc'
                              }
                            />
                            <Field
                              label="Ngày vào trường"
                              value={
                                detailUser.ngay_vao_lam
                                  ? `${formatDateVN(detailUser.ngay_vao_lam)}${
                                      detailUser.tham_nien_nam && detailUser.tham_nien_nam > 0
                                        ? ` (${detailUser.tham_nien_nam} năm)`
                                        : ''
                                    }`
                                  : 'Chưa cập nhật'
                              }
                            />
                            {isLecturerDetail && (
                              <Field
                                label="Ngày bắt đầu giảng dạy"
                                value={formatDateVN(detailUser.ngay_bat_dau_giang_day)}
                              />
                            )}
                            <Field label="Ngày hết hạn hợp đồng" value={contractExpiryDisplay} />
                          </div>
                        </div>

                        <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-3">
                            3. Lương, thuế &amp; tài khoản ngân hàng
                          </h4>
                          <div className={grid}>
                            <Field label="Ngạch lương" value={detailUser.ngach_luong || 'Chưa cập nhật'} mono />
                            <Field
                              label="Hệ số lương"
                              value={
                                detailUser.he_so_luong !== undefined && detailUser.he_so_luong !== null
                                  ? Number(detailUser.he_so_luong).toFixed(2)
                                  : 'Chưa cập nhật'
                              }
                              mono
                            />
                            <Field
                              label="Phép năm / Người phụ thuộc"
                              value={`${detailUser.han_muc_phep_nam ?? 12} ngày • ${
                                detailUser.so_nguoi_phu_thuoc ?? 0
                              } NPT`}
                            />
                            <Field label="Mã số thuế" value={detailUser.ma_so_thue || 'Chưa cập nhật'} mono />
                            <Field
                              label="Số tài khoản"
                              value={detailUser.so_tai_khoan_ngan_hang || 'Chưa cập nhật'}
                              mono
                            />
                            <Field
                              label="Ngân hàng / Chi nhánh"
                              value={
                                detailUser.ten_ngan_hang
                                  ? `${detailUser.ten_ngan_hang}${
                                      detailUser.chi_nhanh_ngan_hang ? ` - ${detailUser.chi_nhanh_ngan_hang}` : ''
                                    }`
                                  : 'Chưa cập nhật'
                              }
                            />
                          </div>
                        </div>
                      </div>
                    );
                  }
                  if (detailTab === 'face') {
                    const modelName = detailUser.mo_hinh_ai || 'buffalo_s';
                    const sampleQty = detailUser.so_luong_mau || 0;
                    return (
                      <div className="space-y-4">
                        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-4 flex-wrap">
                          <div className="flex items-center gap-3.5">
                            {detailUser.anh_khuon_mat ? (
                              <AnhBaoMat
                                src={detailUser.anh_khuon_mat}
                                alt={detailUser.ho_ten}
                                className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                fallback={
                                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                    <ScanFace className="w-6 h-6" />
                                  </div>
                                }
                              />
                            ) : (
                              <div
                                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                                  detailUser.da_dang_ky_face
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                <ScanFace className="w-6 h-6" />
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">
                                {detailUser.da_dang_ky_face
                                  ? `Đã đăng ký Sinh trắc học Face ID (${modelName} • ${detailUser.so_chieu_vector || 512}D)`
                                  : 'Chưa đăng ký dữ liệu khuôn mặt Face ID'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {detailUser.da_dang_ky_face
                                  ? `Trạng thái: ${detailUser.trang_thai_khuon_mat === 'bi_khoa' ? 'Tạm khóa' : 'Đang hoạt động'} • Số mẫu: ${sampleQty} mẫu (${detailUser.mac_dinh === false ? 'Mẫu phụ' : 'Mẫu mặc định'}) • Ngày đăng ký: ${
                                      detailUser.ngay_dang_ky_face
                                        ? new Date(detailUser.ngay_dang_ky_face).toLocaleDateString('vi-VN')
                                        : 'Chưa cập nhật'
                                    }`
                                  : 'Cần đăng ký 5 góc khuôn mặt để chấm công AI'}
                              </div>
                            </div>
                          </div>
                          {canCreateOrDelete && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={onNavigateFaceRegister}
                                className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer"
                              >
                                {detailUser.da_dang_ky_face ? 'Cập nhật' : 'Đăng ký ngay'}
                              </button>
                              {detailUser.da_dang_ky_face && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = detailUser;
                                    onClose();
                                    onDeleteFaceData(target);
                                  }}
                                  className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  title="Xóa dữ liệu sinh trắc học Face ID"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const rawRoleItems = (Array.isArray(detailUser.danh_sach_vai_tro)
                    ? detailUser.danh_sach_vai_tro
                    : []) as any[];

                  const parsedRoleItems = rawRoleItems.map((r, i) => {
                    const code = normalizeRoleKey(r?.ma_vai_tro || detailUser.vai_tro_chinh);
                    const isGlobal = GLOBAL_SCOPE_ROLES.has(code);
                    const rawDeptId =
                      r?.don_vi_id && typeof r.don_vi_id === 'object'
                        ? String(r.don_vi_id.id || '')
                        : r?.don_vi_id
                          ? String(r.don_vi_id)
                          : '';
                    const effectiveDeptId = isGlobal ? null : (rawDeptId || null);
                    const matchedDept = effectiveDeptId
                      ? departments.find((d) => String(d.id) === String(effectiveDeptId))
                      : null;
                    const deptName = isGlobal
                      ? 'Toàn trường'
                      : r?.don_vi?.ten_phong_ban || matchedDept?.ten_phong_ban || 'Chưa gắn đơn vị';
                    const isPrimary =
                      code === primaryCode &&
                      String(effectiveDeptId || '') === String(primaryDeptId || '');
                    const fromIso = toDateInputValue(r?.tu_ngay);
                    const toIso = toDateInputValue(r?.den_ngay);
                    const isExpired = Boolean(toIso && toIso < todayIso);
                    const isUpcoming = Boolean(fromIso && fromIso > todayIso);

                    return {
                      key: r?.id || `${code}-${effectiveDeptId || 'all'}-${i}`,
                      code,
                      deptName,
                      isPrimary,
                      isDelegated: DEPUTY_DELEGATION_ROLES.has(code) && Boolean(r?.duoc_uy_quyen),
                      fromIso,
                      toIso,
                      isExpired,
                      isUpcoming,
                    };
                  });

                  if (!parsedRoleItems.some((item) => item.isPrimary)) {
                    parsedRoleItems.unshift({
                      key: `primary-${primaryCode}`,
                      code: primaryCode,
                      deptName: GLOBAL_SCOPE_ROLES.has(primaryCode)
                        ? 'Toàn trường'
                        : getDepartmentName(detailUser, departments),
                      isPrimary: true,
                      isDelegated: false,
                      fromIso: toDateInputValue(detailUser.ngay_vao_lam),
                      toIso: '',
                      isExpired: false,
                      isUpcoming: false,
                    });
                  }

                  parsedRoleItems.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

                  return (
                    <div className="space-y-5">
                      <div className={grid}>
                        <Field label="Vai trò chính" value={getRoleMeta(detailUser.vai_tro_chinh).label} />
                        <Field
                          label="Tài khoản"
                          value={detailUser.kich_hoat !== false ? 'Đang hoạt động' : 'Đã khóa'}
                        />
                        <Field
                          label="Đăng nhập gần nhất"
                          value={
                            detailUser.lan_dang_nhap_cuoi
                              ? new Date(detailUser.lan_dang_nhap_cuoi).toLocaleString('vi-VN')
                              : 'Chưa ghi nhận'
                          }
                        />
                        <Field
                          label="Đổi mật khẩu gần nhất"
                          value={
                            detailUser.doi_mat_khau_luc
                              ? new Date(detailUser.doi_mat_khau_luc).toLocaleString('vi-VN')
                              : 'Chưa thay đổi'
                          }
                        />
                        <Field
                          label="Ngày tạo tài khoản"
                          value={
                            detailUser.tao_luc
                              ? new Date(detailUser.tao_luc).toLocaleString('vi-VN')
                              : 'Chưa ghi nhận'
                          }
                        />
                        <Field
                          label="Cập nhật gần nhất"
                          value={
                            detailUser.cap_nhat_luc
                              ? new Date(detailUser.cap_nhat_luc).toLocaleString('vi-VN')
                              : 'Chưa ghi nhận'
                          }
                        />
                      </div>

                      <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2.5">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                          Vai trò &amp; Chức vụ kiêm nhiệm ({parsedRoleItems.length})
                        </h4>
                        <div className="space-y-2">
                          {parsedRoleItems.map((item) => (
                            <div
                              key={item.key}
                              className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs ${
                                item.isExpired
                                  ? 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 opacity-70'
                                  : item.isPrimary
                                    ? 'border-brand-200/80 dark:border-brand-900/60 bg-brand-50/30 dark:bg-brand-950/20'
                                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50'
                              }`}
                            >
                              <div className="flex items-center flex-wrap gap-2 min-w-0">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                    item.isPrimary
                                      ? 'bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                                      : 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {item.isPrimary ? 'Chính' : 'Kiêm nhiệm'}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {getRoleMeta(item.code).label}
                                </span>
                                <span className="text-slate-300 dark:text-slate-600">•</span>
                                <span className="text-slate-600 dark:text-slate-300 font-medium">
                                  {item.deptName}
                                </span>
                                {item.isDelegated && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-900/35 border border-amber-200 dark:border-amber-700/70 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                    Ủy quyền duyệt cấp 1
                                  </span>
                                )}
                                {item.isExpired && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                    Đã hết hạn
                                  </span>
                                )}
                                {item.isUpcoming && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                    Chưa hiệu lực
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                                {item.fromIso ? formatDateVN(item.fromIso) : '—'} →{' '}
                                {item.toIso ? formatDateVN(item.toIso) : 'Vô thời hạn'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const target = detailUser;
                  onClose();
                  onOpenEdit(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Chỉnh sửa hồ sơ</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ml-auto"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
