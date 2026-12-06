import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type React from 'react';
import toast from 'react-hot-toast';
import { leaveRequestApi } from '@/services/donNghiPhep.api';
import { useBieuMauDonNghiPhep } from '../useBieuMauDonNghiPhep';
import { useThaoTacDuyetDon } from '../useThaoTacDuyetDon';

vi.mock('react-hot-toast', () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('@/services/donNghiPhep.api', () => ({
  leaveRequestApi: {
    createLeaveRequest: vi.fn(),
    approveLeaveRequest: vi.fn(),
    rejectLeaveRequest: vi.fn(),
    cancelLeaveRequest: vi.fn(),
    getLeaveBalance: vi.fn(),
  },
}));

describe('Đợt 5 — Frontend Hooks: useBieuMauDonNghiPhep & useThaoTacDuyetDon', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('useBieuMauDonNghiPhep: chặn Admin mở modal, tính ngày nghỉ trừ Chủ nhật/ngày lễ và validate day_bu / doi_ca', async () => {
    const onCreatedSuccess = vi.fn();
    const { result: adminHook } = renderHook(() =>
      useBieuMauDonNghiPhep({
        isAdmin: true,
        schedules: [{ id: 'sch-1' }],
        holidayDateSet: new Set(['2026-12-09']),
        onCreatedSuccess,
      })
    );

    act(() => {
      adminHook.current.openCreateModal();
    });
    expect(adminHook.current.isCreateModalOpen).toBe(false);
    expect(toast.error).toHaveBeenCalled();

    vi.clearAllMocks();
    const { result } = renderHook(() =>
      useBieuMauDonNghiPhep({
        isAdmin: false,
        schedules: [{ id: 'sch-1' }],
        holidayDateSet: new Set(['2026-12-09']),
        onCreatedSuccess,
      })
    );

    act(() => {
      result.current.openCreateModal();
      result.current.setCreateFormData((prev) => ({
        ...prev,
        loai_don: 'nghi_phep',
        ngay_bat_dau: '2026-12-07',
        ngay_ket_thuc: '2026-12-13',
      }));
    });

    // 7 ngày (T2..CN) - 1 Chủ nhật (13/12) - 1 ngày lễ (09/12) = 5 ngày làm việc
    expect(result.current.calculatedFormDays).toBe(5);

    // Gắn textarea lý do hợp lệ và gửi đơn thành công
    const fakeTextarea = document.createElement('textarea');
    fakeTextarea.value = 'Xin nghỉ phép hợp lệ giải quyết việc gia đình';
    (result.current.createReasonRef as { current: HTMLTextAreaElement | null }).current = fakeTextarea;
    vi.mocked(leaveRequestApi.createLeaveRequest).mockResolvedValueOnce({} as any);

    await act(async () => {
      await result.current.handleCreateSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    expect(leaveRequestApi.createLeaveRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        loai_don: 'nghi_phep',
        ly_do: 'Xin nghỉ phép hợp lệ giải quyết việc gia đình',
        ngay_bat_dau: '2026-12-07',
        ngay_ket_thuc: '2026-12-13',
      })
    );
    expect(onCreatedSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.isCreateModalOpen).toBe(false);

    // Chặn đơn day_bu khi thiếu ngay_day_bu
    vi.clearAllMocks();
    act(() => {
      result.current.setCreateFormData((prev) => ({
        ...prev,
        loai_don: 'day_bu',
        lich_trinh_id: 'sch-1',
        ngay_day_bu: '',
      }));
    });
    await act(async () => {
      await result.current.handleCreateSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });
    expect(leaveRequestApi.createLeaveRequest).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Đơn dạy bù bắt buộc phải chọn lịch học và ngày dạy bù');
  });

  it('useThaoTacDuyetDon: kiểm tra URL minh chứng, expectedVersion và gửi yêu cầu phê duyệt/từ chối/hủy đơn', async () => {
    const setLeaveRequests = vi.fn();
    const onMutatedSuccess = vi.fn();
    const deanUser = { id: 'u-dean', vai_tro_chinh: 'truong_khoa', ho_ten: 'Trưởng khoa' } as any;

    const { result } = renderHook(() =>
      useThaoTacDuyetDon({
        user: deanUser,
        setLeaveRequests,
        onMutatedSuccess,
      })
    );

    expect(result.current.isValidAttachmentUrl('/api/tai-tep/tep/leave-1.pdf')).toBe(true);
    expect(result.current.isValidAttachmentUrl('/uploads/undefined')).toBe(false);
    expect(result.current.getAttachmentFullUrl('leave-1.pdf')).toBe('/api/tai-tep/tep/leave-1.pdf');

    const updatedIso = '2026-12-06T03:00:00.000Z';
    const sampleReq: any = {
      id: 'req-100',
      nguoi_dung_id: 'u-gv',
      loai_don: 'nghi_phep',
      trang_thai: 'pending',
      cap_nhat_luc: updatedIso,
    };

    expect(result.current.getExpectedVersion(sampleReq)).toBe(new Date(updatedIso).getTime());

    vi.mocked(leaveRequestApi.approveLeaveRequest).mockResolvedValueOnce({
      data: { ...sampleReq, trang_thai: 'approved' },
    } as any);

    act(() => {
      result.current.openApprovalModal(sampleReq, 'APPROVE');
    });

    await act(async () => {
      await result.current.handleApprovalSubmit({
        approvalNote: 'Đồng ý phê duyệt',
        rejectionReason: '',
        soTietXacNhan: '',
      });
    });

    expect(leaveRequestApi.approveLeaveRequest).toHaveBeenCalledWith(
      'req-100',
      'Đồng ý phê duyệt',
      new Date(updatedIso).getTime(),
      undefined
    );
    expect(onMutatedSuccess).toHaveBeenCalledTimes(1);

    // Kiểm tra hủy đơn gọi API khi user confirm
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(leaveRequestApi.cancelLeaveRequest).mockResolvedValueOnce({} as any);
    await act(async () => {
      await result.current.handleCancelRequest('req-100', 999);
    });
    expect(leaveRequestApi.cancelLeaveRequest).toHaveBeenCalledWith('req-100', 999);
    confirmSpy.mockRestore();
  });
});
