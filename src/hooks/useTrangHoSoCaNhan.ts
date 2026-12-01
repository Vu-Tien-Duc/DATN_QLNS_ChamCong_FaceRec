import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/useXacThucStore';
import { authApi } from '../services/xacThuc.api';
import { userApi } from '../services/nguoiDung.api';
import { isAdmin } from '../utils/phanQuyen';

export interface ProfileFormState {
  ho_ten: string;
  so_dien_thoai: string;
  email: string;
  dia_chi: string;
  ngay_sinh: string;
  gioi_tinh: string;
  so_tai_khoan_ngan_hang: string;
  ten_ngan_hang: string;
  chi_nhanh_ngan_hang: string;
}

export interface PasswordFormState {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const EMPLOYMENT_STATUS_LABELS: Record<string, string> = {
  dang_lam_viec: 'Đang làm việc',
  tam_nghi: 'Tạm nghỉ',
  da_nghi_viec: 'Đã nghỉ việc',
};
const ACADEMIC_RANK_LABELS: Record<string, string> = {
  khong: 'Không',
  giao_su: 'Giáo sư (GS)',
  pho_giao_su: 'Phó Giáo sư (PGS)',
};
const DEGREE_LABELS: Record<string, string> = {
  tien_si: 'Tiến sĩ (TS)',
  thac_si: 'Thạc sĩ (ThS)',
  cu_nhan: 'Cử nhân / Đại học',
  ky_su: 'Kỹ sư',
  khac: 'Khác',
};
const STAFF_TYPE_LABELS: Record<string, string> = {
  giang_vien: 'Giảng viên',
  can_bo_quan_ly: 'Cán bộ quản lý',
  chuyen_vien: 'Chuyên viên',
  nhan_vien: 'Nhân viên',
};
const CONTRACT_TYPE_LABELS: Record<string, string> = {
  toan_thoi_gian: 'Cơ hữu toàn thời gian',
  ban_thoi_gian: 'Bán thời gian',
  thinh_giang: 'Thỉnh giảng',
  hop_dong_vu_viec: 'Hợp đồng vụ việc',
};

export function formatDateVi(val?: string | null): string {
  if (!val) return 'Chưa cập nhật';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? 'Chưa cập nhật' : d.toLocaleDateString('vi-VN');
}

export function useTrangHoSoCaNhan() {
  const navigate = useNavigate();
  const { user, fetchMe, logout } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'info' | 'hrm' | 'face' | 'security'>('info');
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [previewAvatar, setPreviewAvatar] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [formData, setFormData] = useState<ProfileFormState>({
    ho_ten: '',
    so_dien_thoai: '',
    email: '',
    dia_chi: '',
    ngay_sinh: '',
    gioi_tinh: 'nam',
    so_tai_khoan_ngan_hang: '',
    ten_ngan_hang: '',
    chi_nhanh_ngan_hang: '',
  });

  const [passwordData, setPasswordData] = useState<PasswordFormState>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setFormData({
        ho_ten: user.ho_ten || '',
        so_dien_thoai: user.so_dien_thoai || '',
        email: user.email || '',
        dia_chi: user.dia_chi || '',
        ngay_sinh: user.ngay_sinh ? String(user.ngay_sinh).slice(0, 10) : '',
        gioi_tinh: user.gioi_tinh || 'nam',
        so_tai_khoan_ngan_hang: user.so_tai_khoan_ngan_hang || '',
        ten_ngan_hang: user.ten_ngan_hang || '',
        chi_nhanh_ngan_hang: user.chi_nhanh_ngan_hang || '',
      });
      setPreviewAvatar(user.anh_dai_dien || null);
    }
  }, [user]);

  const handleAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn file hình ảnh (JPG, PNG, WebP)!');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Dung lượng ảnh tối đa là 5MB!');
      return;
    }

    const localUrl = URL.createObjectURL(file);
    setPreviewAvatar(localUrl);

    const formDataUpload = new FormData();
    formDataUpload.append('anh_dai_dien', file);

    setUploadingAvatar(true);
    const toastId = toast.loading('Đang xử lý và tải lên ảnh đại diện...');
    try {
      const res = await authApi.updateAvatar(formDataUpload);
      await fetchMe();
      if (res.data?.anh_dai_dien) {
        setPreviewAvatar(res.data.anh_dai_dien);
      }
      toast.success('Cập nhật ảnh đại diện thành công!', { id: toastId });
    } catch (err: any) {
      setPreviewAvatar(user?.anh_dai_dien || null);
      toast.error(err.response?.data?.message || 'Không thể tải lên ảnh đại diện', { id: toastId });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.anh_dai_dien && !previewAvatar) return;
    if (!window.confirm('Bạn có chắc chắn muốn gỡ ảnh đại diện hiện tại?')) return;

    setUploadingAvatar(true);
    const toastId = toast.loading('Đang gỡ ảnh đại diện...');
    try {
      await authApi.updateAvatar({ anh_dai_dien: null });
      setPreviewAvatar(null);
      await fetchMe();
      toast.success('Đã gỡ ảnh đại diện thành công!', { id: toastId });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể gỡ ảnh đại diện', { id: toastId });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = user?.id;
    if (!targetId) return;

    setLoading(true);
    try {
      await userApi.updateUser(targetId, {
        ho_ten: formData.ho_ten,
        so_dien_thoai: formData.so_dien_thoai,
        dia_chi: formData.dia_chi,
        gioi_tinh: formData.gioi_tinh as any,
        ngay_sinh: formData.ngay_sinh,
        so_tai_khoan_ngan_hang: formData.so_tai_khoan_ngan_hang.trim() || null,
        ten_ngan_hang: formData.ten_ngan_hang.trim() || null,
        chi_nhanh_ngan_hang: formData.chi_nhanh_ngan_hang.trim() || null,
      });
      await fetchMe();
      toast.success('Cập nhật hồ sơ cá nhân thành công!');
      setIsEditing(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật hồ sơ cá nhân');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordData.currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại');
      return;
    }
    if (passwordData.newPassword.length < 6) {
      toast.error('Mật khẩu mới phải có tối thiểu 6 ký tự');
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }

    setChangingPassword(true);
    try {
      await authApi.changePassword({
        mat_khau_hien_tai: passwordData.currentPassword,
        mat_khau_moi: passwordData.newPassword,
      });
      toast.success('Đổi mật khẩu thành công! Vui lòng đăng nhập lại với mật khẩu mới.');
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await logout();
      navigate('/dang-nhap', { replace: true });
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu cũ.'
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const isAdminAccount = isAdmin(user);
  const isFaceRegistered = Boolean(user?.da_dang_ky_face);
  const currentAvatarUrl = previewAvatar || user?.anh_dai_dien;
  const userExtra = (user || {}) as Record<string, any>;

  const employmentStatusKey = user?.trang_thai_lam_viec || 'dang_lam_viec';
  const employmentStatusLabel = EMPLOYMENT_STATUS_LABELS[employmentStatusKey] || 'Đang làm việc';
  const academicRankLabel =
    user?.hoc_ham && user.hoc_ham !== 'khong'
      ? ACADEMIC_RANK_LABELS[user.hoc_ham] || user.hoc_ham
      : '';
  const degreeLabel = user?.hoc_vi ? DEGREE_LABELS[user.hoc_vi] || user.hoc_vi : 'Chưa cập nhật';
  const academicSummary = academicRankLabel ? `${academicRankLabel} • ${degreeLabel}` : degreeLabel;
  const contractLabel = user?.loai_hop_dong
    ? CONTRACT_TYPE_LABELS[user.loai_hop_dong] || user.loai_hop_dong
    : 'Chưa cập nhật';
  const staffTypeLabel = user?.loai_nhan_su
    ? STAFF_TYPE_LABELS[user.loai_nhan_su] || user.loai_nhan_su
    : 'Chưa cập nhật';

  return {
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
  };
}
