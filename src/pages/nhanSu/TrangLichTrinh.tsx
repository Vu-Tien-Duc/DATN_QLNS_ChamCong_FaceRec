import React from 'react';
import { Clock, FileSpreadsheet, Plus } from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { useTrangLichTrinh } from '@/hooks/useTrangLichTrinh';
import { hasRole, getRoleLabel } from '@/utils/phanQuyen';
import { ModalNgoaiLeLichTrinh } from './components/ModalNgoaiLeLichTrinh';
import { ModalFormLichTrinh } from './components/lichTrinh/ModalFormLichTrinh';
import { ModalChiTietLichTrinh } from './components/lichTrinh/ModalChiTietLichTrinh';
import { LichTrinhFilterBar } from './components/lichTrinh/ThanhLocLichTrinh';
import { LichTrinhMatrixView } from './components/lichTrinh/BangMaTranLichTrinh';
import { LichTrinhTableView } from './components/lichTrinh/BangDanhSachLichTrinh';
import {
  ScheduleType,
  ScheduleExceptionStatus,
  ViewMode,
  isAdminShiftName,
  isScheduleActiveOnDate,
  isUserOwnSchedule,
  isAdministrativeScheduleRecord,
} from './components/lichTrinh/lichTrinh.helpers';

export type { ScheduleType, ScheduleExceptionStatus, ViewMode };

const ADMIN_WEEK_DAYS = [
  { label: 'Thứ 2', active: true },
  { label: 'Thứ 3', active: true },
  { label: 'Thứ 4', active: true },
  { label: 'Thứ 5', active: true },
  { label: 'Thứ 6', active: true },
  { label: 'Thứ 7', active: false },
  { label: 'Chủ nhật', active: false },
];

export const Schedules: React.FC = () => {
  const s = useTrangLichTrinh();
  const isPureAdminStaff =
    Boolean(s.user) &&
    !hasRole(s.user, ['admin', 'bgh', 'giang_vien', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
  const isHybridFacultyLeader =
    Boolean(s.user) && hasRole(s.user, ['truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon']);
  const isPureLecturer = Boolean(s.user) && hasRole(s.user, ['giang_vien']) && !isHybridFacultyLeader;
  const adminRoleLabel = getRoleLabel(s.user?.vai_tro_chinh);
  const adminShift = s.sortedShifts.find((sh) => isAdminShiftName(sh.ten_ca)) || null;
  const adminTimeRange = adminShift
    ? `${String(adminShift.gio_bat_dau || '').slice(0, 5)}–${String(adminShift.gio_ket_thuc || '').slice(0, 5)}`
    : '08:00–17:00';
  const myOwnTeachingSchedules = isHybridFacultyLeader
    ? s.displayBaseSchedules.filter(
        (item) =>
          isUserOwnSchedule(item, String(s.user?.id || '')) &&
          !isAdministrativeScheduleRecord(item, s.shifts, s.lecturers)
      )
    : [];

  return (
    <div className="space-y-4 font-sans pb-12 select-none">
      <PageHeader
        title="Lịch Giảng Dạy & Thời Khóa Biểu"
        subtitle="Thời khóa biểu học kỳ, phân bổ phòng học và giảng viên phụ trách."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={s.handleExportScheduleExcel}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              title="Xuất Thời Khóa Biểu ra file Excel (.xlsx)"
            >
              Xuất Excel
            </Button>

            {s.canCreateAnySchedule && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => s.openCreateModal()}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Thêm lịch
              </Button>
            )}
          </div>
        }
      />

      <CompactStatsBar
        items={[
          {
            label: 'Tổng lịch giảng dạy',
            value: s.scheduleStats.total,
            unit: 'lịch',
            subtext: s.hasActiveFilters ? 'Theo bộ lọc hiện tại' : 'Toàn học kỳ',
            tone: 'neutral',
          },
          {
            label: 'Lịch chính khóa',
            value: s.scheduleStats.regularCount,
            badge: `${s.scheduleStats.regularRate}%`,
            progress: s.scheduleStats.regularRate,
            tone: 'brand',
          },
          {
            label: 'Lịch dạy bù',
            value: s.scheduleStats.makeupCount,
            unit: 'buổi',
            subtext: 'Bù lịch nghỉ / đổi ca',
            tone: 'warning',
          },
          {
            label: 'Giảng viên phụ trách',
            value: s.scheduleStats.lecturerCount,
            unit: 'GV',
            subtext: 'Đang có lịch phân công',
            tone: 'success',
          },
        ]}
      />

      {isHybridFacultyLeader && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Lịch làm việc kết hợp của bạn (Lãnh đạo đơn vị kiêm giảng dạy)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ngày có tiết dạy: chấm công theo Thời khóa biểu • Ngày trống tiết (Thứ 2 – Thứ 6): tự động áp dụng{' '}
                  {adminShift ? `${adminShift.ten_ca} (${adminTimeRange})` : `Ca Hành chính (${adminTimeRange})`}.
                </p>
              </div>
            </div>
            {adminRoleLabel && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Vai trò: {adminRoleLabel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5 text-center">
            {s.displayedDays.slice(0, 7).map((day) => {
              const teachingCount = myOwnTeachingSchedules.filter(
                (item) => isScheduleActiveOnDate(item, day.isoDate, day.weekday, s.holidayDatesSet).active
              ).length;
              const isHoliday = s.holidayDatesSet.has(day.isoDate);
              const isWeekday = day.weekday >= 1 && day.weekday <= 5;

              const cellClass =
                teachingCount > 0
                  ? 'bg-indigo-50/80 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-800/70 text-indigo-800 dark:text-indigo-300'
                  : isHoliday
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300'
                  : isWeekday
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-400';

              return (
                <div key={day.isoDate} className={`px-2 py-2 rounded-xl border text-[11px] ${cellClass}`}>
                  <div className="font-bold">{day.label}</div>
                  <div className="text-[10px] mt-0.5 font-medium">
                    {teachingCount > 0
                      ? `${teachingCount} ca giảng dạy`
                      : isHoliday
                      ? 'Nghỉ lễ'
                      : isWeekday
                      ? `Ca HC (${adminTimeRange})`
                      : 'Nghỉ'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isPureAdminStaff && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Lịch làm việc hành chính của bạn (Tự động áp dụng)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {adminShift
                    ? `${adminShift.ten_ca}: ${String(adminShift.gio_bat_dau || '').slice(0, 5)} – ${String(adminShift.gio_ket_thuc || '').slice(0, 5)} (Thứ 2 – Thứ 6, nghỉ lễ theo quy định)`
                    : 'Ca hành chính: Thứ 2 – Thứ 6, nghỉ cuối tuần và ngày lễ theo quy định'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {adminRoleLabel && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                  Vai trò: {adminRoleLabel}
                </span>
              )}
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                Không cần xếp tay ở Thời khóa biểu
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5 text-center">
            {ADMIN_WEEK_DAYS.map((day) => (
              <div
                key={day.label}
                className={`px-2 py-2 rounded-xl border text-[11px] ${
                  day.active
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">{day.label}</div>
                <div className="text-[10px] font-mono mt-0.5">
                  {day.active
                    ? adminShift
                      ? `${String(adminShift.gio_bat_dau || '').slice(0, 5)}–${String(adminShift.gio_ket_thuc || '').slice(0, 5)}`
                      : 'Đi làm'
                    : 'Nghỉ'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <LichTrinhFilterBar
          user={s.user}
          canShowMyScheduleToggle={s.canShowMyScheduleToggle}
          isMyScheduleOnly={s.isMyScheduleOnly}
          setIsMyScheduleOnly={s.setIsMyScheduleOnly}
          setTablePage={s.setTablePage}
          viewMode={s.viewMode}
          setViewMode={s.setViewMode}
          weekRefDate={s.weekRefDate}
          setWeekRefDate={s.setWeekRefDate}
          weekDaysList={s.weekDaysList}
          handlePrevWeek={s.handlePrevWeek}
          handleNextWeek={s.handleNextWeek}
          handleTodayWeek={s.handleTodayWeek}
          widthMode={s.widthMode}
          setWidthMode={s.setWidthMode}
          selectedDayFilter={s.selectedDayFilter}
          setSelectedDayFilter={s.setSelectedDayFilter}
          sortedShifts={s.sortedShifts}
          selectedShiftFilter={s.selectedShiftFilter}
          setSelectedShiftFilter={s.setSelectedShiftFilter}
          isShiftFilterOpen={s.isShiftFilterOpen}
          setIsShiftFilterOpen={s.setIsShiftFilterOpen}
          departments={s.departments}
          selectedDepartmentFilter={s.selectedDepartmentFilter}
          setSelectedDepartmentFilter={s.setSelectedDepartmentFilter}
          lecturers={s.lecturers}
          filteredLecturerOptions={s.filteredLecturerOptions}
          selectedLecturerFilter={s.selectedLecturerFilter}
          setSelectedLecturerFilter={s.setSelectedLecturerFilter}
          isLecturerFilterOpen={s.isLecturerFilterOpen}
          setIsLecturerFilterOpen={s.setIsLecturerFilterOpen}
          lecturerSearchQuery={s.lecturerSearchQuery}
          setLecturerSearchQuery={s.setLecturerSearchQuery}
          subjects={s.subjects}
          filteredOuterSubjectOptions={s.filteredOuterSubjectOptions}
          selectedSubjectFilter={s.selectedSubjectFilter}
          setSelectedSubjectFilter={s.setSelectedSubjectFilter}
          isSubjectFilterOpen={s.isSubjectFilterOpen}
          setIsSubjectFilterOpen={s.setIsSubjectFilterOpen}
          subjectFilterSearch={s.subjectFilterSearch}
          setSubjectFilterSearch={s.setSubjectFilterSearch}
          searchKeyword={s.searchKeyword}
          setSearchKeyword={s.setSearchKeyword}
          hasActiveFilters={s.hasActiveFilters}
          handleResetFilters={s.handleResetFilters}
          filteredCount={s.filteredSchedules.length}
          totalBaseCount={s.displayBaseSchedules.length}
          getUserDepartmentName={s.getUserDepartmentName}
          getSubjectDeptName={s.getSubjectDeptName}
        />

        {s.viewMode === 'matrix' && (
          <LichTrinhMatrixView
            loading={s.loading}
            displayedDays={s.displayedDays}
            displayedShifts={s.displayedShifts}
            filteredSchedules={s.filteredSchedules}
            subjects={s.subjects}
            shifts={s.shifts}
            lecturers={s.lecturers}
            holidayDatesSet={s.holidayDatesSet}
            widthMode={s.widthMode}
            matrixScrollRef={s.matrixScrollRef}
            canCreateAnySchedule={s.canCreateAnySchedule}
            isMyScheduleOnly={s.isMyScheduleOnly}
            isHybridFacultyLeader={isHybridFacultyLeader}
            isPureLecturer={isPureLecturer}
            isPureAdminStaff={isPureAdminStaff}
            canModifyScheduleItem={s.canModifyScheduleItem}
            getUserDepartmentName={s.getUserDepartmentName}
            onResetFilters={s.handleResetFilters}
            onOpenCreate={s.openCreateModal}
            onOpenDetail={s.openDetailModal}
            onOpenEdit={s.openEditModal}
            onOpenException={s.openExceptionModal}
            onDelete={s.handleDeleteSchedule}
          />
        )}

        {s.viewMode === 'table' && (
          <LichTrinhTableView
            loading={s.loading}
            paginatedSchedules={s.paginatedSchedules}
            totalItems={s.filteredSchedules.length}
            tablePage={s.tablePage}
            totalPages={s.totalPages}
            tablePageSize={s.tablePageSize}
            subjects={s.subjects}
            shifts={s.shifts}
            lecturers={s.lecturers}
            canModifyScheduleItem={s.canModifyScheduleItem}
            adminFallbackMessage={
              isPureAdminStaff || (s.isMyScheduleOnly && isHybridFacultyLeader)
                ? `Bạn không có tiết giảng dạy trong khoảng này — tự động áp dụng Ca Hành chính (Thứ 2 – Thứ 6, ${adminTimeRange}).`
                : undefined
            }
            getUserDepartmentName={s.getUserDepartmentName}
            onPageChange={s.setTablePage}
            onPageSizeChange={(newSize) => {
              s.setTablePageSize(newSize);
              s.setTablePage(1);
            }}
            onOpenDetail={s.openDetailModal}
            onOpenEdit={s.openEditModal}
            onOpenException={s.openExceptionModal}
            onDelete={s.handleDeleteSchedule}
          />
        )}
      </div>

      <ModalFormLichTrinh
        isOpen={s.isFormModalOpen}
        isEditing={s.isEditing}
        formData={s.formData}
        setFormData={s.setFormData}
        formValidationErrors={s.formValidationErrors}
        conflictError={s.conflictError}
        formSubmitting={s.formSubmitting}
        isLocatingGps={s.isLocatingGps}
        onLocateGps={s.handleUseCurrentCoordinatesForSchedule}
        isFormLecturerOpen={s.isFormLecturerOpen}
        setIsFormLecturerOpen={s.setIsFormLecturerOpen}
        formLecturerSearch={s.formLecturerSearch}
        setFormLecturerSearch={s.setFormLecturerSearch}
        formLecturerDeptFilter={s.formLecturerDeptFilter}
        setFormLecturerDeptFilter={s.setFormLecturerDeptFilter}
        isFormSubjectOpen={s.isFormSubjectOpen}
        setIsFormSubjectOpen={s.setIsFormSubjectOpen}
        formSubjectSearch={s.formSubjectSearch}
        setFormSubjectSearch={s.setFormSubjectSearch}
        formSubjectDeptFilter={s.formSubjectDeptFilter}
        setFormSubjectDeptFilter={s.setFormSubjectDeptFilter}
        lecturers={s.lecturers}
        filteredFormLecturers={s.filteredFormLecturers}
        shifts={s.shifts}
        sortedShifts={s.sortedShifts}
        subjects={s.subjects}
        filteredFormSubjects={s.filteredFormSubjects}
        hierarchicalDeptOptions={s.hierarchicalDeptOptions}
        selectedLecturerDeptId={s.selectedLecturerDeptId}
        isSubjectRequired={s.isSubjectRequired}
        isAdministrativeScheduleForm={s.isAdministrativeScheduleForm}
        getUserDepartmentName={s.getUserDepartmentName}
        getSubjectDeptName={s.getSubjectDeptName}
        onClose={() => s.setIsFormModalOpen(false)}
        onSubmit={s.handleFormSubmit}
      />

      <ModalChiTietLichTrinh
        isOpen={Boolean(s.isDetailModalOpen && s.selectedSchedule)}
        schedule={s.selectedSchedule}
        subjects={s.subjects}
        shifts={s.shifts}
        lecturers={s.lecturers}
        getUserDepartmentName={s.getUserDepartmentName}
        canModifyScheduleItem={s.canModifyScheduleItem}
        onClose={() => s.setIsDetailModalOpen(false)}
        onDelete={s.handleDeleteSchedule}
        onOpenException={s.openExceptionModal}
        onOpenEdit={s.openEditModal}
      />

      <ModalNgoaiLeLichTrinh
        isOpen={Boolean(s.isExceptionModalOpen && s.selectedSchedule)}
        exceptionData={s.exceptionData}
        submitting={s.exceptionSubmitting}
        lecturers={s.lecturers}
        shifts={s.shifts}
        isTeachingSchedule={Boolean(s.selectedSchedule?.mon_hoc_id || s.selectedSchedule?.mon_hoc)}
        currentLecturerId={
          s.selectedSchedule
            ? typeof s.selectedSchedule.nguoi_dung_id === 'object'
              ? s.selectedSchedule.nguoi_dung_id?.id || ''
              : String(s.selectedSchedule.nguoi_dung_id || '')
            : ''
        }
        onChange={s.setExceptionData}
        onClose={() => s.setIsExceptionModalOpen(false)}
        onSubmit={s.handleExceptionSubmit}
      />
    </div>
  );
};

export default Schedules;
