import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { ScheduleItem, ShiftItem, SubjectItem, UserProfile } from '@/types/index';
import {
  WEEKDAYS,
  toIsoDateString,
  sanitizeExcelCell,
  getScheduleLecturer,
  getScheduleShift,
  formatDateFull,
  resolveSubject,
  getNoSubjectWorkLabel,
  matchScheduleToShift,
  isScheduleActiveOnDate,
} from './lichTrinh.helpers';

export interface ExportScheduleExcelParams {
  filteredSchedules: ScheduleItem[];
  subjects: SubjectItem[];
  lecturers: UserProfile[];
  shifts: ShiftItem[];
  sortedShifts: ShiftItem[];
  weekDaysList: Array<{ date: Date; isoDate: string; weekday: number }>;
  holidayDatesSet: Set<string>;
  getUserDepartmentName: (u?: any) => string;
}

export function exportScheduleToExcel({
  filteredSchedules,
  subjects,
  lecturers,
  shifts,
  sortedShifts,
  weekDaysList,
  holidayDatesSet,
  getUserDepartmentName,
}: ExportScheduleExcelParams) {
  if (!filteredSchedules.length) {
    toast.error('Không có dữ liệu thời khóa biểu để xuất file');
    return;
  }

  try {
    // 1. Sheet 1: Danh Sách Chi Tiết Phân Công
    const detailRows = filteredSchedules.map((item, idx) => {
      const subInfo = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
      const lec = getScheduleLecturer(item, lecturers);
      const shiftObj = getScheduleShift(item, shifts);
      const shiftName = shiftObj?.ten_ca || 'Ca học';
      const wObj = WEEKDAYS.find((w) => w.value === item.thu_trong_tuan);

      return {
        'STT': idx + 1,
        'Thứ Trong Tuần': sanitizeExcelCell(wObj?.label || `Thứ ${item.thu_trong_tuan}`),
        'Ca Giảng Dạy': sanitizeExcelCell(shiftName),
        'Khung Giờ': sanitizeExcelCell(`${item.gio_bat_dau || ''} - ${item.gio_ket_thuc || ''}`),
        'Tiết Học': sanitizeExcelCell(`Tiết ${item.tiet_bat_dau || 1} - ${(item.tiet_bat_dau || 1) + (item.so_tiet || 4) - 1}`),
        'Môn Học': sanitizeExcelCell(subInfo?.name || 'Hành chính / Sinh hoạt'),
        'Mã Môn': sanitizeExcelCell(subInfo?.code || '--'),
        'Số Tín Chỉ': subInfo?.credits || 0,
        'Giảng Viên / Cán Bộ': sanitizeExcelCell(lec?.ho_ten || 'Chưa phân công'),
        'Mã Cán Bộ': sanitizeExcelCell(lec?.ma_can_bo || '--'),
        'Email': sanitizeExcelCell(lec?.email || '--'),
        'Khoa / Phòng Ban': sanitizeExcelCell(getUserDepartmentName(lec)),
        'Phòng Học': sanitizeExcelCell(item.phong_hoc || '--'),
        'Ngày Bắt Đầu': sanitizeExcelCell(formatDateFull(item.ngay_bat_dau)),
        'Ngày Kết Thúc': sanitizeExcelCell(formatDateFull(item.ngay_ket_thuc)),
        'Loại Lịch': item.loai_lich === 'day_bu' ? 'Dạy bù' : 'Chính khóa',
        'Ngày Bù (nếu có)': sanitizeExcelCell(item.ngay_day_bu ? formatDateFull(item.ngay_day_bu) : ''),
      };
    });

    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 22 },
      { wch: 16 },
      { wch: 14 },
      { wch: 28 },
      { wch: 12 },
      { wch: 10 },
      { wch: 24 },
      { wch: 14 },
      { wch: 28 },
      { wch: 24 },
      { wch: 24 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
    ];

    // 2. Sheet 2: Ma Trận Thời Khóa Biểu Tuần Hiện Tại
    const matrixHeaders = ['Ca Giảng Dạy', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
    const matrixRows: any[][] = [];
    matrixRows.push(matrixHeaders);

    sortedShifts.forEach((sh) => {
      const row = [sanitizeExcelCell(sh.ten_ca)];
      weekDaysList.forEach((day) => {
        const cellSchedules = filteredSchedules.filter((item) => {
          const { active } = isScheduleActiveOnDate(item, day.isoDate, day.weekday, holidayDatesSet);
          if (!active) return false;
          return matchScheduleToShift(item, sh);
        });

        if (cellSchedules.length === 0) {
          row.push('-');
        } else {
          const desc = cellSchedules.map((item) => {
            const sub = resolveSubject(item.mon_hoc || item.mon_hoc_id, subjects);
            const lec = getScheduleLecturer(item, lecturers);
            return `${sub?.name || getNoSubjectWorkLabel(item, shifts, lecturers)} (${lec?.ho_ten || 'GV'}) [${item.phong_hoc || 'Phòng'}]`;
          }).join('\n---\n');
          row.push(sanitizeExcelCell(desc));
        }
      });
      matrixRows.push(row);
    });

    const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
    wsMatrix['!cols'] = [
      { wch: 22 },
      { wch: 30 },
      { wch: 30 },
      { wch: 30 },
      { wch: 30 },
      { wch: 30 },
      { wch: 30 },
      { wch: 30 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Chi Tiết Phân Công');
    XLSX.utils.book_append_sheet(wb, wsMatrix, 'Ma Trận TKB Tuần');

    XLSX.writeFile(wb, `Thoi_Khoa_Bieu_${toIsoDateString(new Date())}.xlsx`);
    toast.success('Đã xuất Thời khóa biểu (.xlsx) thành công!');
  } catch (err) {
    console.error('Lỗi khi xuất Thời khóa biểu:', err);
    toast.error('Lỗi khi đóng gói tệp Excel.');
  }
}
