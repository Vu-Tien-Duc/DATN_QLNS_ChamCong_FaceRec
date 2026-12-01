import React from 'react';
import {
  User,
  KeyRound,
  Camera,
  Building2,
  Mail,
  Phone,
  UserCheck,
  Trash2,
  Loader2,
  GraduationCap,
  Briefcase,
} from 'lucide-react';
import { UserAvatar } from '../../components/chung/AnhDaiDienNguoiDung';
import { getRoleLabel } from '../../utils/phanQuyen';
import { HoSoBenTrai, ThanhTabHoSo } from '../../components/chung/HoSoBenTrai';
import { useTrangHoSoCaNhan, formatDateVi } from '../../hooks/useTrangHoSoCaNhan';
import {
  TabThongTinCaNhanHoSo,
  TabCongTacHocThuatHoSo,
} from './components/TabThongTinVaCongTacHoSo';
import {
  TabSinhTracHocHoSo,
  TabBaoMatMatKhauHoSo,
} from './components/TabSinhTracVaBaoMatHoSo';

export const Profile: React.FC = () => {
  const {
    navigate,
    user,
    userExtra,
    activeTab,
    setActiveTab,
    isEditing,
    setIsEditing,
    loading,
    uploadingAvatar,
    setPreviewAvatar,
    fileInputRef,
    formData,
    setFormData,
    passwordData,
    setPasswordData,
    showCurrentPassword,
    setShowCurrentPassword,
    showNewPassword,
    setShowNewPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    changingPassword,
    isAdminAccount,
    isFaceRegistered,
    currentAvatarUrl,
    employmentStatusKey,
    employmentStatusLabel,
    academicRankLabel,
    academicSummary,
    contractLabel,
    staffTypeLabel,
    handleAvatarFileSelect,
    handleRemoveAvatar,
    handleUpdateProfile,
    handleChangePassword,
  } = useTrangHoSoCaNhan();

  return (
    <div className="w-full space-y-5 pb-12 animate-in fade-in duration-300">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/jpg"
        className="hidden"
        onChange={handleAvatarFileSelect}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[21.5rem_minmax(0,1fr)] gap-5 items-start">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden lg:sticky lg:top-4">
          <HoSoBenTrai
            anhDaiDien={
              <div className="relative">
                <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 ring-4 ring-white dark:ring-slate-900 shadow-lg flex items-center justify-center relative">
                  {currentAvatarUrl ? (
                    <img
                      src={currentAvatarUrl}
                      alt={user?.ho_ten || 'Avatar'}
                      className="w-full h-full object-cover"
                      onError={() => setPreviewAvatar(null)}
                    />
                  ) : (
                    <UserAvatar
                      user={user}
                      name={user?.ho_ten}
                      avatarUrl={user?.anh_dai_dien}
                      staffCode={user?.ma_can_bo || user?.id}
                      size="full"
                      className="w-full h-full"
                    />
                  )}
                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-slate-950/70 flex flex-col items-center justify-center text-white z-20">
                      <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
                      <span className="text-[10px] font-bold mt-1">Đang lưu...</span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  title="Thay đổi ảnh đại diện"
                  className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center shadow-lg ring-2 ring-white dark:ring-slate-900 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
            }
            maCanBo={user?.ma_can_bo}
            trangThai={employmentStatusLabel}
            trangThaiHoatDong={employmentStatusKey !== 'da_nghi_viec' && user?.kich_hoat !== false}
            hoTen={user?.ho_ten || 'Cán Bộ Hệ Thống'}
            thongTinChinh={[
              {
                icon: <Building2 className="w-3.5 h-3.5" />,
                text: user?.ten_phong_ban || 'Chưa phân công đơn vị',
              },
              {
                icon: <GraduationCap className="w-3.5 h-3.5" />,
                text:
                  user?.chuc_vu && user.chuc_vu !== 'khong'
                    ? user.chuc_vu
                    : academicRankLabel || getRoleLabel(user?.vai_tro_chinh),
              },
            ]}
            lienHe={[
              { icon: <Phone className="w-3.5 h-3.5" />, text: user?.so_dien_thoai || 'Chưa cập nhật' },
              { icon: <Mail className="w-3.5 h-3.5" />, text: user?.email || '—' },
            ]}
            cacNhomPhu={[
              { tieuDe: 'Vai trò', noiDung: getRoleLabel(user?.vai_tro_chinh) },
              { tieuDe: 'Ngày vào làm', noiDung: formatDateVi(user?.ngay_vao_lam) },
              {
                tieuDe: 'Sinh trắc học Face ID',
                noiDung: isAdminAccount ? (
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    Miễn sinh trắc học (Quản trị IT)
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${isFaceRegistered ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    />
                    {isFaceRegistered ? 'Đã kích hoạt 512D' : 'Chưa đăng ký'}
                  </span>
                ),
              },
            ]}
            thaoTac={
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('info');
                    setIsEditing(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Hiệu Chỉnh Hồ Sơ</span>
                </button>
                {currentAvatarUrl && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Gỡ ảnh đại diện</span>
                  </button>
                )}
              </>
            }
          />
        </div>

        <div className="min-w-0 space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <ThanhTabHoSo
              active={activeTab}
              onChange={(id) => setActiveTab(id as typeof activeTab)}
              tabs={[
                { id: 'info', label: 'Thông tin cá nhân & liên hệ', icon: <User className="w-3.5 h-3.5" /> },
                { id: 'hrm', label: 'Hồ sơ công tác & học thuật', icon: <Briefcase className="w-3.5 h-3.5" /> },
                ...(!isAdminAccount
                  ? [{ id: 'face', label: 'Sinh trắc học Face ID', icon: <Camera className="w-3.5 h-3.5" /> }]
                  : []),
                { id: 'security', label: 'Bảo mật & mật khẩu', icon: <KeyRound className="w-3.5 h-3.5" /> },
              ]}
              className="border-b-0"
            />
          </div>

          {activeTab === 'info' && (
            <TabThongTinCaNhanHoSo
              isEditing={isEditing}
              setIsEditing={setIsEditing}
              loading={loading}
              formData={formData}
              setFormData={setFormData}
              onSubmit={handleUpdateProfile}
            />
          )}

          {activeTab === 'hrm' && (
            <TabCongTacHocThuatHoSo
              user={user}
              userExtra={userExtra}
              staffTypeLabel={staffTypeLabel}
              academicSummary={academicSummary}
              employmentStatusLabel={employmentStatusLabel}
              contractLabel={contractLabel}
            />
          )}

          {activeTab === 'face' && (
            <TabSinhTracHocHoSo
              user={user}
              userExtra={userExtra}
              isFaceRegistered={isFaceRegistered}
              onNavigateFaceAttendance={() => navigate('/diem-danh-khuon-mat')}
            />
          )}

          {activeTab === 'security' && (
            <TabBaoMatMatKhauHoSo
              userExtra={userExtra}
              passwordData={passwordData}
              setPasswordData={setPasswordData}
              showCurrentPassword={showCurrentPassword}
              setShowCurrentPassword={setShowCurrentPassword}
              showNewPassword={showNewPassword}
              setShowNewPassword={setShowNewPassword}
              showConfirmPassword={showConfirmPassword}
              setShowConfirmPassword={setShowConfirmPassword}
              changingPassword={changingPassword}
              onSubmit={handleChangePassword}
            />
          )}
        </div>
      </div>
    </div>
  );
};
