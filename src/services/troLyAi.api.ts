import { apiClient, ApiResponse } from './ketNoiApi';

export interface AIMode {
  id: 'hr_work' | 'research' | 'survey' | 'rag_doc' | 'general';
  name: string;
  description: string;
  icon?: string;
}

export interface AIProviderInfo {
  id: string;
  name: string;
  model: string;
  isConfigured: boolean;
  description: string;
}

export interface AIRagSource {
  documentId: string;
  title: string;
  page?: number | null;
  chunkIndex?: number;
  chunkCount?: number;
  score?: number;
}

export interface AIAttachmentMeta {
  type: 'image' | 'document';
  fileName: string;
  fileType?: string;
  mimeType?: string;
  size: number;
  charCount?: number;
  isScannedPdf?: boolean;
}

export interface AIDocumentChunk {
  id: string;
  thu_tu: number;
  noi_dung_chunk: string;
  so_tu: number;
}

export interface AIDocumentItem {
  id: string;
  tieu_de: string;
  ten_tep_goc: string;
  loai_tep: 'pdf' | 'docx' | 'doc' | 'txt' | 'md';
  mime_type?: string | null;
  kich_thuoc_byte: number;
  ma_bam_sha256?: string | null;
  pham_vi: 'ca_nhan' | 'toan_truong';
  tom_tat?: string | null;
  tong_ky_tu: number;
  tong_so_doan: number;
  phuong_thuc_trich_xuat?: 'text_parser' | 'gemini_ocr';
  mo_hinh_embedding?: string;
  trang_thai: 'dang_xu_ly' | 'san_sang' | 'loi';
  thong_bao_loi?: string | null;
  duong_dan?: string | null;
  tao_luc?: string;
  cap_nhat_luc?: string;
  nguoi_tai_id?: {
    id: string;
    ho_ten?: string;
    vai_tro_chinh?: string;
  } | string;
}

export interface AIDocumentDetail extends AIDocumentItem {
  xem_truoc_phan_doan?: AIDocumentChunk[];
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: string;
  provider?: string;
  model?: string;
  response_mode?: 'live_ai' | 'offline_mock';
  timestamp: string;
  isError?: boolean;
  sources?: AIRagSource[];
  fallbackErrors?: Array<{ provider: string; error: string }>;
  attachmentPreview?: {
    type: 'image' | 'document';
    name: string;
    imageUrl?: string;
    size?: number;
  };
}

export type AIRagMode = 'auto' | 'manual' | 'none';

export interface AIChatPayload {
  message: string;
  mode?: string;
  history?: Array<{ role: string; content: string }>;
  provider?: string;
  model?: string;
  documentIds?: string[];
  ragMode?: AIRagMode;
  useRag?: boolean;
  file?: File | null;
}

export interface AIStreamStatusEvent {
  stage: 'analyzing' | 'generating' | string;
  message?: string;
  mode?: string;
  ragMode?: AIRagMode;
  sourceCount?: number;
}

const SSE_FIRST_BYTE_TIMEOUT_MS = 25000;
const SSE_STREAM_IDLE_TIMEOUT_MS = 45000;
const SSE_STREAM_MAX_TIMEOUT_MS = 120000;

export interface AIChatResponseData {
  reply: string;
  mode: string;
  ragMode?: AIRagMode;
  modeMeta?: AIMode;
  provider: string;
  model: string;
  response_mode?: 'live_ai' | 'offline_mock';
  tokens?: number;
  sources?: AIRagSource[];
  attachmentMeta?: AIAttachmentMeta | null;
  fallbackErrors?: Array<{ provider: string; error: string }>;
}

const buildChatRequestPayload = (payload: AIChatPayload): FormData | Record<string, any> => {
  if (payload.file) {
    const formData = new FormData();
    formData.append('tin_nhan', payload.message || '');
    if (payload.mode) formData.append('che_do', payload.mode);
    if (payload.history) formData.append('lich_su', JSON.stringify(payload.history));
    if (payload.provider) formData.append('nha_cung_cap', payload.provider);
    if (payload.model) formData.append('mo_hinh', payload.model);
    if (payload.ragMode) formData.append('che_do_rag', payload.ragMode);
    if (payload.documentIds && payload.documentIds.length > 0) {
      formData.append('danh_sach_tai_lieu_id', JSON.stringify(payload.documentIds));
    }
    if (payload.useRag !== undefined) {
      formData.append('dung_rag', String(payload.useRag));
    }
    formData.append('file', payload.file);
    return formData;
  }

  return {
    tin_nhan: payload.message || '',
    ...(payload.mode ? { che_do: payload.mode } : {}),
    ...(payload.history ? { lich_su: payload.history } : {}),
    ...(payload.provider ? { nha_cung_cap: payload.provider } : {}),
    ...(payload.model ? { mo_hinh: payload.model } : {}),
    ...(payload.ragMode ? { che_do_rag: payload.ragMode } : {}),
    ...(payload.documentIds && payload.documentIds.length > 0
      ? { danh_sach_tai_lieu_id: payload.documentIds }
      : {}),
    ...(payload.useRag !== undefined ? { dung_rag: payload.useRag } : {}),
  };
};

export const aiApi = {
  chat: async (payload: AIChatPayload): Promise<ApiResponse<AIChatResponseData>> => {
    const body = buildChatRequestPayload(payload);
    if (body instanceof FormData) {
      const response = await apiClient.post<ApiResponse<AIChatResponseData>>('/tro-ly-ai/tro-chuyen', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });
      return response.data;
    }

    const response = await apiClient.post<ApiResponse<AIChatResponseData>>('/tro-ly-ai/tro-chuyen', body, {
      timeout: 45000,
    });
    return response.data;
  },

  chatStream: async (
    payload: AIChatPayload,
    handlers: {
      onChunk: (delta: string) => void;
      onStatus?: (status: AIStreamStatusEvent) => void;
      signal?: AbortSignal;
    }
  ): Promise<ApiResponse<AIChatResponseData>> => {
    const body = buildChatRequestPayload(payload);
    const baseURL = String(apiClient.defaults.baseURL || '/api').replace(/\/$/, '');
    const defaultAuth = apiClient.defaults.headers.common?.['Authorization'];
    const storedToken =
      typeof window !== 'undefined'
        ? sessionStorage.getItem('token') ||
          sessionStorage.getItem('accessToken') ||
          localStorage.getItem('token') ||
          localStorage.getItem('accessToken')
        : null;
    const authHeader =
      typeof defaultAuth === 'string' && defaultAuth.trim()
        ? defaultAuth
        : storedToken
          ? `Bearer ${storedToken}`
          : '';

    const headers: Record<string, string> = {};
    if (authHeader) headers['Authorization'] = authHeader;
    if (!(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const timeoutController = new AbortController();
    let firstByteTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      timeoutController.abort(new Error('Máy chủ AI không phản hồi (hết thời gian chờ kết nối ban đầu).'));
    }, SSE_FIRST_BYTE_TIMEOUT_MS);
    let streamIdleTimer: ReturnType<typeof setTimeout> | null = null;
    const maxTotalTimer = setTimeout(() => {
      timeoutController.abort(new Error('Yêu cầu tới Trợ lý AI vượt quá thời gian xử lý tối đa.'));
    }, SSE_STREAM_MAX_TIMEOUT_MS);

    const resetStreamIdleTimer = () => {
      if (streamIdleTimer) clearTimeout(streamIdleTimer);
      streamIdleTimer = setTimeout(() => {
        timeoutController.abort(new Error('Luồng phản hồi từ Trợ lý AI tạm ngưng quá lâu.'));
      }, SSE_STREAM_IDLE_TIMEOUT_MS);
    };

    const onExternalAbort = () => timeoutController.abort(handlers.signal?.reason);
    if (handlers.signal) {
      if (handlers.signal.aborted) {
        if (firstByteTimer) clearTimeout(firstByteTimer);
        clearTimeout(maxTotalTimer);
        timeoutController.abort(handlers.signal.reason);
      } else {
        handlers.signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      const response = await fetch(`${baseURL}/tro-ly-ai/tro-chuyen-stream`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: body instanceof FormData ? body : JSON.stringify(body),
        signal: timeoutController.signal,
      });
      if (firstByteTimer) {
        clearTimeout(firstByteTimer);
        firstByteTimer = null;
      }

      const contentType = response.headers.get('content-type') || '';
      if (response.status === 401 || response.status === 404) {
        // Fallback qua Axios để kích hoạt interceptor refresh-token (401) hoặc route JSON tương thích cũ (404)
        return aiApi.chat(payload);
      }
      if (response.ok && contentType.includes('application/json')) {
        return (await response.json()) as ApiResponse<AIChatResponseData>;
      }
      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.message || `Lỗi kết nối AI (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let finalResponse: ApiResponse<AIChatResponseData> | null = null;
      let streamError: Error | null = null;

      const handleSseBlock = (block: string) => {
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) return;
        let parsed: any = null;
        try {
          parsed = JSON.parse(dataLines.join('\n'));
        } catch {
          return;
        }

        if (eventName === 'status' && parsed && typeof parsed === 'object') {
          handlers.onStatus?.(parsed as AIStreamStatusEvent);
        } else if (eventName === 'chunk' && typeof parsed?.delta === 'string') {
          handlers.onChunk(parsed.delta);
        } else if (eventName === 'done') {
          finalResponse = parsed as ApiResponse<AIChatResponseData>;
        } else if (eventName === 'error') {
          streamError = new Error(parsed?.message || 'Có lỗi xảy ra khi nhận luồng phản hồi từ AI.');
        }
      };

      resetStreamIdleTimer();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        resetStreamIdleTimer();
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          handleSseBlock(block);
        }
        if (streamError) break;
      }

      buffer += decoder.decode();
      if (!streamError && buffer.trim()) {
        for (const block of buffer.split(/\r?\n\r?\n/)) {
          if (block.trim()) handleSseBlock(block);
        }
      }

      if (streamError) throw streamError;
      if (!finalResponse) {
        throw new Error('Luồng phản hồi từ Trợ lý AI bị ngắt trước khi hoàn tất.');
      }
      return finalResponse;
    } finally {
      if (firstByteTimer) clearTimeout(firstByteTimer);
      if (streamIdleTimer) clearTimeout(streamIdleTimer);
      clearTimeout(maxTotalTimer);
      if (handlers.signal) {
        handlers.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  },

  getProviders: async (): Promise<
    ApiResponse<{ defaultProvider: string; providers: AIProviderInfo[] }>
  > => {
    const response = await apiClient.get<
      ApiResponse<{ defaultProvider: string; providers: AIProviderInfo[] }>
    >('/tro-ly-ai/nha-cung-cap');
    return response.data;
  },

  getDocuments: async (): Promise<
    ApiResponse<{ documents: AIDocumentItem[]; canUploadSchoolWide: boolean }>
  > => {
    const response = await apiClient.get<
      ApiResponse<{ documents: AIDocumentItem[]; canUploadSchoolWide: boolean }>
    >('/tro-ly-ai/tai-lieu');
    return response.data;
  },

  uploadDocument: async (
    file: File,
    options?: { title?: string; scope?: 'ca_nhan' | 'toan_truong' }
  ): Promise<ApiResponse<AIDocumentItem>> => {
    const formData = new FormData();
    formData.append('file', file);
    if (options?.title?.trim()) formData.append('tieu_de', options.title.trim());
    if (options?.scope) formData.append('pham_vi', options.scope);

    const response = await apiClient.post<ApiResponse<AIDocumentItem>>('/tro-ly-ai/tai-lieu', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
    return response.data;
  },

  getDocumentDetail: async (id: string): Promise<ApiResponse<AIDocumentDetail>> => {
    const response = await apiClient.get<ApiResponse<AIDocumentDetail>>(`/tro-ly-ai/tai-lieu/${id}`);
    return response.data;
  },

  fetchDocumentBlob: async (
    id: string,
    inline = false
  ): Promise<{ blob: Blob; contentType: string }> => {
    try {
      const response = await apiClient.get<Blob>(`/tro-ly-ai/tai-lieu/${id}/tep`, {
        params: inline ? { xem: 1 } : undefined,
        responseType: 'blob',
        timeout: 60000,
      });
      return {
        blob: response.data,
        contentType: String(response.headers?.['content-type'] || response.data.type || 'application/octet-stream'),
      };
    } catch (err: any) {
      const errBlob = err?.response?.data;
      if (errBlob instanceof Blob) {
        try {
          const text = await errBlob.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) {
            throw new Error(parsed.message);
          }
        } catch (parseErr: any) {
          if (parseErr instanceof Error && parseErr.message && !parseErr.message.startsWith('Unexpected token')) {
            throw parseErr;
          }
        }
      }
      throw err;
    }
  },

  deleteDocument: async (
    id: string
  ): Promise<ApiResponse<{ deletedId: string; tieu_de: string }>> => {
    const response = await apiClient.delete<
      ApiResponse<{ deletedId: string; tieu_de: string }>
    >(`/tro-ly-ai/tai-lieu/${id}`);
    return response.data;
  },
};
