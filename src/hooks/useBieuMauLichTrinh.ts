import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { scheduleApi } from '@/services/lichTrinh.api';
import { ScheduleItem, ShiftItem, SubjectItem, UserProfile, DepartmentItem } from '@/types/index';
import {
  ScheduleFormData,
  isAdminShiftName,
  isSubjectRequiredForScheduleForm,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinh.helpers';
import {
  filterFormLecturersList,
  filterFormSubjectsList,
  locateCurrentGpsCoordinates,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinhXuLy.helpers';
import {
  ScheduleExceptionFormData,
  createInitialExceptionData,
  buildScheduleExceptionPayload,
  parseScheduleSubmitError,
  createEmptyScheduleFormData,
  buildEditScheduleFormData,
  validateScheduleForm,
} from '@/pages/nhanSu/components/lichTrinh/lichTrinhBieuMau.helpers';

interface UseBieuMauLichTrinhParams {
  user: UserProfile | null;
  isAdminOrDean: boolean;
  isGlobalTopAdmin: boolean;
  shifts: ShiftItem[];
  subjects: SubjectItem[];
  lecturers: UserProfile[];
  departments: DepartmentItem[];
  getUserDepartmentName: (u?: any) => string;
  getSubjectDeptName: (sub?: SubjectItem | null) => string;
  loadSchedules: () => Promise<void>;
}

export function useBieuMauLichTrinh({
  user,
  isAdminOrDean,
  isGlobalTopAdmin,
  shifts,
  subjects,
  lecturers,
  departments,
  getUserDepartmentName,
  getSubjectDeptName,
  loadSchedules,
}: UseBieuMauLichTrinhParams) {
  const [isFormLecturerOpen, setIsFormLecturerOpen] = useState<boolean>(false);
  const [formLecturerSearch, setFormLecturerSearch] = useState<string>('');
  const [formLecturerDeptFilter, setFormLecturerDeptFilter] = useState<string>('');
  const [isFormSubjectOpen, setIsFormSubjectOpen] = useState<boolean>(false);
  const [formSubjectSearch, setFormSubjectSearch] = useState<string>('');
  const [formSubjectDeptFilter, setFormSubjectDeptFilter] = useState<string>('');

  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isExceptionModalOpen, setIsExceptionModalOpen] = useState<boolean>(false);
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  const [formData, setFormData] = useState<ScheduleFormData>(() => createEmptyScheduleFormData());
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [formValidationErrors, setFormValidationErrors] = useState<string[]>([]);

  const [exceptionData, setExceptionData] = useState<ScheduleExceptionFormData>(() =>
    createInitialExceptionData()
  );
  const [exceptionSubmitting, setExceptionSubmitting] = useState<boolean>(false);

  const handleUseCurrentCoordinatesForSchedule = () => {
    setIsLocatingGps(true);
    locateCurrentGpsCoordinates(
      (lat, lng) => setFormData((prev) => ({ ...prev, vi_do: lat, kinh_do: lng })),
      () => setIsLocatingGps(false)
    );
  };

  const resetFormModalState = () => {
    setConflictError(null);
    setFormValidationErrors([]);
    setIsFormLecturerOpen(false);
    setFormLecturerSearch('');
    setFormLecturerDeptFilter('');
    setIsFormSubjectOpen(false);
    setFormSubjectSearch('');
    setFormSubjectDeptFilter('');
  };

  const openCreateModal = (initWeekday?: number, initShift?: ShiftItem, initUserId?: string) => {
    if (!isAdminOrDean) return;
    setIsEditing(false);
    setSelectedSchedule(null);
    resetFormModalState();
    setFormData(createEmptyScheduleFormData(initWeekday, initShift, initUserId));
    setIsFormModalOpen(true);
  };

  const openEditModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsEditing(true);
    setSelectedSchedule(item);
    resetFormModalState();
    setFormData(buildEditScheduleFormData(item, shifts, user?.id || ''));
    setIsDetailModalOpen(false);
    setIsFormModalOpen(true);
  };

  const openDetailModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedSchedule(item);
    setIsDetailModalOpen(true);
  };

  const openExceptionModal = (item: ScheduleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedSchedule(item);
    setExceptionData(createInitialExceptionData(item));
    setIsDetailModalOpen(false);
    setIsExceptionModalOpen(true);
  };

  const isSubjectRequired = useMemo(
    () =>
      isSubjectRequiredForScheduleForm(formData.nguoi_dung_id, formData.ca_id, lecturers, shifts),
    [formData.nguoi_dung_id, formData.ca_id, lecturers, shifts]
  );

  const selectedFormShift = useMemo(
    () => shifts.find((s) => s.id === formData.ca_id) || null,
    [shifts, formData.ca_id]
  );

  const isAdministrativeScheduleForm = useMemo(() => {
    if (selectedFormShift && isAdminShiftName(selectedFormShift.ten_ca)) return true;
    if (formData.mon_hoc_id) return false;
    if (!formData.nguoi_dung_id) return false;
    return !isSubjectRequired;
  }, [selectedFormShift, formData.mon_hoc_id, formData.nguoi_dung_id, isSubjectRequired]);

  const selectedFormLecturer = useMemo(
    () => lecturers.find((l) => l.id === formData.nguoi_dung_id) || null,
    [lecturers, formData.nguoi_dung_id]
  );

  const selectedLecturerDeptId = useMemo(() => {
    if (!selectedFormLecturer) return '';
    const raw = selectedFormLecturer.don_vi_chinh_id;
    return typeof raw === 'object' ? String((raw as any)?.id || '') : raw ? String(raw) : '';
  }, [selectedFormLecturer]);

  const filteredFormLecturers = useMemo(
    () =>
      filterFormLecturersList({
        lecturers,
        formLecturerDeptFilter,
        formLecturerSearch,
        departments,
        getUserDepartmentName,
        isGlobalTopAdmin,
        selfUserId: String(user?.id || ''),
      }),
    [
      lecturers,
      formLecturerDeptFilter,
      formLecturerSearch,
      departments,
      getUserDepartmentName,
      isGlobalTopAdmin,
      user?.id,
    ]
  );

  const filteredFormSubjects = useMemo(
    () =>
      filterFormSubjectsList({
        subjects,
        departments,
        selectedLecturerDeptId,
        currentSubjectId: formData.mon_hoc_id,
        formSubjectDeptFilter,
        formSubjectSearch,
        getSubjectDeptName,
      }),
    [
      subjects,
      departments,
      selectedLecturerDeptId,
      formData.mon_hoc_id,
      formSubjectDeptFilter,
      formSubjectSearch,
      getSubjectDeptName,
    ]
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictError(null);
    setFormValidationErrors([]);

    const { missingErrors, payload } = validateScheduleForm({
      formData,
      isSubjectRequired,
      isAdministrativeScheduleForm,
      isEditing,
      selectedShift: selectedFormShift,
    });

    if (missingErrors.length > 0) {
      setFormValidationErrors(missingErrors);
      toast.error(`Chưa điền đầy đủ thông tin bắt buộc: ${missingErrors[0]}`);
      return;
    }

    setFormSubmitting(true);
    try {
      if (isEditing && selectedSchedule) {
        await scheduleApi.updateSchedule(selectedSchedule.id, payload);
        toast.success('Cập nhật lịch phân công thành công');
      } else {
        await scheduleApi.createSchedule(payload);
        toast.success('Tạo mới lịch phân công thành công');
      }

      setIsFormModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      const { isConflict, message } = parseScheduleSubmitError(err);
      if (isConflict) {
        setConflictError(message);
      } else {
        toast.error(message);
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteSchedule = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Bạn có chắc chắn muốn xóa lịch phân công này?')) return;

    try {
      await scheduleApi.deleteSchedule(id);
      toast.success('Đã xóa lịch phân công');
      if (selectedSchedule?.id === id) setIsDetailModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Xóa lịch thất bại');
    }
  };

  const handleExceptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule) return;

    const { error, payload } = buildScheduleExceptionPayload(exceptionData, selectedSchedule);
    if (error || !payload) {
      toast.error(error || 'Dữ liệu ngoại lệ không hợp lệ');
      return;
    }

    setExceptionSubmitting(true);
    try {
      await scheduleApi.addException(selectedSchedule.id, payload);
      toast.success('Ghi nhận ngoại lệ buổi học thành công');
      setIsExceptionModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Ghi nhận ngoại lệ thất bại');
    } finally {
      setExceptionSubmitting(false);
    }
  };

  return {
    isFormLecturerOpen,
    setIsFormLecturerOpen,
    formLecturerSearch,
    setFormLecturerSearch,
    formLecturerDeptFilter,
    setFormLecturerDeptFilter,
    isFormSubjectOpen,
    setIsFormSubjectOpen,
    formSubjectSearch,
    setFormSubjectSearch,
    formSubjectDeptFilter,
    setFormSubjectDeptFilter,
    isFormModalOpen,
    setIsFormModalOpen,
    isDetailModalOpen,
    setIsDetailModalOpen,
    isExceptionModalOpen,
    setIsExceptionModalOpen,
    selectedSchedule,
    isEditing,
    formData,
    setFormData,
    formSubmitting,
    isLocatingGps,
    conflictError,
    formValidationErrors,
    exceptionData,
    setExceptionData,
    exceptionSubmitting,
    handleUseCurrentCoordinatesForSchedule,
    openCreateModal,
    openEditModal,
    openDetailModal,
    openExceptionModal,
    isSubjectRequired,
    isAdministrativeScheduleForm,
    selectedLecturerDeptId,
    filteredFormLecturers,
    filteredFormSubjects,
    handleFormSubmit,
    handleDeleteSchedule,
    handleExceptionSubmit,
  };
}
