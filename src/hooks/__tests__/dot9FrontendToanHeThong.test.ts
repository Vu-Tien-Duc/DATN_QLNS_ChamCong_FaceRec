import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import {
  splitActiveDashboardUsers,
  filterUsersByDepartmentScope,
  computeTodayAttendanceStats,
  computeDonutStats,
  computeWeeklyTrend,
  filterPunches,
  countPunchMethods,
  resolveMyCurrentRecord,
  toIsoDate,
} from '@/utils/thongKeTongQuan.utils';
import { useTrangTongQuan } from '../useTrangTongQuan';
import { useKioskQrDong } from '../useKioskQrDong';
import { useAuthStore } from '@/stores/useXacThucStore';
import { apiClient } from '@/services/ketNoiApi';
import { attendanceApi } from '@/services/chamCong.api';
import { leaveRequestApi } from '@/services/donNghiPhep.api';
import { payrollApi } from '@/services/phieuLuong.api';
import { scheduleApi } from '@/services/lichTrinh.api';
import type { UserProfile } from '@/types/index';

vi.mock('@/services/ketNoiSocket', () => ({
  useSocketEvent: vi.fn(),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn(async (token: string) => `data:image/png;base64,${token}`),
  },
}));

const makeUser = (overrides: Partial<UserProfile>): UserProfile =>
  ({
    id: 'u-1',
    ma_can_bo: 'CB001',
    ho_ten: 'Nguyễn Văn A',
    email: 'a@ntu.edu.vn',
    vai_tro_chinh: 'giang_vien',
    danh_sach_vai_tro: [],
    don_vi_chinh_id: 'khoa-cntt',
    kich_hoat: true,
    trang_thai_lam_viec: 'dang_lam_viec',
    ...overrides,
  }) as UserProfile;

describe('Đợt 9 — Pure Logic Thống Kê Tổng Quan (thongKeTongQuan.utils)', () => {
  it('tách nhân sự hoạt động, lọc đa cấp theo đơn vị chính + vai trò kiêm nhiệm và tính đúng thống kê', () => {
    const rawUsers = [
      { id: 'u-admin', ho_ten: 'Admin', vai_tro_chinh: 'admin', kich_hoat: true, trang_thai_lam_viec: 'dang_lam_viec' },
      { id: 'u-resigned', ho_ten: 'Nghỉ', vai_tro_chinh: 'giang_vien', kich_hoat: false, trang_thai_lam_viec: 'da_nghi_viec' },
      { id: 'u-gv1', ho_ten: 'GV 1', vai_tro_chinh: 'giang_vien', don_vi_chinh_id: 'bm-pm', da_dang_ky_face: true },
      {
        id: 'u-gv2',
        ho_ten: 'GV 2 kiêm nhiệm',
        vai_tro_chinh: 'giang_vien',
        don_vi_chinh_id: 'phong-dt',
        danh_sach_vai_tro: [{ vai_tro: 'pho_khoa', don_vi_id: 'khoa-cntt' }],
      },
    ];

    const { activeCount, usersList } = splitActiveDashboardUsers(rawUsers);
    expect(activeCount).toBe(3);
    expect(usersList.map((u) => u.id)).toEqual(['u-gv1', 'u-gv2']);

    const depts = [
      { id: 'khoa-cntt', ten_phong_ban: 'Khoa CNTT', loai_don_vi: 'khoa' },
      { id: 'bm-pm', ten_phong_ban: 'BM Phần mềm', loai_don_vi: 'bo_mon', don_vi_cha_id: 'khoa-cntt' },
    ];
    const scoped = filterUsersByDepartmentScope(usersList, depts, 'khoa-cntt', new Set(['khoa-cntt', 'bm-pm']));
    expect(scoped.map((u) => u.id)).toEqual(['u-gv1', 'u-gv2']);

    const todayStats = computeTodayAttendanceStats(
      [
        { id: 'l1', trang_thai: 'on_time', thoi_gian_vao: '2026-12-06T07:30:00Z' },
        { id: 'l2', trang_thai: 'late', thoi_gian_vao: '2026-12-06T07:55:00Z' },
      ],
      4
    );
    expect(todayStats).toEqual({
      present: 2,
      onTime: 1,
      late: 1,
      earlyLeave: 0,
      absent: 0,
      excused: 0,
      thieuCheckOut: 0,
      rate: 50,
    });

    const donut = computeDonutStats(
      [
        { id: 'l1', trang_thai: 'on_time' },
        { id: 'l2', trang_thai: 'absent' },
      ],
      'today',
      4
    );
    expect(donut.rate).toBe(25);
    expect(donut.absent).toBe(1);

    const fixedNow = new Date('2026-12-06T10:00:00');
    const trend = computeWeeklyTrend(
      [{ id: 't1', ngay_cong: toIsoDate(fixedNow), trang_thai: 'on_time' }],
      fixedNow
    );
    expect(trend).toHaveLength(7);
    expect(trend[6]).toMatchObject({ day: 'Hôm nay', present: 1, late: 0 });

    const punches = [
      {
        id: 'p1',
        thoi_gian_vao: '2026-12-06T07:30:00Z',
        luot_quet: [{ phuong_thuc: 'qr_code' }],
        nguoi_dung: { ho_ten: 'Trần Bình', ma_can_bo: 'GV09', don_vi_chinh: { ten_phong_ban: 'CNTT' } },
      },
      {
        id: 'p2',
        thoi_gian_vao: '2026-12-06T07:35:00Z',
        luot_quet: [{ phuong_thuc: 'face_ai' }],
        nguoi_dung: { ho_ten: 'Lê Minh', ma_can_bo: 'GV10', don_vi_chinh: { ten_phong_ban: 'Kinh tế' } },
      },
    ];
    expect(countPunchMethods(punches)).toEqual({ all: 2, face: 1, qr: 1, gps: 0 });
    expect(filterPunches(punches, 'qr_code', 'bình').map((p) => p.id)).toEqual(['p1']);

    // Ca qua đêm còn mở được ưu tiên khi hôm nay chưa check-in
    const currentShift = resolveMyCurrentRecord(
      [],
      [{ id: 'overnight-1', nguoi_dung_id: 'u-gv1', thoi_gian_vao: '2026-12-05T22:00:00Z', trang_thai: 'on_time' }],
      'u-gv1',
      true
    );
    expect(currentShift?.id).toBe('overnight-1');
  });
});

describe('Đợt 9 — Hook States (Loading / Error / Retry / Quyền UI / Không gọi API trùng)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
  });

  it('useTrangTongQuan: xử lý loading -> error -> retry và tôn trọng quyền cá nhân (không gọi API quản trị)', async () => {
    useAuthStore.setState({
      user: makeUser({ id: 'gv-1', vai_tro_chinh: 'giang_vien' }),
      token: 'fake-token',
      isAuthenticated: true,
    });

    const apiGetSpy = vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Network down'));
    vi.spyOn(attendanceApi, 'getCampusConfig').mockResolvedValue({ name: 'NTU', radiusMeters: 150 });
    const myHistorySpy = vi
      .spyOn(attendanceApi, 'getMyAttendanceHistory')
      .mockRejectedValue(new Error('SQL offline'));
    const adminHistorySpy = vi.spyOn(attendanceApi, 'getAttendanceHistory');
    const payrollSpy = vi.spyOn(payrollApi, 'getPayrollSummary');
    vi.spyOn(leaveRequestApi, 'getLeaveRequests').mockResolvedValue({ data: [] } as never);
    vi.spyOn(scheduleApi, 'getTodaySchedules').mockResolvedValue({ success: true, data: [] } as never);
    vi.spyOn(attendanceApi, 'getKhoiHomNay').mockResolvedValue({
      co_the_check_in: false,
      trang_thai: 'NO_SCHEDULE',
    });

    const { result } = renderHook(() => useTrangTongQuan());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Lỗi lõi từ backend -> loadError bật lên
    expect(result.current.loadError).toContain('Không thể tải dữ liệu từ máy chủ');
    // Quyền cá nhân: KHÔNG gọi /nguoi-dung, KHÔNG gọi payroll, KHÔNG gọi lịch sử toàn trường
    expect(apiGetSpy).not.toHaveBeenCalledWith(expect.stringContaining('/nguoi-dung'));
    expect(adminHistorySpy).not.toHaveBeenCalled();
    expect(payrollSpy).not.toHaveBeenCalled();
    // Hôm nay + 7 ngày -> gọi đúng 2 lần (không lặp)
    expect(myHistorySpy).toHaveBeenCalledTimes(2);
    expect(result.current.isPersonalView).toBe(true);

    // Retry thành công -> loadError tự xóa
    apiGetSpy.mockResolvedValue({ data: { data: [] } } as never);
    myHistorySpy.mockResolvedValue({
      records: [{ id: 'my-1', trang_thai: 'on_time', thoi_gian_vao: '2026-12-06T07:30:00Z' }],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    });

    await act(async () => {
      await result.current.fetchDashboardData({ silent: false });
    });

    expect(result.current.loadError).toBeNull();
    expect(result.current.todayAttendanceStats.present).toBe(1);
  });

  it('useKioskQrDong: tự động retry backoff khi lỗi sinh QR và hồi phục khi bấm tải lại', async () => {
    vi.spyOn(scheduleApi, 'getTodaySchedules').mockResolvedValue({
      success: true,
      data: [{ id: 's-1', phong_hoc: 'A201' } as never, { id: 's-2', phong_hoc: 'Zoom Online' } as never],
    } as never);

    const qrGenSpy = vi
      .spyOn(attendanceApi, 'generateQRCode')
      .mockRejectedValueOnce(new Error('Tạm mất kết nối'))
      .mockResolvedValueOnce({
        qrToken: 'QR_TOKEN_20S',
        expiresIn: 20,
        qrPayload: { room: 'A201' },
      });

    const { result } = renderHook(() =>
      useKioskQrDong({ active: true, allowKioskQrDisplay: true })
    );

    await waitFor(() => expect(result.current.availableRooms).toEqual(['A201']));
    expect(qrGenSpy).toHaveBeenCalledTimes(1);
    expect(result.current.dynamicQrData).toBeNull();

    // Bấm tạo mã mới (manual retry)
    await act(async () => {
      result.current.loadDynamicQr();
    });

    await waitFor(() => expect(result.current.dynamicQrData?.qrToken).toBe('QR_TOKEN_20S'));
    expect(result.current.qrCountdown).toBeGreaterThan(0);
    expect(result.current.dynamicQrData?.room).toBe('A201');
  });
});
