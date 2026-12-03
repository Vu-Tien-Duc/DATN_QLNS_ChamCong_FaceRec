import toast from 'react-hot-toast';
import type {
  ExportReportDataResponse,
  ExportStaffAttendanceRow,
} from '@/services/baoCao.api';

type ExcelCellValue = string | number | boolean | null | undefined;
type ExcelRow = Record<string, ExcelCellValue>;

export const REPORT_CHART_COLORS = {
  onTime: '#10b981', // emerald-500
  late: '#f59e0b', // amber-500
  early: '#f97316', // orange-500
  excused: '#3b82f6', // blue-500
  absent: '#f43f5e', // rose-500
  missingCheckout: '#9333ea', // purple-600
};

// Kiểm tra vai trò kỹ thuật Admin / BGH theo mã vai trò chuẩn
export const isSystemAdminUser = (
  u: Pick<ExportStaffAttendanceRow, 'vai_tro_chinh'> | null | undefined
): boolean => {
  if (!u) return false;
  const role = String(u.vai_tro_chinh || '').trim().toLowerCase();
  return role === 'admin' || role === 'bgh';
};

// Chống Excel Formula Injection ở client cho các ô chuỗi
const sanitizeExcelCell = (value: ExcelCellValue): ExcelCellValue => {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
};

const sanitizeExcelRowClient = (row: ExcelRow): ExcelRow => {
  const out: ExcelRow = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = sanitizeExcelCell(v);
  }
  return out;
};

const createJsonWorksheet = (
  XLSX: typeof import('xlsx'),
  rows: ExcelRow[],
  headers: readonly string[]
) => {
  const worksheet = XLSX.utils.aoa_to_sheet([[...headers]]);
  if (rows.length > 0) {
    XLSX.utils.sheet_add_json(worksheet, rows, {
      header: [...headers],
      skipHeader: true,
      origin: 'A2',
    });
  }
  return worksheet;
};

export async function exportFullReportExcel(params: {
  exportData: ExportReportDataResponse | null;
  selectedMonth: number;
  selectedYear: number;
  setIsExporting: (v: boolean) => void;
}) {
  const { exportData, selectedMonth, selectedYear, setIsExporting } = params;
  if (!exportData) {
    toast.error('Chưa có dữ liệu trích xuất báo cáo.');
    return;
  }

  setIsExporting(true);
  try {
    const XLSX = await import('xlsx');
    const { tong_quan, nhat_ky_cham_cong, don_nghi_phep, thong_ke_nhan_su, thong_ke_theo_ngay } = exportData;

    // 1. SHEET 1: BÁO CÁO TỔNG QUAN
    const overviewRows = [
      ['BÁO CÁO TỔNG QUAN CHẤM CÔNG VÀ CHUYÊN CẦN'],
      ['Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự - Đại Học Nguyễn Trãi (NTU)'],
      [],
      ['CHỈ TIÊU BÁO CÁO', 'GIÁ TRỊ'],
      ['Kỳ báo cáo', sanitizeExcelCell(tong_quan.ky_bao_cao || `Tháng ${selectedMonth}/${selectedYear}`)],
      ['Đơn vị áp dụng', sanitizeExcelCell(tong_quan.don_vi || 'Toàn Trường')],
      ['Tổng số nhân sự theo dõi', tong_quan.tong_so_nhan_su],
      ['Tổng số lượt ca làm việc / giảng dạy', tong_quan.tong_so_ca],
      ['Số ca đúng giờ', tong_quan.so_lan_dung_gio],
      ['Số ca đi muộn', tong_quan.so_lan_di_muon],
      ['Số ca về sớm', tong_quan.so_lan_ve_som],
      ['Số ca vắng mặt không phép', tong_quan.so_lan_vang_mat],
      ['Số ca nghỉ có phép hợp lệ', tong_quan.so_lan_co_phep],
      ['Số ca thiếu giờ ra', tong_quan.so_lan_thieu_check_out ?? 0],
      ['Số ca cảnh báo gian lận', tong_quan.so_lan_gian_lan ?? 0],
      ['Tỷ lệ chuyên cần chung (%)', `${tong_quan.ty_le_chuyen_can}%`],
      ['Tổng số ngày nghỉ phép đã duyệt', `${tong_quan.so_ngay_nghi_phep_da_duyet} ngày`],
      ['Thời điểm trích xuất dữ liệu', sanitizeExcelCell(tong_quan.thoi_diem_xuat || new Date().toLocaleString('vi-VN'))],
    ];
    const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
    wsOverview['!cols'] = [{ wch: 38 }, { wch: 32 }];

    // 2. SHEET 2: BẢNG TỔNG HỢP CÔNG THEO NHÂN SỰ (Loại trừ Admin kỹ thuật)
    const cleanStaff = (thong_ke_nhan_su || []).filter((s: any) => !isSystemAdminUser(s));
    const staffRows = cleanStaff.map((s, idx) =>
      sanitizeExcelRowClient({
        'STT': idx + 1,
        'Mã Cán Bộ': s.ma_can_bo || '',
        'Họ Và Tên': s.ho_ten || '',
        'Email': s.email || '',
        'Khoa / Đơn Vị': s.ten_phong_ban || '',
        'Chức Vụ / Vai Trò': s.vai_tro_chinh || '',
        'Tổng Số Ca': s.tong_so_ca || 0,
        'Đúng Giờ': s.so_lan_dung_gio || 0,
        'Đi Muộn': s.so_lan_di_muon || 0,
        'Về Sớm': s.so_lan_ve_som || 0,
        'Vắng Mặt': s.so_lan_vang_mat || 0,
        'Nghỉ Phép': s.so_lan_co_phep || 0,
        'Thiếu Giờ Ra': s.so_lan_thieu_check_out || 0,
        'Gian Lận': s.so_lan_gian_lan || 0,
        'Tỷ Lệ Chuyên Cần (%)': `${s.ty_le_chuyen_can || 0}%`,
      })
    );
    const wsStaff = createJsonWorksheet(XLSX, staffRows, [
      'STT',
      'Mã Cán Bộ',
      'Họ Và Tên',
      'Email',
      'Khoa / Đơn Vị',
      'Chức Vụ / Vai Trò',
      'Tổng Số Ca',
      'Đúng Giờ',
      'Đi Muộn',
      'Về Sớm',
      'Vắng Mặt',
      'Nghỉ Phép',
      'Thiếu Giờ Ra',
      'Gian Lận',
      'Tỷ Lệ Chuyên Cần (%)',
    ]);
    wsStaff['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 26 },
      { wch: 28 },
      { wch: 26 },
      { wch: 20 },
      { wch: 12 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 15 },
      { wch: 12 },
      { wch: 20 },
    ];

    // 3. SHEET 3: CHI TIẾT NHẬT KÝ ĐIỂM DANH FACE ID
    const logsRows = (nhat_ky_cham_cong || []).map((l, idx) =>
      sanitizeExcelRowClient({
        'STT': l.stt || idx + 1,
        'Mã Cán Bộ': l.ma_can_bo || '',
        'Họ Và Tên': l.ho_ten || '',
        'Khoa / Đơn Vị': l.ten_phong_ban || '',
        'Ngày': l.ngay || '',
        'Thứ': l.thu || '',
        'Ca Làm Việc': l.ten_ca || '',
        'Khung Giờ Chuẩn': l.khung_gio_chuan || '',
        'Giờ Vào': l.thoi_gian_vao || '',
        'Giờ Ra': l.thoi_gian_ra || '',
        'Trạng Thái': l.trang_thai || '',
        'Cảnh Báo Gian Lận': l.co_gian_lan || '',
        'Độ Lệch Phút': l.so_phut_lech || 0,
        'Phương Thức': l.phuong_thuc || '',
        'Tọa Độ GPS': l.toa_do_gps || '',
        'Ghi Chú': l.ghi_chu || '',
      })
    );
    const wsLogs = createJsonWorksheet(XLSX, logsRows, [
      'STT',
      'Mã Cán Bộ',
      'Họ Và Tên',
      'Khoa / Đơn Vị',
      'Ngày',
      'Thứ',
      'Ca Làm Việc',
      'Khung Giờ Chuẩn',
      'Giờ Vào',
      'Giờ Ra',
      'Trạng Thái',
      'Cảnh Báo Gian Lận',
      'Độ Lệch Phút',
      'Phương Thức',
      'Tọa Độ GPS',
      'Ghi Chú',
    ]);
    wsLogs['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 26 },
      { wch: 24 },
      { wch: 14 },
      { wch: 10 },
      { wch: 22 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 26 },
      { wch: 22 },
    ];

    // 4. SHEET 4: CHI TIẾT ĐƠN NGHỈ PHÉP VÀ DẠY BÙ
    const leavesRows = (don_nghi_phep || []).map((r, idx) =>
      sanitizeExcelRowClient({
        'STT': r.stt || idx + 1,
        'Mã Đơn': r.ma_don || '',
        'Họ Và Tên': r.ho_ten || '',
        'Khoa / Đơn Vị': r.ten_phong_ban || '',
        'Loại Đơn': r.loai_don || '',
        'Từ Ngày': r.ngay_bat_dau || '',
        'Đến Ngày': r.ngay_ket_thuc || '',
        'Số Ngày': r.so_ngay ?? 0,
        'Lý Do': r.ly_do || '',
        'Trạng Thái': r.trang_thai || '',
        'Người Phê Duyệt': r.nguoi_duyet || '',
        'Ghi Chú Phê Duyệt': r.ghi_chu_duyet || '',
      })
    );
    const wsLeaves = createJsonWorksheet(XLSX, leavesRows, [
      'STT',
      'Mã Đơn',
      'Họ Và Tên',
      'Khoa / Đơn Vị',
      'Loại Đơn',
      'Từ Ngày',
      'Đến Ngày',
      'Số Ngày',
      'Lý Do',
      'Trạng Thái',
      'Người Phê Duyệt',
      'Ghi Chú Phê Duyệt',
    ]);
    wsLeaves['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 26 },
      { wch: 24 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 10 },
      { wch: 32 },
      { wch: 14 },
      { wch: 22 },
      { wch: 26 },
    ];

    // 5. SHEET 5: THỐNG KÊ CHUYÊN CẦN THEO TỪNG NGÀY TRONG THÁNG
    const dailyRows = (thong_ke_theo_ngay || []).map((d, idx) =>
      sanitizeExcelRowClient({
        'STT': d.stt || idx + 1,
        'Ngày': d.ngay || '',
        'Thứ': d.thu || '',
        'Tổng Ca': d.tong_so_ca || 0,
        'Đúng Giờ': d.so_lan_dung_gio || 0,
        'Đi Muộn': d.so_lan_di_muon || 0,
        'Về Sớm': d.so_lan_ve_som || 0,
        'Vắng Mặt': d.so_lan_vang_mat || 0,
        'Nghỉ Phép': d.so_lan_co_phep || 0,
        'Thiếu Giờ Ra': d.so_lan_thieu_check_out || 0,
        'Gian Lận': d.so_lan_gian_lan || 0,
        'Tỷ Lệ Đạt (%)': `${d.ty_le_chuyen_can || 0}%`,
      })
    );
    const wsDaily = createJsonWorksheet(XLSX, dailyRows, [
      'STT',
      'Ngày',
      'Thứ',
      'Tổng Ca',
      'Đúng Giờ',
      'Đi Muộn',
      'Về Sớm',
      'Vắng Mặt',
      'Nghỉ Phép',
      'Thiếu Giờ Ra',
      'Gian Lận',
      'Tỷ Lệ Đạt (%)',
    ]);
    wsDaily['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 10 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
    ];

    // Tạo workbook và đính kèm đủ 5 trang tính
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsOverview, 'Tổng Quan');
    XLSX.utils.book_append_sheet(wb, wsStaff, 'Tổng Hợp Nhân Sự');
    XLSX.utils.book_append_sheet(wb, wsLogs, 'Nhật Ký Nhận Diện Khuôn Mặt');
    XLSX.utils.book_append_sheet(wb, wsLeaves, 'Đơn Phép & Dạy Bù');
    XLSX.utils.book_append_sheet(wb, wsDaily, 'Chuyên Cần Theo Ngày');

    XLSX.writeFile(wb, `Bao_Cao_Tong_Hop_Thang_${selectedMonth}_${selectedYear}.xlsx`);

    toast.success('Đã xuất báo cáo Excel (.xlsx) gồm 5 trang tính thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất báo cáo Excel:', err);
    toast.error('Lỗi khi đóng gói tệp báo cáo Excel.');
  } finally {
    setIsExporting(false);
  }
}
