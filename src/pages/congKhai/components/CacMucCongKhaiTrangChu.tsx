import React from 'react';
import { ArrowRight, Calendar, MapPin, CheckCircle2, X } from 'lucide-react';
import { FacultyStats } from '../../../services/giangVienCongKhai.api';
import { Portal } from '../../../components/chung/CongDichChuyen';
import {
  TRAINING_PROGRAMS,
  NEWS_LIST,
  UPCOMING_EVENTS,
  NewsItem,
} from './danhBaGiangVien.duLieu';

export const HeroVaThongKeCongKhai: React.FC<{ stats: FacultyStats | null }> = ({ stats }) => (
  <>
    <section className="relative w-full h-[420px] sm:h-[480px] bg-[#002b5c] overflow-hidden">
      <img
        src="https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1600&q=80"
        alt="Trường Đại học Nguyễn Trãi"
        className="w-full h-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#002b5c]/95 via-[#002b5c]/80 to-transparent" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex flex-col justify-center">
        <div className="max-w-2xl space-y-4">
          <span className="inline-block px-3 py-1 bg-[#f37021] text-white text-xs font-bold uppercase tracking-wider rounded">
            TRƯỜNG ĐẠI HỌC NGUYỄN TRÃI (NTU)
          </span>
          <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-bold text-white leading-tight">
            Đại học Ứng dụng • Đổi mới Sáng tạo &amp; Hội nhập Quốc tế
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Đào tạo nguồn nhân lực chất lượng cao theo mô hình 70% thực hành - 30% lý thuyết, kết nối chặt chẽ doanh nghiệp và tiên phong chuyển đổi số trong quản trị đại học.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <a
              href="#tuyen-sinh"
              className="px-5 py-2.5 bg-[#f37021] hover:bg-[#d95f16] text-white text-xs sm:text-sm font-bold rounded transition-colors"
            >
              THÔNG TIN TUYỂN SINH 2026
            </a>
            <a
              href="#giang-vien"
              className="px-5 py-2.5 bg-white hover:bg-slate-100 text-[#002b5c] text-xs sm:text-sm font-bold rounded transition-colors"
            >
              TRA CỨU DANH BẠ GIẢNG VIÊN
            </a>
          </div>
        </div>
      </div>
    </section>

    <section className="bg-[#001f42] text-white border-b-4 border-[#f37021]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6 text-center divide-x divide-white/10">
        <div className="px-2">
          <div className="text-2xl sm:text-3xl font-extrabold text-[#f37021]">
            {stats?.tong_so_giang_vien ?? 0}
          </div>
          <div className="text-xs text-slate-200 mt-1 font-medium uppercase">
            Cán bộ &amp; Giảng viên cơ hữu
          </div>
        </div>
        <div className="px-2">
          <div className="text-2xl sm:text-3xl font-extrabold text-[#f37021]">
            {stats?.so_luong_gs_pgs_ts ?? 0}
          </div>
          <div className="text-xs text-slate-200 mt-1 font-medium uppercase">
            Giáo sư, Phó Giáo sư &amp; Tiến sĩ
          </div>
        </div>
        <div className="px-2">
          <div className="text-2xl sm:text-3xl font-extrabold text-[#f37021]">
            {stats?.danh_sach_khoa?.length ?? 0}
          </div>
          <div className="text-xs text-slate-200 mt-1 font-medium uppercase">Khoa đào tạo</div>
        </div>
        <div className="px-2">
          <div className="text-2xl sm:text-3xl font-extrabold text-[#f37021]">96.4%</div>
          <div className="text-xs text-slate-200 mt-1 font-medium uppercase">
            Sinh viên có việc làm sau tốt nghiệp
          </div>
        </div>
      </div>
    </section>
  </>
);

export const GioiThieuVaTinTucCongKhai: React.FC<{
  onSelectNews: (news: NewsItem) => void;
}> = ({ onSelectNews }) => (
  <>
    <section id="gioi-thieu" className="py-14 bg-white border-b border-slate-200 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="border-l-4 border-[#f37021] pl-3">
              <span className="text-xs font-bold text-[#f37021] uppercase tracking-wider">
                VỀ CHÚNG TÔI
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#002b5c] mt-0.5">
                Trường Đại học Nguyễn Trãi (NTU)
              </h2>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Trải qua gần 20 năm xây dựng và phát triển tại Thủ đô Hà Nội, Trường Đại học Nguyễn Trãi kiên định với mô hình <strong>Đại học Ứng dụng</strong> chuẩn quốc tế, lấy người học làm trung tâm và lấy chất lượng thực hành làm thước đo.
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Nhà trường đẩy mạnh ứng dụng công nghệ thông tin và Trí tuệ nhân tạo (AI) trong công tác quản lý đào tạo, quản trị nhân sự và xây dựng môi trường đại học số hiện đại.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
                <h4 className="text-sm font-bold text-[#002b5c]">Đào tạo gắn kết thực tiễn</h4>
                <p className="text-xs text-slate-600 mt-1">
                  70% thời lượng thực hành tại phòng Lab và thực tập trực tiếp tại doanh nghiệp đối tác.
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
                <h4 className="text-sm font-bold text-[#002b5c]">Quản trị Đại học Số</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Hệ thống quản lý nhân sự, thời khóa biểu và điểm danh tự động bằng thị giác máy tính.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <img
              src="https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=600&q=80"
              alt="Khuôn viên Đại học Nguyễn Trãi"
              className="w-full h-56 object-cover rounded border border-slate-200"
            />
            <img
              src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=600&q=80"
              alt="Sinh viên Đại học Nguyễn Trãi"
              className="w-full h-56 object-cover rounded border border-slate-200"
            />
          </div>
        </div>
      </div>
    </section>

    <section id="tin-tuc" className="py-14 bg-slate-50 border-b border-slate-200 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-8">
          <div className="border-l-4 border-[#f37021] pl-3">
            <span className="text-xs font-bold text-[#f37021] uppercase tracking-wider">
              BẢN TIN ĐẠI HỌC NGUYỄN TRÃI
            </span>
            <h2 className="text-2xl font-bold text-[#002b5c] mt-0.5">
              Tin tức &amp; Sự kiện nổi bật
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div
              onClick={() => onSelectNews(NEWS_LIST[0])}
              className="bg-white rounded border border-slate-200 overflow-hidden hover:shadow-md transition-shadow cursor-pointer flex flex-col"
            >
              <img
                src={NEWS_LIST[0].image}
                alt={NEWS_LIST[0].title}
                className="w-full h-48 object-cover"
              />
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                    <span className="font-bold text-[#f37021]">{NEWS_LIST[0].category}</span>
                    <span>•</span>
                    <span>{NEWS_LIST[0].date}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#002b5c] hover:text-[#f37021] transition-colors line-clamp-2">
                    {NEWS_LIST[0].title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                    {NEWS_LIST[0].summary}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#002b5c] mt-3">
                  Đọc chi tiết <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>

            <div className="space-y-4">
              {NEWS_LIST.slice(1).map((item) => (
                <div
                  key={item.id}
                  onClick={() => onSelectNews(item)}
                  className="bg-white p-3 rounded border border-slate-200 hover:border-[#002b5c] transition-colors cursor-pointer flex gap-3.5"
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-24 h-20 object-cover rounded shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-bold text-[#f37021]">
                      {item.category} • {item.date}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-[#002b5c] hover:text-[#f37021] line-clamp-2 mt-0.5">
                      {item.title}
                    </h4>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 bg-white rounded border border-slate-200 p-5">
            <h3 className="text-base font-bold text-[#002b5c] uppercase border-b border-slate-200 pb-3 mb-4 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#f37021]" />
              Sự kiện sắp diễn ra
            </h3>
            <div className="space-y-4">
              {UPCOMING_EVENTS.map((ev, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3.5 pb-4 border-b border-slate-100 last:border-none last:pb-0"
                >
                  <div className="w-14 h-14 rounded bg-[#002b5c] text-white flex flex-col items-center justify-center shrink-0">
                    <span className="text-lg font-extrabold leading-none">{ev.day}</span>
                    <span className="text-[10px] uppercase text-[#f37021] font-bold mt-0.5">
                      {ev.month}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                      {ev.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#f37021] shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  </>
);

export const ChuongTrinhDaoTaoCongKhai: React.FC<{
  activeProgramTab: string;
  setActiveProgramTab: (tab: string) => void;
}> = ({ activeProgramTab, setActiveProgramTab }) => {
  const filteredPrograms =
    activeProgramTab === 'all'
      ? TRAINING_PROGRAMS
      : TRAINING_PROGRAMS.filter((p) => p.category === activeProgramTab);

  return (
    <section id="dao-tao" className="py-14 bg-white border-b border-slate-200 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="border-l-4 border-[#f37021] pl-3">
            <span className="text-xs font-bold text-[#f37021] uppercase tracking-wider">
              CHƯƠNG TRÌNH ĐÀO TẠO
            </span>
            <h2 className="text-2xl font-bold text-[#002b5c] mt-0.5">
              Các Khoa &amp; Ngành Đào Tạo Trọng Điểm
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'dai_hoc', label: 'Đại học chính quy' },
              { id: 'quoc_te', label: 'Đào tạo Quốc tế' },
              { id: 'sau_dai_hoc', label: 'Sau đại học' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveProgramTab(tab.id)}
                className={`px-3.5 py-1.5 rounded text-xs font-bold transition-colors cursor-pointer ${
                  activeProgramTab === tab.id
                    ? 'bg-[#002b5c] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPrograms.map((prog) => (
            <div
              key={prog.id}
              className="bg-white rounded border border-slate-200 overflow-hidden hover:border-[#002b5c] hover:shadow-md transition-all flex flex-col"
            >
              <div className="h-44 overflow-hidden relative">
                <img src={prog.image} alt={prog.title} className="w-full h-full object-cover" />
                <span className="absolute top-3 left-3 px-2.5 py-1 bg-[#002b5c] text-white text-[11px] font-bold rounded">
                  Mã ngành: {prog.code}
                </span>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#f37021]">{prog.facultyName}</span>
                  <h3 className="text-base font-bold text-[#002b5c] mt-1">{prog.title}</h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{prog.desc}</p>
                </div>
                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                  <a
                    href="#giang-vien"
                    className="text-xs font-bold text-[#002b5c] hover:text-[#f37021] flex items-center gap-1"
                  >
                    <span>Xem đội ngũ giảng viên</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a href="#tuyen-sinh" className="text-xs font-semibold text-slate-500 hover:text-[#002b5c]">
                    Đăng ký xét tuyển
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

interface AdmissionFormState {
  fullName: string;
  phone: string;
  email: string;
  major: string;
}

export const NghienCuuTuyenSinhVaModalTinTuc: React.FC<{
  admissionForm: AdmissionFormState;
  setAdmissionForm: React.Dispatch<React.SetStateAction<AdmissionFormState>>;
  onAdmissionSubmit: (e: React.FormEvent) => void;
  selectedNews: NewsItem | null;
  onCloseNews: () => void;
}> = ({
  admissionForm,
  setAdmissionForm,
  onAdmissionSubmit,
  selectedNews,
  onCloseNews,
}) => (
  <>
    <section id="nghien-cuu" className="py-14 bg-white border-b border-slate-200 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-l-4 border-[#f37021] pl-3 mb-8">
          <span className="text-xs font-bold text-[#f37021] uppercase tracking-wider">
            KHOA HỌC CÔNG NGHỆ &amp; ĐỔI MỚI SÁNG TẠO
          </span>
          <h2 className="text-2xl font-bold text-[#002b5c] mt-0.5">
            Hoạt động Nghiên cứu &amp; Ứng dụng Trí tuệ Nhân tạo (AI)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded border border-slate-200 bg-slate-50">
            <span className="text-xs font-bold text-[#f37021] uppercase">Đề tài trọng điểm</span>
            <h3 className="text-base font-bold text-[#002b5c] mt-1">
              Thị giác Máy tính &amp; Sinh trắc học Khuôn mặt
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Nghiên cứu và triển khai mô hình nhận diện khuôn mặt đa góc chụp (InsightFace 512-D) kết hợp chống giả mạo Liveness ứng dụng trực tiếp vào quản trị nhân sự nhà trường.
            </p>
          </div>

          <div className="p-6 rounded border border-slate-200 bg-slate-50">
            <span className="text-xs font-bold text-[#f37021] uppercase">Chuyển đổi số giáo dục</span>
            <h3 className="text-base font-bold text-[#002b5c] mt-1">
              Hệ thống Quản trị Nhân sự &amp; Học thuật Đồng bộ
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Số hóa toàn diện hồ sơ cán bộ giảng viên, tự động đối soát lịch giảng dạy, quản lý đơn từ trực tuyến và tính toán lương minh bạch.
            </p>
          </div>

          <div className="p-6 rounded border border-slate-200 bg-slate-50">
            <span className="text-xs font-bold text-[#f37021] uppercase">Hợp tác Doanh nghiệp</span>
            <h3 className="text-base font-bold text-[#002b5c] mt-1">
              Chuyển giao Công nghệ &amp; Đồ án Thực tế
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              100% đề tài khóa luận tốt nghiệp của sinh viên hướng tới giải quyết bài toán thực tiễn tại trường học và doanh nghiệp đối tác.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section id="tuyen-sinh" className="py-14 bg-slate-50 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="border-l-4 border-[#f37021] pl-3">
              <span className="text-xs font-bold text-[#f37021] uppercase tracking-wider">
                TUYỂN SINH ĐẠI HỌC CHÍNH QUY 2026
              </span>
              <h2 className="text-2xl font-bold text-[#002b5c] mt-0.5">
                Phương thức Xét tuyển &amp; Chính sách Học bổng
              </h2>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Năm 2026, Trường Đại học Nguyễn Trãi (Mã trường: <strong>NTU</strong>) tuyển sinh đại học chính quy theo 3 phương thức linh hoạt, tạo điều kiện thuận lợi cho thí sinh trên cả nước:
            </p>

            <div className="space-y-3">
              <div className="p-4 bg-white rounded border border-slate-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#f37021] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-[#002b5c]">
                    Phương thức 1: Xét tuyển kết quả kỳ thi tốt nghiệp THPT năm 2026
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Theo ngưỡng đảm bảo chất lượng đầu vào của Bộ Giáo dục &amp; Đào tạo.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-white rounded border border-slate-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#f37021] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-[#002b5c]">
                    Phương thức 2: Xét tuyển Học bạ THPT
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Xét tổng điểm trung bình 3 môn theo tổ hợp xét tuyển năm lớp 12 hoặc 3 học kỳ (HK1, HK2 lớp 11 và HK1 lớp 12) đạt từ 18.0 điểm trở lên.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-white rounded border border-slate-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#f37021] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-[#002b5c]">
                    Phương thức 3: Xét tuyển thẳng &amp; Chứng chỉ Quốc tế (IELTS, TOPIK, JLPT)
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Ưu tiên xét tuyển và cấp học bổng từ 30% - 100% học phí năm đầu cho thí sinh có thành tích học tập xuất sắc.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white p-6 rounded border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-[#002b5c] uppercase border-b border-slate-200 pb-3 mb-4">
              Đăng ký Tư vấn Tuyển sinh 2026
            </h3>
            <form onSubmit={onAdmissionSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên thí sinh *
                </label>
                <input
                  type="text"
                  required
                  value={admissionForm.fullName}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, fullName: e.target.value })}
                  placeholder="Nguyễn Văn A"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#002b5c]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại liên hệ *
                </label>
                <input
                  type="tel"
                  required
                  value={admissionForm.phone}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, phone: e.target.value })}
                  placeholder="098xxxxxxx"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#002b5c]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email nhận thông tin
                </label>
                <input
                  type="email"
                  value={admissionForm.email}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, email: e.target.value })}
                  placeholder="thisinh@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#002b5c]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngành quan tâm xét tuyển
                </label>
                <select
                  value={admissionForm.major}
                  onChange={(e) => setAdmissionForm({ ...admissionForm, major: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white focus:outline-none focus:border-[#002b5c]"
                >
                  <option value="Công nghệ Thông tin & AI">Công nghệ Thông tin &amp; AI (7480201)</option>
                  <option value="Quản trị Kinh doanh">Quản trị Kinh doanh (7340101)</option>
                  <option value="Kiến trúc & Thiết kế Đồ họa">Kiến trúc &amp; Thiết kế Đồ họa (7580101)</option>
                  <option value="Ngôn ngữ Nhật - Hàn - Trung">Ngôn ngữ Nhật - Hàn - Trung (7220209)</option>
                  <option value="Khoa học Sức khỏe & Điều dưỡng">Khoa học Sức khỏe &amp; Điều dưỡng (7720301)</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[#f37021] hover:bg-[#d95f16] text-white text-xs sm:text-sm font-bold uppercase rounded transition-colors cursor-pointer"
              >
                Gửi đăng ký tư vấn
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>

    {selectedNews && (
      <Portal>
        <div
          className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={onCloseNews}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full overflow-hidden shadow-xl border border-slate-200 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#002b5c] text-white px-6 py-4 flex items-center justify-between">
              <span className="text-xs font-bold text-[#f37021] uppercase">
                {selectedNews.category} • {selectedNews.date}
              </span>
              <button
                type="button"
                onClick={onCloseNews}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <h3 className="text-lg font-bold text-[#002b5c]">{selectedNews.title}</h3>
              <img
                src={selectedNews.image}
                alt={selectedNews.title}
                className="w-full h-56 object-cover rounded"
              />
              {selectedNews.content.map((p, idx) => (
                <p key={idx} className="text-sm text-slate-700 leading-relaxed">
                  {p}
                </p>
              ))}
            </div>
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={onCloseNews}
                className="px-4 py-1.5 bg-[#002b5c] text-white text-xs font-semibold rounded cursor-pointer"
              >
                Đóng bài viết
              </button>
            </div>
          </div>
        </div>
      </Portal>
    )}
  </>
);
