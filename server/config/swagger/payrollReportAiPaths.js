// Swagger Paths: Reports, Notifications, Audit, Payroll, System Config & RAG AI
module.exports = {
  '/api/bao-cao/cham-cong': {
    get: {
      tags: ['12 - Báo Cáo & Thống Kê (Reports)'],
      summary: '[🔒 Cá nhân / Lãnh đạo đơn vị / Quản trị trường] Báo cáo tổng hợp số liệu chấm công và ngày phép',
      description: 'Giảng viên/Nhân viên xem của chính mình; Lãnh đạo đơn vị xem phạm vi đơn vị; Admin/BGH/TCCB/Kế toán/Kiểm toán xem toàn trường.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string' }, description: 'UUID giảng viên / nhân viên' },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string' }, description: 'UUID khoa / bộ môn / phòng ban' },
        { name: 'tu_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Từ ngày (YYYY-MM-DD)' },
        { name: 'den_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Đến ngày (YYYY-MM-DD)' },
      ],
      responses: {
        200: {
          description: 'Lấy báo cáo thống kê thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Lấy báo cáo thống kê chấm công thành công.',
                data: {
                  totalRecords: 15,
                  onTimeCount: 12,
                  lateCount: 2,
                  earlyLeaveCount: 0,
                  absentCount: 0,
                  excusedAbsenceCount: 1,
                  thieuCheckOutCount: 0,
                  approvedLeaveDays: 2,
                  weeklyTrend: [],
                },
              },
            },
          },
        },
      },
    },
  },

  '/api/bao-cao/hang-thang': {
    get: {
      tags: ['12 - Báo Cáo & Thống Kê (Reports)'],
      summary: '[🔒 Quản trị trường / Lãnh đạo đơn vị] Báo cáo tổng hợp ngày công chi tiết theo tháng',
      description: 'Tổng hợp chi tiết danh sách từng nhân sự trong tháng và xu hướng tuần toàn phạm vi.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'thang', in: 'query', schema: { type: 'integer', example: 10 }, description: 'Tháng (1-12)' },
        { name: 'nam', in: 'query', schema: { type: 'integer', example: 2026 }, description: 'Năm (2000-2100)' },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string' }, description: 'UUID đơn vị / khoa / bộ môn' },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 20 } },
      ],
      responses: {
        200: {
          description: 'Lấy báo cáo tháng thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Lấy báo cáo tổng hợp tháng 10/2026 thành công.',
                data: {
                  month: 10,
                  year: 2026,
                  totalUsers: 5,
                  report: [
                    {
                      nguoi_dung_id: '00000000-0000-4000-8000-000000000001',
                      ma_can_bo: 'GV001',
                      ho_ten: 'TS. Trần Thị Bích',
                      email: 'giangvien.bich@university.edu.vn',
                      vai_tro_chinh: 'giang_vien',
                      ten_phong_ban: 'Khoa CNTT',
                      tong_so_ca: 16,
                      so_lan_dung_gio: 14,
                      so_lan_di_muon: 1,
                      so_lan_ve_som: 0,
                      so_lan_vang_mat: 0,
                      so_lan_co_phep: 1,
                      so_lan_thieu_check_out: 0,
                      ty_le_chuyen_can: 94,
                    },
                  ],
                  weeklyTrend: [],
                },
              },
            },
          },
        },
      },
    },
  },

  '/api/bao-cao/du-lieu-xuat': {
    get: {
      tags: ['12 - Báo Cáo & Thống Kê (Reports)'],
      summary: '[🔒 Xác thực] Trích xuất dữ liệu đa chiều 5 Sheets phục vụ xuất file Excel tổng hợp',
      description: 'Trả về cấu trúc dữ liệu 5 sheet đã khử công thức Excel: tong_quan, thong_ke_nhan_su, nhat_ky_cham_cong, don_nghi_phep, thong_ke_theo_ngay.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'thang', in: 'query', schema: { type: 'integer', example: 10 }, description: 'Tháng cần xuất (1-12)' },
        { name: 'nam', in: 'query', schema: { type: 'integer', example: 2026 }, description: 'Năm (2000-2100)' },
        { name: 'tu_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Từ ngày (YYYY-MM-DD)' },
        { name: 'den_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Đến ngày (YYYY-MM-DD)' },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string' }, description: 'UUID đơn vị' },
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string' }, description: 'UUID nhân sự' },
      ],
      responses: {
        200: {
          description: 'Lấy dữ liệu xuất báo cáo thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Trích xuất dữ liệu báo cáo Excel thành công.',
                data: {
                  tong_quan: {},
                  nhat_ky_cham_cong: [],
                  don_nghi_phep: [],
                  thong_ke_nhan_su: [],
                  thong_ke_theo_ngay: [],
                },
              },
            },
          },
        },
      },
    },
  },

  // 11. Thông báo người dùng
  '/api/thong-bao': {
    get: {
      tags: ['15 - Hệ Thống Thông Báo (Notifications)'],
      summary: '[🔒 Cá nhân] Lấy danh sách thông báo của người dùng (chấm công, lịch dạy và đơn nghỉ phép)',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'thoi_diem_doc_gan_nhat',
          in: 'query',
          schema: { type: 'string', format: 'date-time' },
          description: 'Mốc thời gian ISO đánh dấu đã đọc gần nhất để đếm so_chua_doc',
        },
      ],
      responses: {
        200: {
          description: 'Lấy danh sách thông báo thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Lấy danh sách thông báo thành công.',
                data: {
                  tong_so: 1,
                  so_chua_doc: 1,
                  danh_sach_thong_bao: [
                    {
                      id: 'leave-00000000-0000-4000-8000-000000000001',
                      tieu_de: 'Đơn xin nghỉ phép đã được duyệt',
                      noi_dung: 'Đơn nghỉ từ 25/09/2026 đến 25/09/2026 đã được phê duyệt.',
                      loai: 'don_tu',
                      trang_thai: 'success',
                      thoi_gian: '2026-09-23T08:30:00.000Z',
                      duong_dan: '/don-nghi-phep',
                    },
                  ],
                },
              },
            },
          },
        },
      },
    },
  },

  // 12. Nhật ký kiểm toán (Audit Logs)
  '/api/nhat-ky-kiem-toan': {
    get: {
      tags: ['13 - Nhật Ký Kiểm Toán (Audit Logs)'],
      summary: '[🔒 Admin/BGH/TCCB] Tra cứu nhật ký kiểm toán hệ thống (Audit Logs)',
      description: 'Hỗ trợ lọc theo nguoi_thuc_hien_id, hanh_dong, loai_doi_tuong, ket_qua, tim_kiem, tu_ngay/den_ngay và phân trang.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'nguoi_thuc_hien_id', in: 'query', schema: { type: 'string' }, description: 'UUID người thực hiện hoặc system' },
        { name: 'hanh_dong', in: 'query', schema: { type: 'string' }, description: 'Tên hành động (vd: UPDATE_SYSTEM_CONFIG, USER_LOGIN)' },
        { name: 'loai_doi_tuong', in: 'query', schema: { type: 'string' }, description: 'Loại đối tượng (nguoi_dung, cau_hinh_he_thong, tai_lieu_rag...)' },
        { name: 'ket_qua', in: 'query', schema: { type: 'string', enum: ['success', 'failed'] }, description: 'Trạng thái thành công hay thất bại' },
        { name: 'tim_kiem', in: 'query', schema: { type: 'string' }, description: 'Từ khóa tìm kiếm (hành động, IP, người thực hiện, chi tiết)' },
        { name: 'tu_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Từ ngày (YYYY-MM-DD, giờ VN)' },
        { name: 'den_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Đến ngày (YYYY-MM-DD, giờ VN)' },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 20 } },
      ],
      responses: {
        200: {
          description: 'Lấy danh sách nhật ký kiểm toán thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Lấy danh sách nhật ký kiểm toán (Audit Logs) thành công.',
                data: {
                  totalRecords: 1,
                  summary: { totalRecords: 1, successCount: 1, failedCount: 0 },
                  logs: [
                    {
                      id: '00000000-0000-4000-8000-000000000001',
                      nguoi_thuc_hien: { id: '00000000-0000-4000-8000-000000000002', ho_ten: 'Quản trị viên', email: 'admin@ntu.edu.vn', vai_tro_chinh: 'admin' },
                      hanh_dong: 'UPDATE_SYSTEM_CONFIG',
                      loai_doi_tuong: 'cau_hinh_he_thong',
                      doi_tuong_id: 'LUONG_CO_SO',
                      ket_qua: 'success',
                      thoi_diem: '2026-10-16T08:00:00.000Z',
                    },
                  ],
                  pagination: { page: 1, limit: 20, totalPages: 1, totalDocs: 1, hasNextPage: false, hasPrevPage: false },
                },
              },
            },
          },
        },
      },
    },
  },

  '/api/nhat-ky-kiem-toan/xac-minh-toan-ven': {
    get: {
      tags: ['13 - Nhật Ký Kiểm Toán (Audit Logs)'],
      summary: '[🔒 Admin/BGH/TCCB] Xác thực tính toàn vẹn chuỗi hash SHA-256 nhật ký kiểm toán',
      description: 'Kiểm tra chuỗi hash liên kết giữa các bản ghi audit log để phát hiện mọi hành vi can thiệp hoặc sửa đổi dữ liệu trái phép.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 1000 }, description: 'Số lượng bản ghi gần nhất cần đối soát (10..5000)' },
      ],
      responses: {
        200: {
          description: 'Kiểm tra toàn vẹn thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Đối soát toàn vẹn chuỗi Hash (SHA-256) thành công: Dữ liệu kiểm toán an toàn 100%.',
                data: {
                  isValid: true,
                  hopLe: true,
                  loiTaiId: null,
                  totalChecked: 150,
                  validCount: 150,
                  tamperedCount: 0,
                  brokenChainCount: 0,
                  tamperedLogs: [],
                  genesisHash: '0000000000000000000000000000000000000000000000000000000000000000',
                  latestHash: 'a1b2c3...',
                  checkedAt: '2026-11-21T09:00:00.000Z',
                },
              },
            },
          },
        },
      },
    },
  },

  // 13. Phiếu lương & Khóa sổ lương
  '/api/phieu-luong/khoi-tao': {
    post: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/Kế toán] Tạo & tính toán Snapshot bảng lương năm 2026',
      description: 'Tính toán giờ dạy thực tế, giờ vượt chuẩn, phụ cấp, trích nộp BHXH/BHYT/BHTN và thuế TNCN lũy tiến 5 bậc.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['thang', 'nam'],
              properties: {
                thang: { type: 'integer', example: 10, description: 'Tháng tính lương (1-12)' },
                nam: { type: 'integer', example: 2026, description: 'Năm tính lương (2000-2100)' },
                don_vi_id: { type: 'string', example: '00000000-0000-4000-8000-000000000001', description: 'UUID đơn vị / khoa (tùy chọn)' },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Tạo hoặc làm mới bảng lương thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong': {
    get: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán/Trưởng khoa/Cá nhân] Lấy danh sách bảng lương theo phạm vi phân quyền',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'thang', in: 'query', schema: { type: 'integer', example: 10 }, description: 'Tháng (1-12)' },
        { name: 'nam', in: 'query', schema: { type: 'integer', example: 2026 }, description: 'Năm (>= 2000)' },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string' }, description: 'UUID đơn vị / khoa' },
        { name: 'trang_thai', in: 'query', schema: { type: 'string', enum: ['nhap', 'cho_duyet', 'da_duyet', 'da_chi_tra'] } },
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string' }, description: 'UUID nhân sự' },
      ],
      responses: {
        200: {
          description: 'Lấy danh sách bảng lương thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/cua-toi': {
    get: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Cá nhân] Giảng viên/Nhân viên tra cứu phiếu lương của chính mình',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'thang', in: 'query', schema: { type: 'integer', example: 10 } },
        { name: 'nam', in: 'query', schema: { type: 'integer', example: 2026 } },
      ],
      responses: {
        200: {
          description: 'Lấy phiếu lương cá nhân thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/tong-hop': {
    get: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán/Trưởng khoa] Tổng hợp thống kê quỹ lương, tổng giờ vượt chuẩn và thuế TNCN',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'thang', in: 'query', schema: { type: 'integer', example: 10 }, description: 'Tháng' },
        { name: 'nam', in: 'query', schema: { type: 'integer', example: 2026 }, description: 'Năm' },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string' }, description: 'UUID đơn vị / khoa (tùy chọn)' },
      ],
      responses: {
        200: {
          description: 'Lấy báo cáo tổng hợp quỹ lương thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/khoa': {
    post: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán] Khóa sổ bảng lương theo tháng & chốt công',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['thang', 'nam'],
              properties: {
                thang: { type: 'integer', example: 10 },
                nam: { type: 'integer', example: 2026 },
                don_vi_id: { type: 'string', description: 'UUID đơn vị / khoa (tùy chọn)' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Khóa sổ lương thành công' },
      },
    },
  },
  '/api/phieu-luong/mo-khoa': {
    post: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán] Mở khóa sổ bảng lương theo tháng kèm lý do',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['thang', 'nam', 'ly_do'],
              properties: {
                thang: { type: 'integer', example: 10 },
                nam: { type: 'integer', example: 2026 },
                don_vi_id: { type: 'string', description: 'UUID đơn vị / khoa (tùy chọn)' },
                ly_do: { type: 'string', example: 'Điều chỉnh bổ sung giờ vượt chuẩn' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Mở khóa bảng lương thành công' },
      },
    },
  },
  '/api/phieu-luong/{id}': {
    get: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Chi tiết] Xem chi tiết một phiếu lương kèm phụ cấp và giảm trừ',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        200: {
          description: 'Chi tiết phiếu lương',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/{id}/khoa': {
    put: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán] Khóa một phiếu lương chống sửa đổi (qua ID phiếu lương)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        200: {
          description: 'Khóa phiếu lương thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/{id}/mo-khoa': {
    put: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán] Mở khóa một phiếu lương (qua ID phiếu lương)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ly_do'],
              properties: {
                ly_do: { type: 'string', example: 'Mở khóa điều chỉnh' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Mở khóa phiếu lương thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/xuat-excel': {
    get: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán/Trưởng khoa] Xuất dữ liệu Excel bảng lương toàn trường/khoa',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'thang', in: 'query', required: true, schema: { type: 'integer', example: 10 } },
        { name: 'nam', in: 'query', required: true, schema: { type: 'integer', example: 2026 } },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string' } },
      ],
      responses: {
        200: {
          description: 'Dữ liệu bảng lương Excel đã chuẩn hóa và khử công thức',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/phieu-luong/{id}/xuat-pdf': {
    get: {
      tags: ['11 - Quản Lý Bảng Lương & Snapshot (Payrolls)'],
      summary: '[🔒 Admin/BGH/Kế toán/Cá nhân] Xuất dữ liệu in ấn phiếu lương PDF theo ID',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        200: {
          description: 'Dữ liệu in ấn phiếu lương PDF',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },

  // 14. Sinh trắc học khuôn mặt (Face AI),

  '/api/he-thong/cau-hinh': {
    get: {
      tags: ['14 - Cấu Hình Hệ Thống Tập Trung (System Configs)'],
      summary: '[🔒 Admin] Lấy toàn bộ tham số cấu hình hệ thống (In-memory Cache)',
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: 'Lấy danh sách cấu hình hệ thống thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    put: {
      tags: ['14 - Cấu Hình Hệ Thống Tập Trung (System Configs)'],
      summary: '[🔒 Admin] Cập nhật tham số cấu hình (tự động ghi Audit Log & làm mới RAM Cache)',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                khoa_cau_hinh: { type: 'string', example: 'LUONG_CO_SO' },
                gia_tri: { example: 2530000 },
                danh_sach_cau_hinh: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      khoa_cau_hinh: { type: 'string' },
                      gia_tri: {},
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Cập nhật cấu hình thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },

  // 16. Danh mục môn học,

  '/api/tro-ly-ai/che-do': {
    get: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân] Lấy danh sách chế độ trò chuyện AI hỗ trợ',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Thành công' },
      },
    },
  },
  '/api/tro-ly-ai/nha-cung-cap': {
    get: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân] Lấy danh sách nhà cung cấp AI khả dụng (Gemini / Groq / DeepSeek)',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Thành công' },
      },
    },
  },
  '/api/tro-ly-ai/tro-chuyen': {
    post: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân] Trò chuyện với Trợ lý AI tích hợp RAG và đính kèm tệp',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['tin_nhan'],
              properties: {
                tin_nhan: { type: 'string', example: 'Hôm nay tôi có lịch dạy những ca nào?' },
                che_do: { type: 'string', enum: ['hr_work', 'research', 'survey', 'rag_doc', 'general'], default: 'hr_work' },
                nha_cung_cap: { type: 'string', enum: ['gemini', 'groq', 'deepseek', 'offline_mock'] },
                mo_hinh: { type: 'string', example: 'gemini-2.5-flash' },
                dung_rag: { type: 'boolean', default: false },
                danh_sach_tai_lieu_id: { type: 'array', items: { type: 'string', format: 'uuid' } },
                lich_su: { type: 'array', items: { type: 'object' } },
              },
            },
          },
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                tin_nhan: { type: 'string' },
                che_do: { type: 'string' },
                file: { type: 'string', format: 'binary' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Phản hồi AI kèm nguồn trích dẫn RAG' },
      },
    },
  },
  '/api/tro-ly-ai/tai-lieu': {
    get: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân] Liệt kê tài liệu trong Kho tri thức RAG',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Danh sách tài liệu RAG' },
      },
    },
    post: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân/Quản trị] Tải lên và phân đoạn tài liệu vào Kho tri thức RAG (PDF/DOCX/DOC/TXT/MD)',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['file'],
              properties: {
                file: { type: 'string', format: 'binary' },
                tieu_de: { type: 'string', example: 'Quy chế chấm công 2026' },
                pham_vi: { type: 'string', enum: ['ca_nhan', 'toan_truong'], default: 'ca_nhan' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Nạp tài liệu thành công' },
      },
    },
  },
  '/api/tro-ly-ai/tai-lieu/{id}': {
    get: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân] Xem chi tiết tài liệu RAG',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 50 }, description: 'Số đoạn xem trước tối đa' },
      ],
      responses: {
        200: { description: 'Chi tiết tài liệu' },
      },
    },
    delete: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân/Quản trị] Xóa tài liệu khỏi Kho tri thức RAG',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Xóa thành công' },
      },
    },
  }
};
