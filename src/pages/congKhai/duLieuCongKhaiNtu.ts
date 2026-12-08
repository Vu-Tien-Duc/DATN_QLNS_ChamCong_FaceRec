export interface NtuNewsItem {
  id: string;
  date: string;
  category: string;
  title: string;
  summary: string;
  image: string;
  featured?: boolean;
}

export interface NtuEventItem {
  id: string;
  day: string;
  month: string;
  title: string;
}

export interface NtuAdmissionItem {
  id: string;
  date: string;
  badge: string;
  badgeTone: 'navy' | 'orange' | 'neutral';
  title: string;
  summary: string;
  href: string;
}

export interface NtuMajorItem {
  id: string;
  name: string;
  groupValue: string;
  iconName:
    | 'computer'
    | 'architecture'
    | 'interior'
    | 'design'
    | 'pr'
    | 'business'
    | 'finance'
    | 'accounting'
    | 'japan'
    | 'korea'
    | 'languages'
    | 'tourism';
}

export interface NtuTestimonialItem {
  id: string;
  name: string;
  role: string;
  subtitle: string;
  highlightSubtitle?: boolean;
  featured?: boolean;
  avatar: string;
  quote: string;
}

export const NTU_IMAGES = {
  campusHero:
    'https://lh3.googleusercontent.com/aida/ALJJyrBtKBbcNWAw0ZZNt7GFbgdLC0fCTiphmpzHAVij0fW7FeFIM_6_uccFRQl0TvQ3yzUi-mQ9xC6ElmHp51iC3e5dy8C9F3Tr04iWqgj-tKdsSR3mwDhg3vuQn2S-_MMczVXSLlkdRrQ-XMnvd2avvtHLXrxv5YVtL18pa_iqMXuj7WQMLDsncMNXkl4ePX4DcxoLkkvim4M8enmghgpjni4jWormGoZQm6YBxMTWQg6ZvR2uIQ',
  greenArchitecture:
    'https://lh3.googleusercontent.com/aida/ALJJyrCbuoICNe-THf83hSu9MVVTdg518ITmRF2zexYeeoaD9mZJIePddUGRZMUjFasX5VkESMfMTHlHUYJNt2FTvj5lOufyKRF_k0Pzx98UHAmEmKyufQ4fOYfOwPR5JP8MbkKktgwOPyWqcI2QCSUNt1X7YNlZOkaZ9Y5pa3OJbpxzfP6KpZPu3Wv4_CEvnKLBI5hNvjQy0uH1p7DCb7feAg9YRFuSQtQhhCNFQCZB00xBtQXDABQ',
  lightingWorkshop:
    'https://lh3.googleusercontent.com/aida/ALJJyrDqiIuNexHhBhDC6liH1_2iqKxoxbLwTFtI1sl6Mi9lSd0kF0i_2DF-QvtrP5lfWmbvzqfkePZG6jhNRuXAlFDgt_sW9w2I20NUjgz2fsLsWw18XXe-5prS7RJgKeJlqqfLDwWsX0yiM6YfS17O3mdomwH2xSJ_t5aXXIDaI-rrVDv7SBFbpsOz79SMiaF133X7mAkbJ7Uu5kCzSR3cS1HsIPjTkD3VSnMuqP-MSvPoyyNo3-ZbBx1m',
  galaSaoMai:
    'https://lh3.googleusercontent.com/aida/ALJJyrDrocIYsbfQs6bSlShvSJff13Wdpwserp0RV3wx0-SfDNiET14HM1D1BMF1xKE_EaH_Vjp1LfjhOTx-kACrPNoH9LXnxn5yGj-k_VS_ximPBCDpOMP952G1x_XyJKPpJDQt_RxoKiRWBB1o6IhaxCLlWX6m_Ttcq2DzAZOggJol73ryRr05uNL_P3Sm0z2xwXXgD8o2dmpostaG9iJAm5sBFCJrxEbH17MQ_Qy1ZC0kLfY0mf5tB22e4OjB',
  admissionsBanner:
    'https://lh3.googleusercontent.com/aida/ALJJyrBjOhGPVlOgrxgtyfCmoeJUQ4IP3fqW5SAM1X4U6aosvjWQbf-PMPAHssKjRW12FbemBaNwxQz5SnLRBNm0cgVqwbb-SBkWFBXpHTf8HsJJxnrQa79KgIpkc7mnTvY_zqpOdc-_-_mUJ_IWUva8OWEGBznuFz5SkWUZrGZXHcK4W0Ud1z524LJftDPHetLKDK48-MLv6_mgitMV8hHc8Wm-ZB0LRhb0UVPGLqTN7y1Z2VhZ0EGNYUSVajo',
  greenCampus:
    'https://lh3.googleusercontent.com/aida/ALJJyrCTK1LcUsbFbIJfy9OOOUlRNqHwsCGJymZY851rZ35o7u5DbctVADChZJ46yv2s23xnt_wPLwF5v6nuY6a6gtUDn87JTLd7fLpP69iEWGAGWg7-j3R_WXfF2ZJgUupndp2PKsPEmLaUGZTT6V-9WAUIJLW6kDhkeqvDVCEG4fwZB5LBFV3r8GHYMWExgG6f2Rca4WUwbrnNRT4fS5I7G5smPrTe3_UErErK1xN0lmHxw3TM1ddFhdscWesX',
  avatarTuan:
    'https://lh3.googleusercontent.com/aida/ALJJyrD91p8ttnJJqJXm1riMTrx8BVWQuoS1P50VRWW0Kzv3adXRTj7vtIEcS3ykcSIk1F_Qj0oGtPh8n-H6j601QJ_CUW_A2Vtm7tCb-9dmHMGdTYKwzi1K71t4f2TXNkLInFgZCQMEAzx6JfcpAY5tiigT1xuEIlTjDIgLpO7TeWpQTLyoVjqNK2ULUe0wJsgbUv3SsrmopJOLt7fMMZL3eFO6LATac9DagbpPM4RQBzXuiGmKkPhOhA42IA',
  avatarNham:
    'https://lh3.googleusercontent.com/aida/ALJJyrB2kUgLC3n9CeSTSLK1hghSH24Aq3lk7zYYKAcME-E20Us_JdNfRMkSIDCnakh0Os65WtUSHBT7EedteCcJOipiVbhbR0lUIw6VJ0Uy91ko7Qir-XYGGMkfFqvHRAR88HcC6VOm3hdpfkU7-yab_-LBzMAvxLJmgvC9lS8Qv95ez6DSc9SC6y6UWCE-3XgjY5-cRAGNzz7qtDE5nzmiycIr24_O9xjpfrWZ_vqfZu3ACj8mxss7PV8riR0k',
};

export const NTU_STATS = [
  {
    value: '18+',
    title: 'Năm hình thành & phát triển',
    desc: 'Đào tạo đại học ứng dụng từ năm 2008',
  },
  {
    value: '10.000+',
    title: 'Sinh viên tốt nghiệp',
    desc: 'Làm việc tại doanh nghiệp trong và ngoài nước',
  },
  {
    value: '100+',
    title: 'Đối tác quốc tế',
    desc: 'Nhật Bản, Hàn Quốc, Singapore, Trung Quốc',
  },
  {
    value: '11',
    title: 'Ngành đào tạo mũi nhọn',
    desc: 'Công nghệ, Kiến trúc, Kinh tế & Ngôn ngữ',
  },
];

export const NTU_NEWS: NtuNewsItem[] = [
  {
    id: 'news-1',
    date: '30 Tháng 11, 2026',
    category: 'Thành tích sinh viên',
    title:
      'Đưa tinh hoa võ cổ truyền vào kiến trúc xanh, sinh viên NTU giành giải thưởng cấp quốc gia',
    summary:
      'Đồ án kiến trúc của sinh viên Khoa Kiến trúc – Nội thất Trường Đại học Nguyễn Trãi gây ấn tượng mạnh khi kết hợp hài hòa giá trị văn hóa truyền thống với giải pháp công trình tiết kiệm năng lượng bền vững.',
    image: NTU_IMAGES.greenArchitecture,
    featured: true,
  },
  {
    id: 'news-2',
    date: '27 Tháng 11, 2026',
    category: 'Học thuật',
    title:
      'Giảng viên, sinh viên NTU tiếp cận xu hướng kiến tạo đô thị tại Hội thảo Quốc tế về chiếu sáng',
    summary:
      'Chuỗi tọa đàm quốc tế giúp giảng viên và sinh viên NTU cập nhật các tiêu chuẩn thiết kế chiếu sáng thông minh, bền vững và thân thiện môi trường cho đô thị hiện đại.',
    image: NTU_IMAGES.lightingWorkshop,
  },
  {
    id: 'news-3',
    date: '20 Tháng 11, 2026',
    category: 'Cộng đồng NTU',
    title:
      'Hơn 2.000 sinh viên NTU xúc động gặp gỡ những người lính làm nên lịch sử tại chương trình lần thứ 4',
    summary:
      'Chương trình "Người kính trọng trở về" lần thứ 4 lan tỏa tinh thần tri ân, bồi đắp lòng tự hào dân tộc và trách nhiệm xã hội cho thế hệ sinh viên Đại học Nguyễn Trãi.',
    image: NTU_IMAGES.campusHero,
  },
  {
    id: 'news-4',
    date: '16 Tháng 11, 2026',
    category: 'Đời sống sinh viên',
    title:
      'Sinh viên Quan hệ công chúng NTU duyên dáng tỏa sáng tại Gala Sao Mai 2026',
    summary:
      'Bản lĩnh sân khấu, kỹ năng truyền thông chuyên nghiệp và tinh thần sáng tạo đã giúp sinh viên Khoa Quan hệ công chúng NTU để lại dấu ấn nổi bật tại đêm Gala Sao Mai 2026.',
    image: NTU_IMAGES.galaSaoMai,
  },
];

export const NTU_EVENTS: NtuEventItem[] = [
  {
    id: 'ev-1',
    day: '15',
    month: 'Tháng 11',
    title: 'Cuộc thi "Giám đốc Kinh tế Tương lai 2026" – Khơi dậy khát vọng kết nối thị trường',
  },
  {
    id: 'ev-2',
    day: '13',
    month: 'Tháng 11',
    title: 'Công bố chính thức 30 cầu thủ xuất sắc đội tuyển bóng đá NTU FC 2026 – 2027',
  },
  {
    id: 'ev-3',
    day: '12',
    month: 'Tháng 11',
    title: 'Chương trình "Người kính trọng trở về" lần thứ 4: Kết nối ký ức lịch sử',
  },
  {
    id: 'ev-4',
    day: '08',
    month: 'Tháng 11',
    title: 'Tuần lễ Đa văn hóa & Cuộc thi nói tiếng Hàn Quốc – Nhật Bản NTU',
  },
];

export const NTU_ADMISSIONS: NtuAdmissionItem[] = [
  {
    id: 'adm-1',
    date: '03 Tháng 02, 2026',
    badge: 'Chính quy',
    badgeTone: 'navy',
    title: 'Thông tin các ngành tuyển sinh Đại học chính quy năm 2026',
    summary: 'Tổng hợp mã ngành, tổ hợp xét tuyển và học bổng dành cho tân sinh viên K26 NTU.',
    href: '#nganh-dao-tao',
  },
  {
    id: 'adm-2',
    date: '15 Tháng 07, 2026',
    badge: 'Nhập học',
    badgeTone: 'orange',
    title: 'Quyết định công nhận thí sinh trúng tuyển và hướng dẫn nhập học đợt 1 năm 2026',
    summary:
      '5 bước xác nhận nhập học trực tuyến trên hệ thống của Bộ GD&ĐT và hoàn thiện hồ sơ tại NTU.',
    href: '#dang-ky-tu-van',
  },
  {
    id: 'adm-3',
    date: '20 Tháng 06, 2026',
    badge: 'Quốc tế 2+2',
    badgeTone: 'neutral',
    title: 'Thông tin tuyển sinh chương trình đào tạo từ xa & chuyển tiếp quốc tế 2+2',
    summary:
      'Cơ hội học tập 2 năm tại NTU và 2 năm chuyển tiếp nhận bằng tại Nhật Bản, Hàn Quốc, Singapore.',
    href: '#nganh-dao-tao',
  },
];

export const NTU_MAJORS: NtuMajorItem[] = [
  { id: 'cntt', name: 'Công nghệ thông tin', groupValue: 'Công nghệ thông tin', iconName: 'computer' },
  { id: 'kt', name: 'Kiến trúc', groupValue: 'Kiến trúc / Thiết kế nội thất', iconName: 'architecture' },
  { id: 'tknt', name: 'Thiết kế nội thất', groupValue: 'Kiến trúc / Thiết kế nội thất', iconName: 'interior' },
  { id: 'tkdh', name: 'Thiết kế đồ họa', groupValue: 'Thiết kế đồ họa', iconName: 'design' },
  { id: 'qhcc', name: 'Quan hệ công chúng', groupValue: 'Quản trị kinh doanh / Quan hệ công chúng', iconName: 'pr' },
  { id: 'qtkd', name: 'Quản trị kinh doanh', groupValue: 'Quản trị kinh doanh / Quan hệ công chúng', iconName: 'business' },
  { id: 'tcnh', name: 'Tài chính – Ngân hàng', groupValue: 'Kế toán / Tài chính – Ngân hàng', iconName: 'finance' },
  { id: 'ktdn', name: 'Kế toán doanh nghiệp', groupValue: 'Kế toán / Tài chính – Ngân hàng', iconName: 'accounting' },
  { id: 'nnn', name: 'Ngôn ngữ Nhật', groupValue: 'Ngôn ngữ Nhật / Hàn / Trung / Anh', iconName: 'japan' },
  { id: 'hqh', name: 'Hàn Quốc học', groupValue: 'Ngôn ngữ Nhật / Hàn / Trung / Anh', iconName: 'korea' },
  { id: 'tqh', name: 'Trung Quốc học & Anh học', groupValue: 'Ngôn ngữ Nhật / Hàn / Trung / Anh', iconName: 'languages' },
  { id: 'qtkddl', name: 'Quản trị KD Du lịch', groupValue: 'Quản trị kinh doanh du lịch', iconName: 'tourism' },
];

export const NTU_TESTIMONIALS: NtuTestimonialItem[] = [
  {
    id: 'test-1',
    name: 'TS. Trần Minh Tuấn',
    role: 'Giảng viên Khoa Công nghệ thông tin',
    subtitle: 'Trường Đại học Nguyễn Trãi',
    avatar: NTU_IMAGES.avatarTuan,
    quote:
      'Với tôi, mỗi ngày giảng dạy tại NTU không chỉ là truyền đạt kiến thức chuyên môn, mà là cơ hội đồng hành cùng sinh viên trong môi trường giảng đường doanh nghiệp cởi mở, tôn trọng và gắn kết thực tiễn. Tại đây, các em được lắng nghe, thử sức với dự án thật và tự tin khẳng định năng lực nghề nghiệp trước khi tốt nghiệp.',
  },
  {
    id: 'test-2',
    name: 'Nguyễn Quang Nhâm',
    role: 'Sinh viên K20, ngành Kiến trúc',
    subtitle: 'Giải Thiết kế Quốc tế IBDA 2026',
    highlightSubtitle: true,
    featured: true,
    avatar: NTU_IMAGES.avatarNham,
    quote:
      'Tôi lựa chọn Đại học Nguyễn Trãi là nơi bắt đầu hành trình đại học và theo đuổi đam mê kiến trúc xanh. Với tôi, NTU không chỉ là một ngôi trường, mà là một phần thanh xuân chắp cánh cho những ước mơ trở thành sự thật. Tại đây, tôi tìm thấy những người thầy tận tâm, sẵn sàng truyền cảm hứng, cùng bạn bè vượt qua các đồ án lớn và gặt hái giải thưởng quốc tế IBDA 2026. Môi trường học tập hiện đại, thực tiễn giúp tôi trưởng thành mỗi ngày.',
  },
  {
    id: 'test-3',
    name: 'Nguyễn Đức Đô',
    role: 'K19, Ngành Ngôn ngữ Nhật',
    subtitle: 'Học bổng chuyển tiếp 2+2 Nhật Bản',
    avatar: NTU_IMAGES.galaSaoMai,
    quote:
      'Điều khiến mình ấn tượng nhất tại Đại học Nguyễn Trãi là đội ngũ giảng viên luôn tận tâm, gần gũi và hỗ trợ sinh viên cả trong học tập lẫn định hướng nghề nghiệp quốc tế. Nhờ lộ trình chuẩn 2 ngoại ngữ và kết nối doanh nghiệp Nhật Bản, mình đã giành học bổng chuyển tiếp 2+2 sang Đại học Đông Á Nhật Bản và tự tin làm việc trong môi trường toàn cầu.',
  },
];

export const NTU_CONSULTATION_MAJORS = [
  'Công nghệ thông tin',
  'Kiến trúc / Thiết kế nội thất',
  'Thiết kế đồ họa',
  'Ngôn ngữ Nhật / Hàn / Trung / Anh',
  'Quản trị kinh doanh / Quan hệ công chúng',
  'Kế toán / Tài chính – Ngân hàng',
  'Quản trị kinh doanh du lịch',
];
