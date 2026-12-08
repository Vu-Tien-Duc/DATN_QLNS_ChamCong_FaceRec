import React from 'react';
import { PayrollRecord } from '../../../services/phieuLuong.api';
import { formatVND } from '../../../utils/dinhDang';
import {
  getAllowanceRows,
  getInsuranceDetail,
  getTaxAmount,
} from './phieuLuong.helpers';

// =============================================================================
// COMPONENT: CHI TIẾT PHIẾU LƯƠNG (Dạng bảng đơn giản, dễ đọc như phiếu lương thực tế)
// =============================================================================

interface DongPhieuProps {
  label: string;
  note?: string;
  amount: string;
  tone?: 'normal' | 'minus' | 'muted';
}

const DongPhieu: React.FC<DongPhieuProps> = ({ label, note, amount, tone = 'normal' }) => (
  <div className="flex items-start justify-between gap-3 py-2">
    <div className="min-w-0">
      <div className="text-slate-700 dark:text-slate-200">{label}</div>
      {note && <div className="text-[11px] text-slate-400 mt-0.5">{note}</div>}
    </div>
    <div
      className={`font-mono shrink-0 ${
        tone === 'minus'
          ? 'text-slate-700 dark:text-slate-200'
          : tone === 'muted'
            ? 'text-slate-400'
            : 'text-slate-900 dark:text-slate-100'
      }`}
    >
      {amount}
    </div>
  </div>
);

const TongPhieu: React.FC<{ label: string; amount: string }> = ({ label, amount }) => (
  <div className="flex items-center justify-between gap-3 pt-2 mt-1 border-t border-slate-300 dark:border-slate-600 font-semibold">
    <span className="text-slate-800 dark:text-slate-100">{label}</span>
    <span className="font-mono text-slate-900 dark:text-slate-100">{amount}</span>
  </div>
);

export const ChiTietBangLuong: React.FC<{ payroll: PayrollRecord }> = ({ payroll }) => {
  const ins = getInsuranceDetail(payroll);
  const tax = getTaxAmount(payroll);
  const luongCoSo = Number(payroll.luong_co_ban || 0);
  const heSoLuong = Number(payroll.he_so_luong ?? 0);
  const actualDays = payroll.so_cong_thuc_te ?? 0;
  const standardDays = payroll.so_cong_chuan ?? 22;
  const actualHours = payroll.gio_giang?.gio_quy_doi_tich_luy ?? payroll.so_tiet_thuc_day ?? 0;
  const quotaHours = payroll.gio_giang?.dinh_muc_goc ?? payroll.so_tiet_nghia_vu ?? 0;
  const overQuotaHours = payroll.gio_giang?.gio_vuot_dinh_muc ?? payroll.so_tiet_vuot_gio ?? 0;
  const overQuotaRemuneration = payroll.gio_giang?.thu_lao_vuot_gio ?? payroll.tien_vuot_gio ?? 0;
  const unitPrice = Number(payroll.don_gia_tiet_vuot || 0);
  const baseMonthlySalary = Math.round(luongCoSo * heSoLuong);
  const absenceDeduction = Number(payroll.tong_giam_tru || 0);
  const primarySalary = payroll.luong_chinh ?? Math.max(0, baseMonthlySalary - absenceDeduction);
  const totalAllowance = Number(payroll.tong_phu_cap || 0);
  const grossIncome = payroll.tong_thu_nhap_gross ?? primarySalary + totalAllowance + overQuotaRemuneration;
  const netSalary = payroll.thuc_linh_net ?? payroll.thuc_linh ?? 0;
  const totalDeduction = ins.total + tax;

  const profile = payroll.nguoi_dung?.ho_so || {};
  const roleStr = String(payroll.nguoi_dung?.vai_tro_chinh || '').toLowerCase();
  const staffTypeStr = String(profile.loai_nhan_su || '').toLowerCase();
  const contractTypeStr = String(profile.loai_hop_dong || '').toLowerCase();
  const isVisitingLecturer =
    staffTypeStr === 'thinh_giang' ||
    contractTypeStr === 'thinh_giang' ||
    heSoLuong === 0;
  const isCasualContract = contractTypeStr === 'hop_dong_vu_viec';
  const isFacultyMember =
    !isVisitingLecturer &&
    (staffTypeStr === 'giang_vien' ||
      quotaHours > 0 ||
      ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(roleStr));

  const chucVuAmount = Number(
    payroll.phu_cap_chuc_vu ??
      payroll.danh_sach_phu_cap?.find((a) => String(a.loai_phu_cap).toUpperCase() === 'CHUC_VU')?.so_tien ??
      0
  );
  const allowanceRows = getAllowanceRows(payroll, primarySalary, chucVuAmount);
  const pit = payroll.thue_tncn;

  // Số ngày vắng không phép: ưu tiên lý do khấu trừ do backend ghi nhận
  const deductionReasons = Array.isArray(payroll.cac_khoan_giam_tru)
    ? payroll.cac_khoan_giam_tru.filter((d) => Number(d?.so_tien || 0) > 0)
    : [];
  const parsedAbsenceFromReason = (() => {
    for (const d of deductionReasons) {
      const m = String(d?.ly_do || '').match(/Khấu trừ\s+(\d+(?:\.\d+)?)\s+ngày\s+vắng/i);
      if (m) return Number(m[1]);
    }
    return null;
  })();
  const absenceDays = isVisitingLecturer
    ? 0
    : parsedAbsenceFromReason !== null
      ? parsedAbsenceFromReason
      : !isFacultyMember
        ? Math.max(0, Math.round((standardDays - actualDays) * 100) / 100)
        : absenceDeduction > 0 && baseMonthlySalary > 0
          ? Math.round((absenceDeduction / baseMonthlySalary) * standardDays * 100) / 100
          : 0;

  const primaryNote = isVisitingLecturer
    ? 'Thỉnh giảng: không hưởng lương theo hệ số'
    : actualDays === 0 && primarySalary === 0
      ? 'Không phát sinh ngày công trong kỳ'
      : isFacultyMember
        ? absenceDays > 0
          ? `${heSoLuong} × ${formatVND(luongCoSo)}, trừ ${absenceDays} ngày vắng không phép`
          : `${heSoLuong} × ${formatVND(luongCoSo)} (đủ công)`
        : `${heSoLuong} × ${formatVND(luongCoSo)} × ${actualDays}/${standardDays} ngày công`;

  const teachingNote = isVisitingLecturer
    ? `${actualHours} tiết × ${formatVND(unitPrice)}`
    : `Dạy ${actualHours} tiết − định mức ${quotaHours} tiết = vượt ${overQuotaHours} tiết × ${formatVND(unitPrice)}`;

  const taxNote =
    tax > 0 && pit?.thu_nhap_tinh_thue !== undefined
      ? `Thu nhập tính thuế: ${formatVND(pit.thu_nhap_tinh_thue)}`
      : isVisitingLecturer
        ? 'Khấu trừ 10% khi thù lao từ 2 triệu đồng'
        : 'Chưa đến mức phải nộp thuế';

  const summaryItems = [
    { label: 'Ngày công', value: `${actualDays} / ${standardDays} ngày` },
    { label: 'Ngày vắng không phép', value: isVisitingLecturer ? '—' : `${absenceDays} ngày`, alert: absenceDays > 0 },
    {
      label: 'Tiết dạy / Định mức',
      value: isFacultyMember || isVisitingLecturer ? `${actualHours} / ${quotaHours} tiết` : 'Không áp dụng',
    },
    { label: 'Hệ số lương', value: isVisitingLecturer ? 'Thỉnh giảng' : String(heSoLuong) },
  ];

  return (
    <div className="space-y-4 text-xs">
      {/* Thông tin kỳ công */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 dark:border-slate-700 rounded-xl divide-x divide-y sm:divide-y-0 divide-slate-200 dark:divide-slate-700 overflow-hidden">
        {summaryItems.map((item) => (
          <div key={item.label} className="px-3 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
            <div
              className={`font-mono font-semibold mt-0.5 ${
                item.alert ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'
              }`}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* A. Thu nhập */}
        <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-4">
          <div className="font-semibold text-slate-800 dark:text-slate-100 pb-2 mb-1 border-b border-slate-200 dark:border-slate-700">
            A. Thu nhập
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <DongPhieu label="Lương chính" note={primaryNote} amount={formatVND(primarySalary)} />
            {allowanceRows.length > 0 ? (
              allowanceRows.map((item, idx) => (
                <DongPhieu key={idx} label={item.label} amount={formatVND(item.amount)} />
              ))
            ) : (
              <DongPhieu label="Phụ cấp" amount={formatVND(totalAllowance)} tone="muted" />
            )}
            {(isFacultyMember || isVisitingLecturer || overQuotaRemuneration > 0) && (
              <DongPhieu
                label={isVisitingLecturer ? 'Thù lao giảng dạy' : 'Thù lao vượt giờ'}
                note={teachingNote}
                amount={formatVND(overQuotaRemuneration)}
              />
            )}
          </div>
          <TongPhieu label="Tổng thu nhập (A)" amount={formatVND(grossIncome)} />
        </div>

        {/* B. Khấu trừ */}
        <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-4">
          <div className="font-semibold text-slate-800 dark:text-slate-100 pb-2 mb-1 border-b border-slate-200 dark:border-slate-700">
            B. Khấu trừ
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ins.total > 0 ? (
              <>
                <DongPhieu label="Bảo hiểm xã hội (8%)" amount={formatVND(ins.bhxh)} tone="minus" />
                <DongPhieu label="Bảo hiểm y tế (1,5%)" amount={formatVND(ins.bhyt)} tone="minus" />
                <DongPhieu label="Bảo hiểm thất nghiệp (1%)" amount={formatVND(ins.bhtn)} tone="minus" />
              </>
            ) : (
              <DongPhieu
                label="Bảo hiểm (BHXH, BHYT, BHTN)"
                note={
                  isVisitingLecturer
                    ? 'Thỉnh giảng không đóng bảo hiểm'
                    : isCasualContract
                      ? 'Hợp đồng vụ việc không đóng bảo hiểm'
                      : 'Miễn đóng do nghỉ không lương từ 14 ngày'
                }
                amount={formatVND(0)}
                tone="muted"
              />
            )}
            <DongPhieu label="Thuế thu nhập cá nhân" note={taxNote} amount={formatVND(tax)} tone="minus" />
          </div>
          <TongPhieu label="Tổng khấu trừ (B)" amount={formatVND(totalDeduction)} />
        </div>
      </div>

      {/* Thực lĩnh */}
      <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30">
        <div>
          <div className="font-bold text-emerald-800 dark:text-emerald-300">THỰC LĨNH = A − B</div>
          <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/70 mt-0.5">
            Số tiền chuyển vào tài khoản của cán bộ
          </div>
        </div>
        <div className="font-mono font-bold text-xl text-emerald-700 dark:text-emerald-400">
          {formatVND(netSalary)}
        </div>
      </div>

      {(payroll.nguoi_lap?.ho_ten || payroll.nguoi_duyet?.ho_ten || payroll.ghi_chu) && (
        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            Người lập: <strong className="text-slate-700 dark:text-slate-200">{payroll.nguoi_lap?.ho_ten || 'Phòng Kế toán'}</strong>
            {payroll.nguoi_duyet?.ho_ten && (
              <>
                {' '}• Người duyệt: <strong className="text-slate-700 dark:text-slate-200">{payroll.nguoi_duyet.ho_ten}</strong>
              </>
            )}
          </span>
          {payroll.ghi_chu && <span className="italic">Ghi chú: {payroll.ghi_chu}</span>}
        </div>
      )}
    </div>
  );
};
