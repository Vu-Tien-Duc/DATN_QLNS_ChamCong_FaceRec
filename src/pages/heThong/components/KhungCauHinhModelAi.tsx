import React from 'react';
import { Bot, KeyRound, Loader2, Save, Eye, EyeOff } from 'lucide-react';
import { AIProviderInfo } from '../../../services/troLyAi.api';
import { Card, CardContent } from '../../../components/chung/TheThongTin';
import { Button } from '../../../components/chung/NutBam';

import { CustomSelect } from '@/components/chung/ChonTuyChinh';
interface KhungCauHinhModelAiProps {
  providers: AIProviderInfo[];
  defaultProvider: string;
  setDefaultProvider: (val: string) => void;
  geminiKey: string;
  setGeminiKey: (val: string) => void;
  geminiModel: string;
  setGeminiModel: (val: string) => void;
  groqKey: string;
  setGroqKey: (val: string) => void;
  groqModel: string;
  setGroqModel: (val: string) => void;
  deepseekKey: string;
  setDeepseekKey: (val: string) => void;
  deepseekModel: string;
  setDeepseekModel: (val: string) => void;
  configuredMasks: Record<string, string>;
  setDirtyKeys: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  pendingClearKeys: Record<string, boolean>;
  setPendingClearKeys: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  showKeys: boolean;
  loadingRevealKeys: boolean;
  savingAiConfig: boolean;
  onToggleShowKeys: () => void;
  getKeyInputValue: (
    keyName: 'GEMINI_API_KEY' | 'GROQ_API_KEY' | 'DEEPSEEK_API_KEY',
    typedValue: string
  ) => string;
  onSubmit: (e: React.FormEvent) => void;
}

export const KhungCauHinhModelAi: React.FC<KhungCauHinhModelAiProps> = ({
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
  onToggleShowKeys,
  getKeyInputValue,
  onSubmit,
}) => (
  <Card>
    <CardContent className="p-5">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Liên Kết Model AI &amp; Cấu Hình API Key
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quản lý kết nối Gemini, Groq, DeepSeek cho Trợ lý AI toàn trường
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingRevealKeys}
            onClick={onToggleShowKeys}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
              showKeys
                ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {loadingRevealKeys ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : showKeys ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>{showKeys ? 'Ẩn Key' : 'Hiện Key'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {providers.map((p) => (
            <div
              key={p.id}
              className={`p-2.5 rounded-xl border text-xs ${
                p.isConfigured
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-100">
                <span className="truncate">{p.name}</span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    p.isConfigured ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {p.model}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nhà cung cấp AI mặc định
            </label>
            <CustomSelect
              value={defaultProvider}
              onChange={(e) => setDefaultProvider(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="gemini">Google Gemini (Khuyên dùng - Hỗ trợ OCR Ảnh &amp; RAG)</option>
              <option value="groq">Groq Cloud (Llama 3.3 Tốc độ cao)</option>
              <option value="deepseek">DeepSeek AI</option>
              <option value="offline_mock">Offline CSDL Engine (Nội bộ)</option>
            </CustomSelect>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Google Gemini API Key
                </label>
                {configuredMasks.GEMINI_API_KEY && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingClearKeys((prev) => ({
                        ...prev,
                        GEMINI_API_KEY: !prev.GEMINI_API_KEY,
                      }))
                    }
                    className={`text-[10px] font-medium cursor-pointer ${
                      pendingClearKeys.GEMINI_API_KEY
                        ? 'text-amber-600 dark:text-amber-400 underline'
                        : 'text-rose-600 dark:text-rose-400 hover:underline'
                    }`}
                  >
                    {pendingClearKeys.GEMINI_API_KEY ? 'Hoàn tác xóa key' : 'Xóa key đã lưu'}
                  </button>
                )}
              </div>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showKeys ? 'text' : 'password'}
                  value={getKeyInputValue('GEMINI_API_KEY', geminiKey)}
                  disabled={Boolean(pendingClearKeys.GEMINI_API_KEY)}
                  onChange={(e) => {
                    setDirtyKeys((prev) => ({ ...prev, GEMINI_API_KEY: true }));
                    setGeminiKey(e.target.value);
                  }}
                  placeholder={
                    pendingClearKeys.GEMINI_API_KEY
                      ? 'Sẽ xóa key khi bấm Lưu...'
                      : 'AIzaSy... (Nhập API Key Gemini)'
                  }
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] disabled:opacity-50"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Model Gemini
              </label>
              <input
                type="text"
                list="gemini-model-suggestions"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                placeholder="gemini-3.5-flash-lite"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
              />
              <datalist id="gemini-model-suggestions">
                <option value="gemini-3.5-flash-lite" />
                <option value="gemini-3.6-flash" />
                <option value="gemini-2.5-flash" />
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Groq Cloud API Key
                </label>
                {configuredMasks.GROQ_API_KEY && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingClearKeys((prev) => ({
                        ...prev,
                        GROQ_API_KEY: !prev.GROQ_API_KEY,
                      }))
                    }
                    className={`text-[10px] font-medium cursor-pointer ${
                      pendingClearKeys.GROQ_API_KEY
                        ? 'text-amber-600 dark:text-amber-400 underline'
                        : 'text-rose-600 dark:text-rose-400 hover:underline'
                    }`}
                  >
                    {pendingClearKeys.GROQ_API_KEY ? 'Hoàn tác xóa key' : 'Xóa key đã lưu'}
                  </button>
                )}
              </div>
              <input
                type={showKeys ? 'text' : 'password'}
                value={getKeyInputValue('GROQ_API_KEY', groqKey)}
                disabled={Boolean(pendingClearKeys.GROQ_API_KEY)}
                onChange={(e) => {
                  setDirtyKeys((prev) => ({ ...prev, GROQ_API_KEY: true }));
                  setGroqKey(e.target.value);
                }}
                placeholder={
                  pendingClearKeys.GROQ_API_KEY
                    ? 'Sẽ xóa key khi bấm Lưu...'
                    : 'gsk_... (Tùy chọn)'
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Model Groq
              </label>
              <input
                type="text"
                value={groqModel}
                onChange={(e) => setGroqModel(e.target.value)}
                placeholder="llama-3.3-70b-versatile"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  DeepSeek API Key
                </label>
                {configuredMasks.DEEPSEEK_API_KEY && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingClearKeys((prev) => ({
                        ...prev,
                        DEEPSEEK_API_KEY: !prev.DEEPSEEK_API_KEY,
                      }))
                    }
                    className={`text-[10px] font-medium cursor-pointer ${
                      pendingClearKeys.DEEPSEEK_API_KEY
                        ? 'text-amber-600 dark:text-amber-400 underline'
                        : 'text-rose-600 dark:text-rose-400 hover:underline'
                    }`}
                  >
                    {pendingClearKeys.DEEPSEEK_API_KEY ? 'Hoàn tác xóa key' : 'Xóa key đã lưu'}
                  </button>
                )}
              </div>
              <input
                type={showKeys ? 'text' : 'password'}
                value={getKeyInputValue('DEEPSEEK_API_KEY', deepseekKey)}
                disabled={Boolean(pendingClearKeys.DEEPSEEK_API_KEY)}
                onChange={(e) => {
                  setDirtyKeys((prev) => ({ ...prev, DEEPSEEK_API_KEY: true }));
                  setDeepseekKey(e.target.value);
                }}
                placeholder={
                  pendingClearKeys.DEEPSEEK_API_KEY
                    ? 'Sẽ xóa key khi bấm Lưu...'
                    : 'sk-... (Tùy chọn)'
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Model DeepSeek
              </label>
              <input
                type="text"
                value={deepseekModel}
                onChange={(e) => setDeepseekModel(e.target.value)}
                placeholder="deepseek-chat"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            size="sm"
            disabled={savingAiConfig}
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            {savingAiConfig ? 'Đang lưu...' : 'Lưu Cấu Hình Model AI'}
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>
);
