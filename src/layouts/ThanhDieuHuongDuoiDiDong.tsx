import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Calendar, Camera, FileText, Menu, Layers } from 'lucide-react';
import { useAuthStore } from '../stores/useXacThucStore';
import { canPersonalCheckIn } from '../utils/phanQuyen';

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const allowPersonalCheckIn = canPersonalCheckIn(user);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const centerTarget = allowPersonalCheckIn ? '/diem-danh-khuon-mat' : '/quan-ly-cham-cong';
  const centerLabel = allowPersonalCheckIn ? 'Điểm danh' : 'Chấm công';
  const CenterIcon = allowPersonalCheckIn ? Camera : Layers;
  const isCenterActive = isActive(centerTarget);

  return (
    <nav
      aria-label="Điều hướng chính di động"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 shadow-[0_-4px_16px_-4px_rgba(15,23,42,0.1)] pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
        {/* 1. Tổng quan */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 transition-colors cursor-pointer ${
            isActive('/')
              ? 'text-brand-600 dark:text-brand-400 font-bold'
              : 'text-slate-500 dark:text-slate-400 font-medium'
          }`}
        >
          <LayoutDashboard className="w-5 h-5 shrink-0" />
          <span className="text-[10px] leading-none">Tổng quan</span>
        </button>

        {/* 2. Lịch trình */}
        <button
          type="button"
          onClick={() => navigate('/lich-trinh')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 transition-colors cursor-pointer ${
            isActive('/lich-trinh')
              ? 'text-brand-600 dark:text-brand-400 font-bold'
              : 'text-slate-500 dark:text-slate-400 font-medium'
          }`}
        >
          <Calendar className="w-5 h-5 shrink-0" />
          <span className="text-[10px] leading-none">Lịch</span>
        </button>

        {/* 3. Nút trung tâm nổi bật (Điểm danh AI / Quản lý công) */}
        <button
          type="button"
          onClick={() => navigate(centerTarget)}
          className="flex flex-col items-center justify-center gap-1 py-1 cursor-pointer group"
        >
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-md transition-transform active:scale-95 ${
              isCenterActive
                ? 'bg-brand-700 text-white shadow-brand-600/30'
                : 'bg-brand-600 text-white shadow-brand-500/25 group-hover:bg-brand-700'
            }`}
          >
            <CenterIcon className="w-5 h-5 shrink-0" />
          </span>
          <span
            className={`text-[10px] leading-none ${
              isCenterActive
                ? 'text-brand-600 dark:text-brand-400 font-bold'
                : 'text-slate-600 dark:text-slate-300 font-semibold'
            }`}
          >
            {centerLabel}
          </span>
        </button>

        {/* 4. Đơn nghỉ phép */}
        <button
          type="button"
          onClick={() => navigate('/don-nghi-phep')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 transition-colors cursor-pointer ${
            isActive('/don-nghi-phep')
              ? 'text-brand-600 dark:text-brand-400 font-bold'
              : 'text-slate-500 dark:text-slate-400 font-medium'
          }`}
        >
          <FileText className="w-5 h-5 shrink-0" />
          <span className="text-[10px] leading-none">Đơn từ</span>
        </button>

        {/* 5. Mở toàn bộ menu Sidebar */}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-1 py-1.5 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 font-medium transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5 shrink-0" />
          <span className="text-[10px] leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
};

export default MobileBottomNav;
