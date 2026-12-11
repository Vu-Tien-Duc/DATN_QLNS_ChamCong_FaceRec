import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Globe,
  GraduationCap,
  Headphones,
  Landmark,
  Languages,
  Laptop,
  Library,
  LogIn,
  Luggage,
  Mail,
  Megaphone,
  Menu,
  Palette,
  Phone,
  PhoneCall,
  Plane,
  Receipt,
  Scale,
  Sofa,
  CheckCircle2,
  X,
  Compass as VrIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/useXacThucStore';
import { CustomSelect } from '@/components/chung/ChonTuyChinh';
import {
  NTU_ADMISSIONS,
  NTU_CONSULTATION_MAJORS,
  NTU_EVENTS,
  NTU_HERO_BANNERS,
  NTU_IMAGES,
  NTU_MAJORS,
  NTU_NEWS,
  NTU_STATS,
  type NtuMajorItem,
  type NtuNewsItem,
} from './duLieuCongKhaiNtu';
import { MucDoiNguGiangVienNtu } from './MucDoiNguGiangVienNtu';

const renderMajorIcon = (iconName: NtuMajorItem['iconName']) => {
  const cls = 'w-5 h-5 text-[#A04100] shrink-0';
  switch (iconName) {
    case 'computer':
      return <Laptop className={cls} />;
    case 'architecture':
      return <Compass className={cls} />;
    case 'interior':
      return <Sofa className={cls} />;
    case 'design':
      return <Palette className={cls} />;
    case 'pr':
      return <Megaphone className={cls} />;
    case 'business':
      return <Briefcase className={cls} />;
    case 'finance':
      return <Landmark className={cls} />;
    case 'accounting':
      return <Receipt className={cls} />;
    case 'japan':
      return <Languages className={cls} />;
    case 'korea':
      return <Globe className={cls} />;
    case 'languages':
      return <BookOpen className={cls} />;
    case 'tourism':
      return <Luggage className={cls} />;
  }
};

export const TrangCongKhaiNtu: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedNews, setSelectedNews] = useState<NtuNewsItem | null>(null);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);
  const bannerTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (isBannerPaused || NTU_HERO_BANNERS.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % NTU_HERO_BANNERS.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isBannerPaused]);

  // Form đăng ký tư vấn tuyển sinh
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [roleType, setRoleType] = useState('Học sinh THPT');
  const [major, setMajor] = useState(NTU_CONSULTATION_MAJORS[0]);
  const [email, setEmail] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  const featuredNews = NTU_NEWS[0];
  const secondaryNews = NTU_NEWS.slice(1);

  const handleSelectMajor = (groupValue: string) => {
    setMajor(groupValue);
    const el = document.getElementById('dang-ky-tu-van');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSubmitConsultation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) {
      toast.error('Vui lòng nhập đầy đủ họ tên và số điện thoại.');
      return;
    }
    const msg =
      'Đã ghi nhận đăng ký tư vấn! Ban Tuyển sinh NTU sẽ liên hệ qua số 0981 924 302.';
    setSubmittedMessage(msg);
    toast.success('Đăng ký tư vấn tuyển sinh NTU thành công!');
    setFullName('');
    setPhone('');
    setEmail('');
  };

  const portalHref = isAuthenticated ? '/' : '/dang-nhap';
  const portalLabel = isAuthenticated ? 'Vào Cổng QLNS' : 'Đăng nhập QLNS';

  return (
    <div className="min-h-[100dvh] flex flex-col bg-white text-[#1A1B1F] antialiased overflow-x-clip">
      {/* 1. Top Utility Bar (Desktop) */}
      <div className="hidden lg:block bg-[#0D2E5C] text-white border-b border-[#00193C]">
        <div className="max-w-7xl mx-auto px-6 py-2 flex items-center justify-between gap-4">
          <nav aria-label="Liên kết nhanh" className="flex items-center gap-5 text-xs font-semibold">
            <a href="#nganh-dao-tao" className="hover:text-[#F37021] transition-colors">
              Khoa - Ngành
            </a>
            <a href="#tin-tuc" className="hover:text-[#F37021] transition-colors">
              Viện - Trung tâm
            </a>
            <a href="#doi-ngu-giang-vien" className="hover:text-[#F37021] transition-colors">
              Đội ngũ Giảng viên
            </a>
            <a href="#tien-ich" className="hover:text-[#F37021] transition-colors">
              Thư viện số
            </a>
            <a href="#lien-he" className="hover:text-[#F37021] transition-colors">
              Liên hệ
            </a>
          </nav>

          <div className="flex items-center gap-2.5 text-xs font-semibold">
            <a
              href="#dang-ky-tu-van"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#A04100] text-white hover:bg-[#C75300] transition-colors"
            >
              <span>TƯ VẤN NGAY</span>
            </a>
            <a
              href="#kham-pha"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/70 text-white hover:bg-[#00193C] transition-colors"
            >
              <VrIcon className="w-3.5 h-3.5" />
              <span>VR TOUR</span>
            </a>
            <Link
              to={portalHref}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-white text-[#0D2E5C] hover:bg-[#D7E2FF] transition-colors font-bold"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{portalLabel}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Sticky Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#C4C6D0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-md bg-[#0D2E5C] text-white flex items-center justify-center border-b-2 border-[#F37021] shadow-xs">
              <span className="font-extrabold text-base sm:text-lg tracking-tight">NTU</span>
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-sm sm:text-base text-[#0D2E5C] leading-tight">
                ĐẠI HỌC NGUYỄN TRÃI
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold tracking-wider text-[#A04100]">
                NGUYEN TRAI UNIVERSITY
              </span>
            </div>
          </a>

          <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-6 text-sm font-semibold">
            <a
              href="#gioi-thieu"
              className="text-[#0D2E5C] border-b-2 border-[#F37021] py-1"
            >
              Giới thiệu
            </a>
            <a href="#tuyen-sinh" className="text-[#1A1B1F] hover:text-[#0D2E5C] transition-colors py-1">
              Tuyển sinh
            </a>
            <a href="#nganh-dao-tao" className="text-[#1A1B1F] hover:text-[#0D2E5C] transition-colors py-1">
              Đào tạo
            </a>
            <a href="#tin-tuc" className="text-[#1A1B1F] hover:text-[#0D2E5C] transition-colors py-1">
              Tin tức
            </a>
            <a href="#su-kien" className="text-[#1A1B1F] hover:text-[#0D2E5C] transition-colors py-1">
              Sự kiện
            </a>
            <a href="#ntu-xanh" className="text-[#1A1B1F] hover:text-[#0D2E5C] transition-colors py-1">
              Hợp tác quốc tế
            </a>
            <a href="#doi-ngu-giang-vien" className="text-[#1A1B1F] hover:text-[#0D2E5C] transition-colors py-1">
              Đội ngũ Giảng viên
            </a>
          </nav>

          {/* Mobile Actions */}
          <div className="flex lg:hidden items-center gap-2">
            <Link
              to={portalHref}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0D2E5C] text-white text-xs font-bold"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>QLNS</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Mở menu điều hướng"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[#C4C6D0] text-[#0D2E5C]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E0E2EC] bg-white px-4 py-3 space-y-2 shadow-lg">
            <div className="grid grid-cols-2 gap-1.5 text-sm font-semibold">
              {[
                { href: '#gioi-thieu', label: 'Giới thiệu' },
                { href: '#tuyen-sinh', label: 'Tuyển sinh' },
                { href: '#nganh-dao-tao', label: 'Đào tạo' },
                { href: '#tin-tuc', label: 'Tin tức' },
                { href: '#su-kien', label: 'Sự kiện' },
                { href: '#ntu-xanh', label: 'Hợp tác quốc tế' },
                { href: '#doi-ngu-giang-vien', label: 'Đội ngũ Giảng viên' },
                { href: '#lien-he', label: 'Liên hệ' },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-md text-[#0D2E5C] hover:bg-[#F4F3F8]"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div className="pt-2 border-t border-[#E0E2EC] flex gap-2">
              <a
                href="#dang-ky-tu-van"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 text-center px-3 py-2 rounded-md bg-[#A04100] text-white text-xs font-bold"
              >
                TƯ VẤN NGAY
              </a>
              <Link
                to={portalHref}
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#0D2E5C] text-white text-xs font-bold"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{portalLabel}</span>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* 3. Hero Banner Carousel (5 ảnh banner NTU nội bộ) */}
        <section
          id="gioi-thieu"
          className="relative bg-[#071D3D] overflow-hidden select-none"
          onMouseEnter={() => setIsBannerPaused(true)}
          onMouseLeave={() => setIsBannerPaused(false)}
          onTouchStart={(e) => {
            setIsBannerPaused(true);
            bannerTouchStartX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (bannerTouchStartX.current !== null) {
              const delta = e.changedTouches[0].clientX - bannerTouchStartX.current;
              if (delta <= -40) {
                setBannerIndex((prev) => (prev + 1) % NTU_HERO_BANNERS.length);
              } else if (delta >= 40) {
                setBannerIndex((prev) => (prev - 1 + NTU_HERO_BANNERS.length) % NTU_HERO_BANNERS.length);
              }
              bannerTouchStartX.current = null;
            }
            window.setTimeout(() => setIsBannerPaused(false), 1200);
          }}
        >
          <div className="relative w-full aspect-[16/7] sm:aspect-[16/6] lg:h-[520px] overflow-hidden bg-[#071D3D]">
            <div
              className="flex h-full w-full transition-transform duration-700 ease-out"
              style={{ transform: `translate3d(-${bannerIndex * 100}%, 0, 0)` }}
            >
              {NTU_HERO_BANNERS.map((banner, idx) => (
                <div key={banner.src} className="w-full h-full shrink-0 relative">
                  <img
                    src={banner.src}
                    alt={banner.alt}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    draggable={false}
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              ))}
            </div>

            {/* Mũi tên điều hướng trái/phải trên desktop */}
            <button
              type="button"
              onClick={() =>
                setBannerIndex((prev) => (prev - 1 + NTU_HERO_BANNERS.length) % NTU_HERO_BANNERS.length)
              }
              aria-label="Banner trước"
              className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 text-white backdrop-blur-xs transition-colors absolute left-4 top-1/2 -translate-y-1/2 z-10 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setBannerIndex((prev) => (prev + 1) % NTU_HERO_BANNERS.length)}
              aria-label="Banner tiếp theo"
              className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 text-white backdrop-blur-xs transition-colors absolute right-4 top-1/2 -translate-y-1/2 z-10 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Chấm chỉ báo 5 banner */}
            <div className="absolute bottom-3 sm:bottom-4 inset-x-0 flex items-center justify-center gap-2 z-10">
              {NTU_HERO_BANNERS.map((banner, idx) => (
                <button
                  key={banner.src}
                  type="button"
                  onClick={() => setBannerIndex(idx)}
                  aria-label={`Xem banner ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === bannerIndex
                      ? 'w-8 bg-[#F37021] shadow-sm'
                      : 'w-2 bg-white/65 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Thanh thông tin nhanh Tuyển sinh 2026 dưới banner */}
          <div className="bg-[#071D3D] border-t border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-center">
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-5 h-5 text-[#F37021] shrink-0" />
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-white">500 chỉ tiêu xét tuyển bổ sung</span>
                  <span className="text-[11px] text-[#D7E2FF]">11 ngành đào tạo đại học chính quy</span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#F37021] shrink-0" />
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-white">Từ 15 điểm THPT / 18 điểm học bạ</span>
                  <span className="text-[11px] text-[#D7E2FF]">Nhận hồ sơ đến 31/12/2026</span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-5 h-5 text-[#F37021] shrink-0" />
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-white">Hotline: 0981 924 302</span>
                  <span className="text-[11px] text-[#D7E2FF]">28A Lê Trọng Tấn, Hà Đông, Hà Nội</span>
                </div>
              </div>
              <div className="sm:col-span-3 lg:col-span-1 flex lg:justify-end">
                <a
                  href="#dang-ky-tu-van"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#A04100] text-white hover:bg-[#C75300] transition-colors text-xs font-bold w-full lg:w-auto"
                >
                  <span>Đăng ký xét tuyển ngay</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Quick Utility Strip */}
        <section id="tien-ich" className="bg-[#F4F3F8] border-b border-[#C4C6D0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-4">
            {[
              { href: '#su-kien', label: 'Lịch Công Tác', icon: Calendar },
              { href: '#lien-he', label: 'Thư Điện Tử', icon: Mail },
              { href: '#gioi-thieu', label: 'Văn Bản Pháp Quy', icon: Scale },
              { href: '#dang-ky-tu-van', label: 'Dịch Vụ Trực Tuyến', icon: Headphones },
              { href: '#nganh-dao-tao', label: 'Quản Lý Đào Tạo', icon: BookOpen },
              { href: '#kham-pha', label: 'Thư Viện Số', icon: Library },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={item.href}
                  className="flex items-center justify-center gap-2 p-2.5 rounded-md hover:bg-white transition-colors text-[#0D2E5C] text-xs font-semibold"
                >
                  <Icon className="w-4 h-4 text-[#A04100] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </a>
              );
            })}
          </div>
        </section>

        {/* 5. Key Numbers Section */}
        <section className="bg-[#0D2E5C] text-white py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
              <h2 className="text-xl sm:text-2xl font-bold text-white">Những con số nổi bật</h2>
              <span className="text-xs font-bold tracking-wider text-[#D7E2FF]">
                ĐẠI HỌC NGUYỄN TRÃI (NTU)
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {NTU_STATS.map((stat) => (
                <div
                  key={stat.title}
                  className="bg-[#071D3D]/80 border border-white/15 rounded-lg p-4 sm:p-6 flex flex-col gap-1"
                >
                  <span className="text-3xl sm:text-4xl font-extrabold text-[#F37021] tabular-nums">
                    {stat.value}
                  </span>
                  <span className="text-sm sm:text-base font-bold text-white leading-snug">
                    {stat.title}
                  </span>
                  <span className="text-xs text-[#D7E2FF] leading-relaxed">{stat.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. NTU Chuyển động */}
        <section id="tin-tuc" className="bg-white py-12 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b-2 border-[#C4C6D0] pb-4 mb-8">
              <div className="flex flex-col gap-1">
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0D2E5C]">NTU chuyển động</h2>
                <p className="text-sm text-[#44474F]">
                  Tin tức mới nhất về các hoạt động học thuật, sáng tạo và sự kiện của Trường Đại
                  học Nguyễn Trãi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNews(featuredNews)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#A04100] hover:text-[#0D2E5C] transition-colors shrink-0 self-start sm:self-auto"
              >
                <span>Xem thêm</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Featured News (7 cols) */}
              <div className="lg:col-span-7">
                <article className="h-full bg-white rounded-lg border border-[#C4C6D0] overflow-hidden flex flex-col shadow-xs hover:shadow-md transition-shadow">
                  <div className="aspect-video w-full bg-[#EEEDF2] overflow-hidden">
                    <img
                      src={featuredNews.image}
                      alt={featuredNews.title}
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 flex-1">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#A04100] tabular-nums">
                          {featuredNews.date}
                        </span>
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FFDBCB] text-[#5D2300]">
                          {featuredNews.category}
                        </span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold text-[#0D2E5C] leading-snug">
                        {featuredNews.title}
                      </h3>
                      <p className="text-sm text-[#44474F] leading-relaxed">
                        {featuredNews.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedNews(featuredNews)}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D2E5C] hover:text-[#A04100] transition-colors self-start"
                    >
                      <span>Xem thêm</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              </div>

              {/* 3 Stacked News Right (5 cols) */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                {secondaryNews.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedNews(item)}
                    className="group flex-1 text-left bg-[#F4F3F8] rounded-lg border border-[#C4C6D0] p-4 flex items-stretch gap-4 hover:border-[#0D2E5C] hover:bg-white transition-all cursor-pointer"
                  >
                    <div className="w-28 sm:w-36 shrink-0 rounded-md overflow-hidden bg-[#EEEDF2] self-stretch min-h-[104px]">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="flex flex-col justify-between gap-1.5 min-w-0 flex-1 py-0.5">
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-[#A04100] tabular-nums block">
                          {item.date}
                        </span>
                        <h3 className="text-sm font-bold text-[#0D2E5C] group-hover:text-[#A04100] transition-colors leading-snug line-clamp-2">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[#44474F] leading-relaxed line-clamp-2">
                          {item.summary}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#0D2E5C] group-hover:text-[#A04100] transition-colors pt-1">
                        Xem thêm →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 7. Sự kiện nổi bật */}
        <section id="su-kien" className="bg-[#F4F3F8] py-12 border-y border-[#C4C6D0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl sm:text-2xl font-bold text-[#0D2E5C]">Sự kiện nổi bật</h2>
              <a
                href="#dang-ky-tu-van"
                className="text-sm font-semibold text-[#A04100] hover:text-[#0D2E5C] transition-colors"
              >
                Xem Thêm →
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 items-stretch">
              {NTU_EVENTS.map((ev) => (
                <a
                  key={ev.id}
                  href="#dang-ky-tu-van"
                  className="bg-white rounded-lg border border-[#C4C6D0] p-4 sm:p-5 flex items-start gap-4 hover:border-[#0D2E5C] transition-colors"
                >
                  <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-md bg-[#0D2E5C] text-white flex flex-col items-center justify-center">
                    <span className="text-lg sm:text-xl font-extrabold tabular-nums leading-none">
                      {ev.day}
                    </span>
                    <span className="text-[10px] font-semibold mt-1">{ev.month}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0D2E5C] leading-snug">{ev.title}</h3>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* 8. Tin tuyển sinh */}
        <section id="tuyen-sinh" className="bg-white py-12 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b-2 border-[#C4C6D0] pb-4 mb-8">
              <div className="flex flex-col gap-1">
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0D2E5C]">Tin tuyển sinh</h2>
                <p className="text-sm text-[#44474F]">
                  Thông báo xét tuyển, điểm chuẩn và hướng dẫn nhập học Đại học Nguyễn Trãi năm 2026
                </p>
              </div>
              <a
                href="#dang-ky-tu-van"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#A04100] hover:text-[#0D2E5C] transition-colors shrink-0 self-start sm:self-auto"
              >
                <span>Xem thêm</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-6">
                <article className="h-full bg-white rounded-lg border border-[#C4C6D0] overflow-hidden flex flex-col">
                  <div className="aspect-video w-full bg-[#EEEDF2] overflow-hidden">
                    <img
                      src={NTU_IMAGES.admissionsBanner}
                      alt="Tư vấn tuyển sinh Đại học Nguyễn Trãi"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 flex-1">
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-semibold text-[#A04100] tabular-nums">
                        17 Tháng 08, 2026
                      </span>
                      <h3 className="text-lg sm:text-xl font-bold text-[#0D2E5C] leading-snug">
                        Trường Đại học Nguyễn Trãi thông báo xét tuyển bổ sung đợt 2 năm 2026: 500
                        chỉ tiêu, 11 ngành đào tạo
                      </h3>
                      <p className="text-sm text-[#44474F] leading-relaxed">
                        Hội đồng tuyển sinh Trường Đại học Nguyễn Trãi (Mã trường: NTU) nhận hồ sơ
                        xét tuyển từ 15 điểm thi THPT và từ 18 điểm học bạ THPT đến hết ngày
                        31/12/2026.
                      </p>
                    </div>
                    <a
                      href="#dang-ky-tu-van"
                      className="inline-flex items-center gap-2 self-start px-5 py-2.5 rounded-md bg-[#A04100] text-white hover:bg-[#C75300] transition-colors text-sm font-semibold"
                    >
                      <span>Đăng ký xét tuyển</span>
                    </a>
                  </div>
                </article>
              </div>

              <div className="lg:col-span-6 flex flex-col justify-between gap-4">
                {NTU_ADMISSIONS.map((item) => (
                  <article
                    key={item.id}
                    className="flex-1 bg-[#F4F3F8] rounded-lg border border-[#C4C6D0] p-5 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#A04100] tabular-nums">
                        {item.date}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          item.badgeTone === 'navy'
                            ? 'bg-[#0D2E5C] text-white'
                            : item.badgeTone === 'orange'
                              ? 'bg-[#FFDBCB] text-[#5D2300]'
                              : 'bg-[#E0E2EC] text-[#44474F]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#0D2E5C] leading-snug">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-[#44474F] leading-relaxed">
                      {item.summary}
                    </p>
                    <a
                      href={item.href}
                      className="text-xs font-bold text-[#0D2E5C] hover:text-[#A04100] transition-colors"
                    >
                      Xem thêm →
                    </a>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 9. NTU Xanh - Giáo dục Bền vững & Thực tiễn */}
        <section id="ntu-xanh" className="relative bg-[#14532D] text-white py-14 sm:py-16 overflow-hidden">
          <div className="absolute inset-0">
            <img
              src={NTU_IMAGES.greenCampus}
              alt="Không gian xanh Đại học Nguyễn Trãi"
              className="w-full h-full object-cover opacity-25"
            />
          </div>
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10 flex flex-col gap-3">
              <span className="self-start px-3 py-1 rounded-full bg-[#A04100] text-white text-xs font-bold">
                TẠI SAO CHỌN ĐẠI HỌC NGUYỄN TRÃI
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
                NTU XANH – GIÁO DỤC BỀN VỮNG &amp; THỰC TIỄN
              </h2>
              <p className="text-sm sm:text-base text-[#D7E2FF] leading-relaxed">
                NTU kiến tạo hệ sinh thái học tập gắn kết doanh nghiệp, phát triển toàn diện năng
                lực nghề nghiệp và bản lĩnh hội nhập toàn cầu cho thế hệ sinh viên mới.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              <div className="bg-[#0D2E5C]/92 border border-white/15 rounded-lg p-6 flex flex-col gap-3">
                <Building2 className="w-7 h-7 text-[#F37021]" />
                <h3 className="text-base sm:text-lg font-bold text-white">
                  GIẢNG ĐƯỜNG DOANH NGHIỆP
                </h3>
                <p className="text-sm text-[#D7E2FF] leading-relaxed">
                  Trải nghiệm học tập thực tế ngay tại hệ thống doanh nghiệp đối tác, làm quen môi
                  trường nghề nghiệp từ năm nhất.
                </p>
              </div>
              <div className="bg-[#0D2E5C]/92 border border-white/15 rounded-lg p-6 flex flex-col gap-3">
                <Plane className="w-7 h-7 text-[#F37021]" />
                <h3 className="text-base sm:text-lg font-bold text-white">
                  THỰC TẬP QUỐC TẾ HƯỞNG LƯƠNG
                </h3>
                <p className="text-sm text-[#D7E2FF] leading-relaxed">
                  Cơ hội thực tập hưởng lương và chuyển tiếp đại học tại Nhật Bản, Hàn Quốc,
                  Singapore và Trung Quốc.
                </p>
              </div>
              <div className="bg-[#0D2E5C]/92 border border-white/15 rounded-lg p-6 flex flex-col gap-3">
                <Languages className="w-7 h-7 text-[#F37021]" />
                <h3 className="text-base sm:text-lg font-bold text-white">
                  CHUẨN 2 NGOẠI NGỮ &amp; START-UP
                </h3>
                <p className="text-sm text-[#D7E2FF] leading-relaxed">
                  Đào tạo chuẩn 2 ngoại ngữ (Anh, Nhật, Hàn, Đức, Trung) cùng bộ kỹ năng mềm 4.0 và
                  khởi nghiệp sáng tạo.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 10. Khám phá Ngành đào tạo */}
        <section id="nganh-dao-tao" className="bg-[#F4F3F8] py-12 sm:py-14">
          <div id="kham-pha" className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold tracking-wide text-[#A04100]">
                  CHƯƠNG TRÌNH ĐÀO TẠO ĐẠI HỌC CHÍNH QUY
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0D2E5C]">
                  Khám phá các ngành đào tạo tại NTU
                </h2>
              </div>
              <a
                href="#dang-ky-tu-van"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0D2E5C] text-white hover:bg-[#00193C] transition-colors text-xs sm:text-sm font-semibold self-start sm:self-auto"
              >
                <VrIcon className="w-4 h-4" />
                <span>NTU VIRTUAL TOUR</span>
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {NTU_MAJORS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMajor(item.groupValue)}
                  className="bg-white rounded-lg border border-[#C4C6D0] p-4 flex items-center gap-3 hover:border-[#F37021] hover:shadow-xs transition-all text-left cursor-pointer"
                >
                  {renderMajorIcon(item.iconName)}
                  <span className="text-sm font-semibold text-[#0D2E5C]">{item.name}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 11. Đội ngũ Giảng viên NTU (Dữ liệu thật từ SQL Server + Avatar) */}
        <MucDoiNguGiangVienNtu />

        {/* 12. Inline Admissions Consultation Form */}
        <section id="dang-ky-tu-van" className="bg-[#F4F3F8] py-12 sm:py-14 border-t border-[#C4C6D0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <span className="text-xs font-bold tracking-wide text-[#A04100]">
                ĐỒNG HÀNH CÙNG TÂN SINH VIÊN K26
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0D2E5C] leading-tight">
                Điền thông tin tư vấn tuyển sinh NTU
              </h2>
              <p className="text-sm text-[#44474F] leading-relaxed">
                Để lại thông tin để nhận tư vấn chi tiết về 11 ngành đào tạo, học bổng nhập học, lộ
                trình thực tập quốc tế và đăng ký tham quan khuôn viên Đại học Nguyễn Trãi.
              </p>
              <div className="flex items-center gap-2 text-[#0D2E5C] pt-2">
                <PhoneCall className="w-5 h-5 text-[#A04100]" />
                <span className="text-lg font-bold tabular-nums">Hotline: 0981 924 302</span>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-lg border border-[#C4C6D0] p-5 sm:p-8 shadow-xs">
              <form onSubmit={handleSubmitConsultation} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[#0D2E5C]">Họ và tên *</span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nhập họ và tên"
                    className="w-full h-10 rounded-md border border-[#C4C6D0] bg-white px-3.5 text-sm text-[#1A1B1F] focus:outline-none focus:border-[#0D2E5C] focus:ring-1 focus:ring-[#0D2E5C]"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[#0D2E5C]">Số điện thoại *</span>
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                    className="w-full h-10 rounded-md border border-[#C4C6D0] bg-white px-3.5 text-sm text-[#1A1B1F] focus:outline-none focus:border-[#0D2E5C] focus:ring-1 focus:ring-[#0D2E5C]"
                  />
                </label>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[#0D2E5C]">Bạn là?</span>
                  <CustomSelect
                    value={roleType}
                    onChange={(e) => setRoleType(e.target.value)}
                    className="w-full h-10 rounded-md border border-[#C4C6D0] bg-white px-3.5 text-sm text-[#1A1B1F]"
                  >
                    <option value="Học sinh THPT">Học sinh THPT</option>
                    <option value="Phụ huynh">Phụ huynh</option>
                    <option value="Sinh viên chuyển tiếp">Sinh viên chuyển tiếp</option>
                  </CustomSelect>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[#0D2E5C]">Ngành học quan tâm</span>
                  <CustomSelect
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    className="w-full h-10 rounded-md border border-[#C4C6D0] bg-white px-3.5 text-sm text-[#1A1B1F]"
                  >
                    {NTU_CONSULTATION_MAJORS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </CustomSelect>
                </div>

                <label className="sm:col-span-2 flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[#0D2E5C]">Email</span>
                  <input
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full h-10 rounded-md border border-[#C4C6D0] bg-white px-3.5 text-sm text-[#1A1B1F] focus:outline-none focus:border-[#0D2E5C] focus:ring-1 focus:ring-[#0D2E5C]"
                  />
                </label>

                <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <span
                    className={`text-xs ${
                      submittedMessage ? 'text-[#0D2E5C] font-semibold' : 'text-[#44474F]'
                    }`}
                  >
                    {submittedMessage ||
                      'Thông tin được bảo mật theo quy định tuyển sinh Trường Đại học Nguyễn Trãi.'}
                  </span>
                  <button
                    type="submit"
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-[#A04100] text-white hover:bg-[#C75300] transition-colors text-sm font-semibold cursor-pointer"
                  >
                    <span>Trải nghiệm ngay</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* 13. Deep Navy Footer */}
      <footer id="lien-he" className="bg-[#071D3D] text-white pt-12 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/15">
            <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-md bg-[#0D2E5C] text-white flex items-center justify-center border-b-2 border-[#F37021]">
                  <span className="font-extrabold text-base">NTU</span>
                </div>
                <span className="text-lg font-bold text-white">Trường Đại học Nguyễn Trãi</span>
              </div>
              <p className="text-xs sm:text-sm text-[#D7E2FF]">
                <strong>Địa chỉ:</strong> Số 28A Lê Trọng Tấn, Quận Hà Đông, Hà Nội
              </p>
              <p className="text-xs sm:text-sm text-[#D7E2FF]">
                <strong>Hotline tuyển sinh:</strong> 0981 924 302
              </p>
              <p className="text-xs sm:text-sm text-[#D7E2FF]">
                <strong>Email:</strong> daihocnguyentrai@gmail.com
              </p>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-2">
              <h3 className="text-sm font-bold text-white mb-1">Giáo dục</h3>
              <a href="#gioi-thieu" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Ba công khai
              </a>
              <a href="#nganh-dao-tao" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Chương trình đào tạo
              </a>
              <a href="#tuyen-sinh" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Tra cứu văn bằng
              </a>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-2">
              <h3 className="text-sm font-bold text-white mb-1">Đơn vị trực thuộc</h3>
              <a href="#nganh-dao-tao" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Khoa – Bộ môn
              </a>
              <a href="#ntu-xanh" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Viện – Trung tâm
              </a>
              <a href="#tien-ich" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Phòng – Ban chức năng
              </a>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-2">
              <h3 className="text-sm font-bold text-white mb-1">Hợp tác &amp; Quốc tế</h3>
              <a href="#ntu-xanh" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Chuyển tiếp 2+2 Nhật Bản
              </a>
              <a href="#ntu-xanh" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Thực tập Hàn Quốc
              </a>
              <a href="#tin-tuc" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Doanh nghiệp đối tác
              </a>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-2">
              <h3 className="text-sm font-bold text-white mb-1">Hệ thống nội bộ</h3>
              <Link to={portalHref} className="text-xs text-[#F37021] font-semibold hover:underline">
                {portalLabel}
              </Link>
              <a href="#tuyen-sinh" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Tuyển sinh 2026
              </a>
              <a href="#kham-pha" className="text-xs text-[#D7E2FF] hover:text-[#F37021]">
                Thư viện số
              </a>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
            <span className="text-xs text-[#D7E2FF]">
              Copyright © 2026 Trường Đại học Nguyễn Trãi (daihocnguyentrai.edu.vn)
            </span>
            <span className="text-xs font-bold text-[#F37021]">
              Tuyển sinh 2026 • Mã trường: NTU
            </span>
          </div>
        </div>
      </footer>

      {/* Modal Xem Chi Tiết Tin Tức */}
      {selectedNews && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedNews(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[#C4C6D0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-video w-full bg-[#EEEDF2] relative">
              <img
                src={selectedNews.image}
                alt={selectedNews.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                aria-label="Đóng bài viết"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#A04100]">{selectedNews.date}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFDBCB] text-[#5D2300] font-semibold">
                  {selectedNews.category}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#0D2E5C] leading-snug">
                {selectedNews.title}
              </h3>
              <p className="text-sm text-[#44474F] leading-relaxed">{selectedNews.summary}</p>
              <div className="pt-2 flex items-center justify-between border-t border-[#E0E2EC]">
                <span className="text-xs text-[#44474F] inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#0D2E5C]" />
                  Nguồn: Cổng thông tin Trường Đại học Nguyễn Trãi (NTU)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedNews(null)}
                  className="px-4 py-1.5 rounded-md bg-[#0D2E5C] text-white text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TrangCongKhaiNtu;
