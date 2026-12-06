import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type React from 'react';
import { useTaiLieuRagTrongHopThoai } from '../useTaiLieuRagTrongHopThoai';
import { aiApi } from '@/services/troLyAi.api';
import toast from 'react-hot-toast';

vi.mock('@/services/troLyAi.api', () => ({
  aiApi: {
    getDocuments: vi.fn(),
    uploadDocument: vi.fn(),
    deleteDocument: vi.fn(),
    fetchDocumentBlob: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('useTaiLieuRagTrongHopThoai (Đợt 8)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tải danh sách tài liệu RAG và chặn nạp tài liệu khi không có quyền hoặc vượt quá 10MB', async () => {
    vi.mocked(aiApi.getDocuments).mockResolvedValueOnce({
      success: true,
      data: {
        documents: [
          {
            id: 'doc-1',
            tieu_de: 'Quy chế đào tạo',
            ten_tep_goc: 'quy_che.pdf',
            loai_tep: 'pdf',
            kich_thuoc_byte: 1024,
            pham_vi: 'toan_truong',
            trang_thai: 'san_sang',
            tong_so_doan: 4,
            tong_ky_tu: 3200,
            tao_luc: '2026-12-06T00:00:00Z',
          },
        ],
        canUploadSchoolWide: false,
      },
    });

    const { result } = renderHook(() => useTaiLieuRagTrongHopThoai({ userId: 'u-1' }));

    await act(async () => {
      await result.current.fetchRagDocuments();
    });

    expect(result.current.ragDocuments).toHaveLength(1);
    expect(result.current.canUploadSchoolWide).toBe(false);

    // Không có quyền quản trị -> không gọi API upload
    const smallFile = new File(['abc'], 'quy_che.txt', { type: 'text/plain' });
    await act(async () => {
      await result.current.handleUploadRagDocument(smallFile);
    });
    expect(aiApi.uploadDocument).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('quyền nạp tài liệu'));
  });

  it('nạp tài liệu hợp lệ, chặn tệp >10MB và xóa tài liệu khi xác nhận', async () => {
    vi.mocked(aiApi.getDocuments).mockResolvedValueOnce({
      success: true,
      data: {
        documents: [],
        canUploadSchoolWide: true,
      },
    });
    vi.mocked(aiApi.uploadDocument).mockResolvedValueOnce({
      success: true,
      data: {
        id: 'doc-2',
        tieu_de: 'Nội quy chấm công',
        ten_tep_goc: 'noi_quy.txt',
        loai_tep: 'txt',
        kich_thuoc_byte: 500,
        pham_vi: 'toan_truong',
        trang_thai: 'san_sang',
        tong_so_doan: 2,
        tong_ky_tu: 1600,
        tao_luc: '2026-12-06T00:00:00Z',
      },
    });
    vi.mocked(aiApi.deleteDocument).mockResolvedValueOnce({
      success: true,
      message: 'ok',
      data: { deletedId: 'doc-2', tieu_de: 'Nội quy chấm công' },
    });

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    const { result } = renderHook(() => useTaiLieuRagTrongHopThoai({ userId: 'admin-1' }));
    await act(async () => {
      await result.current.fetchRagDocuments();
    });
    expect(result.current.canUploadSchoolWide).toBe(true);

    // Chặn tệp > 10MB
    const bigFile = new File([new Uint8Array(10 * 1024 * 1024 + 5)], 'huge.pdf', { type: 'application/pdf' });
    await act(async () => {
      await result.current.handleUploadRagDocument(bigFile);
    });
    expect(aiApi.uploadDocument).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Tài liệu RAG tối đa 10MB.');

    // Upload hợp lệ
    const validFile = new File(['Nội dung quy chế'], 'noi_quy.txt', { type: 'text/plain' });
    await act(async () => {
      await result.current.handleUploadRagDocument(validFile);
    });
    expect(aiApi.uploadDocument).toHaveBeenCalledTimes(1);
    expect(result.current.ragDocuments).toHaveLength(1);
    expect(result.current.showRagPanel).toBe(true);

    // Xóa tài liệu
    const mockEvent = { stopPropagation: vi.fn() } as unknown as React.MouseEvent;
    await act(async () => {
      await result.current.handleDeleteRagDocument('doc-2', 'Nội quy chấm công', mockEvent);
    });
    expect(aiApi.deleteDocument).toHaveBeenCalledWith('doc-2');
    expect(result.current.ragDocuments).toHaveLength(0);

    confirmSpy.mockRestore();
  });
});
