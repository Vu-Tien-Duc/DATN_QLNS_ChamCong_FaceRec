// Đặc tả OpenAPI cho Phiếu lương, Cấu hình hệ thống và Trợ lý AI
module.exports = {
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

  '/api/phieu-luong/chi-tra': {
    post: {
      tags: ['11 - Bảng Lương & Thuế TNCN (Payroll)'],
      summary: '[🔒 Admin/BGH/Kế toán] Đánh dấu đã chi trả toàn bộ bảng lương đã khóa theo tháng',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['thang', 'nam'],
              properties: {
                thang: { type: 'integer', example: 12 },
                nam: { type: 'integer', example: 2026 },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Đánh dấu chi trả thành công' },
      },
    },
  },

  '/api/phieu-luong/{id}/chi-tra': {
    put: {
      tags: ['11 - Bảng Lương & Thuế TNCN (Payroll)'],
      summary: '[🔒 Admin/BGH/Kế toán] Đánh dấu đã chi trả một phiếu lương theo ID',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Đánh dấu chi trả phiếu lương thành công' },
      },
    },
  },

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
  '/api/he-thong/cau-hinh/hien-key-ai': {
    get: {
      tags: ['14 - Cấu Hình Hệ Thống Tập Trung (System Configs)'],
      summary: '[🔒 Admin] Giải mã và hiển thị nguyên bản API Key AI đang lưu trong cấu hình hệ thống',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Trả về API key đã giải mã' },
        403: { description: 'Chỉ Quản trị viên (admin) mới được phép' },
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
  '/api/tro-ly-ai/tro-chuyen-stream': {
    post: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Xác thực] Trò chuyện với Trợ lý AI theo luồng SSE Streaming (hỗ trợ trích dẫn RAG)',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['tin_nhan'],
              properties: {
                tin_nhan: { type: 'string', example: 'Quy định tính BHXH 14 ngày áp dụng thế nào?' },
                nha_cung_cap: { type: 'string', example: 'offline_mock' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Luồng sự kiện text/event-stream trả về từng token và nguồn trích dẫn' },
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
  },
  '/api/tro-ly-ai/tai-lieu/{id}/tep': {
    get: {
      tags: ['18 - Trợ Lý AI & Kho Tri Thức RAG (AI Assistant)'],
      summary: '[🔒 Cá nhân/Quản trị] Tải xuống tệp gốc của tài liệu tri thức RAG từ MinIO',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Stream tệp tài liệu gốc' },
        404: { description: 'Không tìm thấy tài liệu' },
      },
    },
  },
};

