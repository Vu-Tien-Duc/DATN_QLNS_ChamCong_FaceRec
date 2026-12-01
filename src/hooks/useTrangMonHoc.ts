import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/useXacThucStore';
import { departmentApi } from '../services/phongBan.api';
import { DepartmentItem } from '../types/index';
import {
  subjectApi,
  SubjectItem,
  CreateSubjectPayload,
} from '../services/monHoc.api';
import { hasRole, canManageSubjects } from '../utils/phanQuyen';

const sanitizeExcelCell = (value: unknown): string => {
  const str = String(value ?? '');
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
};

export function useTrangMonHoc() {
  const { user } = useAuthStore();

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedCredits, setSelectedCredits] = useState<string>('');
  const [availableCredits, setAvailableCredits] = useState<number[]>([]);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [editingSubject, setEditingSubject] = useState<SubjectItem | null>(null);
  const [viewingSubject, setViewingSubject] = useState<SubjectItem | null>(null);
  const [deletingSubject, setDeletingSubject] = useState<SubjectItem | null>(null);

  const [formData, setFormData] = useState<CreateSubjectPayload>({
    ma_mon: '',
    ten_mon: '',
    so_tin_chi: 3,
    phong_ban_id: '',
    mo_ta: '',
    kich_hoat: true,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const canManage = useMemo(() => canManageSubjects(user), [user]);
  const canDelete = useMemo(() => hasRole(user, ['admin', 'bgh']), [user]);

  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const res = await departmentApi.getDepartmentsFlat();
        const depts = res.data || [];
        setDepartments(Array.isArray(depts) ? depts : []);
      } catch (err) {
        console.error('Lỗi khi tải danh sách phòng ban:', err);
      }
    };
    fetchDepartments();
  }, []);

  const fetchSeqRef = useRef(0);

  const fetchSubjects = useCallback(async () => {
    const reqSeq = ++fetchSeqRef.current;
    setIsLoading(true);
    try {
      let isActiveParam: boolean | undefined = undefined;
      if (selectedStatus === 'active') isActiveParam = true;
      if (selectedStatus === 'pause') isActiveParam = false;

      const res = await subjectApi.getSubjects({
        tim_kiem: searchKeyword.trim() || undefined,
        phong_ban_id: selectedDeptId || undefined,
        kich_hoat: isActiveParam,
        so_tin_chi: selectedCredits || undefined,
        trang: currentPage,
        gioi_han: limit,
      });

      if (reqSeq !== fetchSeqRef.current) return;
      setSubjects(res.subjects || []);
      setTotalCount(res.total || 0);
      setTotalPages(res.totalPages || 1);

      if (res.availableCredits && res.availableCredits.length > 0) {
        setAvailableCredits((prev) => {
          const merged = Array.from(new Set([...prev, ...(res.availableCredits || [])])).sort(
            (a, b) => a - b
          );
          return merged;
        });
      }
    } catch (err: any) {
      if (reqSeq !== fetchSeqRef.current) return;
      console.error('Lỗi khi tải danh sách môn học:', err);
      toast.error(err.response?.data?.message || 'Không thể tải danh mục môn học.');
      setSubjects([]);
    } finally {
      if (reqSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [searchKeyword, selectedDeptId, selectedStatus, selectedCredits, currentPage, limit]);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const distinctCreditsList = useMemo(() => {
    const set = new Set<number>(availableCredits);
    subjects.forEach((s) => {
      const c = Number(s.so_tin_chi);
      if (!isNaN(c) && c > 0) set.add(c);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [availableCredits, subjects]);

  const displayedSubjects = subjects;

  const kpis = useMemo(() => {
    const total = totalCount || subjects.length;
    const active = subjects.filter((s) => s.kich_hoat).length;
    const totalCredits = subjects.reduce((sum, s) => sum + (Number(s.so_tin_chi) || 0), 0);
    const uniqueDepts = new Set(
      subjects
        .map((s) => {
          if (!s.phong_ban_id) return '';
          return typeof s.phong_ban_id === 'object' ? s.phong_ban_id.id : s.phong_ban_id;
        })
        .filter(Boolean)
    ).size;

    return {
      total,
      active,
      totalCredits,
      totalHours: totalCredits * 15,
      deptCount: uniqueDepts || (departments.length > 0 ? departments.length : 1),
    };
  }, [subjects, totalCount, departments]);

  const handleResetFilters = () => {
    setSearchKeyword('');
    setSelectedDeptId('');
    setSelectedStatus('');
    setSelectedCredits('');
    setCurrentPage(1);
    toast.success('Đã làm mới bộ lọc');
  };

  const getDepartmentName = useCallback(
    (dept: any) => {
      if (!dept) return 'Chưa phân công';
      if (typeof dept === 'object' && dept.ten_phong_ban) return dept.ten_phong_ban;
      const found = departments.find((d) => d.id === dept);
      return found ? found.ten_phong_ban : 'Chưa phân công';
    },
    [departments]
  );

  const handleExportExcel = () => {
    if (displayedSubjects.length === 0) {
      toast.error('Không có dữ liệu môn học để xuất file Excel.');
      return;
    }

    try {
      const dataRows = displayedSubjects.map((s, idx) => ({
        STT: idx + 1,
        'Mã Môn Học': sanitizeExcelCell(s.ma_mon || '--'),
        'Tên Môn Học': sanitizeExcelCell(s.ten_mon || '--'),
        'Số Tín Chỉ': s.so_tin_chi || 0,
        'Định Mức Giờ Chuẩn': `${(s.so_tin_chi || 0) * 15} tiết chuẩn`,
        'Khoa / Bộ Môn Phụ Trách': sanitizeExcelCell(getDepartmentName(s.phong_ban_id)),
        'Trạng Thái Giảng Dạy': s.kich_hoat ? 'Đang giảng dạy' : 'Tạm ngưng',
        'Mô Tả / Đề Cương': sanitizeExcelCell(s.mo_ta || ''),
      }));

      const ws = XLSX.utils.json_to_sheet(dataRows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 15 },
        { wch: 32 },
        { wch: 12 },
        { wch: 22 },
        { wch: 28 },
        { wch: 22 },
        { wch: 35 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Danh Mục Môn Học');

      const vnDateSlug = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const fileName = `Danh_Muc_Mon_Hoc_NTU_${vnDateSlug}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('Đã xuất Danh mục môn học (.xlsx) thành công!');
    } catch (err) {
      console.error('Lỗi khi xuất file Excel:', err);
      toast.error('Không thể xuất file danh mục môn học.');
    }
  };

  const openCreateModal = () => {
    setFormData({
      ma_mon: '',
      ten_mon: '',
      so_tin_chi: 3,
      phong_ban_id: departments.length > 0 ? departments[0].id : '',
      mo_ta: '',
      kich_hoat: true,
    });
    setIsCreateModalOpen(true);
  };

  const openEditModal = (subject: SubjectItem) => {
    const deptId =
      typeof subject.phong_ban_id === 'object' && subject.phong_ban_id
        ? subject.phong_ban_id.id
        : (subject.phong_ban_id as string) || '';

    setEditingSubject(subject);
    setFormData({
      ma_mon: subject.ma_mon,
      ten_mon: subject.ten_mon,
      so_tin_chi: subject.so_tin_chi || 3,
      phong_ban_id: deptId,
      mo_ta: subject.mo_ta || '',
      kich_hoat: subject.kich_hoat ?? true,
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.ma_mon.trim()) {
      toast.error('Vui lòng nhập mã môn học');
      return;
    }
    if (!formData.ten_mon.trim()) {
      toast.error('Vui lòng nhập tên môn học');
      return;
    }
    if (!formData.so_tin_chi || Number(formData.so_tin_chi) <= 0) {
      toast.error('Số tín chỉ phải lớn hơn 0');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateSubjectPayload = {
        ma_mon: formData.ma_mon.trim().toUpperCase(),
        ten_mon: formData.ten_mon.trim(),
        so_tin_chi: Number(formData.so_tin_chi),
        phong_ban_id: formData.phong_ban_id || null,
        mo_ta: formData.mo_ta?.trim() || '',
        kich_hoat: formData.kich_hoat,
      };

      if (editingSubject) {
        await subjectApi.updateSubject(editingSubject.id, payload);
        toast.success('Cập nhật môn học thành công!');
        setEditingSubject(null);
      } else {
        await subjectApi.createSubject(payload);
        toast.success('Thêm môn học mới thành công!');
        setIsCreateModalOpen(false);
      }

      await fetchSubjects();
    } catch (err: any) {
      console.error('Lỗi lưu môn học:', err);
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi lưu môn học.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSubject = async () => {
    if (!deletingSubject) return;

    setIsSubmitting(true);
    try {
      await subjectApi.deleteSubject(deletingSubject.id);
      toast.success('Đã xóa môn học thành công!');
      setDeletingSubject(null);
      await fetchSubjects();
    } catch (err: any) {
      console.error('Lỗi xóa môn học:', err);
      toast.error(err.response?.data?.message || 'Không thể xóa môn học này.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    departments,
    isLoading,
    totalCount,
    currentPage,
    setCurrentPage,
    limit,
    setLimit,
    totalPages,
    searchKeyword,
    setSearchKeyword,
    selectedDeptId,
    setSelectedDeptId,
    selectedStatus,
    setSelectedStatus,
    selectedCredits,
    setSelectedCredits,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingSubject,
    setEditingSubject,
    viewingSubject,
    setViewingSubject,
    deletingSubject,
    setDeletingSubject,
    formData,
    setFormData,
    isSubmitting,
    canManage,
    canDelete,
    distinctCreditsList,
    displayedSubjects,
    kpis,
    handleResetFilters,
    getDepartmentName,
    handleExportExcel,
    openCreateModal,
    openEditModal,
    handleFormSubmit,
    handleDeleteSubject,
  };
}
