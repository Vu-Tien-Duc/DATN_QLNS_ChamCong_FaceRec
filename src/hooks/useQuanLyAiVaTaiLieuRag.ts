import { useEffect, useState, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  aiApi,
  AIDocumentDetail,
  AIDocumentItem,
  AIProviderInfo,
} from '../services/troLyAi.api';
import { systemConfigApi } from '../services/cauHinhHeThong.api';

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

const isMaskedSecretValue = (val: string): boolean => {
  const trimmed = val.trim();
  return trimmed.length > 0 && (/^\*+$/.test(trimmed) || /\*{4}/.test(trimmed));
};

export function useQuanLyAiVaTaiLieuRag() {
  const [providers, setProviders] = useState<AIProviderInfo[]>([]);
  const [defaultProvider, setDefaultProvider] = useState('gemini');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-3.5-flash-lite');
  const [groqKey, setGroqKey] = useState('');
  const [groqModel, setGroqModel] = useState('llama-3.3-70b-versatile');
  const [deepseekKey, setDeepseekKey] = useState('');
  const [deepseekModel, setDeepseekModel] = useState('deepseek-chat');
  const [configuredMasks, setConfiguredMasks] = useState<Record<string, string>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<string, string>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Record<string, boolean>>({});
  const [pendingClearKeys, setPendingClearKeys] = useState<Record<string, boolean>>({});
  const [showKeys, setShowKeys] = useState(false);
  const [loadingRevealKeys, setLoadingRevealKeys] = useState(false);
  const [savingAiConfig, setSavingAiConfig] = useState(false);

  const [documents, setDocuments] = useState<AIDocumentItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadScope, setUploadScope] = useState<'toan_truong' | 'ca_nhan'>('toan_truong');
  const [selectedDocDetail, setSelectedDocDetail] = useState<AIDocumentDetail | null>(null);
  const [loadingDocDetail, setLoadingDocDetail] = useState(false);
  const [docModalTab, setDocModalTab] = useState<'preview' | 'chunks'>('preview');
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewTextContent, setPreviewTextContent] = useState<string | null>(null);
  const [loadingFilePreview, setLoadingFilePreview] = useState(false);
  const [previewFileError, setPreviewFileError] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const revokePreviewBlobUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewBlobUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      revokePreviewBlobUrl();
    };
  }, [revokePreviewBlobUrl]);

  const loadAiSettingsAndDocs = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const [provRes, cfgList, docRes] = await Promise.all([
        aiApi.getProviders().catch(() => null),
        systemConfigApi.getConfigs().catch(() => []),
        aiApi.getDocuments().catch(() => null),
      ]);

      if (provRes?.success && provRes.data) {
        setProviders(provRes.data.providers || []);
        if (provRes.data.defaultProvider) {
          setDefaultProvider(provRes.data.defaultProvider);
        }
      }

      const map: Record<string, string> = {};
      const masks: Record<string, string> = {};
      for (const item of cfgList) {
        const k = String(item.khoa_cau_hinh || '').toUpperCase();
        if (!k) continue;
        const valStr = item.gia_tri !== null && item.gia_tri !== undefined ? String(item.gia_tri) : '';
        map[k] = valStr;
        if (['GEMINI_API_KEY', 'GROQ_API_KEY', 'DEEPSEEK_API_KEY'].includes(k) && valStr) {
          masks[k] = valStr;
        }
      }
      setConfiguredMasks(masks);
      setRevealedKeys({});
      setDirtyKeys({});
      setPendingClearKeys({});
      setShowKeys(false);
      if (map.AI_DEFAULT_PROVIDER) setDefaultProvider(map.AI_DEFAULT_PROVIDER);
      if (map.GEMINI_MODEL) setGeminiModel(map.GEMINI_MODEL);
      if (map.GROQ_MODEL) setGroqModel(map.GROQ_MODEL);
      if (map.DEEPSEEK_MODEL) setDeepseekModel(map.DEEPSEEK_MODEL);
      setGeminiKey('');
      setGroqKey('');
      setDeepseekKey('');

      if (docRes?.success && docRes.data) {
        setDocuments(docRes.data.documents || []);
      }
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadAiSettingsAndDocs();
  }, [loadAiSettingsAndDocs]);

  const handleToggleShowKeys = async () => {
    if (showKeys) {
      setShowKeys(false);
      return;
    }
    setLoadingRevealKeys(true);
    try {
      const fullKeys = await systemConfigApi.revealAiKeys();
      setRevealedKeys(fullKeys || {});
      setShowKeys(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể tải giá trị API Key.');
    } finally {
      setLoadingRevealKeys(false);
    }
  };

  const getKeyInputValue = (
    keyName: 'GEMINI_API_KEY' | 'GROQ_API_KEY' | 'DEEPSEEK_API_KEY',
    typedValue: string
  ) => {
    if (pendingClearKeys[keyName]) return '';
    if (dirtyKeys[keyName]) return typedValue;
    const providerId =
      keyName === 'GEMINI_API_KEY' ? 'gemini' : keyName === 'GROQ_API_KEY' ? 'groq' : 'deepseek';
    const isEnvOrDbConfigured = Boolean(
      configuredMasks[keyName] || providers.find((p) => p.id === providerId)?.isConfigured
    );
    if (showKeys) {
      return revealedKeys[keyName] || '';
    }
    return isEnvOrDbConfigured ? '****************' : '';
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      (dirtyKeys.GEMINI_API_KEY && isMaskedSecretValue(geminiKey)) ||
      (dirtyKeys.GROQ_API_KEY && isMaskedSecretValue(groqKey)) ||
      (dirtyKeys.DEEPSEEK_API_KEY && isMaskedSecretValue(deepseekKey))
    ) {
      toast.error('Vui lòng nhập API Key thật mới hoặc bấm Xóa Key thay vì giữ chuỗi che dấu (****).');
      return;
    }

    setSavingAiConfig(true);
    try {
      const payload: Array<{ khoa_cau_hinh: string; gia_tri: string }> = [
        { khoa_cau_hinh: 'AI_DEFAULT_PROVIDER', gia_tri: defaultProvider },
        { khoa_cau_hinh: 'GEMINI_MODEL', gia_tri: geminiModel.trim() || 'gemini-3.5-flash-lite' },
        { khoa_cau_hinh: 'GROQ_MODEL', gia_tri: groqModel.trim() || 'llama-3.3-70b-versatile' },
        { khoa_cau_hinh: 'DEEPSEEK_MODEL', gia_tri: deepseekModel.trim() || 'deepseek-chat' },
      ];
      if (pendingClearKeys.GEMINI_API_KEY) {
        payload.push({ khoa_cau_hinh: 'GEMINI_API_KEY', gia_tri: '' });
      } else if (dirtyKeys.GEMINI_API_KEY && geminiKey.trim()) {
        payload.push({ khoa_cau_hinh: 'GEMINI_API_KEY', gia_tri: geminiKey.trim() });
      }
      if (pendingClearKeys.GROQ_API_KEY) {
        payload.push({ khoa_cau_hinh: 'GROQ_API_KEY', gia_tri: '' });
      } else if (dirtyKeys.GROQ_API_KEY && groqKey.trim()) {
        payload.push({ khoa_cau_hinh: 'GROQ_API_KEY', gia_tri: groqKey.trim() });
      }
      if (pendingClearKeys.DEEPSEEK_API_KEY) {
        payload.push({ khoa_cau_hinh: 'DEEPSEEK_API_KEY', gia_tri: '' });
      } else if (dirtyKeys.DEEPSEEK_API_KEY && deepseekKey.trim()) {
        payload.push({ khoa_cau_hinh: 'DEEPSEEK_API_KEY', gia_tri: deepseekKey.trim() });
      }

      await systemConfigApi.bulkUpdateConfigs(payload);
      await loadAiSettingsAndDocs();
      toast.success('Đã lưu cấu hình Model AI & API Key vào hệ thống!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Lưu cấu hình AI thất bại.');
    } finally {
      setSavingAiConfig(false);
    }
  };

  const handleUploadDocument = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Tài liệu RAG tối đa 10MB.');
      return;
    }
    setUploadingDoc(true);
    try {
      const res = await aiApi.uploadDocument(file, { scope: uploadScope });
      if (res.success && res.data) {
        const isDuplicate = Boolean((res as any).isDuplicate);
        setDocuments((prev) => [res.data, ...prev.filter((d) => d.id !== res.data.id)]);
        toast.success(
          isDuplicate
            ? res.message || `Tài liệu "${res.data.tieu_de}" đã có sẵn trong Kho tri thức RAG.`
            : `Đã nạp tài liệu "${res.data.tieu_de}" vào Kho tri thức RAG!`
        );
      } else {
        toast.error(res.message || 'Nạp tài liệu thất bại.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể tải tài liệu lên Kho RAG.');
    } finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const closeDocumentModal = useCallback(() => {
    revokePreviewBlobUrl();
    setPreviewTextContent(null);
    setPreviewFileError(null);
    setSelectedDocDetail(null);
  }, [revokePreviewBlobUrl]);

  const handleDownloadDocument = async (doc: AIDocumentItem) => {
    setDownloadingDocId(doc.id);
    try {
      const { blob } = await aiApi.fetchDocumentBlob(doc.id, false);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.ten_tep_goc || `${doc.tieu_de || 'tai-lieu'}.${doc.loai_tep || 'bin'}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể tải tệp tài liệu.');
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleDeleteDocument = async (doc: AIDocumentItem) => {
    if (!window.confirm(`Xóa tài liệu "${doc.tieu_de}" khỏi Kho tri thức RAG?`)) return;
    try {
      const res = await aiApi.deleteDocument(doc.id);
      if (res.success) {
        setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
        if (selectedDocDetail?.id === doc.id) closeDocumentModal();
        toast.success('Đã xóa tài liệu khỏi Kho tri thức RAG.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể xóa tài liệu.');
    }
  };

  const handleViewDocumentChunks = async (doc: AIDocumentItem) => {
    const docId = doc.id;
    const fileType = String(doc.loai_tep || '').toLowerCase();
    revokePreviewBlobUrl();
    setPreviewTextContent(null);
    setPreviewFileError(null);
    setDocModalTab('preview');
    setSelectedDocDetail(doc);
    setLoadingDocDetail(true);

    const detailPromise = aiApi
      .getDocumentDetail(docId)
      .then((res) => {
        if (res.success && res.data) {
          setSelectedDocDetail(res.data);
        }
      })
      .catch((err: any) => {
        toast.error(err?.response?.data?.message || 'Không thể tải chi tiết tài liệu.');
      })
      .finally(() => {
        setLoadingDocDetail(false);
      });

    if (fileType === 'pdf' || fileType === 'txt' || fileType === 'md') {
      setLoadingFilePreview(true);
      try {
        const { blob } = await aiApi.fetchDocumentBlob(docId, true);
        if (fileType === 'pdf') {
          const objectUrl = URL.createObjectURL(blob);
          previewUrlRef.current = objectUrl;
          setPreviewBlobUrl(objectUrl);
        } else {
          setPreviewTextContent(await blob.text());
        }
      } catch (err: any) {
        setPreviewFileError(err?.message || 'Không thể tải tệp gốc từ MinIO.');
      } finally {
        setLoadingFilePreview(false);
      }
    } else {
      setLoadingFilePreview(false);
    }

    await detailPromise;
  };

  return {
    providers,
    defaultProvider,
    setDefaultProvider,
    geminiKey,
    setGeminiKey,
    geminiModel,
    setGeminiModel,
    groqKey,
    setGroqKey,
    groqModel,
    setGroqModel,
    deepseekKey,
    setDeepseekKey,
    deepseekModel,
    setDeepseekModel,
    configuredMasks,
    setDirtyKeys,
    pendingClearKeys,
    setPendingClearKeys,
    showKeys,
    loadingRevealKeys,
    savingAiConfig,
    documents,
    loadingDocs,
    uploadingDoc,
    uploadScope,
    setUploadScope,
    selectedDocDetail,
    loadingDocDetail,
    docModalTab,
    setDocModalTab,
    previewBlobUrl,
    previewTextContent,
    loadingFilePreview,
    previewFileError,
    downloadingDocId,
    fileInputRef,
    handleToggleShowKeys,
    getKeyInputValue,
    handleSaveAiConfig,
    handleUploadDocument,
    closeDocumentModal,
    handleDownloadDocument,
    handleDeleteDocument,
    handleViewDocumentChunks,
  };
}
