import { apiClient } from './ketNoiApi';

export interface GiangVienCongKhai {
  id: string;
  ma_can_bo: string;
  ho_ten: string;
  email: string;
  anh_dai_dien: string | null;
  vai_tro_chinh: string;
  chuc_vu: string;
  hoc_ham: string;
  hoc_vi: string;
  tham_nien_nam: number;
  don_vi_id: string | null;
  don_vi_ten: string;
}

export interface KhoaCongKhai {
  id: string;
  ten_don_vi: string;
  so_giang_vien: number;
}

export interface DanhSachGiangVienCongKhaiRes {
  tong_so: number;
  danh_sach_khoa: KhoaCongKhai[];
  danh_sach_giang_vien: GiangVienCongKhai[];
}

const resolveAvatarSrc = (rawUrl: string | null): string | null => {
  if (!rawUrl) return null;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const base = String(apiClient.defaults.baseURL || '/api').replace(/\/api\/?$/, '');
  if (!base) return rawUrl;
  return `${base}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;
};

export const congKhaiApi = {
  getDanhSachGiangVien: async (): Promise<DanhSachGiangVienCongKhaiRes> => {
    const res = await apiClient.get<DanhSachGiangVienCongKhaiRes>('/cong-khai/giang-vien');
    const data = res.data;
    return {
      tong_so: Number(data?.tong_so || 0),
      danh_sach_khoa: Array.isArray(data?.danh_sach_khoa) ? data.danh_sach_khoa : [],
      danh_sach_giang_vien: Array.isArray(data?.danh_sach_giang_vien)
        ? data.danh_sach_giang_vien.map((gv) => ({
            ...gv,
            anh_dai_dien: resolveAvatarSrc(gv.anh_dai_dien),
          }))
        : [],
    };
  },
};
