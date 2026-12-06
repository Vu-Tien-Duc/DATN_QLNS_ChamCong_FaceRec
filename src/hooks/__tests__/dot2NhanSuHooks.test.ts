import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import toast from 'react-hot-toast';
import { userApi } from '@/services/nguoiDung.api';
import { scheduleApi } from '@/services/lichTrinh.api';
import { holidayApi } from '@/services/ngayNghiLe.api';
import { useBieuMauNguoiDung } from '../useBieuMauNguoiDung';
import { useBieuMauLichTrinh } from '../useBieuMauLichTrinh';
import { useBieuMauNgayNghiLe } from '../useBieuMauNgayNghiLe';
import type { DepartmentItem, ShiftItem, SubjectItem, UserProfile, ScheduleItem } from '@/types/index';

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/services/nguoiDung.api', () => ({
  userApi: {
    getUserById: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
  },
}));

vi.mock('@/services/lichTrinh.api', () => ({
  scheduleApi: {
    createSchedule: vi.fn(),
    updateSchedule: vi.fn(),
    deleteSchedule: vi.fn(),
    addException: vi.fn(),
  },
}));

vi.mock('@/services/ngayNghiLe.api', () => ({
  holidayApi: {
    createHoliday: vi.fn(),
    updateHoliday: vi.fn(),
    deleteHoliday: vi.fn(),
  },
}));

const mockPreventEvent = () => ({ preventDefault: vi.fn() }) as unknown as React.FormEvent;

const mockDepartments: DepartmentItem[] = [
  { id: 'dept-khoa-1', ten_phong_ban: 'Khoa CNTT', loai_don_vi: 'khoa' },
  { id: 'dept-pb-1', ten_phong_ban: 'Phòng Tổ chức Cán bộ', loai_don_vi: 'phong_ban' },
];

const mockAdminUser: UserProfile = {
  id: 'admin-1',
  ho_ten: 'Quản trị hệ thống',
  email: 'admin@test.vn',
  vai_tro_chinh: 'admin',
  don_vi_chinh_id: 'dept-khoa-1',
  kich_hoat: true,
  da_dang_ky_face: false,
};

const mockDeanUser: UserProfile = {
  id: 'dean-1',
  ho_ten: 'Trưởng Khoa CNTT',
  email: 'dean@test.vn',
  vai_tro_chinh: 'truong_khoa',
  don_vi_chinh_id: 'dept-khoa-1',
  kich_hoat: true,
  da_dang_ky_face: false,
};

const mockShifts: ShiftItem[] = [
  { id: 'shift-1', ten_ca: 'Ca Sáng (Tiết 1-5)', gio_bat_dau: '07:00', gio_ket_thuc: '11:30', nguong_di_muon_phut: 15 },
  { id: 'shift-admin', ten_ca: 'Ca Hành chính', gio_bat_dau: '08:00', gio_ket_thuc: '17:00', nguong_di_muon_phut: 15 },
];

const mockSubjects: SubjectItem[] = [
  { id: 'sub-1', ma_mon: 'CNTT01', ten_mon: 'Lập trình Web', so_tin_chi: 3, phong_ban_id: 'dept-khoa-1' },
];

const mockLecturers: UserProfile[] = [
  {
    id: 'gv-1',
    ho_ten: 'Nguyễn Văn A',
    email: 'gva@test.vn',
    ma_can_bo: 'GV001',
    vai_tro_chinh: 'giang_vien',
    don_vi_chinh_id: 'dept-khoa-1',
    kich_hoat: true,
    da_dang_ky_face: false,
  },
];

describe('Đợt 2 — Frontend Hook Tests: useBieuMauNguoiDung', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mở modal tạo mới với mã cán bộ đề xuất, giới hạn vai trò theo quyền và chặn submit khi thiếu dữ liệu', async () => {
    const fetchAllData = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useBieuMauNguoiDung({
        currentUser: mockDeanUser,
        usersCount: 3,
        departments: mockDepartments,
        isBghViewer: false,
        isTopAdminViewer: false,
        canCreateOrDelete: false,
        isUnitLeaderViewer: true,
        fetchAllData,
      })
    );

    expect(result.current.availableRoleOptions.map((r) => r.value)).toEqual(['giang_vien', 'nhan_vien']);

    act(() => {
      result.current.handleOpenCreateModal();
    });

    expect(result.current.isFormModalOpen).toBe(true);
    expect(result.current.formData.ma_can_bo).toBe('GV004');
    expect(result.current.formData.don_vi_chinh_id).toBe('dept-khoa-1');

    await act(async () => {
      await result.current.handleSubmitForm(mockPreventEvent());
    });

    expect(result.current.formValidationErrors.length).toBeGreaterThan(0);
    expect(userApi.createUser).not.toHaveBeenCalled();
  });

  it('gửi tạo mới nhân sự hợp lệ, đóng modal và gọi lại fetchAllData', async () => {
    const fetchAllData = vi.fn().mockResolvedValue(undefined);
    vi.mocked(userApi.createUser).mockResolvedValue({ success: true, data: {} } as any);

    const { result } = renderHook(() =>
      useBieuMauNguoiDung({
        currentUser: mockAdminUser,
        usersCount: 5,
        departments: mockDepartments,
        isBghViewer: false,
        isTopAdminViewer: true,
        canCreateOrDelete: true,
        isUnitLeaderViewer: false,
        fetchAllData,
      })
    );

    act(() => {
      result.current.handleOpenCreateModal();
    });

    act(() => {
      result.current.setFormData((prev) => ({
        ...prev,
        ho_ten: 'TS. Trần Thị B',
        email: 'TRANB@TEST.VN',
        ma_can_bo: 'gv006',
        don_vi_chinh_id: 'dept-khoa-1',
        mat_khau: 'Secret@123',
        so_dien_thoai: '0912345678',
        ngay_sinh: '1990-05-15',
        so_cccd: '012345678901',
        ngay_bat_dau_giang_day: '2018-09-01',
        dia_chi: 'Hà Nội',
      }));
    });

    await act(async () => {
      await result.current.handleSubmitForm(mockPreventEvent());
    });

    expect(userApi.createUser).toHaveBeenCalledTimes(1);
    const payload = vi.mocked(userApi.createUser).mock.calls[0][0];
    expect(payload.email).toBe('tranb@test.vn');
    expect(payload.ma_can_bo).toBe('GV006');
    expect(result.current.isFormModalOpen).toBe(false);
    expect(fetchAllData).toHaveBeenCalledTimes(1);
  });
});

describe('Đợt 2 — Frontend Hook Tests: useBieuMauLichTrinh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mở modal tạo lịch, nhận diện đúng yêu cầu môn học và xử lý lỗi xung đột 409', async () => {
    const loadSchedules = vi.fn().mockResolvedValue(undefined);
    vi.mocked(scheduleApi.createSchedule).mockRejectedValue({
      response: { status: 409, data: { message: 'Trùng phòng học A101' } },
    });

    const { result } = renderHook(() =>
      useBieuMauLichTrinh({
        user: mockAdminUser,
        isAdminOrDean: true,
        isGlobalTopAdmin: true,
        shifts: mockShifts,
        subjects: mockSubjects,
        lecturers: mockLecturers,
        departments: mockDepartments,
        getUserDepartmentName: () => 'Khoa CNTT',
        getSubjectDeptName: () => 'Khoa CNTT',
        loadSchedules,
      })
    );

    act(() => {
      result.current.openCreateModal(1, mockShifts[0], 'gv-1');
    });

    expect(result.current.isFormModalOpen).toBe(true);
    expect(result.current.isSubjectRequired).toBe(true);
    expect(result.current.isAdministrativeScheduleForm).toBe(false);

    // Chuyển sang Ca Hành chính -> không bắt buộc môn học
    act(() => {
      result.current.setFormData((prev) => ({ ...prev, ca_id: 'shift-admin' }));
    });
    expect(result.current.isAdministrativeScheduleForm).toBe(true);

    // Quay lại ca giảng dạy + điền đủ dữ liệu và kiểm tra lỗi 409 conflict
    act(() => {
      result.current.setFormData((prev) => ({
        ...prev,
        ca_id: 'shift-1',
        mon_hoc_id: 'sub-1',
        phong_hoc: 'Phòng A101',
        ten_lop: 'K23-CNTT',
        gio_bat_dau: '07:00',
        gio_ket_thuc: '09:30',
        tiet_bat_dau: 1,
        so_tiet: 3,
        ngay_bat_dau: '2026-09-07',
        ngay_ket_thuc: '2026-12-20',
        nam_hoc: '2026-2027',
        hoc_ky: 1,
      }));
    });

    await act(async () => {
      await result.current.handleFormSubmit(mockPreventEvent());
    });

    expect(scheduleApi.createSchedule).toHaveBeenCalledTimes(1);
    expect(result.current.conflictError).toBe('Trùng phòng học A101');
    expect(result.current.isFormModalOpen).toBe(true);
  });

  it('mở modal ngoại lệ và gửi ngoại lệ buổi học thành công', async () => {
    const loadSchedules = vi.fn().mockResolvedValue(undefined);
    vi.mocked(scheduleApi.addException).mockResolvedValue({ success: true } as any);

    const sampleSchedule: ScheduleItem = {
      id: 'sched-1',
      nguoi_dung_id: 'gv-1',
      ca_id: 'shift-1',
      mon_hoc_id: 'sub-1',
      thu_trong_tuan: 1,
      tiet_bat_dau: 1,
      so_tiet: 3,
      gio_bat_dau: '07:00',
      gio_ket_thuc: '09:30',
      phong_hoc: 'A101',
      ngay_bat_dau: '2026-09-07',
      ngay_ket_thuc: '2026-12-20',
      lap_lai_hang_tuan: true,
    };

    const { result } = renderHook(() =>
      useBieuMauLichTrinh({
        user: mockAdminUser,
        isAdminOrDean: true,
        isGlobalTopAdmin: true,
        shifts: mockShifts,
        subjects: mockSubjects,
        lecturers: mockLecturers,
        departments: mockDepartments,
        getUserDepartmentName: () => 'Khoa CNTT',
        getSubjectDeptName: () => 'Khoa CNTT',
        loadSchedules,
      })
    );

    act(() => {
      result.current.openExceptionModal(sampleSchedule);
    });

    expect(result.current.isExceptionModalOpen).toBe(true);

    act(() => {
      result.current.setExceptionData((prev) => ({
        ...prev,
        ngay: '2026-09-14',
        trang_thai: 'nghi',
        ly_do: 'Công tác',
      }));
    });

    await act(async () => {
      await result.current.handleExceptionSubmit(mockPreventEvent());
    });

    expect(scheduleApi.addException).toHaveBeenCalledTimes(1);
    expect(result.current.isExceptionModalOpen).toBe(false);
    expect(loadSchedules).toHaveBeenCalledTimes(1);
  });
});

describe('Đợt 2 — Frontend Hook Tests: useBieuMauNgayNghiLe', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('kiểm tra validate khoảng ngày, thêm mới, cập nhật và xóa ngày nghỉ lễ', async () => {
    const fetchHolidays = vi.fn().mockResolvedValue(undefined);
    vi.mocked(holidayApi.createHoliday).mockResolvedValue({} as any);
    vi.mocked(holidayApi.updateHoliday).mockResolvedValue({} as any);
    vi.mocked(holidayApi.deleteHoliday).mockResolvedValue({} as any);

    const { result } = renderHook(() => useBieuMauNgayNghiLe(fetchHolidays));

    act(() => {
      result.current.openAddModal();
    });
    expect(result.current.isAddModalOpen).toBe(true);

    // Chặn ngày bắt đầu > ngày kết thúc
    act(() => {
      result.current.setFormData({
        ten_ngay_le: 'Nghỉ lễ 2/9',
        ngay_bat_dau: '2026-09-05',
        ngay_ket_thuc: '2026-09-02',
        huong_luong: true,
        mo_ta: '',
      });
    });

    await act(async () => {
      await result.current.handleFormSubmit(mockPreventEvent());
    });
    expect(holidayApi.createHoliday).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();

    // Tạo mới hợp lệ
    act(() => {
      result.current.setFormData({
        ten_ngay_le: 'Quốc khánh 2/9',
        ngay_bat_dau: '2026-09-02',
        ngay_ket_thuc: '2026-09-03',
        huong_luong: true,
        mo_ta: 'Lễ quốc gia',
      });
    });

    await act(async () => {
      await result.current.handleFormSubmit(mockPreventEvent());
    });
    expect(holidayApi.createHoliday).toHaveBeenCalledTimes(1);
    expect(result.current.isAddModalOpen).toBe(false);
    expect(fetchHolidays).toHaveBeenCalledTimes(1);

    // Cập nhật & xóa kỳ nghỉ lễ
    act(() => {
      result.current.openEditModal({
        id: 'hol-1',
        ten_ngay_le: 'Quốc khánh 2/9',
        ngay_bat_dau: '2026-09-02',
        ngay_ket_thuc: '2026-09-03',
        nam: 2026,
        huong_luong: true,
        mo_ta: '',
      });
    });
    expect(result.current.isEditModalOpen).toBe(true);

    await act(async () => {
      await result.current.handleFormSubmit(mockPreventEvent());
    });
    expect(holidayApi.updateHoliday).toHaveBeenCalledWith('hol-1', expect.objectContaining({ ten_ngay_le: 'Quốc khánh 2/9' }));

    await act(async () => {
      await result.current.handleDeleteHoliday();
    });
    expect(holidayApi.deleteHoliday).toHaveBeenCalledWith('hol-1');
    expect(result.current.activeHoliday).toBeNull();
  });
});
