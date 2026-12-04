import { PayrollRecord } from '../../../services/phieuLuong.api';
import { formatVND } from '../../../utils/dinhDang';

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const STATUS_LABEL_MAP: Record<string, string> = {
  nhap: 'Bản Nháp',
  cho_duyet: 'Chờ Duyệt',
  da_duyet: 'Đã Duyệt / Khóa',
  da_chi_tra: 'Đã Chi Trả',
};

const ROLE_LABEL_MAP: Record<string, string> = {
  admin: 'Quản trị hệ thống',
  bgh: 'Ban Giám Hiệu',
  truong_khoa: 'Trưởng Khoa',
  pho_khoa: 'Phó Trưởng Khoa',
  truong_bo_mon: 'Trưởng Bộ môn',
  pho_bo_mon: 'Phó Trưởng Bộ môn',
  truong_phong: 'Trưởng Phòng',
  pho_phong: 'Phó Trưởng Phòng',
  ke_toan: 'Kế toán',
  tccb: 'Tổ chức Cán bộ',
  dao_tao: 'Đào tạo',
  giang_vien: 'Giảng viên',
  nhan_vien: 'Nhân viên hành chính',
};

/**
 * Tạo nội dung HTML chuẩn khổ A4 để in hoặc xuất PDF phiếu lương cá nhân.
 */
export function buildPrintablePayslipHtml(payroll: PayrollRecord, pdfData?: any): string {
  const luongCoSo = Number(pdfData?.thong_tin_luong?.luong_co_so ?? payroll.luong_co_ban ?? 0);
  const heSoLuong = Number(pdfData?.thong_tin_luong?.he_so_luong ?? payroll.he_so_luong ?? 0);
  const actualDays = Number(payroll.so_cong_thuc_te ?? 0);
  const standardDays = Number(payroll.so_cong_chuan ?? 22);
  const actualHours = Number(payroll.gio_giang?.gio_quy_doi_tich_luy ?? payroll.so_tiet_thuc_day ?? 0);
  const quotaHours = Number(payroll.gio_giang?.dinh_muc_goc ?? payroll.so_tiet_nghia_vu ?? 0);
  const overHours = Number(pdfData?.thong_tin_luong?.gio_vuot_dinh_muc ?? payroll.gio_giang?.gio_vuot_dinh_muc ?? payroll.so_tiet_vuot_gio ?? 0);
  const hourlyRate = Number(payroll.gio_giang?.don_gia_gio_chuan ?? payroll.don_gia_tiet_vuot ?? 0);
  const overPay = Number(pdfData?.thong_tin_luong?.thu_lao_vuot_gio ?? payroll.gio_giang?.thu_lao_vuot_gio ?? payroll.tien_vuot_gio ?? 0);

  const baseMonthly = Math.round(luongCoSo * heSoLuong);
  const deductionTotal = Number(payroll.tong_giam_tru || 0);
  const primarySalary = Number(pdfData?.thong_tin_luong?.luong_chinh ?? payroll.luong_chinh ?? Math.max(0, baseMonthly - deductionTotal));

  const chucVu = Number(pdfData?.thong_tin_luong?.phu_cap_chuc_vu ?? payroll.phu_cap_chuc_vu ?? 0);
  const thamNien = Number(pdfData?.thong_tin_luong?.phu_cap_tham_nien ?? payroll.phu_cap_tham_nien ?? 0);
  const uuDai = Number(pdfData?.thong_tin_luong?.phu_cap_uu_dai_nghe ?? payroll.phu_cap_uu_dai_nghe ?? 0);
  const totalAllowance = Number(payroll.tong_phu_cap ?? (chucVu + thamNien + uuDai));
  const gross = Number(pdfData?.thong_tin_luong?.tong_thu_nhap_gross ?? payroll.tong_thu_nhap_gross ?? (primarySalary + totalAllowance + overPay));

  const bhxh = Number(pdfData?.khau_tru?.bhxh ?? payroll.bao_hiem?.bhxh ?? 0);
  const bhyt = Number(pdfData?.khau_tru?.bhyt ?? payroll.bao_hiem?.bhyt ?? 0);
  const bhtn = Number(pdfData?.khau_tru?.bhtn ?? payroll.bao_hiem?.bhtn ?? 0);
  const totalIns = Number(pdfData?.khau_tru?.tong_bao_hiem ?? payroll.bao_hiem?.tong_bao_hiem ?? payroll.dong_bao_hiem ?? (bhxh + bhyt + bhtn));
  const tax = Number(pdfData?.khau_tru?.tien_thue ?? payroll.thue_tncn?.tien_thue ?? payroll.thue_thu_nhap_ca_nhan ?? 0);
  const net = Number(pdfData?.thuc_linh_net ?? payroll.thuc_linh_net ?? payroll.thuc_linh ?? 0);

  const staffName = pdfData?.nhan_su?.ho_ten || payroll.nguoi_dung?.ho_ten || '—';
  const staffCode = pdfData?.nhan_su?.ma_can_bo || payroll.nguoi_dung?.ma_can_bo || '—';
  const staffEmail = pdfData?.nhan_su?.email || payroll.nguoi_dung?.email || '—';
  const roleKey = String(pdfData?.nhan_su?.vai_tro_chinh || payroll.nguoi_dung?.vai_tro_chinh || '').toLowerCase();
  const roleLabel = ROLE_LABEL_MAP[roleKey] || roleKey || 'Cán bộ';
  const deptName = payroll.nguoi_dung?.don_vi_chinh?.ten_phong_ban || '—';
  const statusLabel = STATUS_LABEL_MAP[payroll.trang_thai || 'nhap'] || 'Bản Nháp';

  const profile = payroll.nguoi_dung?.ho_so || {};
  const isVisiting =
    String(profile.loai_nhan_su || '').toLowerCase() === 'thinh_giang' ||
    String(profile.loai_hop_dong || '').toLowerCase() === 'thinh_giang' ||
    heSoLuong === 0;
  const isFaculty =
    !isVisiting &&
    (String(profile.loai_nhan_su || '').toLowerCase() === 'giang_vien' ||
      quotaHours > 0 ||
      ['giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon'].includes(roleKey));

  const primaryNote = isVisiting
    ? 'Giảng viên thỉnh giảng (lương cứng 0 đ, hưởng thù lao theo giờ dạy thực tế)'
    : deductionTotal > 0
      ? !isFaculty
        ? `Lương tháng ${formatVND(baseMonthly)} × (${actualDays}/${standardDays} ngày công thực tế) — giảm ${formatVND(deductionTotal)}`
        : `Lương tháng ${formatVND(baseMonthly)} − ${formatVND(deductionTotal)} (trừ vắng/thiếu công)`
      : `Lương cơ sở (${formatVND(luongCoSo)}) × Hệ số (${heSoLuong})`;

  const schoolName = pdfData?.ten_truong || 'Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự';
  const docTitle = pdfData?.tieu_de || `PHIẾU LƯƠNG CÁ NHÂN THÁNG ${payroll.thang}/${payroll.nam}`;
  const creatorName = payroll.nguoi_lap?.ho_ten || 'Phòng Kế toán - Tài chính';
  const approverName = pdfData?.nguoi_duyet || payroll.nguoi_duyet?.ho_ten || 'Ban Giám Hiệu';
  const printTime = new Date().toLocaleString('vi-VN');

  const allowanceRowsHtml = [
    chucVu > 0 ? `<tr><td>Phụ cấp chức vụ lãnh đạo</td><td>Theo hệ số chức vụ × lương cơ sở</td><td class="num">${formatVND(chucVu)}</td></tr>` : '',
    thamNien > 0 ? `<tr><td>Phụ cấp thâm niên nghề giáo</td><td>(Lương chính + PC chức vụ) × tỷ lệ thâm niên</td><td class="num">${formatVND(thamNien)}</td></tr>` : '',
    uuDai > 0 ? `<tr><td>Phụ cấp ưu đãi nhà giáo</td><td>(Lương chính + PC chức vụ) × tỷ lệ ưu đãi</td><td class="num">${formatVND(uuDai)}</td></tr>` : '',
  ]
    .filter(Boolean)
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)} - ${escapeHtml(staffName)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 12px;
      line-height: 1.45;
    }
    .sheet { max-width: 780px; margin: 0 auto; padding: 8px 4px; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #1e293b;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .school { font-size: 13px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; }
    .sub-school { font-size: 11px; color: #475569; margin-top: 2px; }
    .meta-right { text-align: right; font-size: 11px; color: #475569; }
    .title-block { text-align: center; margin: 10px 0 16px; }
    .title-block h1 { font-size: 17px; font-weight: 800; margin: 0; text-transform: uppercase; letter-spacing: 0.4px; }
    .title-block p { margin: 4px 0 0; font-size: 11.5px; color: #475569; }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 20px;
      padding: 10px 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      margin-bottom: 14px;
      font-size: 11.5px;
    }
    .info-row { display: flex; justify-content: space-between; gap: 8px; }
    .info-label { color: #64748b; }
    .info-val { font-weight: 600; color: #0f172a; text-align: right; }
    h2 {
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      color: #1e293b;
      margin: 14px 0 6px;
      border-left: 3px solid #2563eb;
      padding-left: 8px;
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; font-weight: 700; color: #334155; }
    td.num, th.num { text-align: right; font-family: Consolas, monospace; font-weight: 600; white-space: nowrap; }
    tr.total-row td { background: #eef2ff; font-weight: 800; color: #1e3a8a; }
    tr.deduct-total td { background: #fff1f2; font-weight: 800; color: #9f1239; }
    .net-box {
      margin-top: 12px;
      padding: 12px 14px;
      background: #ecfdf5;
      border: 1.5px solid #10b981;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .net-label { font-size: 13px; font-weight: 800; color: #065f46; text-transform: uppercase; }
    .net-formula { font-size: 11px; color: #047857; margin-top: 2px; }
    .net-value { font-size: 20px; font-weight: 800; font-family: Consolas, monospace; color: #047857; white-space: nowrap; }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-top: 26px;
      text-align: center;
      font-size: 11.5px;
    }
    .sig-title { font-weight: 700; text-transform: uppercase; margin-bottom: 4px; }
    .sig-note { font-style: italic; color: #64748b; font-size: 10.5px; margin-bottom: 48px; }
    .sig-name { font-weight: 700; color: #0f172a; }
    .footer-note { margin-top: 18px; font-size: 10px; color: #64748b; text-align: right; border-top: 1px dashed #cbd5e1; padding-top: 6px; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="school">${escapeHtml(schoolName)}</div>
        <div class="sub-school">Phòng Kế toán - Tài chính &amp; Tổ chức Cán bộ</div>
      </div>
      <div class="meta-right">
        <div>Mã phiếu: <strong>${escapeHtml(payroll.id?.slice(0, 8).toUpperCase() || 'PL')}</strong></div>
        <div>Trạng thái: <strong>${escapeHtml(statusLabel)}</strong></div>
      </div>
    </div>

    <div class="title-block">
      <h1>${escapeHtml(docTitle)}</h1>
      <p>Kỳ thanh toán: Tháng ${escapeHtml(payroll.thang)} năm ${escapeHtml(payroll.nam)}</p>
    </div>

    <div class="info-grid">
      <div class="info-row"><span class="info-label">Họ và tên:</span><span class="info-val">${escapeHtml(staffName)}</span></div>
      <div class="info-row"><span class="info-label">Mã cán bộ:</span><span class="info-val">${escapeHtml(staffCode)}</span></div>
      <div class="info-row"><span class="info-label">Đơn vị công tác:</span><span class="info-val">${escapeHtml(deptName)}</span></div>
      <div class="info-row"><span class="info-label">Chức danh / Vai trò:</span><span class="info-val">${escapeHtml(roleLabel)}</span></div>
      <div class="info-row"><span class="info-label">Email:</span><span class="info-val">${escapeHtml(staffEmail)}</span></div>
      <div class="info-row"><span class="info-label">Lương cơ sở / Hệ số:</span><span class="info-val">${escapeHtml(formatVND(luongCoSo))} / HS ${escapeHtml(heSoLuong)}</span></div>
      <div class="info-row"><span class="info-label">Ngày công (Thực tế / Chuẩn):</span><span class="info-val">${escapeHtml(actualDays)} / ${escapeHtml(standardDays)} ngày</span></div>
      <div class="info-row"><span class="info-label">Giờ giảng (Thực dạy / Nghĩa vụ):</span><span class="info-val">${isFaculty || isVisiting ? `${escapeHtml(actualHours)} / ${escapeHtml(quotaHours)} giờ` : 'Không áp dụng'}</span></div>
    </div>

    <h2>I. Các Khoản Thu Nhập (Gross)</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 30%;">Khoản mục</th>
          <th>Diễn giải / Công thức tính</th>
          <th class="num" style="width: 22%;">Số tiền</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Lương chính thực nhận</td>
          <td>${escapeHtml(primaryNote)}</td>
          <td class="num">${formatVND(primarySalary)}</td>
        </tr>
        ${allowanceRowsHtml}
        <tr>
          <td>${isVisiting ? 'Thù lao giảng dạy' : 'Thù lao vượt giờ giảng'}</td>
          <td>${
            isVisiting
              ? `${escapeHtml(actualHours)} giờ thực dạy × ${formatVND(hourlyRate)}`
              : isFaculty
                ? `(${escapeHtml(actualHours)}h thực dạy − ${escapeHtml(quotaHours)}h nghĩa vụ) = ${escapeHtml(overHours)}h × ${formatVND(hourlyRate)}`
                : 'Khối hành chính không áp dụng'
          }</td>
          <td class="num">${formatVND(overPay)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2">TỔNG THU NHẬP CHỊU THUẾ (GROSS)</td>
          <td class="num">${formatVND(gross)}</td>
        </tr>
      </tbody>
    </table>

    <h2>II. Các Khoản Khấu Trừ Bảo Hiểm &amp; Thuế</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 30%;">Khoản khấu trừ</th>
          <th>Diễn giải</th>
          <th class="num" style="width: 22%;">Số tiền</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Bảo hiểm xã hội (BHXH)</td>
          <td>8% trên nền lương đóng bảo hiểm</td>
          <td class="num">-${formatVND(bhxh)}</td>
        </tr>
        <tr>
          <td>Bảo hiểm y tế (BHYT)</td>
          <td>1,5% trên nền lương đóng bảo hiểm</td>
          <td class="num">-${formatVND(bhyt)}</td>
        </tr>
        <tr>
          <td>Bảo hiểm thất nghiệp (BHTN)</td>
          <td>1% trên nền lương đóng bảo hiểm</td>
          <td class="num">-${formatVND(bhtn)}</td>
        </tr>
        <tr>
          <td>Thuế thu nhập cá nhân (TNCN)</td>
          <td>${isVisiting ? 'Khấu trừ 10% thu nhập vãng lai (nếu ≥ 2.000.000 đ)' : 'Tính theo biểu thuế lũy tiến 5 bậc sau giảm trừ gia cảnh'}</td>
          <td class="num">-${formatVND(tax)}</td>
        </tr>
        <tr class="deduct-total">
          <td colspan="2">TỔNG KHẤU TRỪ (BẢO HIỂM + THUẾ TNCN)</td>
          <td class="num">-${formatVND(totalIns + tax)}</td>
        </tr>
      </tbody>
    </table>

    <div class="net-box">
      <div>
        <div class="net-label">Thực lĩnh chuyển khoản (NET)</div>
        <div class="net-formula">= Tổng Gross (${formatVND(gross)}) − Bảo hiểm (${formatVND(totalIns)}) − Thuế TNCN (${formatVND(tax)})</div>
      </div>
      <div class="net-value">${formatVND(net)}</div>
    </div>

    <div class="signatures">
      <div>
        <div class="sig-title">Người lập phiếu</div>
        <div class="sig-note">(Ký và ghi rõ họ tên)</div>
        <div class="sig-name">${escapeHtml(creatorName)}</div>
      </div>
      <div>
        <div class="sig-title">Phê duyệt bảng lương</div>
        <div class="sig-note">(Ký và đóng dấu)</div>
        <div class="sig-name">${escapeHtml(approverName)}</div>
      </div>
      <div>
        <div class="sig-title">Cán bộ nhận lương</div>
        <div class="sig-note">(Ký và ghi rõ họ tên)</div>
        <div class="sig-name">${escapeHtml(staffName)}</div>
      </div>
    </div>

    <div class="footer-note">Phiếu lương được xuất từ Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự lúc ${escapeHtml(printTime)}</div>
  </div>
</body>
</html>`;
}

/**
 * In phiếu lương qua iframe ẩn chuẩn A4 (không phụ thuộc Dark Mode hay vùng cuộn của Modal).
 */
export function printHtmlViaHiddenIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.onafterprint = cleanup;
    setTimeout(() => {
      win.focus();
      win.print();
    }, 100);
  };

  iframe.srcdoc = html;
}
