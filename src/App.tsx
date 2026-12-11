import React, { useEffect, useRef } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AppRoutes } from '@/routes/TuyenDuongUngDung';
import { useThemeStore } from '@/stores/useGiaoDienStore';
import { useAuthStore } from '@/stores/useXacThucStore';

export const App: React.FC = () => {
  const { isDark } = useThemeStore();
  const { fetchMe, token } = useAuthStore();
  const hasSyncedSessionRef = useRef(false);

  useEffect(() => {
    if (token && !hasSyncedSessionRef.current) {
      hasSyncedSessionRef.current = true;
      fetchMe();
    } else if (!token) {
      hasSyncedSessionRef.current = false;
    }
  }, [fetchMe, token]);

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: isDark ? '#1e293b' : '#ffffff',
            color: isDark ? '#f8fafc' : '#0f172a',
            border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
            borderRadius: '16px',
            fontSize: '13px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
          },
        }}
      />
      <AppRoutes />
    </BrowserRouter>
  );
};

export default App;
