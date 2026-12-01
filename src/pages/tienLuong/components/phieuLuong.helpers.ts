import { PayrollRecord } from '../../../services/phieuLuong.api';
import { formatVND } from '../../../utils/dinhDang';

// =============================================================================
// HELPER FUNCTIONS & FORMATTERS
// =============================================================================

export function getInsuranceDetail(p?: PayrollRecord | null) {
  if (!p) return { bhxh: 0, bhyt: 0, bhtn: 0, total: 0 };
  const ins = p.bao_hiem || {};
  return {
    bhxh: Number(ins.bhxh ?? 0),
    bhyt: Number(ins.bhyt ?? 0),
    bhtn: Number(ins.bhtn ?? 0),
    total: Number(ins.tong_bao_hiem ?? p.dong_bao_hiem ?? 0),
  };
}

// Helper chuẩn loại trừ tài khoản Quản trị hệ thống IT & Lãnh đạo BGH khỏi Bảng lương
export const isSystemAdminUser = (u: any): boolean => {
  if (!u) return false;
  const role = String(u.vai_tro_chinh || '').toLowerCase();
  const code = String(u.ma_can_bo || '').toUpperCase();
  const email = String(u.email || '').toLowerCase();
  const name = String(u.ho_ten || '').toLowerCase();
  return (
    role === 'admin' ||
    role === 'bgh' ||
    role.includes('quản trị') ||
    role.includes('giám hiệu') ||
    code.startsWith('ADMIN') ||
    code.startsWith('BGH') ||
    email.startsWith('admin@') ||
    email.includes('daihocdtd@') ||
    email.startsWith('hieutruong@') ||
    name.includes('quản trị viên') ||
    name.includes('hiệu trưởng') ||
    name.includes('ban giám hiệu')
  );
};

export function getTaxAmount(p?: PayrollRecord | null): number {
  if (!p) return 0;
  return Number(p.thue_tncn?.tien_thue ?? p.thue_thu_nhap_ca_nhan ?? 0);
}

export const ALLOWANCE_LABELS: Record<string, string> = {
  CHUC_VU: 'Phụ cấp chức vụ lãnh đạo',
  THAM_NIEN: 'Phụ cấp thâm niên nghề giáo',
  UU_DAI_NGHE: 'Phụ cấp ưu đãi nhà giáo',
  TRACH_NHIEM: 'Phụ cấp trách nhiệm',
  DOC_HAI: 'Phụ cấp độc hại',
  KHAC: 'Phụ cấp khác',
};

export interface AllowanceDisplayRow {
  code: string;
  label: string;
  rate: number;
  amount: number;
  formula?: string;
}

export function getAllowanceRows(
  p?: PayrollRecord | null,
  primarySalary = 0,
  positionAllowance = 0
): AllowanceDisplayRow[] {
  if (!p) return [];
  const luongCoSo = Number(p.luong_co_ban || 0);
  const formatFormula = (code: string, rate: number, amount: number): string | undefined => {
    if (code === 'CHUC_VU' && rate > 0 && luongCoSo > 0) {
      const fullPos = Math.round(rate * luongCoSo);
      const ratioNote = amount < fullPos && fullPos > 0 ? ' × Tỷ lệ ngày công' : '';
      return `HS chức vụ (${rate}) × Lương cơ sở (${formatVND(luongCoSo)})${ratioNote}`;
    }
    if (code === 'THAM_NIEN' && rate > 0) {
      return `(Lương chính ${formatVND(primarySalary)} + PC chức vụ ${formatVND(positionAllowance)}) × ${rate}% (${rate} năm)`;
    }
    if (code === 'UU_DAI_NGHE' && rate > 0) {
      return `(Lương chính ${formatVND(primarySalary)} + PC chức vụ ${formatVND(positionAllowance)}) × ${Math.round(rate * 100)}%`;
    }
    return undefined;
  };

  const rawList = p.danh_sach_phu_cap || [];
  if (rawList.length > 0) {
    return rawList.map((item) => {
      const code = String(item.loai_phu_cap || 'KHAC').toUpperCase();
      const baseLabel = ALLOWANCE_LABELS[code] || item.loai_phu_cap || 'Phụ cấp';
      const rate = Number(item.he_so_hoac_ty_le || 0);
      const amount = Number(item.so_tien || 0);
      const label =
        code === 'UU_DAI_NGHE' && rate > 0
          ? `${baseLabel} (${Math.round(rate * 100)}%)`
          : code === 'THAM_NIEN' && rate > 0
            ? `${baseLabel} (${rate}%)`
            : rate > 0
              ? `${baseLabel} (HS ${rate})`
              : baseLabel;
      return { code, label, rate, amount, formula: formatFormula(code, rate, amount) };
    });
  }
  const rows = [
    {
      code: 'CHUC_VU',
      label: 'Phụ cấp chức vụ lãnh đạo',
      rate: 0,
      amount: Number(p.phu_cap_chuc_vu || 0),
    },
    {
      code: 'THAM_NIEN',
      label: 'Phụ cấp thâm niên nghề giáo',
      rate: 0,
      amount: Number(p.phu_cap_tham_nien || 0),
    },
    {
      code: 'UU_DAI_NGHE',
      label: 'Phụ cấp ưu đãi nhà giáo',
      rate: 0,
      amount: Number(p.phu_cap_uu_dai_nghe || 0),
    },
  ].filter((item) => item.amount > 0);

  if (rows.length === 0 && Number(p.tong_phu_cap || 0) > 0) {
    return [
      {
        code: 'KHAC',
        label: 'Tổng phụ cấp (Chức vụ / Thâm niên / Ưu đãi)',
        rate: 0,
        amount: Number(p.tong_phu_cap),
      },
    ];
  }
  return rows;
}

export function getDeductionRows(p?: PayrollRecord | null): Array<{ label: string; amount: number }> {
  if (!p) return [];
  const rawList = p.cac_khoan_giam_tru || [];
  return rawList.map((item) => ({
    label: item.ly_do || 'Khoản giảm trừ lương',
    amount: Number(item.so_tien || 0),
  }));
}

export const STATUS_CONFIG: Record<
  string,
  { label: string; badgeCls: string; dotColor: string }
> = {
  nhap: {
    label: 'Bản Nháp',
    badgeCls: 'bg-slate-100 text-slate-700 border border-slate-200',
    dotColor: 'bg-amber-500',
  },
  cho_duyet: {
    label: 'Chờ Duyệt',
    badgeCls: 'bg-amber-50 text-amber-700 border border-amber-200',
    dotColor: 'bg-amber-500',
  },
  da_duyet: {
    label: 'Đã Duyệt / Khóa',
    badgeCls: 'bg-blue-50 text-blue-700 border border-blue-200',
    dotColor: 'bg-blue-500',
  },
  da_chi_tra: {
    label: 'Đã Chi Trả',
    badgeCls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    dotColor: 'bg-emerald-500',
  },
};
