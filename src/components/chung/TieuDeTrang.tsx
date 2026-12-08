import React from 'react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: string | React.ReactNode;
  badgeVariant?: 'brand' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate';
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
  children,
  className = '',
}) => {
  return (
    <div
      className={`pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 ${className}`}
      data-purpose="page-header"
    >
      <div className="min-w-0 flex-1">
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl leading-relaxed sm:truncate">
            {subtitle}
          </p>
        )}
      </div>

      {(actions || children) && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {actions}
          {children}
        </div>
      )}
    </div>
  );
};
