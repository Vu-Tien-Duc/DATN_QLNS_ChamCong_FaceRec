import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Search, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  publicFacultyApi,
  PublicFacultyItem,
  FacultyStats,
  DepartmentSummary,
} from '../../services/giangVienCongKhai.api';
import { FacultyCard } from './components/TheGiangVien';
import { NewsItem } from './components/danhBaGiangVien.duLieu';
import {
  HeroVaThongKeCongKhai,
  GioiThieuVaTinTucCongKhai,
  ChuongTrinhDaoTaoCongKhai,
  NghienCuuTuyenSinhVaModalTinTuc,
} from './components/CacMucCongKhaiTrangChu';

export const FacultyDirectory: React.FC = () => {
  const [items, setItems] = useState<PublicFacultyItem[]>([]);
  const [stats, setStats] = useState<FacultyStats | null>(null);
  const [departments, setDepartments] = useState<DepartmentSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [selectedDegree, setSelectedDegree] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalItems, setTotalItems] = useState<number>(0);

  const [activeProgramTab, setActiveProgramTab] = useState<string>('all');
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [admissionForm, setAdmissionForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    major: 'Công nghệ Thông tin & AI',
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    publicFacultyApi
      .getStats()
      .then((res) => {
        if (res.data) {
          setStats(res.data);
          setDepartments(res.data.danh_sach_khoa || []);
        }
      })
      .catch(() => {});
  }, []);

  const fetchFaculty = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const isAcademicRank = selectedDegree === 'giao_su' || selectedDegree === 'pho_giao_su';
      const res = await publicFacultyApi.getList({
        search: debouncedSearch || undefined,
        phong_ban_id: selectedDept || undefined,
        hoc_ham: isAcademicRank ? selectedDegree : undefined,
        hoc_vi: !isAcademicRank && selectedDegree ? selectedDegree : undefined,
        page,
        limit: 9,
      });
      if (res.data) {
        setItems(res.data || []);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotalItems(res.pagination?.total || 0);
      }
    } catch {
      setItems([]);
      setLoadError('Không thể kết nối máy chủ để tải danh bạ giảng viên.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, selectedDept, selectedDegree, page]);

  useEffect(() => {
    fetchFaculty();
  }, [fetchFaculty]);

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedDept('');
    setSelectedDegree('');
    setPage(1);
  };

  const handleAdmissionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!admissionForm.fullName.trim() || !admissionForm.phone.trim()) {
      toast.error('Vui lòng nhập họ tên và số điện thoại.');
      return;
    }
    toast.success(`Đã ghi nhận thông tin đăng ký tư vấn của ${admissionForm.fullName}!`);
    setAdmissionForm({
      fullName: '',
      phone: '',
      email: '',
      major: 'Công nghệ Thông tin & AI',
    });
  };

  const hierarchicalDeptOptions = useMemo(() => {
    const khoas = departments.filter((d) => (d.loai_don_vi || 'khoa') === 'khoa');
    const bomons = departments.filter((d) => d.loai_don_vi === 'bo_mon');
    const usedChildIds = new Set<string>();
    const options: Array<{ id: string; label: string }> = [];

    for (const khoa of khoas) {
      options.push({ id: khoa.id, label: khoa.ten_khoa });
      const children = bomons.filter(
        (bm) =>
          bm.don_vi_cha_id &&
          String(bm.don_vi_cha_id).toLowerCase() === String(khoa.id).toLowerCase()
      );
      for (const child of children) {
        usedChildIds.add(String(child.id).toLowerCase());
        options.push({ id: child.id, label: `— ${child.ten_khoa}` });
      }
    }

    for (const bm of bomons) {
      if (!usedChildIds.has(String(bm.id).toLowerCase())) {
        options.push({ id: bm.id, label: bm.ten_khoa });
      }
    }

    return options;
  }, [departments]);

  return (
    <div className="w-full bg-white text-slate-800">
      <HeroVaThongKeCongKhai stats={stats} />
      <GioiThieuVaTinTucCongKhai onSelectNews={setSelectedNews} />
      <ChuongTrinhDaoTaoCongKhai
        activeProgramTab={activeProgramTab}
        setActiveProgramTab={setActiveProgramTab}
      />

      {/* Đội ngũ Cán bộ - Giảng viên (#giang-vien) */}
      <section id="giang-vien" className="py-14 bg-slate-50 border-b border-slate-200 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="border-l-4 border-[#f37021] pl-3 mb-6">
            <span className="text-xs font-bold text-[#f37021] uppercase tracking-wider">
              CƠ SỞ DỮ LIỆU HỌC THUẬT CÔNG KHAI
            </span>
            <h2 className="text-2xl font-bold text-[#002b5c] mt-0.5">
              Danh bạ nhân sự
            </h2>
          </div>

          <div className="bg-white p-4 rounded border border-slate-200 mb-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo họ tên hoặc email giảng viên..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#002b5c]"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo đơn vị"
                className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded bg-white focus:outline-none focus:border-[#002b5c]"
              >
                <option value="">-- Tất cả Khoa / Bộ môn --</option>
                {hierarchicalDeptOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={selectedDegree}
                onChange={(e) => {
                  setSelectedDegree(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo học hàm học vị"
                className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded bg-white focus:outline-none focus:border-[#002b5c]"
              >
                <option value="">-- Học hàm / Học vị --</option>
                <option value="giao_su">Giáo sư (GS)</option>
                <option value="pho_giao_su">Phó Giáo sư (PGS)</option>
                <option value="tien_si">Tiến sĩ (TS)</option>
                <option value="thac_si">Thạc sĩ (ThS)</option>
                <option value="ky_su">Kỹ sư (KS)</option>
                <option value="cu_nhan">Cử nhân (CN)</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="w-full py-2 px-3 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại ({totalItems})</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-56 bg-white rounded border border-slate-200 p-5 animate-pulse" />
              ))}
            </div>
          ) : loadError ? (
            <div className="bg-white rounded border border-rose-200 p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-600">{loadError}</p>
              <button
                type="button"
                onClick={fetchFaculty}
                className="px-4 py-2 bg-[#002b5c] text-white text-xs font-bold rounded cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="bg-white rounded border border-slate-200 p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-600">
                Không tìm thấy giảng viên phù hợp với bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 bg-[#002b5c] text-white text-xs font-bold rounded cursor-pointer"
              >
                Hiển thị toàn bộ giảng viên
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {items.map((faculty) => (
                  <FacultyCard key={faculty.id} faculty={faculty} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold text-[#002b5c] px-3">
                    Trang {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <NghienCuuTuyenSinhVaModalTinTuc
        admissionForm={admissionForm}
        setAdmissionForm={setAdmissionForm}
        onAdmissionSubmit={handleAdmissionSubmit}
        selectedNews={selectedNews}
        onCloseNews={() => setSelectedNews(null)}
      />
    </div>
  );
};
