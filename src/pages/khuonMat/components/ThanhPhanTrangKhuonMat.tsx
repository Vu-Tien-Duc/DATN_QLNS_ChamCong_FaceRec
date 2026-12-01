import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { Portal } from '../../../components/chung/CongDichChuyen';

interface ThanhPhanTrangKhuonMatProps {
  totalFilteredCount: number;
  validCurrentPage: number;
  totalPages: number;
  pageSize: number;
  setPageSize: (size: number) => void;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  isPageSizeOpen: boolean;
  setIsPageSizeOpen: (open: boolean) => void;
  pageSizeMenuPos: { top: number; left: number; width: number; openUp: boolean };
  pageSizeTriggerRef: React.RefObject<HTMLButtonElement | null>;
  pageSizeMenuRef: React.RefObject<HTMLDivElement | null>;
  onTogglePageSizeMenu: () => void;
}

export const ThanhPhanTrangKhuonMat: React.FC<ThanhPhanTrangKhuonMatProps> = ({
  totalFilteredCount,
  validCurrentPage,
  totalPages,
  pageSize,
  setPageSize,
  setCurrentPage,
  isPageSizeOpen,
  setIsPageSizeOpen,
  pageSizeMenuPos,
  pageSizeTriggerRef,
  pageSizeMenuRef,
  onTogglePageSizeMenu,
}) => {
  if (totalFilteredCount <= 0) return null;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
      <div className="tabular-nums">
        Hiển thị{' '}
        <strong className="font-semibold text-slate-800 dark:text-white">
          {(validCurrentPage - 1) * pageSize + 1}
        </strong>
        –
        <strong className="font-semibold text-slate-800 dark:text-white">
          {Math.min(validCurrentPage * pageSize, totalFilteredCount)}
        </strong>{' '}
        /{' '}
        <strong className="font-semibold text-brand-600 dark:text-brand-400">
          {totalFilteredCount}
        </strong>{' '}
        nhân sự
      </div>

      <div className="flex items-center gap-2.5 flex-wrap justify-end">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Hiển thị:
          </span>
          <button
            ref={pageSizeTriggerRef}
            type="button"
            onClick={onTogglePageSizeMenu}
            aria-haspopup="listbox"
            aria-expanded={isPageSizeOpen}
            className={`h-7 w-[98px] inline-flex items-center justify-center gap-1 px-2 rounded-lg border text-xs font-semibold tabular-nums transition-all cursor-pointer select-none ${
              isPageSizeOpen
                ? 'bg-white dark:bg-slate-900 border-brand-500/80 text-brand-700 dark:text-brand-300 ring-2 ring-brand-500/10'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <span>{pageSize} / trang</span>
            <ChevronDown
              className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
                isPageSizeOpen
                  ? 'rotate-180 text-brand-600 dark:text-brand-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
          </button>

          {isPageSizeOpen && (
            <Portal>
              <div
                ref={pageSizeMenuRef}
                role="listbox"
                aria-label="Số nhân sự mỗi trang"
                style={{
                  position: 'fixed',
                  top: pageSizeMenuPos.top,
                  left: pageSizeMenuPos.left,
                  width: pageSizeMenuPos.width,
                  transform: pageSizeMenuPos.openUp ? 'translateY(-100%)' : undefined,
                }}
                className="z-[120] rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-lg shadow-slate-900/10 dark:shadow-black/40 p-1 space-y-0.5"
              >
                {[10, 20, 50].map((size) => {
                  const isSelected = pageSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setPageSize(size);
                        setCurrentPage(1);
                        setIsPageSizeOpen(false);
                      }}
                      className={`relative w-full h-7 flex items-center justify-center px-2 rounded-lg text-xs tabular-nums transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{size} / trang</span>
                      {isSelected && (
                        <Check className="w-3 h-3 text-brand-600 dark:text-brand-400 absolute right-1.5 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </Portal>
          )}
        </div>

        <span className="hidden sm:block h-4 w-px bg-slate-200/90 dark:bg-slate-700/80" />

        <div className="flex items-center gap-0.5">
          {totalPages > 3 && (
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              disabled={validCurrentPage <= 1}
              className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang đầu"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={validCurrentPage <= 1}
            className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Trang trước"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => {
              if (totalPages <= 7) return true;
              if (p === 1 || p === totalPages) return true;
              return Math.abs(p - validCurrentPage) <= 1;
            })
            .map((p, idx, arr) => {
              const prevP = arr[idx - 1];
              const hasGap = prevP && p - prevP > 1;

              return (
                <React.Fragment key={p}>
                  {hasGap && <span className="px-0.5 text-slate-400">...</span>}
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p)}
                    className={`min-w-[26px] h-7 px-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer flex items-center justify-center ${
                      p === validCurrentPage
                        ? 'bg-brand-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                </React.Fragment>
              );
            })}

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={validCurrentPage >= totalPages}
            className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Trang tiếp"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          {totalPages > 3 && (
            <button
              type="button"
              onClick={() => setCurrentPage(totalPages)}
              disabled={validCurrentPage >= totalPages}
              className="w-6 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang cuối"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
