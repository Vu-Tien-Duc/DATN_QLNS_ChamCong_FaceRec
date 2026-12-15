import React from 'react';
import { KeyRound, Camera, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { UserProfile } from '../../../types/index';
import { AnhBaoMat } from '../../../components/chung/AnhBaoMat';
import { PasswordFormState, formatDateVi } from '../../../hooks/useTrangHoSoCaNhan';

interface TabSinhTracHocHoSoProps {
  user: UserProfile | null;
  userExtra: Record<string, any>;
  isFaceRegistered: boolean;
  onNavigateFaceAttendance: () => void;
}

export const TabSinhTracHocHoSo: React.FC<TabSinhTracHocHoSoProps> = ({
  user,
  userExtra,
  isFaceRegistered,
  onNavigateFaceAttendance,
}) => (
  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Camera className="w-5 h-5 text-indigo-600" />
          <span>Dữ Liệu Khuôn Mặt Sinh Trắc Học AI (InsightFace 512D)</span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Vector đặc trưng khuôn mặt 512 chiều được bảo vệ bằng mã hóa chuẩn Nghị định 13/2023/NĐ-CP.
        </p>
      </div>

      <button
        type="button"
        onClick={onNavigateFaceAttendance}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
      >
        <span>Kiểm Thử Điểm Danh Camera</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
      <div className="md:col-span-1 flex flex-col items-center p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center">
        <div className="w-40 h-40 rounded-2xl bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 overflow-hidden flex items-center justify-center relative shadow-inner">
          {user?.anh_khuon_mat ? (
            <AnhBaoMat
              src={user.anh_khuon_mat}
              alt={user.ho_ten}
              className="w-full h-full object-cover"
              fallback={
                <div className="text-slate-400 flex flex-col items-center gap-1.5">
                  <Camera className="w-10 h-10 opacity-30 text-indigo-600" />
                  <span className="text-xs font-medium">Chưa có ảnh Face ID</span>
                </div>
              }
            />
          ) : (
            <div className="text-slate-400 flex flex-col items-center gap-1.5">
              <Camera className="w-10 h-10 opacity-30 text-indigo-600" />
              <span className="text-xs font-medium">Chưa có ảnh Face ID</span>
            </div>
          )}
        </div>
        <span className="mt-3 text-xs font-bold text-slate-800 dark:text-slate-200">
          Ảnh Chân Dung Sinh Trắc Học
        </span>
      </div>

      <div className="md:col-span-2 space-y-3.5">
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Trạng thái đăng ký:</span>
            <span
              className={`font-bold px-3 py-1 rounded-full text-xs ${
                !isFaceRegistered
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : userExtra.trang_thai_khuon_mat === 'bi_khoa'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {!isFaceRegistered
                ? 'Chưa đăng ký mẫu'
                : userExtra.trang_thai_khuon_mat === 'bi_khoa'
                  ? `Tạm khóa (${userExtra.so_luong_mau || 5} mẫu)`
                  : `✓ Đã kích hoạt (${userExtra.so_luong_mau || 5} mẫu)`}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Mô hình AI nhận diện:</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
              {isFaceRegistered
                ? `${userExtra.mo_hinh_ai || 'buffalo_s'} (${userExtra.so_chieu_vector || 512}D${userExtra.mac_dinh === false ? ' • Phụ' : ' • Mặc định'})`
                : 'Chưa kích hoạt'}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Ngày đăng ký / Xác nhận NĐ 13:</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {isFaceRegistered
                ? `Đã đăng ký (${formatDateVi(user?.ngay_dang_ky_face)})`
                : 'Chưa xác nhận'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
          <span className="font-bold block mb-1">📌 Hướng dẫn khi cần đăng ký lại khuôn mặt:</span>
          Vui lòng liên hệ Quản trị viên IT hoặc Ban Quản trị – Hành chính để thu thập lại 5 góc khuôn mặt chuẩn tại Kiosk đăng ký khuôn mặt của Nhà trường.
        </div>
      </div>
    </div>
  </div>
);

interface TabBaoMatMatKhauHoSoProps {
  userExtra: Record<string, any>;
  passwordData: PasswordFormState;
  setPasswordData: React.Dispatch<React.SetStateAction<PasswordFormState>>;
  showCurrentPassword: boolean;
  setShowCurrentPassword: React.Dispatch<React.SetStateAction<boolean>>;
  showNewPassword: boolean;
  setShowNewPassword: React.Dispatch<React.SetStateAction<boolean>>;
  showConfirmPassword: boolean;
  setShowConfirmPassword: React.Dispatch<React.SetStateAction<boolean>>;
  changingPassword: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export const TabBaoMatMatKhauHoSo: React.FC<TabBaoMatMatKhauHoSoProps> = ({
  userExtra,
  passwordData,
  setPasswordData,
  showCurrentPassword,
  setShowCurrentPassword,
  showNewPassword,
  setShowNewPassword,
  showConfirmPassword,
  setShowConfirmPassword,
  changingPassword,
  onSubmit,
}) => (
  <div className="max-w-xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
    <div className="text-center space-y-1">
      <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center mb-3 shadow-inner">
        <KeyRound className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-slate-900 dark:text-white">Đổi Mật Khẩu Đăng Nhập</h3>
      <p className="text-xs text-slate-500">
        Mật khẩu mới phải có tối thiểu 6 ký tự để đảm bảo an toàn tài khoản.
      </p>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
      <div>
        <span className="text-slate-500 block">Đăng nhập gần nhất:</span>
        <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
          {userExtra.lan_dang_nhap_cuoi
            ? new Date(userExtra.lan_dang_nhap_cuoi).toLocaleString('vi-VN')
            : 'Chưa ghi nhận'}
        </span>
      </div>
      <div>
        <span className="text-slate-500 block">Đổi mật khẩu gần nhất:</span>
        <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
          {userExtra.doi_mat_khau_luc
            ? new Date(userExtra.doi_mat_khau_luc).toLocaleString('vi-VN')
            : 'Chưa thay đổi'}
        </span>
      </div>
      <div>
        <span className="text-slate-500 block">Ngày tạo tài khoản:</span>
        <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
          {userExtra.tao_luc ? new Date(userExtra.tao_luc).toLocaleString('vi-VN') : 'Chưa ghi nhận'}
        </span>
      </div>
      <div>
        <span className="text-slate-500 block">Cập nhật hồ sơ gần nhất:</span>
        <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
          {userExtra.cap_nhat_luc
            ? new Date(userExtra.cap_nhat_luc).toLocaleString('vi-VN')
            : 'Chưa ghi nhận'}
        </span>
      </div>
    </div>

    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
          Mật Khẩu Hiện Tại
        </label>
        <div className="relative">
          <input
            type={showCurrentPassword ? 'text' : 'password'}
            required
            placeholder="Nhập mật khẩu đang dùng"
            value={passwordData.currentPassword}
            onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowCurrentPassword(!showCurrentPassword)}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
          Mật Khẩu Mới
        </label>
        <div className="relative">
          <input
            type={showNewPassword ? 'text' : 'password'}
            required
            placeholder="Tối thiểu 6 ký tự"
            value={passwordData.newPassword}
            onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowNewPassword(!showNewPassword)}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
          Xác Nhận Mật Khẩu Mới
        </label>
        <div className="relative">
          <input
            type={showConfirmPassword ? 'text' : 'password'}
            required
            placeholder="Nhập lại mật khẩu mới"
            value={passwordData.confirmPassword}
            onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={changingPassword}
        className="w-full py-2.5 mt-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/25 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
      >
        <KeyRound className="w-4 h-4" />
        <span>{changingPassword ? 'Đang cập nhật mật khẩu...' : 'Xác Nhận Đổi Mật Khẩu'}</span>
      </button>
    </form>
  </div>
);
