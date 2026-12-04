import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-8 py-4 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <span>Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự</span>
      </div>
    </footer>
  );
};
