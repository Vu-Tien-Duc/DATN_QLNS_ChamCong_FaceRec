// Tiện ích thẩm định và dọn dẹp an toàn phần đuôi nhật ký kiểm toán SHA-256 sau phiên test.
const GENESIS_HASH = '0'.repeat(64);

/**
 * Tạo predicate nhận diện bản ghi NhatKyKiemToan thuộc phiên test hiện tại.
 */
const createTestAuditOwnershipMatcher = ({
  testSessionId = '',
  userIds = [],
  targetIds = [],
} = {}) => {
  const userIdSet = new Set(userIds.filter(Boolean).map(String));
  const targetIdSet = new Set(targetIds.filter(Boolean).map(String));
  const sessionTag = String(testSessionId || '').trim();
  const expectedUaPrefix = sessionTag ? `NTU-IntegrationTest/${sessionTag}` : '';

  return (log) => {
    if (!log) return false;
    if (expectedUaPrefix && log.user_agent && String(log.user_agent).includes(expectedUaPrefix)) {
      return true;
    }
    if (log.doi_tuong_id && targetIdSet.has(String(log.doi_tuong_id))) {
      return true;
    }
    // Log nền hệ thống/Cron không mang session ID hoặc target ID sẽ được giữ lại (không suy đoán quyền sở hữu)
    if (log.loai_chu_the === 'system') {
      return false;
    }
    if (log.nguoi_thuc_hien_id && userIdSet.has(String(log.nguoi_thuc_hien_id))) {
      return true;
    }
    return false;
  };
};

/**
 * Lập kế hoạch xóa phần đuôi nhật ký kiểm toán sao cho tuyệt đối không:
 * - Xóa log có sẵn trước baseline hoặc log của tiến trình khác;
 * - Để sót bản ghi trung gian phía sau một bản ghi đã xóa (làm đứt chuỗi ma_bam_truoc);
 * - Dùng hooks:false khi chuỗi hash trước teardown vốn không hợp lệ hoặc bị đứt liên kết.
 */
const evaluateSafeAuditTailCleanup = ({
  baseline = null,
  tailLogs = [],
  isOwnedByTestSession,
  chainIntegrityBefore = { isValid: true, brokenChainCount: 0 },
} = {}) => {
  if (!chainIntegrityBefore?.isValid || Number(chainIntegrityBefore?.brokenChainCount || 0) > 0) {
    return {
      action: 'SKIPPED_INVALID_CHAIN_BEFORE',
      deleteIds: [],
      keptLogs: [...tailLogs],
      reason: 'Chuỗi băm SHA-256 trước teardown không toàn vẹn; giữ nguyên toàn bộ nhật ký để bảo toàn bằng chứng.',
    };
  }

  if (!Array.isArray(tailLogs) || tailLogs.length === 0) {
    return {
      action: 'NOOP_EMPTY_TAIL',
      deleteIds: [],
      keptLogs: [],
      reason: 'Không có bản ghi nhật ký mới phát sinh sau baseline.',
    };
  }

  let expectedPrevHash = baseline?.ma_bam_hien_tai || GENESIS_HASH;
  for (const log of tailLogs) {
    if ((log?.ma_bam_truoc || GENESIS_HASH) !== expectedPrevHash) {
      return {
        action: 'SKIPPED_BROKEN_TAIL_LINK',
        deleteIds: [],
        keptLogs: [...tailLogs],
        reason: 'Liên kết ma_bam_truoc ở phần đuôi không khớp bản ghi liền trước; từ chối xóa hàng loạt.',
      };
    }
    expectedPrevHash = log.ma_bam_hien_tai;
  }

  // Quét ngược từ cuối chuỗi: chỉ được phép xóa đoạn hậu tố liên tục thuộc phiên test hiện tại
  let suffixStart = tailLogs.length;
  for (let i = tailLogs.length - 1; i >= 0; i -= 1) {
    if (typeof isOwnedByTestSession === 'function' && isOwnedByTestSession(tailLogs[i])) {
      suffixStart = i;
    } else {
      break;
    }
  }

  const deletableSuffix = tailLogs.slice(suffixStart);
  const keptLogs = tailLogs.slice(0, suffixStart);
  const deleteIds = deletableSuffix.map((log) => log.id).filter(Boolean);

  if (deleteIds.length === 0) {
    return {
      action: 'KEPT_FOREIGN_TAIL',
      deleteIds: [],
      keptLogs,
      reason: 'Bản ghi cuối chuỗi không thuộc định danh phiên test; giữ nguyên toàn bộ phần đuôi để tránh gãy chuỗi hash.',
    };
  }

  if (keptLogs.length > 0) {
    return {
      action: 'PARTIAL_SUFFIX_DELETE_KEPT_PREFIX',
      deleteIds,
      keptLogs,
      reason: `Chỉ xóa ${deleteIds.length} bản ghi hậu tố liên tục thuộc phiên test; giữ nguyên ${keptLogs.length} bản ghi trước đó do có bản ghi ngoài phiên test chen giữa.`,
    };
  }

  return {
    action: 'DELETE_FULL_TEST_TAIL',
    deleteIds,
    keptLogs: [],
    reason: `Đoạn đuôi ${deleteIds.length} bản ghi liên tục khớp phiên test và giữ nguyên vẹn liên kết sau baseline.`,
  };
};

/**
 * Lập kế hoạch xóa NguoiDung và PhongBan theo đồ thị khóa ngoại khi có bản ghi NhatKyKiemToan được giữ lại.
 * Bảo đảm không xóa NguoiDung đang được keptLogs tham chiếu, không xóa HoSoCanBo/VaiTroNguoiDung/dữ liệu gắn với họ,
 * và không xóa PhongBan (bao gồm cả don_vi_cha_id) đang được user/vai trò được giữ lại tham chiếu.
 */
const protectDeptTreeAncestors = (seedDeptIds, trackedDeptSet, deptMetaById) => {
  const retained = new Set(Array.from(seedDeptIds).filter((id) => trackedDeptSet.has(String(id))).map(String));
  let changed = true;
  while (changed) {
    changed = false;
    for (const deptId of Array.from(retained)) {
      const deptMeta = deptMetaById.get(deptId);
      const parentId = deptMeta?.don_vi_cha_id ? String(deptMeta.don_vi_cha_id) : null;
      if (parentId && trackedDeptSet.has(parentId) && !retained.has(parentId)) {
        retained.add(parentId);
        changed = true;
      }
    }
  }
  return retained;
};

const buildTeardownDeletionPlan = ({
  keptLogs = [],
  userIds = [],
  deptIds = [],
  trackedUsersMeta = [],
  trackedDeptsMeta = [],
  externalReferencedDeptIds = [],
} = {}) => {
  const trackedUserSet = new Set(userIds.filter(Boolean).map(String));
  const trackedDeptSet = new Set(deptIds.filter(Boolean).map(String));

  const retainedUserIdSet = new Set();
  for (const log of keptLogs || []) {
    if (log?.nguoi_thuc_hien_id) {
      retainedUserIdSet.add(String(log.nguoi_thuc_hien_id));
    }
  }

  const userMetaById = new Map();
  for (const userMeta of trackedUsersMeta || []) {
    if (userMeta?.id) {
      userMetaById.set(String(userMeta.id), userMeta);
    }
  }

  const deptMetaById = new Map();
  for (const deptMeta of trackedDeptsMeta || []) {
    if (deptMeta?.id) {
      deptMetaById.set(String(deptMeta.id), deptMeta);
    }
  }

  const initialRetainedDepts = new Set(externalReferencedDeptIds.filter(Boolean).map(String));
  for (const retainedUserId of retainedUserIdSet) {
    const userMeta = userMetaById.get(retainedUserId);
    if (userMeta?.don_vi_chinh_id && trackedDeptSet.has(String(userMeta.don_vi_chinh_id))) {
      initialRetainedDepts.add(String(userMeta.don_vi_chinh_id));
    }
    const roleRows = Array.isArray(userMeta?.danh_sach_vai_tro) ? userMeta.danh_sach_vai_tro : [];
    for (const roleRow of roleRows) {
      if (roleRow?.don_vi_id && trackedDeptSet.has(String(roleRow.don_vi_id))) {
        initialRetainedDepts.add(String(roleRow.don_vi_id));
      }
    }
  }

  for (const deptMeta of deptMetaById.values()) {
    if (
      deptMeta?.truong_don_vi_id &&
      retainedUserIdSet.has(String(deptMeta.truong_don_vi_id)) &&
      trackedDeptSet.has(String(deptMeta.id))
    ) {
      initialRetainedDepts.add(String(deptMeta.id));
    }
  }

  // Giữ toàn bộ cây đơn vị cha (don_vi_cha_id) của mọi phòng ban được giữ lại
  const retainedDeptIdSet = protectDeptTreeAncestors(initialRetainedDepts, trackedDeptSet, deptMetaById);

  const retainedUserIds = Array.from(retainedUserIdSet).filter((id) => trackedUserSet.has(id));
  const deletableUserIds = userIds.map(String).filter((id) => !retainedUserIdSet.has(id));
  const initialDeletableDepts = deptIds.map(String).filter((id) => !retainedDeptIdSet.has(id));

  // Sắp xếp deletableDeptIds từ nút lá lên gốc (con xóa trước cha) để tránh lỗi FK_phong_ban_cha
  const orderedDeletableDeptIds = [];
  const remaining = new Set(initialDeletableDepts);
  while (remaining.size > 0) {
    const parentIdsStillPresent = new Set();
    for (const id of remaining) {
      const pId = deptMetaById.get(id)?.don_vi_cha_id ? String(deptMetaById.get(id).don_vi_cha_id) : null;
      if (pId && remaining.has(pId)) {
        parentIdsStillPresent.add(pId);
      }
    }
    const leaves = Array.from(remaining).filter((id) => !parentIdsStillPresent.has(id));
    if (leaves.length === 0) {
      // Nếu phát hiện chu trình tham chiếu bất thường, giữ nguyên thay vì đoán xóa gây lỗi FK
      for (const cyclicId of remaining) {
        retainedDeptIdSet.add(cyclicId);
      }
      break;
    }
    for (const leaf of leaves) {
      orderedDeletableDeptIds.push(leaf);
      remaining.delete(leaf);
    }
  }

  return {
    retainedUserIds,
    deletableUserIds,
    retainedDeptIds: Array.from(retainedDeptIdSet),
    deletableDeptIds: [...orderedDeletableDeptIds],
    orderedDeletableDeptIds,
  };
};

module.exports = {
  GENESIS_HASH,
  createTestAuditOwnershipMatcher,
  evaluateSafeAuditTailCleanup,
  buildTeardownDeletionPlan,
};
