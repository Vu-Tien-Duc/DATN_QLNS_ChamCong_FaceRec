// Các hàm thuần (không React, không gọi API) tính toán số liệu cho Trang Tổng quan:
// lọc nhân sự theo phạm vi đơn vị, thống kê điểm danh, biểu đồ donut/xu hướng 7 ngày và bảng lượt chấm công.
import type { DepartmentItem } from '@/components/chung/ChonDonVi';
import type { AttendanceHistoryItem } from '@/services/chamCong.api';

export interface VaiTroDonViTongQuan {
  vai_tro?: string;
  don_vi_id?: string | { id?: string } | null;
}

export interface NhanSuTongQuan {
  id: string;
  ho_ten?: string;
  ma_can_bo?: string;
  anh_dai_dien?: string | null;
  vai_tro_chinh?: string;
  don_vi_chinh_id?: string | null;
  don_vi_chinh?: { id?: string; ten_phong_ban?: string } | null;
  danh_sach_vai_tro?: VaiTroDonViTongQuan[];
  da_dang_ky_face?: boolean;
  kich_hoat?: boolean;
  trang_thai_lam_viec?: string;
}

export type PhamViThoiGian = 'today' | '7days';
export type BoLocPhuongThuc = 'ALL' | 'face_ai' | 'qr_code' | 'GPS';

export interface DemTrangThaiDiemDanh {
  onTime: number;
  late: number;
  early: number;
  absent: number;
  excused: number;
  thieuCheckOut: number;
}

const DAYS_OF_WEEK_FULL = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const DAYS_OF_WEEK_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const EXCLUDED_DASHBOARD_ROLES = ['admin', 'bgh'];

const pad2 = (n: number) => String(n).padStart(2, '0');

export const toIsoDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const formatVietnameseDateLabel = (d: Date): string =>
  `${DAYS_OF_WEEK_FULL[d.getDay()]}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;

export const shiftDays = (base: Date, offsetDays: number): Date => {
  const d = new Date(base);
  d.setDate(d.getDate() + offsetDays);
  return d;
};

export const getEmployeeDepartmentId = (u: Pick<NhanSuTongQuan, 'don_vi_chinh_id' | 'don_vi_chinh'> | null | undefined): string => {
  if (!u) return '';
  if (u.don_vi_chinh_id) return String(u.don_vi_chinh_id);
  if (u.don_vi_chinh && typeof u.don_vi_chinh === 'object') return String(u.don_vi_chinh.id || '');
  return '';
};

const getRecordUserId = (r: Pick<AttendanceHistoryItem, 'nguoi_dung_id' | 'nguoi_dung'> | null | undefined): string =>
  String(r?.nguoi_dung_id || r?.nguoi_dung?.id || '').toLowerCase();

// Lọc tài khoản đang hoạt động; danh sách thống kê loại trừ admin/BGH
export const splitActiveDashboardUsers = (rawUsers: NhanSuTongQuan[]) => {
  const activeUsers = rawUsers.filter((u) => u?.kich_hoat !== false && u?.trang_thai_lam_viec !== 'da_nghi_viec');
  const usersList = activeUsers.filter(
    (u) => !EXCLUDED_DASHBOARD_ROLES.includes(String(u.vai_tro_chinh || '').trim().toLowerCase())
  );
  return { activeCount: activeUsers.length, usersList };
};

// Lọc nhân sự theo bộ lọc Khoa/Bộ môn đa cấp (bao gồm vai trò kiêm nhiệm ở đơn vị con)
export const filterUsersByDepartmentScope = (
  users: NhanSuTongQuan[],
  departments: DepartmentItem[],
  departmentFilter: string,
  scopedDeptIds: Set<string> | null
): NhanSuTongQuan[] => {
  if (!scopedDeptIds) return users;
  const selectedDept = departments.find((d) => String(d.id) === String(departmentFilter));
  const isBghFilter = selectedDept
    ? String(selectedDept.loai_don_vi || '').toLowerCase().includes('bgh') ||
      String(selectedDept.ten_phong_ban || '').toLowerCase().includes('giám hiệu')
    : false;

  return users.filter((u) => {
    const uDeptId = getEmployeeDepartmentId(u);
    if (isBghFilter) {
      return String(u.vai_tro_chinh || '').toLowerCase().includes('bgh') || scopedDeptIds.has(uDeptId);
    }
    if (uDeptId && scopedDeptIds.has(uDeptId)) return true;

    const roleList = Array.isArray(u.danh_sach_vai_tro) ? u.danh_sach_vai_tro : [];
    return roleList.some((r) => {
      const rDept = r.don_vi_id;
      if (!rDept) return false;
      const rId = typeof rDept === 'object' ? String(rDept.id || '') : String(rDept);
      return scopedDeptIds.has(rId);
    });
  });
};

// Tạo hàm kiểm tra bản ghi chấm công có thuộc phạm vi đơn vị đang lọc
export const createScopedRecordPredicate = (scopedDeptIds: Set<string> | null, scopedUsers: NhanSuTongQuan[]) => {
  if (!scopedDeptIds) return () => true;
  const scopedUserIds = new Set(scopedUsers.map((u) => String(u.id)));
  return (log: AttendanceHistoryItem): boolean => {
    const uObj = log?.nguoi_dung;
    if (uObj) {
      const uDept = getEmployeeDepartmentId(uObj);
      if (uDept && scopedDeptIds.has(uDept)) return true;
    }
    return scopedUserIds.has(String(log?.nguoi_dung_id || uObj?.id || ''));
  };
};

export const countAttendanceStatuses = (records: AttendanceHistoryItem[]): DemTrangThaiDiemDanh => {
  const counts: DemTrangThaiDiemDanh = { onTime: 0, late: 0, early: 0, absent: 0, excused: 0, thieuCheckOut: 0 };
  for (const r of records) {
    switch (r.trang_thai) {
      case 'on_time':
        counts.onTime++;
        break;
      case 'late':
        counts.late++;
        break;
      case 'early_leave':
        counts.early++;
        break;
      case 'excused_absence':
        counts.excused++;
        break;
      case 'absent':
        counts.absent++;
        break;
      case 'thieu_check_out':
        counts.thieuCheckOut++;
        break;
      default:
        break;
    }
  }
  return counts;
};

// Thống kê điểm danh hôm nay theo tổng nhân sự kỳ vọng trong phạm vi
export const computeTodayAttendanceStats = (records: AttendanceHistoryItem[], totalStaff: number) => {
  const { onTime, late, early, absent, excused, thieuCheckOut } = countAttendanceStatuses(records);
  const present = onTime + late + early + thieuCheckOut;
  const totalExpected = totalStaff > 0 ? totalStaff : present + absent + excused || 1;
  const calculatedRate = totalExpected > 0 ? Math.round((present / totalExpected) * 100) : 0;
  return {
    present,
    onTime,
    late,
    earlyLeave: early,
    absent,
    excused,
    thieuCheckOut,
    rate: Math.min(100, calculatedRate),
  };
};

// Thống kê biểu đồ Donut "Hôm nay" / "7 ngày gần nhất"
export const computeDonutStats = (records: AttendanceHistoryItem[], scope: PhamViThoiGian, totalStaff: number) => {
  const { onTime, late, early, absent, excused, thieuCheckOut } = countAttendanceStatuses(records);
  const lateAndEarly = late + early;
  const present = onTime + lateAndEarly + thieuCheckOut;
  const totalRecords = onTime + lateAndEarly + excused + absent + thieuCheckOut;
  const denom = scope === 'today' && totalStaff > 0 ? Math.max(totalStaff, totalRecords) : totalRecords;
  const rate = denom > 0 ? Math.min(100, Math.round((present / denom) * 100)) : 0;
  return { onTime, lateAndEarly, excused, absent, thieuCheckOut, present, totalRecords, rate };
};

export const computePersonalSevenDayStats = (records: AttendanceHistoryItem[]) => {
  const { onTime, late, early, thieuCheckOut } = countAttendanceStatuses(records);
  const lateAndEarly = late + early;
  const total = records.length;
  const present = onTime + lateAndEarly + thieuCheckOut;
  const rate = total > 0 ? Math.min(100, Math.round((present / total) * 100)) : 0;
  return { onTime, lateAndEarly, present, total, rate };
};

// Xu hướng điểm danh 7 ngày gần nhất (cũ nhất → hôm nay)
export const computeWeeklyTrend = (records: AttendanceHistoryItem[], now: Date = new Date()) => {
  const byDate = new Map<string, AttendanceHistoryItem[]>();
  for (const r of records) {
    const key = String(r.ngay_cong || '');
    const bucket = byDate.get(key);
    if (bucket) bucket.push(r);
    else byDate.set(key, [r]);
  }

  return Array.from({ length: 7 }, (_, idx) => {
    const offset = idx - 6;
    const d = shiftDays(now, offset);
    const dateStr = toIsoDate(d);
    const day = offset === 0 ? 'Hôm nay' : `${DAYS_OF_WEEK_SHORT[d.getDay()]} (${pad2(d.getDate())})`;
    const counts = countAttendanceStatuses(byDate.get(dateStr) || []);
    return {
      day,
      dateStr,
      present: counts.onTime,
      late: counts.late + counts.early,
      excused: counts.excused,
      missingCo: counts.thieuCheckOut,
      absent: counts.absent,
    };
  });
};

// Trích xuất tập phương thức chấm công từ toàn bộ lượt quét của bản ghi (check-in / check-out)
export const getPunchMethodFlags = (item: Pick<AttendanceHistoryItem, 'luot_quet' | 'thoi_gian_vao'>) => {
  const methods = Array.isArray(item.luot_quet)
    ? item.luot_quet.map((lq) => String(lq?.phuong_thuc || '').toLowerCase()).filter(Boolean)
    : [];
  const isGps = methods.some((m) => m.includes('gps'));
  const isQr = methods.some((m) => m.includes('qr'));
  const isFace = methods.some((m) => m.includes('face')) || (methods.length === 0 && Boolean(item.thoi_gian_vao));
  return { isFace, isQr, isGps };
};

export const countPunchMethods = (items: AttendanceHistoryItem[]) => {
  let face = 0;
  let qr = 0;
  let gps = 0;
  for (const item of items) {
    const { isFace, isQr, isGps } = getPunchMethodFlags(item);
    if (isFace) face++;
    if (isQr) qr++;
    if (isGps) gps++;
  }
  return { all: items.length, face, qr, gps };
};

export const filterPunches = (items: AttendanceHistoryItem[], methodFilter: BoLocPhuongThuc, keyword: string) => {
  const kw = keyword.toLowerCase().trim();
  return items.filter((item) => {
    const { isFace, isQr, isGps } = getPunchMethodFlags(item);
    if (methodFilter === 'face_ai' && !isFace) return false;
    if (methodFilter === 'qr_code' && !isQr) return false;
    if (methodFilter === 'GPS' && !isGps) return false;

    if (kw) {
      const userObj = item.nguoi_dung;
      const name = (userObj?.ho_ten || '').toLowerCase();
      const code = (userObj?.ma_can_bo || '').toLowerCase();
      const dept = (userObj?.don_vi_chinh?.ten_phong_ban || '').toLowerCase();
      if (!name.includes(kw) && !code.includes(kw) && !dept.includes(kw)) return false;
    }
    return true;
  });
};

// Chọn bản ghi ưu tiên cho nhân sự: ca đang mở → ca có check-in → bản ghi khác
export const pickPreferredRecordForUser = (records: AttendanceHistoryItem[], targetUserId: string) => {
  const uid = String(targetUserId || '').toLowerCase();
  const matched = records.filter((r) => getRecordUserId(r) === uid);
  if (matched.length === 0) return null;
  return (
    matched.find((r) => Boolean(r.thoi_gian_vao) && !r.thoi_gian_ra) ||
    matched.find((r) => Boolean(r.thoi_gian_vao)) ||
    matched[0]
  );
};

// Xác định bản ghi hiện tại của chính người dùng (hỗ trợ ca qua đêm còn mở từ hôm trước)
export const resolveMyCurrentRecord = (
  todayRecords: AttendanceHistoryItem[],
  sevenDaysRecords: AttendanceHistoryItem[],
  myUserId: string,
  isPersonalView: boolean
): AttendanceHistoryItem | null => {
  const myId = String(myUserId || '').toLowerCase();
  const todayMatch = pickPreferredRecordForUser(todayRecords, myId);
  if (todayMatch?.thoi_gian_vao && !todayMatch.thoi_gian_ra) return todayMatch;

  const openOvernight = sevenDaysRecords.find(
    (r) => getRecordUserId(r) === myId && Boolean(r.thoi_gian_vao) && !r.thoi_gian_ra && r.trang_thai !== 'thieu_check_out'
  );
  if (openOvernight) return openOvernight;
  return todayMatch || (isPersonalView ? todayRecords[0] : null) || null;
};

// Lọc bản ghi chỉ thuộc chính người dùng (giữ bản ghi thiếu định danh để không mất dữ liệu cá nhân)
export const filterRecordsOfUser = <T extends { nguoi_dung_id?: string; nguoi_dung?: { id?: string } | null }>(
  records: T[],
  userId: string
): T[] => {
  const uid = String(userId || '').toLowerCase();
  if (!uid) return records;
  return records.filter((r) => {
    const rid = String(r?.nguoi_dung_id || r?.nguoi_dung?.id || '').toLowerCase();
    return !rid || rid === uid;
  });
};

export const resolvePayrollStatusLabel = (summary: { da_khoa?: boolean; da_khoa_mot_phan?: boolean } | null | undefined) =>
  summary?.da_khoa ? 'Đã khóa sổ' : summary?.da_khoa_mot_phan ? 'Khóa một phần' : 'Dự thảo';
