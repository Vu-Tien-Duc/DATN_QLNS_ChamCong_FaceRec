export interface TrainingProgram {
  id: string;
  category: 'dai_hoc' | 'quoc_te' | 'sau_dai_hoc';
  title: string;
  code: string;
  facultyName: string;
  desc: string;
  image: string;
}

export const TRAINING_PROGRAMS: TrainingProgram[] = [
  {
    id: 'cntt',
    category: 'dai_hoc',
    title: 'Công nghệ Thông tin & Trí tuệ Nhân tạo',
    code: '7480201',
    facultyName: 'Khoa Công nghệ Thông tin',
    desc: 'Đào tạo kỹ sư phần mềm, trí tuệ nhân tạo, thị giác máy tính và hệ thống thông tin theo định hướng ứng dụng thực tiễn.',
    image:
      'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'qtkd',
    category: 'dai_hoc',
    title: 'Quản trị Kinh doanh & Tài chính Ngân hàng',
    code: '7340101',
    facultyName: 'Khoa Kinh tế & Quản trị Kinh doanh',
    desc: 'Đào tạo cử nhân quản trị doanh nghiệp, tài chính số, kế toán kiểm toán và thương mại điện tử.',
    image:
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'kien_truc',
    category: 'dai_hoc',
    title: 'Kiến trúc, Nội thất & Thiết kế Đồ họa',
    code: '7580101',
    facultyName: 'Khoa Kiến trúc & Mỹ thuật Ứng dụng',
    desc: 'Đào tạo kiến trúc sư công trình, thiết kế nội thất và đồ họa đa phương tiện qua hệ thống xưởng thực hành.',
    image:
      'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'ngon_ngu',
    category: 'quoc_te',
    title: 'Ngôn ngữ Nhật Bản, Hàn Quốc & Trung Quốc',
    code: '7220209',
    facultyName: 'Khoa Ngôn ngữ & Văn hóa Quốc tế',
    desc: 'Chương trình đào tạo ngoại ngữ chuyên ngành kết hợp học kỳ thực tập doanh nghiệp tại Nhật Bản và Hàn Quốc.',
    image:
      'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'dieu_duong',
    category: 'quoc_te',
    title: 'Khoa học Sức khỏe & Điều dưỡng Đa khoa',
    code: '7720301',
    facultyName: 'Khoa Khoa học Sức khỏe',
    desc: 'Đào tạo cử nhân điều dưỡng chuẩn quốc tế, thực hành lâm sàng tại các bệnh viện lớn.',
    image:
      'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'sau_dh',
    category: 'sau_dai_hoc',
    title: 'Đào tạo Thạc sĩ Quản lý Kinh tế & Kỹ thuật',
    code: '8340410',
    facultyName: 'Viện Đào tạo Sau đại học',
    desc: 'Chương trình đào tạo sau đại học nâng cao năng lực quản trị, lãnh đạo và nghiên cứu chuyên sâu.',
    image:
      'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=800&q=80',
  },
];

export interface NewsItem {
  id: string;
  title: string;
  date: string;
  category: string;
  summary: string;
  content: string[];
  image: string;
}

export const NEWS_LIST: NewsItem[] = [
  {
    id: 'news-1',
    title:
      'Trường Đại học Nguyễn Trãi đẩy mạnh chuyển đổi số trong quản trị đại học và đào tạo ứng dụng năm 2026',
    date: '14/11/2026',
    category: 'Tin tiêu điểm',
    summary:
      'Nhà trường triển khai đồng bộ hệ thống quản trị nhân sự, lịch giảng dạy và điểm danh sinh trắc học kết hợp cổng thông tin học thuật công khai.',
    content: [
      'Trong chiến lược phát triển giai đoạn 2025 - 2030, Trường Đại học Nguyễn Trãi (NTU) tập trung hiện đại hóa hạ tầng công nghệ thông tin phục vụ công tác giảng dạy và quản trị đại học.',
      'Hệ thống tích hợp cơ sở dữ liệu cán bộ giảng viên, lịch trình giảng dạy và nhận diện khuôn mặt hỗ trợ tự động hóa quy trình chấm công, minh bạch hóa dữ liệu học thuật.',
      'Sinh viên và giảng viên có thể tra cứu trực tiếp danh bạ học thuật, thông tin bộ môn và các hướng nghiên cứu ngay trên cổng thông tin điện tử của Nhà trường.',
    ],
    image:
      'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 'news-2',
    title:
      'Hội thảo Khoa học Quốc gia về Trí tuệ Nhân tạo và Ứng dụng Thị giác Máy tính năm 2026',
    date: '10/11/2026',
    category: 'Nghiên cứu khoa học',
    summary:
      'Quy tụ các nhà khoa học, giảng viên và chuyên gia công nghệ chia sẻ các kết quả nghiên cứu mới về nhận diện sinh trắc học và học sâu.',
    content: [
      'Hội thảo do Khoa Công nghệ Thông tin tổ chức với sự tham gia của nhiều giảng viên, tiến sĩ và đại diện các doanh nghiệp công nghệ.',
      'Nhiều báo cáo khoa học xuất sắc của giảng viên và sinh viên đã được trình bày, khẳng định định hướng đại học ứng dụng gắn liền thực tiễn.',
    ],
    image:
      'https://images.unsplash.com/photo-1591115765373-5207764f72e7?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'news-3',
    title:
      'Lễ ký kết hợp tác đào tạo và tiếp nhận sinh viên thực tập với các doanh nghiệp Nhật Bản - Hàn Quốc',
    date: '05/11/2026',
    category: 'Hợp tác quốc tế',
    summary:
      'Mở rộng cơ hội thực tập hưởng lương và việc làm sau tốt nghiệp cho sinh viên các ngành CNTT, Ngôn ngữ và Quản trị kinh doanh.',
    content: [
      'Biên bản ghi nhớ hợp tác mở ra hàng trăm suất thực tập doanh nghiệp hàng năm cho sinh viên năm 3 và năm 4.',
      'Chương trình đào tạo theo đơn đặt hàng doanh nghiệp giúp sinh viên làm quen môi trường làm việc quốc tế ngay khi còn trên ghế nhà trường.',
    ],
    image:
      'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'news-4',
    title: 'Thông báo Tuyển sinh Đại học Chính quy năm 2026 và Chính sách Học bổng Nguyễn Trãi',
    date: '01/11/2026',
    category: 'Tuyển sinh',
    summary:
      'Công bố các phương thức xét tuyển đại học chính quy năm 2026 cùng quỹ học bổng khuyến khích tài năng dành cho tân sinh viên.',
    content: [
      'Nhà trường xét tuyển theo kết quả kỳ thi tốt nghiệp THPT, xét tuyển học bạ THPT và xét tuyển kết hợp chứng chỉ quốc tế.',
      'Thí sinh có thể đăng ký tư vấn trực tuyến ngay trên cổng thông tin tuyển sinh của trường.',
    ],
    image:
      'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=600&q=80',
  },
];

export const UPCOMING_EVENTS = [
  {
    day: '20',
    month: 'Th11',
    title: 'Lễ kỷ niệm Ngày Nhà giáo Việt Nam 20/11 & Vinh danh Giảng viên tiêu biểu',
    location: 'Hội trường lớn - Cơ sở 28A Lê Trọng Tấn',
  },
  {
    day: '28',
    month: 'Th11',
    title: 'Ngày hội Việc làm & Kết nối Doanh nghiệp NTU Career Fair 2026',
    location: 'Khuôn viên Trung tâm ĐH Nguyễn Trãi',
  },
  {
    day: '05',
    month: 'Th12',
    title: 'Bảo vệ Đồ án Tốt nghiệp Đại học chính quy đợt cuối năm 2026',
    location: 'Các phòng Hội đồng Khoa CNTT & Kinh tế',
  },
];
