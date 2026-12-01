import React from 'react';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { Button } from '@/components/chung/NutBam';
import { PageHeader } from '@/components/chung/TieuDeTrang';
import { CompactStatsBar } from '@/components/chung/ThanhThongKeGon';
import { useTrangLichTrinh } from '@/hooks/useTrangLichTrinh';
import { ModalNgoaiLeLichTrinh } from './components/ModalNgoaiLeLichTrinh';
import { ModalFormLichTrinh } from './components/lichTrinh/ModalFormLichTrinh';
import { ModalChiTietLichTrinh } from './components/lichTrinh/ModalChiTietLichTrinh';
import { LichTrinhFilterBar } from './components/lichTrinh/ThanhLocLichTrinh';
import { LichTrinhMatrixView } from './components/lichTrinh/BangMaTranLichTrinh';
import { LichTrinhLecturerView } from './components/lichTrinh/LichGiangVienLichTrinh';
import { LichTrinhTableView } from './components/lichTrinh/BangDanhSachLichTrinh';
import { LichTrinhCalendarView } from './components/lichTrinh/LichThangLichTrinh';
import { ScheduleType, ScheduleExceptionStatus, ViewMode } from './components/lichTrinh/lichTrinh.helpers';

export type { ScheduleType, ScheduleExceptionStatus, ViewMode };

export const Schedules: React.FC = () => {
  const s = useTrangLichTrinh();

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

        {s.viewMode === 'lecturer' && (
          <LichTrinhLecturerView
            loading={s.loading}
            isMyScheduleOnly={s.isMyScheduleOnly}
            currentUser={s.user}
            lecturers={s.lecturers}
            filteredLecturerOptions={s.filteredLecturerOptions}
            selectedLecturerFilter={s.selectedLecturerFilter}
            filteredSchedules={s.filteredSchedules}
            weekDaysList={s.weekDaysList}
            subjects={s.subjects}
            shifts={s.shifts}
            holidayDatesSet={s.holidayDatesSet}
            canCreateAnySchedule={s.canCreateAnySchedule}
            isGlobalTopAdmin={s.isGlobalTopAdmin}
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

        {s.viewMode === 'calendar' && (
          <LichTrinhCalendarView
            calendarMonthDate={s.calendarMonthDate}
            calendarDays={s.calendarDays}
            filteredSchedules={s.filteredSchedules}
            subjects={s.subjects}
            shifts={s.shifts}
            lecturers={s.lecturers}
            holidayDatesSet={s.holidayDatesSet}
            canCreateAnySchedule={s.canCreateAnySchedule}
            onPrevMonth={s.handlePrevMonth}
            onTodayMonth={s.handleTodayMonth}
            onNextMonth={s.handleNextMonth}
            onOpenCreate={s.openCreateModal}
            onOpenDetail={s.openDetailModal}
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
