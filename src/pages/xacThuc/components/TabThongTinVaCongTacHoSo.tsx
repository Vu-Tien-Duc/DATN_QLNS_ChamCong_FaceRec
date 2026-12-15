import React from 'react';
import { UserCheck, Save, Building2, Award, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../../../types/index';
import { getRoleLabel } from '../../../utils/phanQuyen';
import { ProfileFormState, formatDateVi } from '../../../hooks/useTrangHoSoCaNhan';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface TabThongTinCaNhanHoSoProps {
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  loading: boolean;
  formData: ProfileFormState;
  setFormData: React.Dispatch<React.SetStateAction<ProfileFormState>>;
  onSubmit: (e: React.FormEvent) => void;
}

export const TabThongTinCaNhanHoSo: React.FC<TabThongTinCaNhanHoSoProps> = ({
  isEditing,
  setIsEditing,
  loading,
  formData,
  setFormData,
  onSubmit,
}) => (
  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
    <div className="md:col-span-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 sm:p-7 shadow-sm">
      <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-indigo-600" />
            <span>Lý Lịch &amp; Thông Tin Liên Hệ</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Cập nhật số điện thoại, địa chỉ và thông tin liên hệ chính xác để nhận thông báo công tác.
          </p>
        </div>

        {!isEditing ? (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
          >
            Chỉnh Sửa
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
          >
            Hủy Bỏ
          </button>
        )}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Họ và Tên Cán Bộ
            </label>
            <input
              type="text"
              disabled={!isEditing}
              value={formData.ho_ten}
              onChange={(e) => setFormData({ ...formData, ho_ten: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Email Công Tác
            </label>
            <input
              type="email"
              disabled={true}
              value={formData.email}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 cursor-not-allowed"
              title="Email cơ quan do Ban Quản trị – Hành chính cấp cố định"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Số Điện Thoại Di Động
            </label>
            <input
              type="tel"
              disabled={!isEditing}
              placeholder="VD: 0987654321"
              value={formData.so_dien_thoai}
              onChange={(e) => setFormData({ ...formData, so_dien_thoai: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Ngày Tháng Năm Sinh
            </label>
            <input
              type="date"
              disabled={!isEditing}
              value={formData.ngay_sinh}
              onChange={(e) => setFormData({ ...formData, ngay_sinh: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Giới Tính
            </label>
            <CustomSelect
              disabled={!isEditing}
              value={formData.gioi_tinh}
              onChange={(e) => setFormData({ ...formData, gioi_tinh: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
            >
              <option value="nam">Nam</option>
              <option value="nu">Nữ</option>
              <option value="khac">Khác</option>
            </CustomSelect>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Địa Chỉ Thường Trú / Nơi Ở
            </label>
            <input
              type="text"
              disabled={!isEditing}
              placeholder="VD: Cầu Giấy, Hà Nội"
              value={formData.dia_chi}
              onChange={(e) => setFormData({ ...formData, dia_chi: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
            />
          </div>

          <div className="md:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block mb-3">
              Tài Khoản Ngân Hàng Nhận Lương
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Số Tài Khoản
                </label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="VD: 1903..."
                  value={formData.so_tai_khoan_ngan_hang}
                  onChange={(e) => setFormData({ ...formData, so_tai_khoan_ngan_hang: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tên Ngân Hàng
                </label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="VD: Vietcombank, BIDV..."
                  value={formData.ten_ngan_hang}
                  onChange={(e) => setFormData({ ...formData, ten_ngan_hang: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Chi Nhánh
                </label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="VD: Chi nhánh Hà Nội"
                  value={formData.chi_nhanh_ngan_hang}
                  onChange={(e) => setFormData({ ...formData, chi_nhanh_ngan_hang: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>

        {isEditing && (
          <div className="pt-4 flex justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Hủy Bỏ
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{loading ? 'Đang lưu hồ sơ...' : 'Lưu Thay Đổi'}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  </div>
);

interface TabCongTacHocThuatHoSoProps {
  user: UserProfile | null;
  userExtra: Record<string, any>;
  staffTypeLabel: string;
  academicSummary: string;
  employmentStatusLabel: string;
  contractLabel: string;
}

export const TabCongTacHocThuatHoSo: React.FC<TabCongTacHocThuatHoSoProps> = ({
  user,
  userExtra,
  staffTypeLabel,
  academicSummary,
  employmentStatusLabel,
  contractLabel,
}) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 shadow-sm space-y-4">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Building2 className="w-4 h-4 text-indigo-600" />
        <span>Đơn Vị &amp; Vị Trí Việc Làm</span>
      </h3>

      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Mã số nhân sự:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">
            {user?.ma_can_bo || 'Chưa cấp mã'}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Khoa / Phòng ban chính:</span>
          <span className="font-bold text-indigo-600 dark:text-indigo-400">
            {user?.ten_phong_ban || 'Chưa phân công đơn vị'}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Loại nhân sự &amp; Chức vụ:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {user?.chuc_vu && user.chuc_vu !== 'khong' ? user.chuc_vu : staffTypeLabel}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Học hàm &amp; Học vị:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">{academicSummary}</span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Ngày vào làm / Thâm niên:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {formatDateVi(user?.ngay_vao_lam)}
            {userExtra.tham_nien_nam ? ` (${userExtra.tham_nien_nam} năm)` : ''}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Ngày bắt đầu giảng dạy:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {formatDateVi(userExtra.ngay_bat_dau_giang_day)}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Trạng thái công tác:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">{employmentStatusLabel}</span>
        </div>
      </div>
    </div>

    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 shadow-sm space-y-4">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Award className="w-4 h-4 text-emerald-600" />
        <span>Chế Độ Đãi Ngộ, Hợp Đồng &amp; Thuế</span>
      </h3>

      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Loại hợp đồng:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">{contractLabel}</span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Hạn hợp đồng / Phép năm:</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400">
            {userExtra.ngay_het_han_hop_dong ? `${formatDateVi(userExtra.ngay_het_han_hop_dong)} • ` : ''}
            {user?.han_muc_phep_nam ?? 12} ngày / năm
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Ngạch bậc &amp; Hệ số lương:</span>
          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
            {user?.ngach_luong || 'Chưa cập nhật'} • HS{' '}
            {user?.he_so_luong !== undefined ? Number(user.he_so_luong).toFixed(2) : '—'}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Số CCCD / Người phụ thuộc:</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {userExtra.so_cccd || 'Chưa cập nhật'} • {user?.so_nguoi_phu_thuoc ?? 0} NPT
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Mã số thuế cá nhân:</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {userExtra.ma_so_thue || 'Chưa cập nhật'}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60">
          <span className="text-slate-500">Tài khoản ngân hàng:</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">
            {userExtra.so_tai_khoan_ngan_hang
              ? `${userExtra.so_tai_khoan_ngan_hang}${
                  userExtra.ten_ngan_hang
                    ? ` (${userExtra.ten_ngan_hang}${
                        userExtra.chi_nhanh_ngan_hang ? ` - ${userExtra.chi_nhanh_ngan_hang}` : ''
                      })`
                    : ''
                }`
              : 'Chưa cập nhật'}
          </span>
        </div>
      </div>
    </div>

    {Array.isArray(userExtra.danh_sach_vai_tro) && userExtra.danh_sach_vai_tro.length > 0 && (
      <div className="md:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-600" />
          <span>Vai Trò &amp; Phạm Vi Phân Quyền ({userExtra.danh_sach_vai_tro.length})</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {userExtra.danh_sach_vai_tro.map((r: any, idx: number) => {
            const scopeMap: Record<string, string> = {
              toan_truong: 'Toàn trường',
              khoa: 'Cấp Khoa',
              bo_mon: 'Cấp Bộ môn',
              phong_ban: 'Phòng ban',
            };
            const scopeKey = r?.pham_vi || 'toan_truong';
            const deptName = r?.don_vi?.ten_phong_ban || '';
            return (
              <div
                key={r?.id || idx}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {getRoleLabel(r?.ma_vai_tro || user?.vai_tro_chinh)}
                  </span>
                  {Boolean(r?.duoc_uy_quyen) && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/60 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      Được ủy quyền duyệt
                    </span>
                  )}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Phạm vi: <span className="font-semibold">{scopeMap[scopeKey] || scopeKey}</span>
                  {deptName ? ` • ${deptName}` : ''}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Hiệu lực: {r?.tu_ngay ? String(r.tu_ngay).slice(0, 10) : '—'} →{' '}
                  {r?.den_ngay ? String(r.den_ngay).slice(0, 10) : 'Không thời hạn'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    )}
  </div>
);
