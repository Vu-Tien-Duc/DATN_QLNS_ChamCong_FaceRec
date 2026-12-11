import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Camera,
  Clock,
  Calendar,
  FileText,
  Users,
  Building2,
  DollarSign,
  BarChart3,
  Settings,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Sparkles,
  Layers,
  LogOut,
  X,
  CalendarDays,
} from 'lucide-react';
import { useAuthStore } from '../stores/useXacThucStore';
import { apiClient } from '../services/ketNoiApi';
import { useSocketEvent } from '../services/ketNoiSocket';
import { hasRole, canManageSubjects, canApproveLevel1, canApproveLeaveRequest } from '../utils/phanQuyen';
import { cameraManager } from '../utils/quanLyCamera';

interface SidebarProps {
  isMobileOpen: boolean;
  onMobileClose: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

interface NavChildItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  roles?: string[];
  excludeRoles?: string[];
  customCheck?: (user: any) => boolean;
}

interface SidebarEntry {
  id: string;
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  path?: string;
  badge?: string;
  roles?: string[];
  excludeRoles?: string[];
  customCheck?: (user: any) => boolean;
  children?: NavChildItem[];
}

interface NavSection {
  header: string;
  entries: SidebarEntry[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  isMobileOpen,
  onMobileClose,
  isCollapsed,
  onToggleCollapse,
}) => {
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const handleLogout = async () => {
    onMobileClose();
    await logout();
    navigate('/dang-nhap', { replace: true });
  };

  // Fetch real count of actionable pending leave requests from backend (khớp đúng thẩm quyền duyệt + cập nhật realtime)
  const fetchPendingLeave = useCallback(async () => {
    if (!user) {
      setPendingLeaveCount(null);
      return;
    }
    try {
      const res = await apiClient.get('/don-nghi-phep', {
        params: { trang_thai: 'pending' },
      });
      const raw = res.data?.data || res.data;
      const list: any[] = Array.isArray(raw) ? raw : raw?.items || raw?.leaveRequests || [];

      const isApprover = canApproveLevel1(user) || hasRole(user, ['admin', 'bgh', 'tccb']);
      if (isApprover) {
        // Chỉ đếm đúng các đơn đang chờ CHÍNH người dùng hiện tại xét duyệt
        setPendingLeaveCount(list.filter((item) => canApproveLeaveRequest(user, item)).length);
      } else {
        // Nhân sự thường / không có quyền duyệt: chỉ đếm đơn cá nhân đang chờ duyệt
        const myId = String(user.id || '').toLowerCase();
        setPendingLeaveCount(
          list.filter((item) => String(item?.nguoi_dung?.id || item?.nguoi_dung_id || '').toLowerCase() === myId).length
        );
      }
    } catch {
      // Quiet fail if user does not have permission or server is offline
    }
  }, [user]);

  useEffect(() => {
    fetchPendingLeave();
    const handleLocalRefresh = () => {
      fetchPendingLeave();
    };
    window.addEventListener('leave-requests:changed', handleLocalRefresh);
    return () => {
      window.removeEventListener('leave-requests:changed', handleLocalRefresh);
    };
  }, [fetchPendingLeave]);

  useSocketEvent('leave:status-changed', fetchPendingLeave);

  // Check if current user has access to a menu item based on allowed & excluded roles or custom predicate
  const hasRoleAccess = (
    allowedRoles?: string[],
    excludeRoles?: string[],
    customCheck?: (u: any) => boolean
  ): boolean => {
    if (customCheck) return customCheck(user);
    return hasRole(user, allowedRoles, excludeRoles);
  };

  // Cấu trúc phân nhóm chuẩn giao diện Flux (OVERVIEW, CHẤM CÔNG & NHÂN SỰ, ĐÀO TẠO & HỆ THỐNG)
  const navSections: NavSection[] = [
    {
      header: 'TỔNG QUAN',
      entries: [
        {
          id: 'dashboard',
          name: 'Bảng Điều Khiển',
          path: '/',
          icon: LayoutDashboard,
        },
        {
          id: 'face-kiosk',
          name: 'Điểm Danh AI & QR',
          path: '/diem-danh-khuon-mat',
          icon: Camera,
          excludeRoles: ['admin', 'bgh'],
        },
        {
          id: 'admin-qr-kiosk',
          name: 'Trạm QR Cửa Phòng',
          path: '/diem-danh-khuon-mat?tab=qr',
          icon: Camera,
          roles: ['admin'],
        },
      ],
    },
    {
      header: 'CHẤM CÔNG & NHÂN SỰ',
      entries: [
        {
          id: 'attendance-leave',
          name: 'Chấm công & Nghỉ phép',
          icon: Clock,
          badge: pendingLeaveCount && pendingLeaveCount > 0 ? String(pendingLeaveCount) : undefined,
          children: [
            {
              name: 'Chấm Công Cá Nhân',
              path: '/cham-cong-ca-nhan',
              icon: Clock,
              excludeRoles: ['admin', 'bgh'],
            },
            {
              name: 'Đăng Ký Face ID',
              path: '/dang-ky-khuon-mat',
              icon: Sparkles,
              roles: ['admin', 'bgh', 'tccb', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong'],
            },
            {
              name: 'Quản Lý Điểm Danh',
              path: '/quan-ly-cham-cong',
              icon: Layers,
              roles: ['admin', 'bgh', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong', 'tccb', 'ke_toan'],
            },
            {
              name: 'Đơn Nghỉ Phép',
              path: '/don-nghi-phep',
              icon: FileText,
              badge: pendingLeaveCount && pendingLeaveCount > 0 ? String(pendingLeaveCount) : undefined,
            },
          ],
        },
        {
          id: 'hr-org',
          name: 'Nhân sự & Tổ chức',
          icon: Users,
          children: [
            {
              name: 'Danh Sách Cán Bộ',
              path: '/nguoi-dung',
              icon: Users,
              roles: ['admin', 'bgh', 'tccb', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong'],
            },
            {
              name: 'Khoa & Phòng Ban',
              path: '/phong-ban',
              icon: Building2,
            },
          ],
        },
      ],
    },
    {
      header: 'ĐÀO TẠO & LỊCH TRÌNH',
      entries: [
        {
          id: 'schedule-training',
          name: 'Lịch & Giảng dạy',
          icon: Calendar,
          children: [
            { name: 'Thời Khóa Biểu & Lịch', path: '/lich-trinh', icon: Calendar },
            {
              name: 'Danh Mục Môn Học',
              path: '/mon-hoc',
              icon: BookOpen,
              customCheck: canManageSubjects,
            },
            {
              name: 'Ca Làm Việc & Giờ',
              path: '/ca-lam-viec',
              icon: Clock,
              roles: ['admin', 'bgh', 'dao_tao'],
            },
            {
              name: 'Lịch Nghỉ Lễ & Tết',
              path: '/ngay-nghi-le',
              icon: CalendarDays,
            },
          ],
        },
      ],
    },
    {
      header: 'TÀI CHÍNH & HỆ THỐNG',
      entries: [
        {
          id: 'finance-reports',
          name: 'Tài chính & Báo cáo',
          icon: DollarSign,
          children: [
            {
              name: 'Bảng Lương 2026',
              path: '/phieu-luong',
              icon: DollarSign,
            },
            {
              name: 'Báo Cáo & Thống Kê',
              path: '/bao-cao',
              icon: BarChart3,
              roles: [
                'admin',
                'bgh',
                'tccb',
                'ke_toan',
                'truong_khoa',
                'pho_khoa',
                'truong_bo_mon',
                'pho_bo_mon',
                'truong_phong',
                'pho_phong',
              ],
            },
          ],
        },
        {
          id: 'system-admin',
          name: 'Quản trị hệ thống',
          icon: Settings,
          children: [
            {
              name: 'Nhật Ký Kiểm Toán',
              path: '/nhat-ky-kiem-toan',
              icon: ShieldCheck,
              roles: ['admin', 'bgh'],
            },
            {
              name: 'Cấu Hình Tham Số',
              path: '/cai-dat',
              icon: Settings,
              roles: ['admin'],
            },
          ],
        },
      ],
    },
  ];

  // Tự động mở nhóm chứa trang đang truy cập
  useEffect(() => {
    navSections.forEach((sec) => {
      sec.entries.forEach((entry) => {
        if (entry.children?.some((child) => child.path === location.pathname)) {
          setExpandedGroups((prev) => (prev[entry.id] ? prev : { ...prev, [entry.id]: true }));
        }
      });
    });
  }, [location.pathname]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  // ─── Shared inner content (used by both desktop & mobile sidebar) ───────────
  const sidebarContent = (isMobile: boolean) => {
    const showCollapsed = isCollapsed && !isMobile;

    return (
      <>
        {/* ── Brand / Logo Header ── */}
        <div
          className={`h-16 shrink-0 border-b border-slate-100 dark:border-slate-800/80 relative flex items-center ${
            showCollapsed ? 'px-3 justify-center' : 'px-5 justify-between'
          }`}
        >
          {showCollapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-500 p-0.5 flex items-center justify-center shadow-md shadow-brand-500/20 hover:scale-105 transition-all cursor-pointer group"
              title="Mở rộng menu điều hướng"
            >
              <div className="w-full h-full rounded-[14px] bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden p-1.5">
                <img
                  src="/logo.png"
                  alt="Logo Trường Đại học Nguyễn Trãi"
                  className="w-full h-full object-contain group-hover:scale-110 transition-transform"
                />
              </div>
            </button>
          ) : (
            <>
              <div className="flex items-center gap-3 overflow-hidden min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 p-0.5 flex items-center justify-center shadow-sm shrink-0">
                  <div className="w-full h-full rounded-[10px] bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden p-1">
                    <img src="/logo.png" alt="Logo Trường Đại học Nguyễn Trãi" className="w-full h-full object-contain" />
                  </div>
                </div>

                <div
                  className="flex flex-col min-w-0"
                  title="Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự Goldeye"
                >
                  <span className="font-extrabold text-[15px] leading-tight tracking-tight text-slate-900 dark:text-white truncate">
                    Goldeye
                  </span>
                  <span className="text-[10.5px] font-semibold text-brand-600 dark:text-brand-400 truncate mt-0.5">
                    NTU • Chấm công AI
                  </span>
                </div>
              </div>

              {/* Close button for Mobile */}
              {isMobile && (
                <button
                  onClick={onMobileClose}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </>
          )}

          {/* Flux Style Toggle Button: Clean floating circle centered on right border */}
          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex absolute top-1/2 -translate-y-1/2 -right-3.5 z-50 w-7 h-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-brand-50/40 dark:hover:bg-slate-800 items-center justify-center shadow-sm hover:shadow-md transition-all cursor-pointer"
              title={showCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
            >
              {showCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.25]" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5 stroke-[2.25]" />
              )}
            </button>
          )}
        </div>

        {/* ── Navigation Menu List ── */}
        <nav
          className={`flex-1 overflow-y-auto no-scrollbar py-4 space-y-6 ${
            showCollapsed ? 'px-2' : 'px-3.5'
          }`}
        >
          {navSections.map((section, sIdx) => {
            // Lọc các entries có ít nhất 1 quyền truy cập hợp lệ
            const validEntries = section.entries.filter((entry) => {
              if (!entry.children) {
                return hasRoleAccess(entry.roles, entry.excludeRoles, entry.customCheck) && Boolean(entry.path);
              }
              return entry.children.some((child) => hasRoleAccess(child.roles, child.excludeRoles, child.customCheck));
            });

            if (validEntries.length === 0) return null;

            return (
              <div key={sIdx} className="space-y-1.5">
                {!showCollapsed && (
                  <div className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase select-none">
                    {section.header}
                  </div>
                )}

                {validEntries.map((entry) => {
                  const EntryIcon = entry.icon;

                  // Case 1: Mục 1 chạm (không có menu con)
                  if (!entry.children) {
                    if (!hasRoleAccess(entry.roles, entry.excludeRoles, entry.customCheck) || !entry.path) return null;
                    const isActive = location.pathname === entry.path;

                    return (
                      <NavLink
                        key={entry.id}
                        to={entry.path}
                        onClick={() => {
                          if (entry.path !== '/diem-danh-khuon-mat') {
                            cameraManager.stopAllStreams();
                          }
                          onMobileClose();
                        }}
                        title={showCollapsed ? entry.name : undefined}
                        className={`flex items-center transition-all group relative ${
                          showCollapsed
                            ? 'w-10 h-10 mx-auto justify-center rounded-xl'
                            : 'gap-3 px-3.5 py-2.5 rounded-xl text-[13px]'
                        } ${
                          isActive
                            ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-semibold shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white font-medium'
                        }`}
                      >
                        <EntryIcon
                          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                            isActive
                              ? 'text-brand-600 dark:text-brand-400'
                              : 'text-slate-400 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                          }`}
                        />

                        {!showCollapsed && (
                          <span className="truncate flex-1 tracking-tight">{entry.name}</span>
                        )}

                        {entry.badge && !showCollapsed && (
                          <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {entry.badge}
                          </span>
                        )}
                      </NavLink>
                    );
                  }

                  // Case 2: Nhóm cha có menu con
                  const visibleChildren = entry.children.filter((child) =>
                    hasRoleAccess(child.roles, child.excludeRoles, child.customCheck)
                  );
                  if (visibleChildren.length === 0) return null;

                  if (showCollapsed) {
                    return (
                      <div key={entry.id} className="space-y-1 pt-1">
                        {visibleChildren.map((child) => {
                          const ChildIcon = child.icon;
                          const isActive = location.pathname === child.path;
                          return (
                            <NavLink
                              key={child.path}
                              to={child.path}
                              onClick={() => {
                                if (child.path !== '/diem-danh-khuon-mat') {
                                  cameraManager.stopAllStreams();
                                }
                                onMobileClose();
                              }}
                              title={child.name}
                              className={`flex items-center w-10 h-10 mx-auto justify-center rounded-xl transition-all group relative ${
                                isActive
                                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-semibold shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
                              }`}
                            >
                              <ChildIcon
                                className={`w-[18px] h-[18px] shrink-0 ${
                                  isActive
                                    ? 'text-brand-600 dark:text-brand-400'
                                    : 'text-slate-400 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                                }`}
                              />
                            </NavLink>
                          );
                        })}
                      </div>
                    );
                  }

                  const hasActiveChild = visibleChildren.some((c) => location.pathname === c.path);
                  const isExpanded = Boolean(expandedGroups[entry.id]);

                  return (
                    <div key={entry.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => toggleGroup(entry.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] transition-all cursor-pointer group ${
                          hasActiveChild
                            ? 'text-slate-900 dark:text-white font-semibold bg-slate-100/70 dark:bg-slate-800/60'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white font-medium'
                        }`}
                      >
                        <EntryIcon
                          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                            hasActiveChild
                              ? 'text-brand-600 dark:text-brand-400'
                              : 'text-slate-400 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                          }`}
                        />
                        <span className="truncate flex-1 text-left tracking-tight">{entry.name}</span>

                        {entry.badge && (
                          <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {entry.badge}
                          </span>
                        )}

                        <ChevronLeft
                          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                            isExpanded ? '-rotate-90 text-slate-600 dark:text-slate-300' : 'rotate-0'
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="ml-4 pl-3.5 border-l border-slate-200/80 dark:border-slate-800 space-y-1 py-0.5">
                          {visibleChildren.map((child) => {
                            const ChildIcon = child.icon;
                            const isActive = location.pathname === child.path;

                            return (
                              <NavLink
                                key={child.path}
                                to={child.path}
                                onClick={() => {
                                  if (child.path !== '/diem-danh-khuon-mat') {
                                    cameraManager.stopAllStreams();
                                  }
                                  onMobileClose();
                                }}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-all group relative ${
                                  isActive
                                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-semibold shadow-xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
                                }`}
                              >
                                <ChildIcon
                                  className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                                    isActive
                                      ? 'text-brand-600 dark:text-brand-400'
                                      : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                                  }`}
                                />
                                <span className="truncate flex-1">{child.name}</span>

                                {child.badge && (
                                  <span className="w-4 h-4 rounded-full bg-brand-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                    {child.badge}
                                  </span>
                                )}
                              </NavLink>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* ── Compact System & Logout Footer ── */}
        <div className="shrink-0 p-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-850/60">
          {showCollapsed ? (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleLogout}
                className="w-10 h-10 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center transition-colors cursor-pointer"
                title="Đăng xuất tài khoản"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1 py-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                  Goldeye • QLNS &amp; Thị giác máy tính
                </span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
                title="Đăng xuất tài khoản"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <>
      {/* ── DESKTOP SIDEBAR ── */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-full relative bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 transition-[width] duration-300 ease-in-out z-40 ${
          isCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* ── MOBILE SIDEBAR ── */}
      <div
        className={`lg:hidden fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300 ${
          isMobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onMobileClose}
      />

      <aside
        className={`lg:hidden fixed top-0 left-0 bottom-0 z-50 w-72 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 shadow-2xl transition-transform duration-300 ease-in-out ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent(true)}
      </aside>
    </>
  );
};

export default Sidebar;
