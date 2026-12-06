import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import toast from 'react-hot-toast';
import { payrollApi } from '@/services/phieuLuong.api';
import { useThaoTacPhieuLuong } from '../useThaoTacPhieuLuong';

vi.mock('react-hot-toast', () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('@/services/phieuLuong.api', () => ({
  payrollApi: {
    generatePayroll: vi.fn(),
    lockPayroll: vi.fn(),
    unlockPayroll: vi.fn(),
    markPayrollPaid: vi.fn(),
    exportExcel: vi.fn(),
    exportPdf: vi.fn(),
  },
}));

describe('Đợt 6 — Frontend Hook: useThaoTacPhieuLuong', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gọi API tính lương, khóa kỳ, mở khóa (bắt buộc lý do) và đánh dấu đã chi trả đúng hợp đồng', async () => {
    const onMutatedSuccess = vi.fn();
    const { result } = renderHook(() =>
      useThaoTacPhieuLuong({
        selectedMonth: 11,
        selectedYear: 2026,
        selectedDepartment: 'dept-1',
        searchKeyword: '',
        summary: { da_khoa: false } as any,
        myPayroll: null,
        onMutatedSuccess,
      })
    );

    // 1. Khởi tạo bảng lương
    vi.mocked(payrollApi.generatePayroll).mockResolvedValueOnce({} as any);
    await act(async () => {
      await result.current.handleGeneratePayroll();
    });
    expect(payrollApi.generatePayroll).toHaveBeenCalledWith({
      thang: 11,
      nam: 2026,
      don_vi_id: 'dept-1',
    });
    expect(onMutatedSuccess).toHaveBeenCalledTimes(1);

    // 2. Khóa sổ bảng lương
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(payrollApi.lockPayroll).mockResolvedValueOnce({} as any);
    await act(async () => {
      await result.current.handleToggleLockPayroll();
    });
    expect(payrollApi.lockPayroll).toHaveBeenCalledWith({
      thang: 11,
      nam: 2026,
      don_vi_id: 'dept-1',
    });

    // 3. Mở khóa khi thiếu lý do -> chặn và hiện toast.error
    await act(async () => {
      await result.current.handleConfirmUnlock();
    });
    expect(payrollApi.unlockPayroll).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Vui lòng nhập lý do mở khóa sổ bảng lương');

    // 4. Mở khóa có lý do -> gọi unlockPayroll
    vi.mocked(payrollApi.unlockPayroll).mockResolvedValueOnce({} as any);
    act(() => {
      result.current.setUnlockReason('Điều chỉnh hệ số phụ cấp');
    });
    await act(async () => {
      await result.current.handleConfirmUnlock();
    });
    expect(payrollApi.unlockPayroll).toHaveBeenCalledWith({
      id: undefined,
      thang: 11,
      nam: 2026,
      don_vi_id: 'dept-1',
      ly_do: 'Điều chỉnh hệ số phụ cấp',
    });

    // 5. Đánh dấu đã chi trả cho 1 phiếu lương
    vi.mocked(payrollApi.markPayrollPaid).mockResolvedValueOnce({ thong_bao: 'OK' } as any);
    await act(async () => {
      await result.current.handleMarkPayrollPaid('slip-99');
    });
    expect(payrollApi.markPayrollPaid).toHaveBeenCalledWith({
      id: 'slip-99',
      thang: 11,
      nam: 2026,
      don_vi_id: undefined,
    });

    confirmSpy.mockRestore();
  });
});
