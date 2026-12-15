import React, { useState, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { aiApi, AIDocumentItem } from '@/services/troLyAi.api';

export interface UseTaiLieuRagTrongHopThoaiOptions {
  userId?: string;
}

/**
 * Custom hook chuyên trách quản lý Kho tài liệu RAG trong hộp thoại Trợ lý AI
 * (tải danh sách, nạp tài liệu có kiểm tra quyền/dung lượng, xóa và mở/tải tệp gốc)
 */
export function useTaiLieuRagTrongHopThoai({ userId }: UseTaiLieuRagTrongHopThoaiOptions) {
  const [ragDocuments, setRagDocuments] = useState<AIDocumentItem[]>([]);
  const [canUploadSchoolWide, setCanUploadSchoolWide] = useState(false);
  const [showRagPanel, setShowRagPanel] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isUploadingRag, setIsUploadingRag] = useState(false);
  const [ragUploadScope, setRagUploadScope] = useState<'ca_nhan' | 'toan_truong'>('toan_truong');
  const ragFileInputRef = useRef<HTMLInputElement>(null);

  const fetchRagDocuments = useCallback(async () => {
    if (!userId) return;
    setIsLoadingDocs(true);
    try {
      const docRes = await aiApi.getDocuments().catch(() => null);
      if (docRes?.success && docRes.data) {
        setRagDocuments(docRes.data.documents || []);
        setCanUploadSchoolWide(Boolean(docRes.data.canUploadSchoolWide));
      }
    } catch (err) {
      console.warn('Không thể tải dữ liệu tài liệu RAG:', err);
    } finally {
      setIsLoadingDocs(false);
    }
  }, [userId]);

  const resetRagDocuments = useCallback(() => {
    setRagDocuments([]);
  }, []);

  const handleUploadRagDocument = async (file: File) => {
    if (!canUploadSchoolWide) {
      toast.error('Chỉ Admin, Ban Giám hiệu hoặc cán bộ TCCB/Đào tạo mới có quyền nạp tài liệu vào Kho RAG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Tài liệu RAG tối đa 10MB.');
      return;
    }
    setIsUploadingRag(true);
    try {
      const res = await aiApi.uploadDocument(file, {
        scope: ragUploadScope,
      });
      if (res.success && res.data) {
        const isDuplicate = Boolean((res as { isDuplicate?: boolean }).isDuplicate);
        toast.success(
          isDuplicate
            ? res.message || `Tài liệu "${res.data.tieu_de}" đã có sẵn trong Kho RAG.`
            : `Đã nạp "${res.data.tieu_de}" (${res.data.tong_so_doan || 0} đoạn) vào Kho RAG!`
        );
        setRagDocuments((prev) => [res.data, ...prev.filter((d) => d.id !== res.data.id)]);
        setShowRagPanel(true);
      } else {
        throw new Error(res.message || 'Nạp tài liệu thất bại.');
      }
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(errorObj.response?.data?.message || errorObj.message || 'Không thể nạp tài liệu vào Kho RAG.');
    } finally {
      setIsUploadingRag(false);
      if (ragFileInputRef.current) ragFileInputRef.current.value = '';
    }
  };

  const handleDeleteRagDocument = async (docId: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Xóa tài liệu "${title}" khỏi kho AI RAG?`)) return;
    try {
      const res = await aiApi.deleteDocument(docId);
      if (res.success) {
        toast.success('Đã xóa tài liệu khỏi kho RAG.');
        setRagDocuments((prev) => prev.filter((d) => d.id !== docId));
      }
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(errorObj.response?.data?.message || errorObj.message || 'Không thể xóa tài liệu.');
    }
  };

  const handleOpenOrDownloadRagDoc = async (doc: AIDocumentItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const isPdf = String(doc.loai_tep || '').toLowerCase() === 'pdf';
    try {
      const { blob } = await aiApi.fetchDocumentBlob(doc.id, isPdf);
      const url = URL.createObjectURL(blob);
      if (isPdf) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = doc.ten_tep_goc || `${doc.tieu_de || 'tai-lieu'}.${doc.loai_tep || 'bin'}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(errorObj?.response?.data?.message || errorObj?.message || 'Không thể mở tệp tài liệu.');
    }
  };

  return {
    ragDocuments,
    canUploadSchoolWide,
    showRagPanel,
    setShowRagPanel,
    isLoadingDocs,
    isUploadingRag,
    ragUploadScope,
    setRagUploadScope,
    ragFileInputRef,
    fetchRagDocuments,
    resetRagDocuments,
    handleUploadRagDocument,
    handleDeleteRagDocument,
    handleOpenOrDownloadRagDoc,
  };
}
