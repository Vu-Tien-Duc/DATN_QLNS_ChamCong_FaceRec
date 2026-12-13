import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  ROLES,
  ALL_ROLES,
  UNIT_LEADER_ROLES,
  GLOBAL_ADMIN_ROLES,
  normalizeRole,
  getActiveUserRoles,
  hasAnyActiveRole,
  isSystemAdminUser,
} = require('../utils/vaiTro.utils');
const {
  PERMISSIONS,
  getEffectivePermissions,
  hasPermission,
} = require('../config/permissions');

describe('RBAC & Vai trò chuẩn (vaiTro.utils + permissions)', () => {
  it('chuẩn hóa vai trò về chữ thường snake_case duy nhất', () => {
    expect(normalizeRole('  TRUONG KHOA ')).toBe('truong_khoa');
    expect(normalizeRole('giang-vien')).toBe('giang_vien');
    expect(normalizeRole('')).toBe('');
    expect(normalizeRole(null)).toBe('');

    for (const role of ALL_ROLES) {
      expect(role).toMatch(/^[a-z]+(_[a-z]+)*$/);
    }
    expect(UNIT_LEADER_ROLES).toContain(ROLES.TRUONG_KHOA);
    expect(GLOBAL_ADMIN_ROLES).toContain(ROLES.ADMIN);
  });

  it('tổng hợp vai trò chính và vai trò phụ còn hiệu lực theo ngày', () => {
    const user = {
      vai_tro_chinh: ROLES.GIANG_VIEN,
      danh_sach_vai_tro: [
        { ma_vai_tro: ROLES.TRUONG_BO_MON, tu_ngay: '2020-01-01', den_ngay: '2099-12-31' },
        { ma_vai_tro: ROLES.ADMIN, tu_ngay: '2020-01-01', den_ngay: '2021-01-01' }, // hết hạn
        { ma_vai_tro: ROLES.BGH, tu_ngay: '2098-01-01', den_ngay: '2099-12-31' }, // chưa tới hạn
      ],
    };

    const active = getActiveUserRoles(user);
    expect(active.has(ROLES.GIANG_VIEN)).toBe(true);
    expect(active.has(ROLES.TRUONG_BO_MON)).toBe(true);
    expect(active.has(ROLES.ADMIN)).toBe(false);
    expect(active.has(ROLES.BGH)).toBe(false);
    expect(isSystemAdminUser(user)).toBe(false);
    expect(hasAnyActiveRole(user, [ROLES.TRUONG_BO_MON])).toBe(true);
  });

  it('admin sở hữu đầy đủ tất cả quyền hệ thống', () => {
    const adminUser = { vai_tro_chinh: ROLES.ADMIN };
    const perms = getEffectivePermissions(adminUser);
    for (const perm of Object.values(PERMISSIONS)) {
      expect(perms.has(perm)).toBe(true);
    }
    expect(isSystemAdminUser(adminUser)).toBe(true);
  });

  it('truong_khoa có quyền duyệt cấp 1 và xem đơn vị nhưng không có quyền cấu hình hệ thống hay duyệt cấp 2', () => {
    const dean = { vai_tro_chinh: ROLES.TRUONG_KHOA };
    expect(hasPermission(dean, PERMISSIONS.DON_TU_DUYET_CAP_1)).toBe(true);
    expect(hasPermission(dean, PERMISSIONS.CONG_XEM_DON_VI)).toBe(true);
    expect(hasPermission(dean, PERMISSIONS.LICH_XEP_LICH)).toBe(true);
    expect(hasPermission(dean, PERMISSIONS.DON_TU_DUYET_CAP_2)).toBe(false);
    expect(hasPermission(dean, PERMISSIONS.HE_THONG_CAU_HINH)).toBe(false);
    expect(hasPermission(dean, PERMISSIONS.LUONG_LAP_BANG)).toBe(false);
  });

  it('giang_vien và nhan_vien chỉ có quyền cá nhân, không thể duyệt đơn hay quản lý nhân sự', () => {
    const lecturer = { vai_tro_chinh: ROLES.GIANG_VIEN };
    const staff = { vai_tro_chinh: ROLES.NHAN_VIEN };

    for (const u of [lecturer, staff]) {
      expect(hasPermission(u, PERMISSIONS.CONG_QUET_MAT)).toBe(true);
      expect(hasPermission(u, PERMISSIONS.CONG_XEM_BAN_THAN)).toBe(true);
      expect(hasPermission(u, PERMISSIONS.DON_TU_TAO)).toBe(true);
      expect(hasPermission(u, PERMISSIONS.DON_TU_DUYET_CAP_1)).toBe(false);
      expect(hasPermission(u, PERMISSIONS.NHAN_SU_QUAN_LY)).toBe(false);
      expect(hasPermission(u, PERMISSIONS.HE_THONG_CAU_HINH)).toBe(false);
    }
  });

  it('pho_khoa được ủy quyền (duoc_uy_quyen=true) tự động nhận quyền duyệt cấp 1 và xếp lịch', () => {
    const delegatedViceDean = {
      vai_tro_chinh: ROLES.GIANG_VIEN,
      danh_sach_vai_tro: [
        {
          ma_vai_tro: ROLES.PHO_KHOA,
          tu_ngay: '2020-01-01',
          den_ngay: '2099-12-31',
          duoc_uy_quyen: true,
        },
      ],
    };

    expect(hasPermission(delegatedViceDean, PERMISSIONS.DON_TU_DUYET_CAP_1)).toBe(true);
    expect(hasPermission(delegatedViceDean, PERMISSIONS.LICH_XEP_LICH)).toBe(true);
  });
});
