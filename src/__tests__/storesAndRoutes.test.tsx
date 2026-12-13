import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { useAuthStore, clearAllAuthStorage } from '@/stores/useXacThucStore';
import { ProtectedRoute } from '@/routes/TuyenBaoVe';
import type { UserProfile } from '@/types';

const mockUser = (role: string): UserProfile => ({
  id: 'u-test-1',
  ma_can_bo: 'CB999',
  ho_ten: 'Trần Minh Khôi',
  email: 'khoi@ntu.edu.vn',
  vai_tro_chinh: role,
  kich_hoat: true,
  da_dang_ky_face: false,
});

describe('Auth Store & ProtectedRoute (TuyenBaoVe.tsx)', () => {
  beforeEach(() => {
    clearAllAuthStorage();
    useAuthStore.setState({
      user: null,
      token: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('chuyển hướng về /dang-nhap khi người dùng chưa đăng nhập', () => {
    render(
      <MemoryRouter initialEntries={['/bao-cao']}>
        <Routes>
          <Route path="/dang-nhap" element={<div>Trang Đăng Nhập</div>} />
          <Route
            path="/bao-cao"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <div>Nội Dung Bảo Mật</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Trang Đăng Nhập')).toBeTruthy();
    expect(screen.queryByText('Nội Dung Bảo Mật')).toBeNull();
  });

  it('hiển thị màn hình từ chối quyền khi vai trò không nằm trong allowedRoles', () => {
    useAuthStore.setState({
      user: mockUser('giang_vien'),
      token: 'fake-token',
      isAuthenticated: true,
    });

    render(
      <MemoryRouter initialEntries={['/cai-dat']}>
        <Routes>
          <Route
            path="/cai-dat"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <div>Cấu Hình Hệ Thống</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/Bạn Không Có Quyền Truy Cập Chức Năng Này/i)).toBeTruthy();
    expect(screen.queryByText('Cấu Hình Hệ Thống')).toBeNull();
  });

  it('render đầy đủ nội dung khi đã đăng nhập đúng vai trò được phép', () => {
    useAuthStore.setState({
      user: mockUser('truong_khoa'),
      token: 'fake-token',
      isAuthenticated: true,
    });

    render(
      <MemoryRouter initialEntries={['/duyet-don']}>
        <Routes>
          <Route
            path="/duyet-don"
            element={
              <ProtectedRoute allowedRoles={['admin', 'truong_khoa']}>
                <div>Bảng Duyệt Đơn Khoa</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Bảng Duyệt Đơn Khoa')).toBeTruthy();
  });
});
