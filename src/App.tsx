import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Login } from './pages/xacThuc/TrangDangNhap';
import { ProtectedRoute } from './components/xacThuc/TuyenBaoVe';
import { canManageSubjects } from './utils/phanQuyen';
import { useThemeStore } from './stores/useGiaoDienStore';
import { useAuthStore } from './stores/useXacThucStore';

const MainLayout = lazy(() => import('./components/boCuc/KhungChinh').then((m) => ({ default: m.MainLayout })));
const Dashboard = lazy(() => import('./pages/tongQuan/TrangTongQuan').then((m) => ({ default: m.Dashboard })));
const FaceAttendance = lazy(() => import('./pages/chamCong/TrangChamCongKhuonMat').then((m) => ({ default: m.FaceAttendance })));
const FaceRegistrationPage = lazy(() => import('./pages/khuonMat/TrangDangKyKhuonMat').then((m) => ({ default: m.FaceRegistrationPage })));
const Schedules = lazy(() => import('./pages/nhanSu/TrangLichTrinh').then((m) => ({ default: m.Schedules })));
const Users = lazy(() => import('./pages/nhanSu/TrangNguoiDung').then((m) => ({ default: m.Users })));
const Departments = lazy(() => import('./pages/nhanSu/TrangPhongBan').then((m) => ({ default: m.Departments })));
const LeaveRequests = lazy(() => import('./pages/donNghiPhep/TrangDonNghiPhep').then((m) => ({ default: m.LeaveRequests })));
const AttendanceMe = lazy(() => import('./pages/chamCong/TrangChamCongCaNhan').then((m) => ({ default: m.AttendanceMe })));
const AttendanceManage = lazy(() => import('./pages/chamCong/TrangQuanLyChamCong').then((m) => ({ default: m.AttendanceManage })));
const Payroll = lazy(() => import('./pages/tienLuong/TrangPhieuLuong').then((m) => ({ default: m.Payroll })));
const Reports = lazy(() => import('./pages/baoCao/TrangBaoCao').then((m) => ({ default: m.Reports })));
const Subjects = lazy(() => import('./pages/nhanSu/TrangMonHoc').then((m) => ({ default: m.Subjects })));
const Shifts = lazy(() => import('./pages/chamCong/TrangCaLamViec').then((m) => ({ default: m.Shifts })));
const Holidays = lazy(() => import('./pages/chamCong/TrangNgayNghiLe').then((m) => ({ default: m.Holidays })));
const AuditLogs = lazy(() => import('./pages/heThong/TrangNhatKyKiemToan').then((m) => ({ default: m.AuditLogs })));
const Settings = lazy(() => import('./pages/heThong/TrangCaiDatHeThong').then((m) => ({ default: m.Settings })));
const Profile = lazy(() => import('./pages/xacThuc/TrangHoSoCaNhan').then((m) => ({ default: m.Profile })));
const PublicLayout = lazy(() => import('./pages/congKhai/BoCucCongKhai').then((m) => ({ default: m.PublicLayout })));
const FacultyDirectory = lazy(() => import('./pages/congKhai/DanhBaGiangVien').then((m) => ({ default: m.FacultyDirectory })));
const FacultyDetail = lazy(() => import('./pages/congKhai/ChiTietGiangVien').then((m) => ({ default: m.FacultyDetail })));

const RouteFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
    <div className="w-8 h-8 rounded-full border-3 border-brand-500 border-t-transparent animate-spin" />
  </div>
);

export const App: React.FC = () => {
  const { isDark } = useThemeStore();
  const { fetchMe, user, token } = useAuthStore();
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

      <Suspense fallback={<RouteFallback />}>
        <Routes>
        {/* Tuyến Đăng nhập công khai */}
        <Route path="/dang-nhap" element={<Login />} />
        <Route path="/login" element={<Navigate to="/dang-nhap" replace />} />

        {/* Cổng Thông Tin & Danh Bạ Giảng Viên Công Khai */}
        <Route path="/giang-vien" element={<PublicLayout />}>
          <Route index element={<FacultyDirectory />} />
          <Route path=":id" element={<FacultyDetail />} />
        </Route>
        <Route path="/public-giangvien" element={<Navigate to="/giang-vien" replace />} />

        {/* Các tuyến được bảo vệ bởi ProtectedRoute */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <MainLayout key={user?.id || 'guest'} />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />

          {/* Chấm công & Sinh trắc học */}
          <Route
            path="diem-danh-khuon-mat"
            element={
              <ProtectedRoute>
                <FaceAttendance />
              </ProtectedRoute>
            }
          />
          <Route
            path="cham-cong-ca-nhan"
            element={
              <ProtectedRoute excludeRoles={['admin']}>
                <AttendanceMe />
              </ProtectedRoute>
            }
          />
          <Route
            path="quan-ly-cham-cong"
            element={
              <ProtectedRoute allowedRoles={['admin', 'bgh', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong', 'tccb', 'ke_toan']}>
                <AttendanceManage />
              </ProtectedRoute>
            }
          />

          {/* Hồ sơ, Đơn từ & Lịch trình */}
          <Route path="ho-so" element={<Profile />} />
          <Route path="don-nghi-phep" element={<LeaveRequests />} />
          <Route path="lich-trinh" element={<Schedules />} />

          {/* Nhân sự & Tổ chức */}
          <Route
            path="nguoi-dung"
            element={
              <ProtectedRoute
                allowedRoles={[
                  'admin',
                  'bgh',
                  'tccb',
                  'truong_khoa',
                  'pho_khoa',
                  'truong_bo_mon',
                  'pho_bo_mon',
                  'truong_phong',
                  'pho_phong',
                ]}
              >
                <Users />
              </ProtectedRoute>
            }
          />
          <Route path="phong-ban" element={<Departments />} />
          <Route
            path="mon-hoc"
            element={
              <ProtectedRoute customCheck={canManageSubjects}>
                <Subjects />
              </ProtectedRoute>
            }
          />

          {/* Tài chính Lương & Báo cáo */}
          <Route path="phieu-luong" element={<Payroll />} />
          <Route
            path="bao-cao"
            element={
              <ProtectedRoute
                allowedRoles={[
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
                ]}
              >
                <Reports />
              </ProtectedRoute>
            }
          />

          {/* Cấu hình & Quản trị hệ thống */}
          <Route
            path="dang-ky-khuon-mat"
            element={
              <ProtectedRoute allowedRoles={['admin', 'bgh', 'tccb', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong']}>
                <FaceRegistrationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="ca-lam-viec"
            element={
              <ProtectedRoute allowedRoles={['admin', 'bgh', 'dao_tao']}>
                <Shifts />
              </ProtectedRoute>
            }
          />
          <Route path="ngay-nghi-le" element={<Holidays />} />
          <Route
            path="nhat-ky-kiem-toan"
            element={
              <ProtectedRoute allowedRoles={['admin', 'bgh']}>
                <AuditLogs />
              </ProtectedRoute>
            }
          />
          <Route
            path="cai-dat"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <Settings />
              </ProtectedRoute>
            }
          />

          {/* Chuyển hướng tương thích ngược từ URL tiếng Anh cũ */}
          <Route path="face-attendance" element={<Navigate to="/diem-danh-khuon-mat" replace />} />
          <Route path="attendance-me" element={<Navigate to="/cham-cong-ca-nhan" replace />} />
          <Route path="attendance-manage" element={<Navigate to="/quan-ly-cham-cong" replace />} />
          <Route path="profile" element={<Navigate to="/ho-so" replace />} />
          <Route path="leave-requests" element={<Navigate to="/don-nghi-phep" replace />} />
          <Route path="schedules" element={<Navigate to="/lich-trinh" replace />} />
          <Route path="users" element={<Navigate to="/nguoi-dung" replace />} />
          <Route path="departments" element={<Navigate to="/phong-ban" replace />} />
          <Route path="subjects" element={<Navigate to="/mon-hoc" replace />} />
          <Route path="payroll" element={<Navigate to="/phieu-luong" replace />} />
          <Route path="reports" element={<Navigate to="/bao-cao" replace />} />
          <Route path="face-registration" element={<Navigate to="/dang-ky-khuon-mat" replace />} />
          <Route path="face-templates" element={<Navigate to="/dang-ky-khuon-mat" replace />} />
          <Route path="shifts" element={<Navigate to="/ca-lam-viec" replace />} />
          <Route path="holidays" element={<Navigate to="/ngay-nghi-le" replace />} />
          <Route path="audit-logs" element={<Navigate to="/nhat-ky-kiem-toan" replace />} />
          <Route path="settings" element={<Navigate to="/cai-dat" replace />} />

          {/* Fallback 404 */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
