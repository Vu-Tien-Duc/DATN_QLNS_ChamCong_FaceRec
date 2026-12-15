import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Camera,
  FilePlus,
  Sparkles,
  RefreshCw,
  ScanFace,
  FileText,
  CalendarDays,
  Users,
  DollarSign,
  QrCode,
  AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DepartmentSelect } from '@/components/chung/ChonDonVi';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { Button } from '@/components/chung/NutBam';
import { FaceAttendanceScannerModal } from '@/components/sinhTracHoc/ModalQuetChamCong';
import { canPersonalCheckIn, hasRole, canOperateAttendanceKiosk, getRoleLabel } from '@/utils/phanQuyen';
import { formatVND } from '@/utils/dinhDang';
import { useTrangTongQuan } from '@/hooks/useTrangTongQuan';
import { LiveClockText } from './components/tongQuan.helpers';
import { TongQuanCharts } from './components/BieuDoTongQuan';
import { TongQuanLivePunchTable } from './components/BangChamCongTrucTiepTongQuan';
import { TongQuanBottomSection } from './components/MucDuoiTongQuan';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    isTCCBRole,
    isUnitLeader,
    isSchoolWideManager,
    isManagerView,
    isPersonalView,
    canSwitchDashboardScope,
    dashboardScope,
    setDashboardScope,
    canApproveAny,
    isLoading,
    loadError,
    scannerMode,
    setScannerMode,
    isApprovingId,
    allUsersList,
    departments,
    departmentFilter,
    setDepartmentFilter,
    totalDepartments,
    pendingLeaveCount,
    pendingLeaveList,
    payrollNetSalary,
    payrollStatus,
    campusInfo,
    todaySchedules,
    donutScope,
    setDonutScope,
    tableDateScope,
    setTableDateScope,
    tableFilter,
    setTableFilter,
    searchPunchKeyword,
    setSearchPunchKeyword,
    currentDateStr,
    fetchDashboardData,
    handleQuickApproveLeave,
    totalStaff,
    totalActiveAccounts,
    faceRegisteredCount,
    myTodayRecord,
    isMyOpenShift,
    canTriggerAttendanceModal,
    attendanceButtonTooltip,
    personalAttendanceDisplay,
    personalSevenDayStats,
    todayAttendanceStats,
    donutStats,
    weeklyTrendData,
    scopedTodayPunches,
    scopedSevenDaysPunches,
    punchMethodCounts,
    filteredPunches,
  } = useTrangTongQuan();

  const isPureAdminStaff =
    Boolean(user) &&
    !hasRole(user, ['admin', 'bgh', 'giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
  const todayDow = new Date().getDay();
  const isAdminWorkdayToday = todayDow >= 1 && todayDow <= 5;
  const showAutoAdminShiftKpi = isPureAdminStaff && todaySchedules.length === 0 && isAdminWorkdayToday;

  // PA1: Ẩn đơn vị gốc Ban Giám Hiệu (không có nhân sự chấm công) khỏi dropdown lọc Dashboard
  const dashboardFilterDepartments = departments.filter((d) => {
    const typeNorm = String((d as { loai_don_vi?: string }).loai_don_vi || '').toLowerCase();
    const nameNorm = String(d.ten_phong_ban || '').toLowerCase();
    return typeNorm !== 'ban_giam_hieu' && !nameNorm.includes('ban giám hiệu');
  });
  const selectedDepartmentObj =
    departmentFilter && departmentFilter !== 'ALL'
      ? dashboardFilterDepartments.find((d) => String(d.id) === String(departmentFilter)) || null
      : null;

  return (
    <div className="space-y-4">
      {/* =====================================================================
          1. PAGE HEADER & ACTIONS
      ===================================================================== */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{loadError}</span>
          </div>
          <Button
            onClick={() => fetchDashboardData({ silent: false })}
            variant="outline"
            size="sm"
            type="button"
            disabled={isLoading}
          >
            Thử lại
          </Button>
        </div>
      )}
      <PageHeader
        title={
          isPersonalView
            ? `Trang Tổng Quan — ${getRoleLabel(user?.vai_tro_chinh) || 'Cá Nhân'}`
            : `Bảng Điều Khiển — ${getRoleLabel(user?.vai_tro_chinh) || 'Giám Sát'}`
        }
        subtitle={
          hasRole(user, ['bgh'])
            ? 'Giám sát tổng thể chấm công, phê duyệt đơn từ cấp trường và báo cáo điều hành.'
            : hasRole(user, ['tccb'])
              ? 'Quản lý hồ sơ nhân sự, sinh trắc học khuôn mặt, chấm công và duyệt đơn toàn trường.'
              : hasRole(user, ['ke_toan'])
                ? 'Theo dõi bảng công, quỹ lương hàng tháng và đối soát số liệu chi trả.'
                : hasRole(user, ['dao_tao'])
                  ? 'Quản lý thời khóa biểu giảng dạy, ca làm việc, môn học và theo dõi chấm công cá nhân.'
                  : isPersonalView
                    ? 'Theo dõi chấm công, lịch làm việc và đơn từ của bạn.'
                    : 'Theo dõi chấm công nhận diện khuôn mặt, đơn từ và lịch trình đơn vị.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* PA3: Công tắc chuyển nhanh Quản lý / Cá nhân cho các vai trò kiêm nhiệm (BGH, TCCB, Kế toán, Trưởng đơn vị) */}
            {canSwitchDashboardScope && (
              <div
                className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
                role="tablist"
                aria-label="Chế độ xem bảng điều khiển"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={dashboardScope === 'management'}
                  onClick={() => setDashboardScope('management')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    dashboardScope === 'management'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Quản lý
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dashboardScope === 'personal'}
                  onClick={() => setDashboardScope('personal')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    dashboardScope === 'personal'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Cá nhân
                </button>
              </div>
            )}

            {/* PA2: Bộ lọc Đơn vị — chỉ hiện cho quản lý toàn trường (Admin, BGH, TCCB, Kế toán) */}
            {isManagerView && isSchoolWideManager && (
              <div className="w-full sm:w-64">
                <DepartmentSelect
                  departments={dashboardFilterDepartments}
                  value={departmentFilter}
                  onChange={(val) => setDepartmentFilter(val)}
                  allowAll={true}
                  allLabel="Tất cả đơn vị"
                  placeholder="Lọc theo Khoa / Phòng ban..."
                  size="sm"
                />
              </div>
            )}

            <Button
              onClick={() => fetchDashboardData({ silent: false })}
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />}
              type="button"
              title="Làm mới dữ liệu Dashboard"
              disabled={isLoading}
            >
              {isLoading ? 'Đang tải...' : 'Làm mới'}
            </Button>

            {canOperateAttendanceKiosk(user) && (
              <Button
                onClick={() => navigate('/diem-danh-khuon-mat?tab=qr')}
                variant="outline"
                size="sm"
                leftIcon={<QrCode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                type="button"
                title="Mở màn hình phát mã QR động 20s tại cửa phòng / trạm điểm danh"
              >
                Phát mã QR Kiosk
              </Button>
            )}
          </div>
        }
      />

      {/* =====================================================================
          FLUX HERO CARD: GOOD MORNING BANNER + 4 EMBEDDED METRICS
      ===================================================================== */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-50 via-white to-brand-100/70 border border-brand-200/80 dark:from-slate-900 dark:via-slate-900 dark:to-brand-950/90 dark:border-slate-800 p-6 sm:p-7 text-slate-900 dark:text-white shadow-xs dark:shadow-none">
        <div className="relative z-10 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100/80 dark:bg-white/15 backdrop-blur-md text-[11px] font-semibold text-brand-700 dark:text-indigo-100 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300" />
                <span>Ứng dụng thị giác máy tính xây dựng hệ thống chấm công nhân sự</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {(() => {
                  const hour = new Date().getHours();
                  if (hour < 12) return 'Chào buổi sáng';
                  if (hour < 18) return 'Chào buổi chiều';
                  return 'Chào buổi tối';
                })()}
                , {user?.ho_ten || 'Quý Thầy/Cô'}!
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-indigo-100/90 mt-1">
                {currentDateStr} • <LiveClockText /> — Chúc Thầy/Cô một ngày làm việc và giảng dạy hiệu quả.
              </p>
            </div>

            {canPersonalCheckIn(user) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* PA3: Thanh 1 dòng trạng thái chấm công cá nhân luôn hiện khi quản lý đang ở chế độ Quản lý */}
                {isManagerView && (
                  <div className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-white/90 dark:bg-white/10 border border-slate-200/80 dark:border-white/20 text-xs">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        myTodayRecord?.thoi_gian_ra
                          ? 'bg-emerald-500'
                          : isMyOpenShift
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span className="text-slate-500 dark:text-indigo-200 hidden md:inline">Của bạn:</span>
                    <span className="font-semibold text-slate-800 dark:text-white font-mono">
                      {personalAttendanceDisplay.title}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-indigo-200/90 hidden sm:inline">
                      ({personalAttendanceDisplay.subtitle})
                    </span>
                  </div>
                )}
                <button
                  onClick={() => setScannerMode(isMyOpenShift ? 'check-out' : 'check-in')}
                  disabled={!canTriggerAttendanceModal}
                  title={attendanceButtonTooltip}
                  type="button"
                  className={`h-9 px-4 rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-2 transition-all ${
                    canTriggerAttendanceModal
                      ? 'bg-brand-600 hover:bg-brand-700 text-white dark:bg-white dark:hover:bg-indigo-50 dark:text-indigo-700 cursor-pointer'
                      : 'bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-indigo-200/70 cursor-not-allowed'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>{isMyOpenShift ? 'Tan ca (Check-out)' : 'Điểm danh Face ID'}</span>
                </button>
                <button
                  onClick={() => navigate('/don-nghi-phep')}
                  type="button"
                  className="h-9 px-4 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-slate-200 dark:bg-white/15 dark:hover:bg-white/25 dark:text-white dark:border-white/25 backdrop-blur-sm text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer"
                >
                  <FilePlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Nộp đơn phép</span>
                </button>
              </div>
            )}
          </div>

          {/* 4 Metric Cards inside Hero Banner (Role-Aware Flux Style) */}
          {isPersonalView ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Điểm danh hôm nay</span>
                  <ScanFace className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                </div>
                <div className="mt-2">
                  <div className="text-xl sm:text-2xl font-black font-mono tracking-tight truncate text-slate-900 dark:text-white">
                    {personalAttendanceDisplay.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                    {personalAttendanceDisplay.subtitle}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Chuyên cần (7 ngày gần nhất)</span>
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-300">
                    {personalSevenDayStats.rate}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    {personalSevenDayStats.onTime} đúng giờ • {personalSevenDayStats.lateAndEarly} muộn/sớm
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Đơn từ của tôi</span>
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-amber-600 dark:text-amber-300">
                    {String(pendingLeaveCount).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    Đang chờ cấp trên duyệt
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Lịch trình hôm nay</span>
                  <CalendarDays className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                    {showAutoAdminShiftKpi ? 1 : todaySchedules.length}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                    {todaySchedules[0]
                      ? `${String((todaySchedules[0] as any).gio_bat_dau || '').slice(0, 5)} • ${(todaySchedules[0] as any).mon_hoc?.ten_mon || 'Lịch giảng dạy'}`
                      : showAutoAdminShiftKpi
                        ? 'Ca Hành chính (08:00 – 17:00)'
                        : isPureAdminStaff
                          ? 'Nghỉ cuối tuần (T2–T6)'
                          : 'Hôm nay chưa có lịch'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>{isUnitLeader && !isSchoolWideManager ? 'Nhân sự đơn vị' : 'Nhân sự chấm công'}</span>
                  <Users className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                    {totalStaff}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                    {isUnitLeader && !isSchoolWideManager
                      ? (user?.don_vi_chinh?.ten_phong_ban || 'Đơn vị trực thuộc')
                      : (!departmentFilter || departmentFilter === 'ALL') && totalActiveAccounts > totalStaff
                        ? `${totalDepartments} khoa & phòng ban • Trừ ${totalActiveAccounts - totalStaff} Admin/BGH`
                        : `${totalDepartments} khoa & phòng ban`}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Tỷ lệ đi làm</span>
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-300">
                    {todayAttendanceStats.rate}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    {todayAttendanceStats.onTime} đúng giờ • {todayAttendanceStats.late} muộn
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                  <span>Đơn chờ duyệt</span>
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                </div>
                <div className="mt-2">
                  <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-amber-600 dark:text-amber-300">
                    {String(pendingLeaveCount).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1">
                    {canApproveAny ? 'Cần bạn phê duyệt' : 'Đang chờ xử lý'}
                  </div>
                </div>
              </div>

              {isTCCBRole && !hasRole(user, ['admin', 'bgh', 'ke_toan']) ? (
                <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                    <span>Đã đăng ký Face ID</span>
                    <ScanFace className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                  </div>
                  <div className="mt-2">
                    <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                      {faceRegisteredCount}/{totalStaff}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                      Tỷ lệ {totalStaff > 0 ? Math.round((faceRegisteredCount / totalStaff) * 100) : 0}% nhân sự
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/85 dark:bg-white/10 backdrop-blur-md border border-brand-200/60 dark:border-white/15 p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-2xs dark:shadow-none">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-indigo-100">
                    <span>Quỹ lương T{new Date().getMonth() + 1}</span>
                    <DollarSign className="w-4 h-4 text-brand-600 dark:text-indigo-200" />
                  </div>
                  <div className="mt-2">
                    <div className="text-xl sm:text-2xl font-black font-mono tracking-tight truncate text-slate-900 dark:text-white">
                      {payrollNetSalary > 0 ? formatVND(payrollNetSalary) : '0 đ'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-indigo-200 mt-1 truncate">
                      Trạng thái: {payrollStatus}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Decorative background glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-indigo-900/30 blur-2xl" />
      </section>

      {/* =====================================================================
          2. UNIFIED OVERVIEW TOP CARD & ANALYTICS CHARTS
      ===================================================================== */}
      <TongQuanCharts
        isPersonalView={isPersonalView}
        isUnitLeader={isUnitLeader}
        isSchoolWideManager={isSchoolWideManager}
        weeklyTrendData={weeklyTrendData}
        todayAttendanceStats={todayAttendanceStats}
        donutStats={donutStats}
        donutScope={donutScope}
        setDonutScope={setDonutScope}
        totalStaff={totalStaff}
        campusInfo={campusInfo}
        onNavigateReports={() => navigate('/bao-cao')}
      />

      {/* =====================================================================
          4. REALTIME BIOMETRIC ATTENDANCE LIVE FEED (THE STITCH TABLE)
      ===================================================================== */}
      <TongQuanLivePunchTable
        isPersonalView={isPersonalView}
        isManagerView={isManagerView}
        tableDateScope={tableDateScope}
        setTableDateScope={setTableDateScope}
        tableFilter={tableFilter}
        setTableFilter={setTableFilter}
        searchPunchKeyword={searchPunchKeyword}
        setSearchPunchKeyword={setSearchPunchKeyword}
        scopedTodayCount={scopedTodayPunches.length}
        scopedSevenDaysCount={scopedSevenDaysPunches.length}
        punchMethodCounts={punchMethodCounts}
        filteredPunches={filteredPunches}
        onNavigateDetail={(path) => navigate(path)}
      />

      {/* =====================================================================
          5. BOTTOM SCHEDULE & EXECUTIVE APPROVAL SHORTCUTS (2-COLUMN GRID)
      ===================================================================== */}
      <TongQuanBottomSection
        user={user}
        isPersonalView={isPersonalView}
        selectedDepartment={selectedDepartmentObj}
        currentDateStr={currentDateStr}
        todaySchedules={todaySchedules}
        pendingLeaveList={pendingLeaveList}
        pendingLeaveCount={pendingLeaveCount}
        allUsersList={allUsersList}
        isApprovingId={isApprovingId}
        onQuickApproveLeave={handleQuickApproveLeave}
        onNavigateSchedules={() => navigate('/lich-trinh')}
        onNavigateLeaveRequests={() => navigate('/don-nghi-phep')}
      />

      {/* =====================================================================
          6. FACE ATTENDANCE SCANNER MODAL
      ===================================================================== */}
      {scannerMode && (
        <FaceAttendanceScannerModal
          isOpen={!!scannerMode}
          mode={scannerMode}
          onClose={() => setScannerMode(null)}
          onSuccess={() => {
            setScannerMode(null);
            fetchDashboardData({ silent: true });
            toast.success('Điểm danh thành công!');
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
