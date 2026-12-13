import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import {
  auditLogApi,
  AuditLogItem,
  AuditLogPagination,
  IntegrityCheckResponse,
} from '@/services/nhatKyKiemToan.api';
import { exportAuditLogsExcel } from '@/pages/heThong/components/nhatKyKiemToan.helpers';
import { getPageCache, setPageCache } from '@/utils/boNhoDemTrang';

export function useTrangNhatKyKiemToan() {
  useAuthStore();

  // Data States (SWR: hiện ngay lần xem trước)
  const initialAuditKey = 'nhat-ky-kiem-toan:1:20:::::';
  const initialAuditSnap = getPageCache<{
    logs: AuditLogItem[];
    totalRecords: number;
    summaryCounts: { successCount: number; failedCount: number } | null;
    pagination: AuditLogPagination;
  }>(initialAuditKey);

  const [logs, setLogs] = useState<AuditLogItem[]>(() => initialAuditSnap?.logs ?? []);
  const [totalRecords, setTotalRecords] = useState<number>(() => initialAuditSnap?.totalRecords ?? 0);
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialAuditSnap);
  const [pagination, setPagination] = useState<AuditLogPagination>(
    () =>
      initialAuditSnap?.pagination ?? {
        page: 1,
        limit: 20,
        totalPages: 1,
        totalDocs: 0,
        hasNextPage: false,
        hasPrevPage: false,
      }
  );

  // Filter States
  const [keyword, setKeyword] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>(''); // '', 'success', 'failed'
  const [selectedTargetType, setSelectedTargetType] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [showDateFilters, setShowDateFilters] = useState<boolean>(false);
  const [pageSize, setPageSize] = useState<number>(20);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isIntegrityModalOpen, setIsIntegrityModalOpen] = useState<boolean>(false);
  const [integrityData, setIntegrityData] = useState<IntegrityCheckResponse | null>(null);
  const [isCheckingIntegrity, setIsCheckingIntegrity] = useState<boolean>(false);

  // Copy hash helper state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success('Đã sao chép vào bộ nhớ tạm!');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const [summaryCounts, setSummaryCounts] = useState<{ successCount: number; failedCount: number } | null>(
    () => initialAuditSnap?.summaryCounts ?? null
  );
  const fetchSeqRef = useRef(0);

  const fetchAuditLogs = useCallback(async () => {
    const reqSeq = ++fetchSeqRef.current;
    const auditCacheKey = `nhat-ky-kiem-toan:${currentPage}:${pageSize}:${keyword.trim()}:${selectedStatus}:${selectedTargetType}:${startDate}:${endDate}`;
    const cachedAudit = getPageCache<{
      logs: AuditLogItem[];
      totalRecords: number;
      summaryCounts: { successCount: number; failedCount: number } | null;
      pagination: AuditLogPagination;
    }>(auditCacheKey);

    if (cachedAudit) {
      setLogs(cachedAudit.logs);
      setTotalRecords(cachedAudit.totalRecords);
      setSummaryCounts(cachedAudit.summaryCounts);
      setPagination(cachedAudit.pagination);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    try {
      const params: any = {
        trang: currentPage,
        gioi_han: pageSize,
      };

      if (keyword.trim()) params.tim_kiem = keyword.trim();
      if (selectedStatus) params.ket_qua = selectedStatus;
      if (selectedTargetType) params.loai_doi_tuong = selectedTargetType;
      if (startDate) params.tu_ngay = startDate;
      if (endDate) params.den_ngay = endDate;

      const res = await auditLogApi.getAuditLogs(params);
      if (reqSeq !== fetchSeqRef.current) return;
      const nextLogs = res.logs || [];
      const nextTotal = res.totalRecords || 0;
      const nextSummary = res.summary
        ? { successCount: res.summary.successCount, failedCount: res.summary.failedCount }
        : null;
      setLogs(nextLogs);
      setTotalRecords(nextTotal);
      setSummaryCounts(nextSummary);
      setPagination(res.pagination);
      setPageCache(auditCacheKey, {
        logs: nextLogs,
        totalRecords: nextTotal,
        summaryCounts: nextSummary,
        pagination: res.pagination,
      });
    } catch (err: any) {
      if (reqSeq !== fetchSeqRef.current) return;
      console.error('Lỗi khi tải nhật ký kiểm toán:', err);
      if (!cachedAudit) {
        toast.error(err.response?.data?.message || 'Không thể tải nhật ký kiểm toán.');
      }
    } finally {
      if (reqSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentPage, pageSize, keyword, selectedStatus, selectedTargetType, startDate, endDate]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  const runIntegrityVerification = async () => {
    setIsCheckingIntegrity(true);
    try {
      const data = await auditLogApi.verifyIntegrity(1000);
      setIntegrityData(data);
      setIsIntegrityModalOpen(true);
      if (data.isValid) {
        toast.success('Đối soát chuỗi băm thành công: Dữ liệu kiểm toán an toàn 100%!');
      } else {
        toast.error('CẢNH BÁO: Phát hiện bất thường hoặc bản ghi bị can thiệp trái phép!');
      }
    } catch (err: any) {
      console.error('Lỗi khi đối soát toàn vẹn:', err);
      toast.error(err.response?.data?.message || 'Không thể thực hiện đối soát toàn vẹn.');
    } finally {
      setIsCheckingIntegrity(false);
    }
  };

  const kpis = useMemo(() => {
    let successCount = summaryCounts?.successCount ?? 0;
    let failedCount = summaryCounts?.failedCount ?? 0;

    if (!summaryCounts) {
      logs.forEach((log) => {
        const status = String(log.ket_qua || '').toLowerCase();
        if (status === 'success' || status === 'thanh_cong') successCount++;
        else if (status === 'failed' || status === 'that_bai') failedCount++;
      });
    }

    const denominator = summaryCounts ? totalRecords || 1 : logs.length || 1;
    const successRate = ((successCount / denominator) * 100).toFixed(1);

    return {
      totalRecords,
      successRate,
      successCount,
      failedCount,
    };
  }, [logs, totalRecords, summaryCounts]);

  const handleExportExcel = () => exportAuditLogsExcel(logs);

  return {
    logs,
    totalRecords,
    isLoading,
    pagination,
    keyword,
    setKeyword,
    selectedStatus,
    setSelectedStatus,
    selectedTargetType,
    setSelectedTargetType,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    showDateFilters,
    setShowDateFilters,
    pageSize,
    setPageSize,
    currentPage,
    setCurrentPage,
    selectedLog,
    setSelectedLog,
    isDetailModalOpen,
    setIsDetailModalOpen,
    isIntegrityModalOpen,
    setIsIntegrityModalOpen,
    integrityData,
    isCheckingIntegrity,
    copiedKey,
    copyToClipboard,
    fetchAuditLogs,
    runIntegrityVerification,
    kpis,
    handleExportExcel,
  };
}
