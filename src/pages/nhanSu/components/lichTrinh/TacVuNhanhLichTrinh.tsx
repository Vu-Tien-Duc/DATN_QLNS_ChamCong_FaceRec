import React from 'react';
import { Eye, Edit, AlertTriangle, Trash2 } from 'lucide-react';
import { ScheduleItem } from '../../../../types/index';

interface LichTrinhQuickActionsProps {
  item: ScheduleItem;
  compact?: boolean;
  canModify: boolean;
  onOpenDetail: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenEdit: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onOpenException: (item: ScheduleItem, e?: React.MouseEvent) => void;
  onDelete: (id: string, e?: React.MouseEvent) => void;
}

export const LichTrinhQuickActions: React.FC<LichTrinhQuickActionsProps> = ({
  item,
  compact = false,
  canModify,
  onOpenDetail,
  onOpenEdit,
  onOpenException,
  onDelete,
}) => {
  const iconSize = compact ? 'w-3 h-3' : 'w-3.5 h-3.5';
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute top-1.5 right-1.5 z-20 hidden group-hover/card:flex items-center gap-0.5 bg-white/95 dark:bg-slate-900/95 rounded-lg p-0.5 shadow-md border border-slate-200 dark:border-slate-700 backdrop-blur-xs transition-all"
    >
      <button
        type="button"
        title="Xem chi tiết"
        onClick={(e) => onOpenDetail(item, e)}
        className="p-1 text-slate-500 hover:text-blue-600 rounded transition-colors"
      >
        <Eye className={iconSize} />
      </button>
      {canModify && (
        <>
          <button
            type="button"
            title="Sửa lịch"
            onClick={(e) => onOpenEdit(item, e)}
            className="p-1 text-slate-500 hover:text-blue-600 rounded transition-colors"
          >
            <Edit className={iconSize} />
          </button>
          <button
            type="button"
            title="Báo nghỉ / bù (Đổi ca)"
            onClick={(e) => onOpenException(item, e)}
            className="p-1 text-slate-500 hover:text-amber-600 rounded transition-colors"
          >
            <AlertTriangle className={iconSize} />
          </button>
          <button
            type="button"
            title="Xóa lịch"
            onClick={(e) => onDelete(item.id, e)}
            className="p-1 text-slate-500 hover:text-rose-600 rounded transition-colors"
          >
            <Trash2 className={iconSize} />
          </button>
        </>
      )}
    </div>
  );
};
