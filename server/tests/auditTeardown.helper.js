// Tiện ích thẩm định và dọn dẹp an toàn phần đuôi nhật ký kiểm toán SHA-256 sau phiên test.
const { extractSessionIdFromUserAgent } = require('../utils/nguCanhKiemToan');

const GENESIS_HASH = '0'.repeat(64);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const canonicalKey = (val) => {
  if (val === null || val === undefined || val === '') return '';
  const str = String(val).trim();
  return UUID_REGEX.test(str) ? str.toLowerCase() : str;
};

const normalizeUuidForCompare = (val) => (val === null || val === undefined ? '' : String(val).trim().toLowerCase());

const followUniqueHashChain = (rows, startHash, excludedSet = new Set()) => {
  if (!startHash) return [];
  const byPrevHash = new Map();
  for (const row of rows) {
    if (!row || excludedSet.has(row)) continue;
    const prevHash = row.ma_bam_truoc || '';
    if (!prevHash) continue;
    if (!byPrevHash.has(prevHash)) byPrevHash.set(prevHash, []);
    byPrevHash.get(prevHash).push(row);
  }

  const ordered = [];
  const visited = new Set();
  let curHash = startHash;
  while (curHash) {
    const nextList = byPrevHash.get(curHash) || [];
    if (nextList.length !== 1) break;
    const nextRow = nextList[0];
    if (visited.has(nextRow)) break;
    visited.add(nextRow);
    ordered.push(nextRow);
    curHash = nextRow.ma_bam_hien_tai || null;
  }
  return ordered;
};

const hasStrongSessionOwnershipProof = (log, sessionTag) => {
  if (!log || !sessionTag) return false;
  if (log.user_agent) {
    const extracted = extractSessionIdFromUserAgent(String(log.user_agent));
    if (extracted && extracted === sessionTag) {
      return true;
    }
  }
  if (log.chi_tiet && typeof log.chi_tiet === 'object') {
    const metaSession = String(log.chi_tiet.testSessionId || '').trim();
    if (metaSession && metaSession === sessionTag) {
      return true;
    }
  }
  return false;
};

/**
 * Tạo predicate nhận diện bản ghi NhatKyKiemToan thuộc phiên test hiện tại.
 * - Bắt buộc có bằng chứng sở hữu phiên test đủ mạnh (`NTU-IntegrationTest/<sessionId>` hoặc `chi_tiet.testSessionId`).
 * - Log hệ thống (`loai_chu_the === 'system'`) không có tag phiên hợp lệ luôn được giữ lại.
 * - Tuyệt đối không xóa chỉ vì trùng riêng `nguoi_thuc_hien_id` hoặc `doi_tuong_id`.
 */
const createTestAuditOwnershipMatcher = ({
  testSessionId = '',
} = {}) => {
  const sessionTag = String(testSessionId || '').trim();

  return (log) => {
    if (!log) return false;
    if (hasStrongSessionOwnershipProof(log, sessionTag)) {
      return true;
    }
    if (log.loai_chu_the === 'system') {
      return false;
    }
    return false;
  };
};

/**
 * Cắt chính xác phần đuôi phát sinh sau `baseline`, ưu tiên lần theo chuỗi liên kết SHA-256
 * (`ma_bam_truoc` -> `ma_bam_hien_tai`) và chuẩn hóa UUID không phân biệt hoa/thường
 * để tránh lệch độ phân giải `DATETIME2(7)` vs `Date` mili-giây hoặc thứ tự ngẫu nhiên UUIDv4.
 */
const sliceAuditTailAfterBaseline = (rows = [], baseline = null) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [];
  }
  if (!baseline) {
    return [...rows];
  }

  const baseIdNorm = normalizeUuidForCompare(baseline.id);
  const baseHash = baseline.ma_bam_hien_tai || null;
  const baseTimeMs = baseline.thoi_diem ? new Date(baseline.thoi_diem).getTime() : null;
  const hasFiniteBaseTime = baseTimeMs !== null && Number.isFinite(baseTimeMs);

  let baselineIdx = -1;
  if (baseIdNorm) {
    baselineIdx = rows.findIndex((row) => row?.id && normalizeUuidForCompare(row.id) === baseIdNorm);
  }
  if (baselineIdx === -1 && baseHash) {
    baselineIdx = rows.findIndex((row) => row?.ma_bam_hien_tai && row.ma_bam_hien_tai === baseHash);
  }

  const baselineRowObj = baselineIdx !== -1 ? rows[baselineIdx] : null;
  const excludedSet = baselineRowObj ? new Set([baselineRowObj]) : new Set();

  if (baseHash) {
    const chainTail = followUniqueHashChain(rows, baseHash, excludedSet);
    if (chainTail.length > 0) {
      const chainSet = new Set(chainTail);
      const disconnectedAfter = rows.filter((row, idx) => {
        if (!row || excludedSet.has(row) || chainSet.has(row)) return false;
        if (baseIdNorm && row.id && normalizeUuidForCompare(row.id) === baseIdNorm) return false;
        if (hasFiniteBaseTime && row.thoi_diem) {
          const rMs = new Date(row.thoi_diem).getTime();
          if (Number.isFinite(rMs)) return rMs > baseTimeMs;
        }
        return baselineIdx !== -1 && idx > baselineIdx;
      });
      return disconnectedAfter.length > 0 ? [...chainTail, ...disconnectedAfter] : chainTail;
    }
  }

  if (baselineIdx !== -1) {
    return rows.slice(baselineIdx + 1);
  }

  if (!hasFiniteBaseTime) {
    return [...rows];
  }

  // Fallback cuối cùng khi baseline lẫn mọi liên kết trực tiếp đều không nằm trong rows:
  // Chỉ giữ bản ghi có timestamp lớn hơn hẳn baseTimeMs (không so sánh từ điển UUIDv4 ở cùng ms).
  return rows.filter((row) => {
    if (!row?.thoi_diem) return false;
    if (baseIdNorm && row.id && normalizeUuidForCompare(row.id) === baseIdNorm) return false;
    const rowTimeMs = new Date(row.thoi_diem).getTime();
    return Number.isFinite(rowTimeMs) && rowTimeMs > baseTimeMs;
  });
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

const peelDeptLeavesAndFindCycle = (deptKeys, retainedDeptSet, deptMetaById) => {
  const orderedLeaves = [];
  const remaining = new Set(deptKeys.filter((k) => k && !retainedDeptSet.has(k)));
  while (remaining.size > 0) {
    const parentIdsStillPresent = new Set();
    for (const id of remaining) {
      const pRaw = deptMetaById.get(id)?.don_vi_cha_id;
      const pId = pRaw ? canonicalKey(pRaw) : null;
      if (pId && remaining.has(pId)) {
        parentIdsStillPresent.add(pId);
      }
    }
    const leaves = Array.from(remaining).filter((id) => !parentIdsStillPresent.has(id));
    if (leaves.length === 0) {
      return { orderedLeaves, cyclicKeys: Array.from(remaining) };
    }
    for (const leaf of leaves) {
      orderedLeaves.push(leaf);
      remaining.delete(leaf);
    }
  }
  return { orderedLeaves, cyclicKeys: [] };
};

const toIdSet = (list) => new Set((list || []).filter(Boolean).map(canonicalKey));

/**
 * Lập kế hoạch bảo toàn theo đồ thị tham chiếu FK (Fixed-Point Retention Closure):
 * - Bắt đầu từ user có log được giữ lại + user ngoài cleanup (API user / seed user) + bản ghi ngoài cleanup;
 * - Lan truyền bảo vệ qua mọi khóa ngoại (kể cả cross-user FK NOT NULL/nullable, FK bảng nghiệp vụ, LuotQuetChamCong, MonHoc, CaLamViec, PhongBan);
 * - Đưa cả đơn vị nằm trong chu trình cha-con vào vòng lặp hội tụ để bảo toàn truong_don_vi_id trước khi bóc lá.
 */
const buildTeardownDeletionPlan = ({
  keptLogs = [],
  userIds = [],
  deptIds = [],
  shiftIds = [],
  subjectIds = [],
  scheduleIds = [],
  attendanceIds = [],
  leaveIds = [],
  payrollIds = [],
  trackedUsersMeta = [],
  trackedDeptsMeta = [],
  externalReferencedDeptIds = [],
  candidatePayrolls = [],
  candidateLeaves = [],
  candidateLeaveHistories = [],
  candidateAttendances = [],
  candidateSchedules = [],
  candidateExceptions = [],
  candidateSubjects = [],
  candidatePunches = [],
  candidateExternalUsers = [],
} = {}) => {
  const trackedUserSet = toIdSet(userIds);
  const trackedDeptSet = toIdSet(deptIds);
  const trackedShiftSet = toIdSet(shiftIds);
  const trackedSubjectSet = toIdSet(subjectIds);
  const trackedScheduleSet = toIdSet(scheduleIds);
  const trackedAttSet = toIdSet(attendanceIds);
  const trackedLeaveSet = toIdSet(leaveIds);
  const trackedPayrollSet = toIdSet(payrollIds);

  const originalIdByKey = new Map();
  const registerOriginal = (rawId) => {
    if (rawId === null || rawId === undefined || rawId === '') return;
    const rawStr = String(rawId);
    const key = canonicalKey(rawStr);
    if (!originalIdByKey.has(key)) originalIdByKey.set(key, rawStr);
  };
  for (const list of [
    userIds,
    deptIds,
    shiftIds,
    subjectIds,
    scheduleIds,
    attendanceIds,
    leaveIds,
    payrollIds,
  ]) {
    for (const id of list || []) registerOriginal(id);
  }
  for (const pn of candidatePunches || []) {
    if (pn?.id) registerOriginal(pn.id);
  }
  const restoreOriginal = (key) => originalIdByKey.get(key) || key;

  const retainedUserSet = new Set();
  for (const log of keptLogs || []) {
    if (log?.nguoi_thuc_hien_id) {
      retainedUserSet.add(canonicalKey(log.nguoi_thuc_hien_id));
    }
  }

  const retainedDeptSet = new Set((externalReferencedDeptIds || []).filter(Boolean).map(canonicalKey));
  const retainedShiftSet = new Set();
  const retainedSubjectSet = new Set();
  const retainedScheduleSet = new Set();
  const retainedAttSet = new Set();
  const retainedLeaveSet = new Set();
  const retainedPayrollSet = new Set();
  const retainedPunchSet = new Set();

  const userMetaById = new Map();
  for (const userMeta of [...(trackedUsersMeta || []), ...(candidateExternalUsers || [])]) {
    if (userMeta?.id) {
      userMetaById.set(canonicalKey(userMeta.id), userMeta);
    }
  }

  const deptMetaById = new Map();
  for (const deptMeta of trackedDeptsMeta || []) {
    if (deptMeta?.id) {
      deptMetaById.set(canonicalKey(deptMeta.id), deptMeta);
    }
  }

  const isExternalUser = (uid) => Boolean(uid) && !trackedUserSet.has(canonicalKey(uid));
  const isUserRetained = (uid) => Boolean(uid) && (isExternalUser(uid) || retainedUserSet.has(canonicalKey(uid)));

  let changed = false;
  const markUser = (uid) => {
    if (!uid) return;
    const key = canonicalKey(uid);
    if (trackedUserSet.has(key) && !retainedUserSet.has(key)) {
      retainedUserSet.add(key);
      changed = true;
    }
  };
  const markDept = (did) => {
    if (!did) return;
    const key = canonicalKey(did);
    if (trackedDeptSet.has(key) && !retainedDeptSet.has(key)) {
      retainedDeptSet.add(key);
      changed = true;
    }
  };
  const markShift = (sid) => {
    if (!sid) return;
    const key = canonicalKey(sid);
    if (!retainedShiftSet.has(key)) {
      retainedShiftSet.add(key);
      changed = true;
    }
  };
  const markSubject = (subId) => {
    if (!subId) return;
    const key = canonicalKey(subId);
    if (!retainedSubjectSet.has(key)) {
      retainedSubjectSet.add(key);
      changed = true;
    }
  };
  const markSchedule = (scId) => {
    if (!scId) return;
    const key = canonicalKey(scId);
    if (!retainedScheduleSet.has(key)) {
      retainedScheduleSet.add(key);
      changed = true;
    }
  };
  const markAtt = (attId) => {
    if (!attId) return;
    const key = canonicalKey(attId);
    if (!retainedAttSet.has(key)) {
      retainedAttSet.add(key);
      changed = true;
    }
  };
  const markLeave = (lvId) => {
    if (!lvId) return;
    const key = canonicalKey(lvId);
    if (!retainedLeaveSet.has(key)) {
      retainedLeaveSet.add(key);
      changed = true;
    }
  };
  const markPayroll = (prId) => {
    if (!prId) return;
    const key = canonicalKey(prId);
    if (!retainedPayrollSet.has(key)) {
      retainedPayrollSet.add(key);
      changed = true;
    }
  };
  const markPunch = (pnId) => {
    if (!pnId) return;
    const key = canonicalKey(pnId);
    if (!retainedPunchSet.has(key)) {
      retainedPunchSet.add(key);
      changed = true;
    }
  };

  const candidateLeaveIdsInSet = new Set((candidateLeaves || []).map((l) => l?.id && canonicalKey(l.id)).filter(Boolean));
  const candidateScheduleIdsInSet = new Set((candidateSchedules || []).map((s) => s?.id && canonicalKey(s.id)).filter(Boolean));
  const trackedDeptKeys = (deptIds || []).filter(Boolean).map(canonicalKey);

  // Fixed-point propagation cho tới khi tập bảo vệ hội tụ hoàn toàn
  do {
    changed = false;

    // 1. User được giữ lại (hoặc user ngoài cleanup) -> bảo vệ PhongBan chính và PhongBan trong VaiTro
    for (const userMeta of userMetaById.values()) {
      if (!isUserRetained(userMeta.id)) continue;
      markDept(userMeta.don_vi_chinh_id);
      const roles = Array.isArray(userMeta.danh_sach_vai_tro) ? userMeta.danh_sach_vai_tro : [];
      for (const r of roles) {
        markDept(r?.don_vi_id);
      }
    }

    // 2. PhongBan được giữ (hoặc ngoài cleanup.deptIds) -> bảo vệ don_vi_cha_id và truong_don_vi_id
    for (const deptMeta of deptMetaById.values()) {
      const deptId = canonicalKey(deptMeta.id);
      const deptRetained = !trackedDeptSet.has(deptId) || retainedDeptSet.has(deptId);
      if (!deptRetained) continue;
      markDept(deptMeta.don_vi_cha_id);
      markUser(deptMeta.truong_don_vi_id);
    }

    // 3. PhieuLuong được giữ -> bảo vệ nguoi_dung_id, nguoi_lap_id (NOT NULL), nguoi_duyet_id
    for (const p of candidatePayrolls || []) {
      const pid = p?.id ? canonicalKey(p.id) : '';
      const retained =
        (pid && retainedPayrollSet.has(pid)) ||
        isUserRetained(p?.nguoi_dung_id) ||
        (pid && !trackedPayrollSet.has(pid) && p?.nguoi_dung_id && isExternalUser(p.nguoi_dung_id));
      if (!retained) continue;
      markPayroll(pid);
      markUser(p.nguoi_dung_id);
      markUser(p.nguoi_lap_id);
      markUser(p.nguoi_duyet_id);
    }

    // 4. DonNghiPhep được giữ -> bảo vệ nguoi_dung_id, nguoi_duyet_id, giang_vien_day_thay_id, lich_trinh_id, nhat_ky_id, ca_thay_the_id
    for (const l of candidateLeaves || []) {
      const lid = l?.id ? canonicalKey(l.id) : '';
      const retained = (lid && retainedLeaveSet.has(lid)) || isUserRetained(l?.nguoi_dung_id);
      if (!retained) continue;
      markLeave(lid);
      markUser(l.nguoi_dung_id);
      markUser(l.nguoi_duyet_id);
      markUser(l.giang_vien_day_thay_id);
      markSchedule(l.lich_trinh_id);
      markAtt(l.nhat_ky_id);
      markShift(l.ca_thay_the_id);
    }

    // 5. LichSuDuyetDon thuộc đơn được giữ (hoặc đơn ngoài cleanup) -> bảo vệ nguoi_duyet_id (NOT NULL)
    for (const h of candidateLeaveHistories || []) {
      const leaveIdStr = h?.don_nghi_phep_id ? canonicalKey(h.don_nghi_phep_id) : '';
      const parentRetained =
        (leaveIdStr && retainedLeaveSet.has(leaveIdStr)) ||
        (leaveIdStr && !candidateLeaveIdsInSet.has(leaveIdStr) && !trackedLeaveSet.has(leaveIdStr));
      if (parentRetained) {
        markUser(h.nguoi_duyet_id);
      }
    }

    // 6. NhatKyChamCong được giữ -> bảo vệ nguoi_dung_id, nguoi_ghi_de_id, ca_id, lich_trinh_id, don_tu_id
    for (const a of candidateAttendances || []) {
      const aid = a?.id ? canonicalKey(a.id) : '';
      const retained = (aid && retainedAttSet.has(aid)) || isUserRetained(a?.nguoi_dung_id);
      if (!retained) continue;
      markAtt(aid);
      markUser(a.nguoi_dung_id);
      markUser(a.nguoi_ghi_de_id);
      markShift(a.ca_id);
      markSchedule(a.lich_trinh_id);
      markLeave(a.don_tu_id);
    }

    // 7. LichTrinh được giữ -> bảo vệ nguoi_dung_id, ca_id, mon_hoc_id
    for (const s of candidateSchedules || []) {
      const sid = s?.id ? canonicalKey(s.id) : '';
      const retained = (sid && retainedScheduleSet.has(sid)) || isUserRetained(s?.nguoi_dung_id);
      if (!retained) continue;
      markSchedule(sid);
      markUser(s.nguoi_dung_id);
      markShift(s.ca_id);
      markSubject(s.mon_hoc_id);
    }

    // 8. NgoaiLeLichTrinh thuộc lịch được giữ (hoặc lịch ngoài cleanup) -> bảo vệ giang_vien_day_thay_id, ca_thay_the_id
    for (const ex of candidateExceptions || []) {
      const schedIdStr = ex?.lich_trinh_id ? canonicalKey(ex.lich_trinh_id) : '';
      const parentRetained =
        (schedIdStr && retainedScheduleSet.has(schedIdStr)) ||
        (schedIdStr && !candidateScheduleIdsInSet.has(schedIdStr) && !trackedScheduleSet.has(schedIdStr));
      if (parentRetained) {
        markUser(ex.giang_vien_day_thay_id);
        markShift(ex.ca_thay_the_id);
      }
    }

    // 9. MonHoc được giữ -> bảo vệ phong_ban_id chứa môn học đó
    for (const sub of candidateSubjects || []) {
      const subId = sub?.id ? canonicalKey(sub.id) : '';
      const subDeptKey = sub?.phong_ban_id ? canonicalKey(sub.phong_ban_id) : '';
      const subRetained =
        (subId && retainedSubjectSet.has(subId)) ||
        (subId && !trackedSubjectSet.has(subId) && (!subDeptKey || !trackedDeptSet.has(subDeptKey) || retainedDeptSet.has(subDeptKey)));
      if (!subRetained) continue;
      markSubject(subId);
      markDept(sub.phong_ban_id);
    }

    // 10. LuotQuetChamCong được giữ -> bảo vệ nguoi_dung_id (NOT NULL) và cham_cong_id (nếu trỏ vào NhatKyChamCong)
    for (const pn of candidatePunches || []) {
      const pnId = pn?.id ? canonicalKey(pn.id) : '';
      const attId = pn?.cham_cong_id ? canonicalKey(pn.cham_cong_id) : '';
      const pnRetained =
        (pnId && retainedPunchSet.has(pnId)) ||
        isUserRetained(pn?.nguoi_dung_id) ||
        (attId && retainedAttSet.has(attId));
      if (!pnRetained) continue;
      markPunch(pnId);
      markUser(pn.nguoi_dung_id);
      markAtt(attId);
    }

    // 11. Cây đơn vị cha (don_vi_cha_id) & chu trình PhongBan -> bảo vệ ngay trong vòng hội tụ để giữ cả truong_don_vi_id
    for (const deptId of Array.from(retainedDeptSet)) {
      const deptMeta = deptMetaById.get(deptId);
      if (deptMeta?.don_vi_cha_id) {
        markDept(deptMeta.don_vi_cha_id);
      }
    }
    const { cyclicKeys } = peelDeptLeavesAndFindCycle(trackedDeptKeys, retainedDeptSet, deptMetaById);
    for (const cyclicId of cyclicKeys) {
      markDept(cyclicId);
    }
  } while (changed);

  const finalRetainedDeptSet = retainedDeptSet;
  const { orderedLeaves: orderedDeletableDeptKeys } = peelDeptLeavesAndFindCycle(
    trackedDeptKeys,
    finalRetainedDeptSet,
    deptMetaById
  );
  const orderedDeletableDeptIds = orderedDeletableDeptKeys.map(restoreOriginal);

  const retainedUserIds = Array.from(retainedUserSet).filter((id) => trackedUserSet.has(id)).map(restoreOriginal);
  const deletableUserIds = userIds.filter(Boolean).filter((id) => !retainedUserSet.has(canonicalKey(id))).map(String);

  const retainedShiftIds = Array.from(retainedShiftSet).filter((id) => trackedShiftSet.has(id)).map(restoreOriginal);
  const deletableShiftIds = shiftIds.filter(Boolean).filter((id) => !retainedShiftSet.has(canonicalKey(id))).map(String);
  const retainedSubjectIds = Array.from(retainedSubjectSet).filter((id) => trackedSubjectSet.has(id)).map(restoreOriginal);
  const deletableSubjectIds = subjectIds.filter(Boolean).filter((id) => !retainedSubjectSet.has(canonicalKey(id))).map(String);
  const deletablePunchIds = Array.from(
    new Set(
      (candidatePunches || [])
        .map((pn) => (pn?.id ? canonicalKey(pn.id) : ''))
        .filter((pnId) => pnId && !retainedPunchSet.has(pnId))
    )
  ).map(restoreOriginal);

  return {
    retainedUserIds,
    deletableUserIds,
    retainedDeptIds: Array.from(finalRetainedDeptSet).map(restoreOriginal),
    deletableDeptIds: [...orderedDeletableDeptIds],
    orderedDeletableDeptIds,
    retainedShiftIds,
    deletableShiftIds,
    retainedSubjectIds,
    deletableSubjectIds,
    deletablePunchIds,
    retainedPayrollIds: Array.from(retainedPayrollSet).filter((id) => trackedPayrollSet.has(id)).map(restoreOriginal),
    retainedLeaveIds: Array.from(retainedLeaveSet).filter((id) => trackedLeaveSet.has(id)).map(restoreOriginal),
    retainedAttIds: Array.from(retainedAttSet).filter((id) => trackedAttSet.has(id)).map(restoreOriginal),
    retainedScheduleIds: Array.from(retainedScheduleSet).filter((id) => trackedScheduleSet.has(id)).map(restoreOriginal),
    retainedSets: {
      userSet: retainedUserSet,
      deptSet: finalRetainedDeptSet,
      shiftSet: retainedShiftSet,
      subjectSet: retainedSubjectSet,
      scheduleSet: retainedScheduleSet,
      attSet: retainedAttSet,
      leaveSet: retainedLeaveSet,
      payrollSet: retainedPayrollSet,
      punchSet: retainedPunchSet,
    },
  };
};

module.exports = {
  GENESIS_HASH,
  canonicalKey,
  createTestAuditOwnershipMatcher,
  sliceAuditTailAfterBaseline,
  evaluateSafeAuditTailCleanup,
  buildTeardownDeletionPlan,
};
