import React from 'react';
import {
  UserProfile,
  CreateUserPayload,
  AcademicRankType,
  DegreeType,
  StaffType,
  ContractType,
  EmploymentStatusType,
} from '../../../../types/index';
import {
  ACADEMIC_RANK_OPTIONS,
  DEGREE_OPTIONS,
  STAFF_TYPE_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  SALARY_SCALE_PRESETS,
} from './nguoiDung.helpers';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface TabFormDataProps {
  formData: CreateUserPayload & { kich_hoat?: boolean };
  setFormData: React.Dispatch<React.SetStateAction<CreateUserPayload & { kich_hoat?: boolean }>>;
}

export const TabHocHamBienCheNguoiDung: React.FC<TabFormDataProps> = ({ formData, setFormData }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Học hàm (Academic Rank)
      </label>
      <CustomSelect
        value={formData.hoc_ham}
        onChange={(e) => setFormData({ ...formData, hoc_ham: e.target.value as AcademicRankType })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {ACADEMIC_RANK_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Học vị chuyên môn (Degree)
      </label>
      <CustomSelect
        value={formData.hoc_vi}
        onChange={(e) => setFormData({ ...formData, hoc_vi: e.target.value as DegreeType })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {DEGREE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Phân loại ngạch nhân sự
      </label>
      <CustomSelect
        value={formData.loai_nhan_su}
        onChange={(e) => setFormData({ ...formData, loai_nhan_su: e.target.value as StaffType })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {STAFF_TYPE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Loại hợp đồng lao động
      </label>
      <CustomSelect
        value={formData.loai_hop_dong}
        onChange={(e) => {
          const nextContract = e.target.value as ContractType;
          const isVisiting = nextContract === 'thinh_giang' || nextContract === 'hop_dong_vu_viec';
          setFormData({
            ...formData,
            loai_hop_dong: nextContract,
            he_so_luong: isVisiting ? 0 : Number(formData.he_so_luong) <= 0 ? 2.34 : formData.he_so_luong,
          });
        }}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {CONTRACT_TYPE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Trạng thái công tác
      </label>
      <CustomSelect
        value={formData.trang_thai_lam_viec}
        onChange={(e) =>
          setFormData({ ...formData, trang_thai_lam_viec: e.target.value as EmploymentStatusType })
        }
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Ngày vào trường công tác <span className="text-rose-500">*</span>
      </label>
      <input
        type="date"
        value={formData.ngay_vao_lam || ''}
        onChange={(e) => setFormData({ ...formData, ngay_vao_lam: e.target.value })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Ngày bắt đầu giảng dạy
        {(formData.loai_nhan_su === 'giang_vien' ||
          ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(
            formData.vai_tro_chinh || ''
          )) && <span className="text-rose-500"> *</span>}
      </label>
      <input
        type="date"
        value={formData.ngay_bat_dau_giang_day || ''}
        onChange={(e) => setFormData({ ...formData, ngay_bat_dau_giang_day: e.target.value })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Ngày hết hạn hợp đồng
        {['ban_thoi_gian', 'thinh_giang', 'hop_dong_vu_viec'].includes(formData.loai_hop_dong || '') && (
          <span className="text-rose-500"> *</span>
        )}
      </label>
      <input
        type="date"
        value={formData.ngay_het_han_hop_dong || ''}
        onChange={(e) => setFormData({ ...formData, ngay_het_han_hop_dong: e.target.value })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div className="sm:col-span-2">
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Địa chỉ thường trú / Liên hệ <span className="text-rose-500">*</span>
      </label>
      <input
        type="text"
        value={formData.dia_chi || ''}
        onChange={(e) => setFormData({ ...formData, dia_chi: e.target.value })}
        placeholder="Số nhà, đường, quận/huyện, tỉnh/thành..."
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>
  </div>
);

interface TabNgachLuongPhepNguoiDungProps extends TabFormDataProps {
  editingUser: UserProfile | null;
}

export const TabNgachLuongPhepNguoiDung: React.FC<TabNgachLuongPhepNguoiDungProps> = ({
  editingUser,
  formData,
  setFormData,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <div className="sm:col-span-2">
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Mã ngạch viên chức / giảng viên (Chọn nhanh)
      </label>
      <CustomSelect
        value={formData.ngach_luong}
        onChange={(e) => {
          const preset = SALARY_SCALE_PRESETS.find((p) => p.code === e.target.value);
          setFormData({
            ...formData,
            ngach_luong: e.target.value,
            he_so_luong: preset ? preset.defaultCoeff : formData.he_so_luong,
          });
        }}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {SALARY_SCALE_PRESETS.map((p) => (
          <option key={p.code} value={p.code}>
            {p.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Hệ số lương hiện hưởng <span className="text-rose-500">*</span>
      </label>
      <input
        type="number"
        step="0.01"
        min="0"
        max="30"
        value={formData.he_so_luong}
        onChange={(e) => setFormData({ ...formData, he_so_luong: Number(e.target.value) })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Số người phụ thuộc (Giảm trừ thuế TNCN)
      </label>
      <input
        type="number"
        min="0"
        max="20"
        value={formData.so_nguoi_phu_thuoc}
        onChange={(e) => setFormData({ ...formData, so_nguoi_phu_thuoc: Number(e.target.value) })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Quỹ nghỉ phép năm định mức (Ngày/năm)
      </label>
      <input
        type="number"
        min="0"
        max="45"
        value={formData.han_muc_phep_nam}
        onChange={(e) => setFormData({ ...formData, han_muc_phep_nam: Number(e.target.value) })}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Mã số thuế cá nhân
      </label>
      <input
        type="text"
        value={formData.ma_so_thue || ''}
        onChange={(e) => setFormData({ ...formData, ma_so_thue: e.target.value })}
        placeholder="VD: 8123456789"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Số tài khoản ngân hàng
      </label>
      <input
        type="text"
        value={formData.so_tai_khoan_ngan_hang || ''}
        onChange={(e) => setFormData({ ...formData, so_tai_khoan_ngan_hang: e.target.value })}
        placeholder="VD: 1903..."
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Tên ngân hàng
      </label>
      <input
        type="text"
        value={formData.ten_ngan_hang || ''}
        onChange={(e) => setFormData({ ...formData, ten_ngan_hang: e.target.value })}
        placeholder="VD: Vietcombank, BIDV, Techcombank..."
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    <div>
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
        Chi nhánh ngân hàng
      </label>
      <input
        type="text"
        value={formData.chi_nhanh_ngan_hang || ''}
        onChange={(e) => setFormData({ ...formData, chi_nhanh_ngan_hang: e.target.value })}
        placeholder="VD: Chi nhánh Hà Nội"
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
    </div>

    {editingUser && (
      <div className="flex items-center pt-5">
        <label className="inline-flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.kich_hoat !== false}
            onChange={(e) => setFormData({ ...formData, kich_hoat: e.target.checked })}
            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
          />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Cho phép tài khoản đăng nhập hệ thống
          </span>
        </label>
      </div>
    )}
  </div>
);
