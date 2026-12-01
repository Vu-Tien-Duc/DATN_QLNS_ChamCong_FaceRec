import { ScheduleItem, ShiftItem, CreateSchedulePayload } from '@/types/index';
import {
  ScheduleType,
  ScheduleFormData,
  ScheduleExceptionFormData,
  ScheduleExceptionStatus,
  toIsoDateString,
  toSafeIsoDateOnly,
  computeSingleOccurrenceIso,
  getScheduleLecturerId,
  getScheduleShift,
} from './lichTrinh.helpers';

export type { ScheduleExceptionFormData };

export function createInitialExceptionData(): ScheduleExceptionFormData {
  return {
    ngay: toIsoDateString(new Date()),
    trang_thai: 'nghi',
    ly_do: '',
    ngay_day_bu: '',
    giang_vien_day_thay_id: '',
    ca_thay_the_id: '',
  };
}

export function buildScheduleExceptionPayload(exceptionData: ScheduleExceptionFormData): {
  error?: string;
  payload?: {
    ngay: string;
    trang_thai: ScheduleExceptionStatus;
    ly_do: string;
    ngay_day_bu?: string;
    giang_vien_day_thay_id: string | null;
    ca_thay_the_id: string | null;
  };
} {
  const statusLower = String(exceptionData.trang_thai).toLowerCase();
  if (
    statusLower === 'doi_ca' &&
    !exceptionData.giang_vien_day_thay_id &&
    !exceptionData.ca_thay_the_id &&
    !exceptionData.ngay_day_bu
  ) {
    return {
      error: 'Vui lòng chọn ít nhất Giảng viên dạy thay, Ca thay thế hoặc Ngày đổi ca.',
    };
  }

  return {
    payload: {
      ngay: exceptionData.ngay,
      trang_thai: exceptionData.trang_thai as ScheduleExceptionStatus,
      ly_do:
        exceptionData.ly_do ||
        (statusLower === 'doi_ca'
          ? 'Đổi ca / phân công giảng viên dạy thay'
          : 'Báo nghỉ / bù từ giao diện lịch trình'),
      ngay_day_bu:
        statusLower === 'day_bu' || (statusLower === 'doi_ca' && exceptionData.ngay_day_bu)
          ? exceptionData.ngay_day_bu
          : undefined,
      giang_vien_day_thay_id:
        statusLower === 'doi_ca' && exceptionData.giang_vien_day_thay_id
          ? exceptionData.giang_vien_day_thay_id
          : null,
      ca_thay_the_id:
        statusLower === 'doi_ca' && exceptionData.ca_thay_the_id
          ? exceptionData.ca_thay_the_id
          : null,
    },
  };
}

export function parseScheduleSubmitError(err: any): { isConflict: boolean; message: string } {
  const message = err?.response?.data?.message || err?.message || 'Lưu lịch thất bại';
  const code = err?.response?.data?.errorCode;
  const isConflict =
    err?.response?.status === 409 ||
    code === 'SCHEDULE_LECTURER_CONFLICT' ||
    code === 'SCHEDULE_ROOM_CONFLICT' ||
    code === 'SCHEDULE_HOLIDAY_CONFLICT' ||
    code === 'SCHEDULE_002';
  return { isConflict, message };
}

export function createEmptyScheduleFormData(
  initWeekday?: number,
  initShift?: ShiftItem,
  initUserId?: string
): ScheduleFormData {
  return {
    nguoi_dung_id: initUserId || '',
    ca_id: initShift?.id || '',
    mon_hoc_id: '',
    phong_hoc: '',
    co_so: '',
    thu_trong_tuan: initWeekday !== undefined ? initWeekday : '',
    tiet_bat_dau: '',
    so_tiet: '',
    gio_bat_dau: initShift?.gio_bat_dau || '',
    gio_ket_thuc: initShift?.gio_ket_thuc || '',
    ngay_bat_dau: '',
    ngay_ket_thuc: '',
    lap_lai_hang_tuan: true,
    loai_lich: 'chinh_khoa' as ScheduleType,
    ngay_day_bu: '',
    nam_hoc: '',
    hoc_ky: '',
    vi_do: 20.9752,
    kinh_do: 105.7628,
    ban_kinh_met: 100,
    la_truc_tuyen: false,
  };
}

export function buildEditScheduleFormData(
  item: ScheduleItem,
  shifts: ShiftItem[],
  fallbackUserId: string
): ScheduleFormData {
  const uId = getScheduleLecturerId(item);
  const shId =
    getScheduleShift(item, shifts)?.id ||
    (typeof item.ca_id === 'string' ? item.ca_id : item.ca_id?.id);
  const subId =
    item.mon_hoc?.id ||
    (typeof item.mon_hoc_id === 'object' ? item.mon_hoc_id?.id : item.mon_hoc_id);

  const editIsRecurring = item.lap_lai_hang_tuan ?? true;
  const editWeekday = item.thu_trong_tuan ?? 1;
  const editStartDate = toSafeIsoDateOnly(item.ngay_bat_dau) || toIsoDateString(new Date());
  const rawEditEndDate = toSafeIsoDateOnly(item.ngay_ket_thuc) || editStartDate;
  const editEndDate =
    !editIsRecurring && item.loai_lich !== 'day_bu'
      ? computeSingleOccurrenceIso(editStartDate, editWeekday) || rawEditEndDate
      : rawEditEndDate;

  return {
    nguoi_dung_id: uId || fallbackUserId,
    ca_id: shId || '',
    mon_hoc_id: subId || '',
    phong_hoc: item.phong_hoc || '',
    co_so: item.co_so || '',
    thu_trong_tuan: editWeekday,
    tiet_bat_dau: item.tiet_bat_dau || 1,
    so_tiet: item.so_tiet || 4,
    gio_bat_dau: item.gio_bat_dau || '07:00',
    gio_ket_thuc: item.gio_ket_thuc || '11:30',
    ngay_bat_dau: editStartDate,
    ngay_ket_thuc: editEndDate,
    lap_lai_hang_tuan: editIsRecurring,
    loai_lich: (item.loai_lich || 'chinh_khoa') as ScheduleType,
    ngay_day_bu: toSafeIsoDateOnly(item.ngay_day_bu),
    nam_hoc:
      item.nam_hoc || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    hoc_ky: item.hoc_ky || 1,
    vi_do: item.vi_do ?? 20.9752,
    kinh_do: item.kinh_do ?? 105.7628,
    ban_kinh_met: item.ban_kinh_met ?? 100,
    la_truc_tuyen: item.la_truc_tuyen ?? false,
  };
}

export function validateScheduleForm(params: {
  formData: ScheduleFormData;
  isSubjectRequired: boolean;
  isAdministrativeScheduleForm: boolean;
  isEditing: boolean;
}): { missingErrors: string[]; payload: CreateSchedulePayload } {
  const { formData, isSubjectRequired, isAdministrativeScheduleForm, isEditing } = params;
  const missingErrors: string[] = [];

  if (!formData.nguoi_dung_id) missingErrors.push('Nhân sự / Giảng viên phụ trách');
  if (!formData.ca_id) missingErrors.push('Ca làm việc');
  if (isSubjectRequired && !formData.mon_hoc_id) {
    missingErrors.push('Môn học (bắt buộc đối với Giảng viên)');
  }
  if (
    formData.thu_trong_tuan === '' ||
    formData.thu_trong_tuan === null ||
    formData.thu_trong_tuan === undefined
  ) {
    missingErrors.push('Thứ trong tuần');
  }
  if (!formData.phong_hoc.trim()) missingErrors.push('Phòng học / Địa điểm');
  if (!formData.gio_bat_dau) missingErrors.push('Giờ bắt đầu');
  if (!formData.gio_ket_thuc) missingErrors.push('Giờ kết thúc');
  if (formData.gio_bat_dau && formData.gio_ket_thuc && formData.gio_bat_dau >= formData.gio_ket_thuc) {
    missingErrors.push('Giờ bắt đầu phải trước giờ kết thúc');
  }
  if (!isAdministrativeScheduleForm) {
    if (
      formData.tiet_bat_dau === '' ||
      !Number.isInteger(Number(formData.tiet_bat_dau)) ||
      Number(formData.tiet_bat_dau) < 1
    ) {
      missingErrors.push('Tiết bắt đầu (số nguyên từ 1 trở lên)');
    }
    if (
      formData.so_tiet === '' ||
      !Number.isInteger(Number(formData.so_tiet)) ||
      Number(formData.so_tiet) < 1
    ) {
      missingErrors.push('Số tiết (số nguyên từ 1 trở lên)');
    }
    if (!String(formData.nam_hoc || '').trim()) missingErrors.push('Năm học');
    if (formData.hoc_ky === '' || ![1, 2, 3].includes(Number(formData.hoc_ky))) {
      missingErrors.push('Học kỳ');
    }
  }
  if (formData.loai_lich === 'day_bu' && !formData.ngay_day_bu) {
    missingErrors.push('Ngày dạy bù');
  }
  if (!formData.ngay_bat_dau) missingErrors.push('Hiệu lực từ ngày');
  if (!formData.ngay_ket_thuc) missingErrors.push('Đến hết ngày');
  if (formData.ngay_bat_dau && formData.ngay_ket_thuc && formData.ngay_bat_dau > formData.ngay_ket_thuc) {
    missingErrors.push('Ngày bắt đầu không được lớn hơn ngày kết thúc');
  }

  const refYear = formData.ngay_bat_dau
    ? Number(formData.ngay_bat_dau.slice(0, 4))
    : new Date().getFullYear();
  const fallbackAcademicYear = `${refYear}-${refYear + 1}`;
  const payload = {
    nguoi_dung_id: formData.nguoi_dung_id,
    ca_id: formData.ca_id || undefined,
    mon_hoc_id: formData.mon_hoc_id || (isEditing ? null : undefined),
    phong_hoc: formData.phong_hoc.trim(),
    co_so: formData.co_so.trim(),
    thu_trong_tuan: Number(formData.thu_trong_tuan),
    tiet_bat_dau: Number(formData.tiet_bat_dau) || 1,
    so_tiet: Number(formData.so_tiet) || 1,
    gio_bat_dau: formData.gio_bat_dau,
    gio_ket_thuc: formData.gio_ket_thuc,
    ngay_bat_dau: formData.ngay_bat_dau,
    ngay_ket_thuc: formData.ngay_ket_thuc,
    lap_lai_hang_tuan: formData.lap_lai_hang_tuan,
    loai_lich: formData.loai_lich,
    ngay_day_bu: formData.ngay_day_bu || undefined,
    nam_hoc: String(formData.nam_hoc || '').trim() || fallbackAcademicYear,
    hoc_ky: Number(formData.hoc_ky) || 1,
    vi_do: Number(formData.vi_do),
    kinh_do: Number(formData.kinh_do),
    ban_kinh_met: Number(formData.ban_kinh_met),
    la_truc_tuyen: Boolean(formData.la_truc_tuyen),
  } as CreateSchedulePayload;

  return { missingErrors, payload };
}
