import React from 'react';
import { Calculator, ChevronDown } from 'lucide-react';

interface BangCongThucTinhLuongTongQuatProps {
  isOpen: boolean;
  onToggle: () => void;
}

interface BuocTinhLuong {
  title: string;
  formula: string;
  notes: string[];
}

// Các bước tính lương trình bày bằng ngôn ngữ phổ thông, không gắn con số cụ thể
const CAC_BUOC_TINH_LUONG: BuocTinhLuong[] = [
  {
    title: 'Lương chính',
    formula: 'Lương tháng trọn kỳ = Lương cơ sở × Hệ số lương',
    notes: [
      'Nhân viên hành chính: nhận theo tỷ lệ Số ngày đi làm ÷ Số ngày làm việc của tháng (Thứ 2 – Thứ 6).',
      'Giảng viên: nhận đủ lương tháng, chỉ bị trừ những ngày vắng không phép.',
      'Giảng viên thỉnh giảng: không có lương chính, chỉ nhận thù lao theo tiết dạy.',
    ],
  },
  {
    title: 'Phụ cấp',
    formula: 'Phụ cấp = Phụ cấp chức vụ + Phụ cấp thâm niên + Phụ cấp ưu đãi nghề',
    notes: [
      'Chức vụ: theo hệ số chức vụ lãnh đạo (Trưởng/Phó khoa, bộ môn, phòng...).',
      'Thâm niên: dành cho giảng viên từ đủ 5 năm công tác, mỗi năm cộng thêm 1%.',
      'Ưu đãi nghề: tính theo tỷ lệ ưu đãi của nhà giáo, khoản này không phải chịu thuế.',
    ],
  },
  {
    title: 'Thù lao giảng dạy',
    formula: 'Thù lao vượt giờ = (Số tiết đã dạy − Định mức tiết) × Đơn giá tiết',
    notes: [
      'Chỉ tính phần tiết dạy vượt định mức; không vượt thì bằng 0.',
      'Giảng viên thỉnh giảng: Thù lao = Số tiết đã dạy × Đơn giá tiết.',
    ],
  },
  {
    title: 'Tổng thu nhập',
    formula: 'Tổng thu nhập (Gross) = Lương chính + Phụ cấp + Thù lao giảng dạy',
    notes: ['Là toàn bộ số tiền cán bộ được hưởng trong tháng, trước khi trừ bảo hiểm và thuế.'],
  },
  {
    title: 'Bảo hiểm bắt buộc',
    formula: 'Bảo hiểm = (Lương tháng trọn kỳ + PC chức vụ + PC thâm niên) × Tỷ lệ BHXH, BHYT, BHTN',
    notes: [
      'Nghỉ không lương từ 14 ngày làm việc trở lên trong tháng thì không phải đóng bảo hiểm tháng đó.',
      'Giảng viên thỉnh giảng, hợp đồng vụ việc không đóng bảo hiểm.',
    ],
  },
  {
    title: 'Thuế thu nhập cá nhân',
    formula: 'Thu nhập tính thuế = Tổng thu nhập − PC ưu đãi nghề − Bảo hiểm − Giảm trừ gia cảnh',
    notes: [
      'Giảm trừ gia cảnh gồm phần cho bản thân và cho mỗi người phụ thuộc đã đăng ký.',
      'Thuế được tính theo biểu thuế lũy tiến 5 bậc (thu nhập càng cao, thuế suất càng cao).',
      'Thỉnh giảng: khấu trừ thẳng theo tỷ lệ cố định trên thù lao.',
    ],
  },
  {
    title: 'Thực lĩnh',
    formula: 'Thực lĩnh (Net) = Tổng thu nhập − Bảo hiểm − Thuế TNCN',
    notes: ['Là số tiền thực tế được chuyển vào tài khoản của cán bộ.'],
  },
];

/**
 * Phần tra cứu công thức tính lương ngay trên giao diện /phieu-luong (dành cho mọi vai trò).
 * Trình bày theo từng bước, ngôn ngữ dễ hiểu, không gắn con số ví dụ cứng.
 */
export const BangCongThucTinhLuongTongQuat: React.FC<BangCongThucTinhLuongTongQuatProps> = ({
  isOpen,
  onToggle,
}) => (
  <div
    id="payroll-formula-section"
    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
  >
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2.5">
        <Calculator className="w-4 h-4 text-slate-500 dark:text-slate-400" />
        <div>
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">Cách tính lương</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            7 bước từ lương chính đến số tiền thực lĩnh
          </p>
        </div>
      </div>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
        <span>{isOpen ? 'Thu gọn' : 'Xem cách tính'}</span>
        <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </span>
    </button>

    {isOpen && (
      <ol className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {CAC_BUOC_TINH_LUONG.map((step, idx) => (
          <li key={step.title} className="px-4 py-3 flex gap-3">
            <span className="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-semibold flex items-center justify-center shrink-0">
              {idx + 1}
            </span>
            <div className="min-w-0 space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">{step.title}</div>
              <div
                className={`px-2.5 py-1.5 rounded-lg font-medium ${
                  idx === CAC_BUOC_TINH_LUONG.length - 1
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-100'
                }`}
              >
                {step.formula}
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {step.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    )}
  </div>
);
