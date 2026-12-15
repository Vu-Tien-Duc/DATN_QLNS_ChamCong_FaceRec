import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FORCE_LOGOUT_MESSAGE_KEY } from '../../services/ketNoiApi';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Info,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuthStore } from '../../stores/useXacThucStore';
import { ThemeToggle } from '../../components/chung/NutChuyenGiaoDien';
import { Button } from '../../components/chung/NutBam';
import { Badge } from '../../components/chung/NhanTrangThai';
import { ModalQuenMatKhau } from './components/ModalQuenMatKhau';

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  useEffect(() => {
    try {
      const forcedMsg = sessionStorage.getItem(FORCE_LOGOUT_MESSAGE_KEY);
      if (forcedMsg) {
        sessionStorage.removeItem(FORCE_LOGOUT_MESSAGE_KEY);
        setErrorMessage(forcedMsg);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const demoAccounts = [
    {
      role: 'Quản Trị Hệ Thống',
      name: 'ADMIN01 • Quản trị viên',
      email: 'ADMIN01',
      tag: 'Admin',
      variant: 'brand' as const,
    },
    {
      role: 'Ban Giám Hiệu',
      name: 'BGH01 • PGS.TS. Nguyễn Văn Hiệu',
      email: 'BGH01',
      tag: 'BGH',
      variant: 'purple' as const,
    },
    {
      role: 'Trưởng Khoa CNTT',
      name: 'TK_CNTT01 • TS. Trần Minh Tuấn',
      email: 'TK_CNTT01',
      tag: 'Trưởng khoa',
      variant: 'info' as const,
    },
    {
      role: 'Phó Khoa CNTT',
      name: 'PK_CNTT01 • TS. Nguyễn Hoàng Nam',
      email: 'PK_CNTT01',
      tag: 'Phó khoa',
      variant: 'info' as const,
    },
    {
      role: 'Trưởng Bộ Môn CNPM',
      name: 'TBM_CNPM01 • ThS. Phạm Minh Khang',
      email: 'TBM_CNPM01',
      tag: 'Trưởng BM',
      variant: 'warning' as const,
    },
    {
      role: 'Giảng Viên',
      name: 'GV_CNTT01 • Giảng viên',
      email: 'GV_CNTT01',
      tag: 'Giảng viên',
      variant: 'success' as const,
    },
    {
      role: 'Quản trị – Hành chính (TCCB)',
      name: 'TCCB01 • Lê Thị Hương',
      email: 'TCCB01',
      tag: 'TCCB',
      variant: 'neutral' as const,
    },
    {
      role: 'Phòng Đào Tạo',
      name: 'DAOTAO01 • Nguyễn Minh Anh',
      email: 'DAOTAO01',
      tag: 'Đào tạo',
      variant: 'neutral' as const,
    },
    {
      role: 'Kế Toán - Tài Chính',
      name: 'KT01 • Phạm Thu Hà',
      email: 'KT01',
      tag: 'Kế toán',
      variant: 'warning' as const,
    },
  ];

  const handleSelectDemo = async (demoEmail: string, autoSubmit = false) => {
    setEmail(demoEmail);
    setPassword('123456');
    setErrorMessage(null);

    if (autoSubmit) {
      const success = await login({ email: demoEmail, mat_khau: '123456' }, rememberMe);
      if (success) {
        navigate('/', { replace: true });
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim()) {
      setErrorMessage('Vui lòng nhập email hoặc mã cán bộ.');
      return;
    }
    if (!password) {
      setErrorMessage('Vui lòng nhập mật khẩu.');
      return;
    }

    const success = await login({ email: email.trim(), mat_khau: password }, rememberMe);
    if (success) {
      navigate('/', { replace: true });
    }
  };

  return (
    <div className="min-h-[100dvh] relative flex items-center justify-center px-4 py-8 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors selection:bg-brand-500 selection:text-white overflow-x-clip">
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-[36rem] h-[20rem] bg-brand-500/8 dark:bg-brand-500/12 rounded-full blur-3xl"
      />

      {/* Floating Theme Toggle */}
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      {/* Centered Minimal Login Card */}
      <main className="relative z-10 w-full max-w-xl flex flex-col items-center gap-5">
        <h1 className="text-center text-base sm:text-xl font-bold tracking-tight text-slate-800 dark:text-slate-100 leading-snug px-2">
          Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự{' '}
          <span className="text-brand-600 dark:text-brand-400">Goldeye</span>
        </h1>

        <div className="w-full max-w-[410px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.1)] dark:shadow-[0_12px_36px_-12px_rgba(0,0,0,0.5)] p-6 sm:p-8 space-y-6">
          {/* Brand Lockup */}
          <div
            className="flex flex-col items-center text-center gap-2.5"
            title="Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự Goldeye"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-800 p-2 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center">
              <img src="/logo.png" alt="Logo NTU" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                Goldeye
              </div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                NTU • Chấm công AI
              </p>
            </div>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Email hoặc mã cán bộ
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="text"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Nhập email hoặc mã cán bộ"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-brand-500 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Mật khẩu
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-brand-500 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="remember"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
              />
              <label
                htmlFor="remember"
                className="text-xs text-slate-600 dark:text-slate-400 select-none cursor-pointer"
              >
                Ghi nhớ đăng nhập
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full font-semibold"
            >
              Đăng nhập
            </Button>
          </form>

          {/* Collapsible Demo Accounts (Hidden by Default) */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowDemoAccounts((prev) => !prev)}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
            >
              <span>Tài khoản thử nghiệm</span>
              {showDemoAccounts ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showDemoAccounts && (
              <div className="mt-3 grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-0.5 custom-scrollbar">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleSelectDemo(acc.email)}
                    onDoubleClick={() => handleSelectDemo(acc.email, true)}
                    title="Nhấn để điền, nhấp đúp để đăng nhập ngay"
                    className={`px-3 py-2 rounded-xl text-left border transition-all text-xs flex items-center justify-between gap-2 cursor-pointer ${
                      email === acc.email
                        ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-300 dark:border-brand-700 text-brand-900 dark:text-brand-200 font-semibold'
                        : 'bg-slate-50/70 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-[11px] leading-tight">{acc.role}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{acc.name}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant={acc.variant} size="sm" className="whitespace-nowrap !text-[10px] !px-2 !py-0.5">
                        {acc.tag}
                      </Badge>
                      {email === acc.email && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectDemo(acc.email, true);
                          }}
                          className="p-1 rounded-md bg-brand-600 hover:bg-brand-700 text-white shrink-0"
                          title="Đăng nhập ngay"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <ModalQuenMatKhau
        isOpen={showForgotModal}
        defaultEmail={email}
        onClose={() => setShowForgotModal(false)}
      />
    </div>
  );
};
