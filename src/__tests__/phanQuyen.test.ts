import { describe, it, expect } from 'vitest';
import type { UserProfile } from '@/types';
import {
  normalizeRoleKey,
  getUserRoles,
  isAdmin,
  isSuperAdmin,
  hasRole,
  canPersonalCheckIn,
  canOperateAttendanceKiosk,
  canApproveLevel1,
} from '@/utils/phanQuyen';

const makeUser = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: 'u-1',
  ma_can_bo: 'CB001',
  ho_ten: 'Nguyễn Văn A',
  email: 'a@ntu.edu.vn',
  vai_tro_chinh: 'giang_vien',
  kich_hoat: true,
  da_dang_ky_face: false,
  ...overrides,
});

describe('Phân quyền UI (src/utils/phanQuyen.ts)', () => {
  it('chuẩn hóa vai trò về snake_case chữ thường', () => {
    expect(normalizeRoleKey('Truong Khoa')).toBe('truong_khoa');
    expect(normalizeRoleKey('GIANG-VIEN')).toBe('giang_vien');
    expect(normalizeRoleKey(undefined)).toBe('');
  });

  it('tách biệt đặc quyền admin (quản trị/kiosk, không tự chấm công) với giảng viên/nhân viên', () => {
    const admin = makeUser({ vai_tro_chinh: 'admin' });
    const dean = makeUser({ vai_tro_chinh: 'truong_khoa' });
    const lecturer = makeUser({ vai_tro_chinh: 'giang_vien' });
    const staff = makeUser({ vai_tro_chinh: 'nhan_vien' });

    expect(isAdmin(admin)).toBe(true);
    expect(isSuperAdmin(admin)).toBe(true);
    expect(canPersonalCheckIn(admin)).toBe(false);
    expect(canOperateAttendanceKiosk(admin)).toBe(true);

    expect(canPersonalCheckIn(dean)).toBe(true);
    expect(canOperateAttendanceKiosk(dean)).toBe(false);
    expect(canApproveLevel1(dean)).toBe(true);

    expect(canPersonalCheckIn(lecturer)).toBe(true);
    expect(canApproveLevel1(lecturer)).toBe(false);

    expect(canPersonalCheckIn(staff)).toBe(true);
    expect(canApproveLevel1(staff)).toBe(false);
  });

  it('hasRole ưu tiên kiểm tra excludeRoles trước allowedRoles', () => {
    const admin = makeUser({ vai_tro_chinh: 'admin' });
    expect(hasRole(admin, ['admin', 'giang_vien'], ['admin'])).toBe(false);
    expect(hasRole(admin, ['admin'])).toBe(true);
  });

  it('bỏ qua vai trò phụ đã hết hạn nhưng giữ vai trò phụ còn hạn', () => {
    const user = makeUser({
      vai_tro_chinh: 'giang_vien',
      danh_sach_vai_tro: [
        { ma_vai_tro: 'pho_khoa', tu_ngay: '2020-01-01', den_ngay: '2099-12-31', duoc_uy_quyen: true },
        { ma_vai_tro: 'admin', tu_ngay: '2020-01-01', den_ngay: '2021-01-01' },
      ],
    });

    const roles = getUserRoles(user);
    expect(roles.has('giang_vien')).toBe(true);
    expect(roles.has('pho_khoa')).toBe(true);
    expect(roles.has('admin')).toBe(false);
    expect(canApproveLevel1(user)).toBe(true);
  });
});
