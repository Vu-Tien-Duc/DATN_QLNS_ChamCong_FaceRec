import React from 'react';
import { PayrollRecord } from '../../../services/phieuLuong.api';
import { formatVND } from '../../../utils/dinhDang';
import {
  getAllowanceRows,
  getDeductionRows,
  getInsuranceDetail,
  getTaxAmount,
} from './phieuLuong.helpers';

// =============================================================================
// COMPONENT: CHI TIẾT BẢNG LƯƠNG
// =============================================================================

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
  const hourlyRate = payroll.gio_giang?.don_gia_gio_chuan ?? payroll.don_gia_tiet_vuot ?? 0;
  const overQuotaRemuneration = payroll.gio_giang?.thu_lao_vuot_gio ?? payroll.tien_vuot_gio ?? 0;
  const baseMonthlySalary = Math.round(luongCoSo * heSoLuong);
  const absenceDeduction = Number(payroll.tong_giam_tru || 0);
  const primarySalary =
    payroll.luong_chinh ?? Math.max(0, baseMonthlySalary - absenceDeduction);
  const totalAllowance = Number(payroll.tong_phu_cap || 0);
  const grossIncome = payroll.tong_thu_nhap_gross ?? (primarySalary + totalAllowance + overQuotaRemuneration);
  const netSalary = payroll.thuc_linh_net ?? payroll.thuc_linh ?? 0;

  const profile = payroll.nguoi_dung?.ho_so || {};
  const roleStr = String(payroll.nguoi_dung?.vai_tro_chinh || '').toLowerCase();
  const staffTypeStr = String(profile.loai_nhan_su || '').toLowerCase();
  const isVisitingLecturer =
    staffTypeStr === 'thinh_giang' ||
    String(profile.loai_hop_dong || '').toLowerCase() === 'thinh_giang' ||
    heSoLuong === 0;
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
  const thamNienAmount = Number(
    payroll.phu_cap_tham_nien ??
      payroll.danh_sach_phu_cap?.find((a) => String(a.loai_phu_cap).toUpperCase() === 'THAM_NIEN')?.so_tien ??
      0
  );
  const allowanceRows = getAllowanceRows(payroll, primarySalary, chucVuAmount);
  const insuranceBase = primarySalary + chucVuAmount + thamNienAmount;
  const primarySteps = isVisitingLecturer
    ? ['Thỉnh giảng: Lương cứng = 0 đ (hưởng thù lao theo giờ giảng thực tế)']
    : [
        `Lương tháng trọn kỳ = Lương cơ sở (${formatVND(luongCoSo)}) × Hệ số (${heSoLuong}) = ${formatVND(baseMonthlySalary)}`,
        ...(absenceDeduction > 0
          ? [
              !isFacultyMember
                ? `Hưởng theo công thực tế (${actualDays}/${standardDays} ngày) = ${formatVND(primarySalary)} (giảm ${formatVND(absenceDeduction)} do thiếu ${Math.max(0, Math.round((standardDays - actualDays) * 100) / 100)} ngày công)`
                : `Sau trừ vắng / thiếu công = ${formatVND(baseMonthlySalary)} − ${formatVND(absenceDeduction)} = ${formatVND(primarySalary)}`,
            ]
          : []),
      ];

  return (
    <div className="space-y-4 text-xs">
      {/* Kỳ công, giờ giảng, mức lương cơ sở & thông tin lập/duyệt */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-[11px]">
        <div>
          <span className="text-slate-400 block">Mức lương cơ sở</span>
          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
            {payroll.luong_co_ban ? formatVND(payroll.luong_co_ban) : '—'}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Hệ số lương</span>
          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
            {heSoLuong} ({formatVND(baseMonthlySalary)}/tháng)
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Ngày công (Thực tế / Chuẩn)</span>
          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
            {actualDays} / {standardDays} ngày
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Giờ giảng (Thực dạy / Nghĩa vụ)</span>
          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
            {isFacultyMember || isVisitingLecturer ? `${actualHours} / ${quotaHours} giờ chuẩn` : 'Không áp dụng (Hành chính)'}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Người lập phiếu</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
            {payroll.nguoi_lap?.ho_ten || 'Phòng Kế toán'}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Ngày tạo phiếu</span>
          <span className="font-mono text-slate-700 dark:text-slate-300">
            {payroll.tao_luc ? new Date(payroll.tao_luc).toLocaleString('vi-VN') : '—'}
          </span>
        </div>
        <div className="col-span-2">
          <span className="text-slate-400 block">Cập nhật gần nhất</span>
          <span className="font-mono text-slate-700 dark:text-slate-300">
            {payroll.cap_nhat_luc ? new Date(payroll.cap_nhat_luc).toLocaleString('vi-VN') : '—'}
          </span>
        </div>
        {(payroll.nguoi_duyet || payroll.thoi_gian_duyet) && (
          <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-slate-500">
              Người duyệt:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {payroll.nguoi_duyet?.ho_ten || 'Ban Giám Hiệu'}
              </strong>
            </span>
            {payroll.thoi_gian_duyet && (
              <span className="font-mono text-slate-500">
                {new Date(payroll.thoi_gian_duyet).toLocaleString('vi-VN')}
              </span>
            )}
          </div>
        )}
        {payroll.ghi_chu && (
          <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300">
            <span className="text-slate-400">Ghi chú: </span>
            <span>{payroll.ghi_chu}</span>
          </div>
        )}
      </div>

      {/* Bố cục 2 cột trên màn hình rộng để gọn gàng, thoáng mắt */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Thu nhập chịu thuế */}
        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-col justify-between space-y-3">
          <div className="space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800 pb-1.5">
              1. Thu Nhập Chịu Thuế (Gross)
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <div className="py-2 space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Lương chính thực nhận
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 shrink-0">
                    {formatVND(primarySalary)}
                  </span>
                </div>
                <div className="space-y-0.5 pl-2.5 border-l-2 border-indigo-200 dark:border-indigo-800/70">
                  {primarySteps.map((step, i) => (
                    <p key={i} className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {step}
                    </p>
                  ))}
                </div>
              </div>

              {allowanceRows.length > 0 ? (
                allowanceRows.map((item, idx) => (
                  <div key={idx} className="py-2 space-y-0.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100 shrink-0">
                        {formatVND(item.amount)}
                      </span>
                    </div>
                    {item.formula && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-2.5 border-l-2 border-indigo-200 dark:border-indigo-800/70">
                        {item.formula}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <div className="flex justify-between py-2 text-slate-400">
                  <span>Phụ cấp</span>
                  <span className="font-mono">0 đ</span>
                </div>
              )}

              <div className="py-2 space-y-0.5">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {isVisitingLecturer ? 'Thù lao giảng dạy' : 'Vượt giờ giảng dạy'}
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    +{formatVND(overQuotaRemuneration)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-2.5 border-l-2 border-amber-200 dark:border-amber-800/70">
                  {isVisitingLecturer
                    ? `${actualHours} giờ thực dạy × ${formatVND(hourlyRate)} = ${formatVND(overQuotaRemuneration)}`
                    : isFacultyMember
                      ? `(${actualHours} giờ thực dạy − ${quotaHours} giờ định mức) → ${overQuotaHours} giờ vượt × ${formatVND(hourlyRate)}`
                      : 'Khối hành chính không tính thù lao vượt giờ giảng'}
                </p>
              </div>
            </div>
          </div>

          <div className="py-2.5 px-3 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl border border-indigo-200/70 dark:border-indigo-800/60 space-y-0.5">
            <div className="flex justify-between font-bold">
              <span className="text-indigo-900 dark:text-indigo-200">TỔNG THU NHẬP GROSS:</span>
              <span className="font-mono text-indigo-700 dark:text-indigo-300 text-sm">
                {formatVND(grossIncome)}
              </span>
            </div>
            <div className="text-[10.5px] text-indigo-700/80 dark:text-indigo-300/80">
              = Lương chính ({formatVND(primarySalary)}) + Phụ cấp ({formatVND(totalAllowance)}) + Vượt giờ ({formatVND(overQuotaRemuneration)})
            </div>
          </div>
        </div>

        {/* 2. Khấu trừ bảo hiểm & thuế */}
        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-col justify-between space-y-3">
          <div className="space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800 pb-1.5 flex items-center justify-between gap-2 flex-wrap">
              <span>2. Khấu Trừ Bảo Hiểm &amp; Thuế</span>
              {ins.total > 0 && (
                <span className="text-[10px] font-medium text-slate-500 normal-case">
                  Nền đóng BH: {formatVND(insuranceBase)}
                </span>
              )}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <div className="flex justify-between py-2">
                <span className="text-slate-600 dark:text-slate-300">Bảo hiểm xã hội (BHXH — 8%):</span>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400">-{formatVND(ins.bhxh)}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600 dark:text-slate-300">Bảo hiểm y tế (BHYT — 1.5%):</span>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400">-{formatVND(ins.bhyt)}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600 dark:text-slate-300">Bảo hiểm thất nghiệp (BHTN — 1%):</span>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400">-{formatVND(ins.bhtn)}</span>
              </div>
              <div className="py-2 space-y-0.5">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {isVisitingLecturer ? 'Thuế TNCN vãng lai (10%):' : 'Thuế TNCN lũy tiến (5 bậc):'}
                  </span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400 shrink-0">-{formatVND(tax)}</span>
                </div>
                {(() => {
                  const pit = payroll.thue_tncn;
                  if (!pit) return null;
                  const selfDed = pit.giam_tru_ban_than;
                  const depDed = pit.giam_tru_phu_thuoc;
                  const taxable = pit.thu_nhap_tinh_thue;
                  if (selfDed === undefined && taxable === undefined) return null;
                  return (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-2.5 border-l-2 border-rose-200 dark:border-rose-800/70">
                      {isVisitingLecturer
                        ? `Khấu trừ 10% nếu tổng thu nhập ≥ 2.000.000 đ (Thu nhập tính thuế: ${formatVND(taxable || 0)})`
                        : `Giảm trừ bản thân: ${formatVND(selfDed || 0)} • Người phụ thuộc: ${formatVND(depDed || 0)} • Thu nhập tính thuế: ${formatVND(taxable || 0)}`}
                    </p>
                  );
                })()}
              </div>
              {getDeductionRows(payroll).map((item, idx) => (
                <div key={idx} className="py-2 space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300">{item.label}</span>
                    <span className="font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      ({formatVND(item.amount)})
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-400 italic">
                    * Khoản chênh lệch này đã được phản ánh trực tiếp ở mục Lương chính phía bên trái.
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="py-2.5 px-3 bg-rose-50/70 dark:bg-rose-950/30 rounded-xl border border-rose-200/70 dark:border-rose-800/60 space-y-0.5">
            <div className="flex justify-between font-bold">
              <span className="text-rose-900 dark:text-rose-200">TỔNG KHẤU TRỪ (BH + THUẾ):</span>
              <span className="font-mono text-rose-700 dark:text-rose-300 text-sm">
                -{formatVND(ins.total + tax)}
              </span>
            </div>
            <div className="text-[10.5px] text-rose-700/80 dark:text-rose-300/80">
              = Bảo hiểm ({formatVND(ins.total)}) + Thuế TNCN ({formatVND(tax)})
            </div>
          </div>
        </div>
      </div>

      {/* Thực lĩnh NET */}
      <div>
        <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <span className="font-bold text-emerald-800 dark:text-emerald-300 uppercase text-xs block">
              THỰC LĨNH CHUYỂN KHOẢN (NET):
            </span>
            <span className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80 block mt-0.5">
              = Tổng thu nhập Gross ({formatVND(grossIncome)}) − Bảo hiểm ({formatVND(ins.total)}) − Thuế TNCN ({formatVND(tax)})
            </span>
          </div>
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-2xl">
            {formatVND(netSalary)}
          </span>
        </div>
      </div>
    </div>
  );
};
