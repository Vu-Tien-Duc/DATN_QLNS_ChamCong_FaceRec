// Đặc tả OpenAPI cho Ca làm việc, Lịch trình và Ngày nghỉ lễ
module.exports = {
  '/api/ca-lam-viec': {
    get: {
      tags: ['04 - Ca Làm Việc & Tiết Học (Shifts)'],
      summary: '[🔒 Xác thực] Danh sách cấu hình ca làm việc / tiết học',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy danh sách thành công' },
      },
    },
    post: {
      tags: ['04 - Ca Làm Việc & Tiết Học (Shifts)'],
      summary: '[🔒 Admin / TCCB / Đào tạo] Thêm mới ca làm việc / tiết dạy',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ten_ca', 'gio_bat_dau', 'gio_ket_thuc'],
              properties: {
                ten_ca: { type: 'string', example: 'Tiết 10-12 (Tối)' },
                gio_bat_dau: { type: 'string', example: '18:00' },
                gio_ket_thuc: { type: 'string', example: '20:30' },
                nguong_di_muon_phut: { type: 'integer', default: 15, example: 15 },
                kich_hoat: { type: 'boolean', default: true, example: true },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Tạo ca làm việc thành công' },
        400: { description: 'Dữ liệu đầu vào không hợp lệ (ví dụ: giờ bắt đầu trùng giờ kết thúc)' },
      },
    },
  },

  '/api/ca-lam-viec/{id}': {
    get: {
      tags: ['04 - Ca Làm Việc & Tiết Học (Shifts)'],
      summary: '[🔒 Xác thực] Chi tiết ca làm việc theo ID',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Lấy chi tiết thành công' },
        404: { description: 'Không tìm thấy ca làm việc' },
      },
    },
    put: {
      tags: ['04 - Ca Làm Việc & Tiết Học (Shifts)'],
      summary: '[🔒 Admin / TCCB / Đào tạo] Cập nhật ca làm việc',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ten_ca: { type: 'string', example: 'Ca Sáng (Điều chỉnh)' },
                gio_bat_dau: { type: 'string', example: '07:15' },
                gio_ket_thuc: { type: 'string', example: '09:45' },
                nguong_di_muon_phut: { type: 'integer', example: 15 },
                kich_hoat: { type: 'boolean', example: true },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cập nhật thành công' },
        400: { description: 'Dữ liệu cập nhật không hợp lệ' },
      },
    },
    delete: {
      tags: ['04 - Ca Làm Việc & Tiết Học (Shifts)'],
      summary: '[🔒 Admin / TCCB] Xóa ca làm việc (chặn nếu còn lịch, nhật ký chấm công, đơn từ hoặc ngoại lệ tham chiếu)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Xóa thành công' },
        409: { description: 'Ca đang được tham chiếu, không thể xóa' },
      },
    },
  },

  // 6. Lịch trình & Thời khóa biểu
  '/api/lich-trinh': {
    get: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Xác thực] Tra cứu lịch giảng dạy và lịch làm việc (phân trang & phạm vi quyền)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo ID giảng viên / cán bộ' },
        { name: 'ca_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo ID ca làm việc' },
        { name: 'thu_trong_tuan', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 6 }, description: 'Thứ trong tuần (0: CN, 1: T2, ..., 6: T7)' },
        { name: 'ngay_bat_dau', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Lọc từ ngày (YYYY-MM-DD)' },
        { name: 'ngay_ket_thuc', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Lọc đến ngày (YYYY-MM-DD)' },
        { name: 'ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Lọc lịch hiệu lực vào ngày cụ thể (YYYY-MM-DD)' },
        { name: 'nam_hoc', in: 'query', schema: { type: 'string', example: '2026-2027' }, description: 'Năm học' },
        { name: 'hoc_ky', in: 'query', schema: { type: 'integer', example: 1 }, description: 'Học kỳ (1, 2, 3)' },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 }, description: 'Số trang' },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 20 }, description: 'Số bản ghi mỗi trang' },
      ],
      responses: {
        200: { description: 'Lấy danh sách lịch thành công' },
      },
    },
    post: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Admin / BGH / Đào tạo / Trưởng khoa / Trưởng BM / Phó được ủy quyền] Tạo mới lịch phân công giảng dạy',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['nguoi_dung_id', 'phong_hoc', 'thu_trong_tuan', 'ngay_bat_dau', 'ngay_ket_thuc'],
              properties: {
                nguoi_dung_id: { type: 'string', format: 'uuid', example: '00000000-0000-4000-8000-000000000001' },
                ca_id: { type: 'string', format: 'uuid', nullable: true },
                mon_hoc_id: { type: 'string', format: 'uuid', nullable: true },
                phong_hoc: { type: 'string', example: 'A1-402' },
                co_so: { type: 'string', example: 'Cơ sở 1 - Hà Đông' },
                la_truc_tuyen: { type: 'boolean', default: false },
                thu_trong_tuan: { type: 'integer', minimum: 0, maximum: 6, example: 2 },
                tiet_bat_dau: { type: 'integer', example: 1 },
                so_tiet: { type: 'integer', example: 4 },
                gio_bat_dau: { type: 'string', example: '07:00' },
                gio_ket_thuc: { type: 'string', example: '11:30' },
                ngay_bat_dau: { type: 'string', format: 'date', example: '2026-09-01' },
                ngay_ket_thuc: { type: 'string', format: 'date', example: '2026-12-31' },
                lap_lai_hang_tuan: { type: 'boolean', default: true },
                loai_lich: { type: 'string', enum: ['chinh_khoa', 'day_bu'], default: 'chinh_khoa' },
                ngay_day_bu: { type: 'string', format: 'date', nullable: true },
                nam_hoc: { type: 'string', example: '2026-2027' },
                hoc_ky: { type: 'integer', example: 1 },
                ghi_chu: { type: 'string', example: 'Hệ điều hành nâng cao - K21' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Tạo lịch phân công thành công' },
        400: { description: 'Dữ liệu đầu vào không hợp lệ' },
        409: { description: 'Trùng lịch giảng viên, trùng phòng học hoặc trùng ngày nghỉ lễ' },
      },
    },
  },

  '/api/lich-trinh/hom-nay': {
    get: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Xác thực] Lấy danh sách lịch giảng dạy hiệu lực trong ngày (loại trừ ngày nghỉ lễ, tự áp dụng ngoại lệ & đổi ca)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Ngày cần tra cứu (YYYY-MM-DD, mặc định hôm nay)' },
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo ID giảng viên (theo phạm vi quyền)' },
      ],
      responses: {
        200: { description: 'Lấy danh sách lịch trong ngày thành công' },
      },
    },
  },

  '/api/lich-trinh/phong-hoc': {
    get: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Xác thực] Lấy danh sách phòng học & tọa độ GPS chuẩn đã đồng bộ 2 chiều từ DANH_SACH_PHONG_HOC',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Trả về danh sách phòng học kèm vi_do, kinh_do, ban_kinh_met' },
      },
    },
  },

  '/api/lich-trinh/{id}': {
    get: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Xác thực] Xem chi tiết một lịch giảng dạy',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Lấy thông tin thành công' },
        404: { description: 'Không tìm thấy lịch giảng dạy' },
      },
    },
    put: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Quyền xếp lịch] Cập nhật lịch giảng dạy',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ca_id: { type: 'string', format: 'uuid' },
                phong_hoc: { type: 'string', example: 'B2-205' },
                gio_bat_dau: { type: 'string', example: '12:30' },
                gio_ket_thuc: { type: 'string', example: '17:00' },
                ghi_chu: { type: 'string', example: 'Chuyển phòng học thực hành' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cập nhật thành công' },
        409: { description: 'Xung đột lịch giảng viên hoặc phòng học' },
      },
    },
    delete: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Quyền xếp lịch] Xóa lịch giảng dạy (chặn nếu đã có nhật ký chấm công hoặc đơn nghỉ phép)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Xóa thành công' },
        409: { description: 'Lịch đã phát sinh dữ liệu chấm công/đơn từ, không thể xóa' },
      },
    },
  },

  '/api/lich-trinh/{id}/ngoai-le': {
    post: {
      tags: ['06 - Lịch Phân Công Giảng Dạy (Schedules)'],
      summary: '[🔒 Giảng viên chính chủ / Quyền quản lý lịch] Ghi nhận ngoại lệ lịch (nghỉ / dạy bù)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ngay'],
              properties: {
                ngay: { type: 'string', format: 'date', example: '2026-09-18' },
                trang_thai: { type: 'string', enum: ['nghi', 'day_bu'], default: 'nghi' },
                ly_do: { type: 'string', example: 'Công tác hội đồng khoa học' },
                ngay_day_bu: { type: 'string', format: 'date', nullable: true, example: '2026-09-25' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Ghi nhận ngoại lệ lịch thành công' },
        409: { description: 'Trùng ngày nghỉ lễ, xung đột lịch dạy bù hoặc ngoại lệ đã bị khóa bởi đơn đổi ca đã duyệt' },
      },
    },
  },

  '/api/ngay-nghi-le': {
    get: {
      tags: ['07 - Danh Mục Ngày Nghỉ Lễ (Holidays)'],
      summary: '[🔒 Xác thực] Lấy danh sách ngày nghỉ lễ toàn trường (hỗ trợ kỳ nghỉ vắt năm)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'nam', in: 'query', schema: { type: 'integer', minimum: 1900, maximum: 2100, example: 2026 }, description: 'Lọc theo năm dương lịch' },
      ],
      responses: {
        200: {
          description: 'Lấy danh sách ngày nghỉ lễ thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    post: {
      tags: ['07 - Danh Mục Ngày Nghỉ Lễ (Holidays)'],
      summary: '[🔒 Admin / TCCB] Tạo ngày nghỉ lễ mới (chặn ngày không hợp lệ hoặc chồng lấn)',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ten_ngay_le', 'ngay_bat_dau', 'ngay_ket_thuc'],
              properties: {
                ten_ngay_le: { type: 'string', example: 'Nghỉ lễ Giỗ Tổ Hùng Vương 2026' },
                ngay_bat_dau: { type: 'string', format: 'date', example: '2026-04-26' },
                ngay_ket_thuc: { type: 'string', format: 'date', example: '2026-04-26' },
                huong_luong: { type: 'boolean', default: true, example: true },
                mo_ta: { type: 'string', example: 'Nghỉ lễ theo quy định nhà nước' },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Tạo ngày nghỉ lễ thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
        409: { description: 'Khoảng thời gian nghỉ lễ bị chồng lấn với kỳ nghỉ lễ khác' },
      },
    },
  },
  '/api/ngay-nghi-le/{id}': {
    get: {
      tags: ['07 - Danh Mục Ngày Nghỉ Lễ (Holidays)'],
      summary: '[🔒 Xác thực] Lấy chi tiết một ngày nghỉ lễ',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: {
          description: 'Lấy chi tiết ngày nghỉ lễ thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    put: {
      tags: ['07 - Danh Mục Ngày Nghỉ Lễ (Holidays)'],
      summary: '[🔒 Admin / TCCB] Cập nhật thông tin ngày nghỉ lễ',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ten_ngay_le: { type: 'string', example: 'Nghỉ lễ Giỗ Tổ Hùng Vương (Điều chỉnh)' },
                ngay_bat_dau: { type: 'string', format: 'date', example: '2026-04-26' },
                ngay_ket_thuc: { type: 'string', format: 'date', example: '2026-04-27' },
                huong_luong: { type: 'boolean', example: true },
                mo_ta: { type: 'string', example: 'Hoán đổi ngày nghỉ theo thông báo' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Cập nhật ngày nghỉ lễ thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    delete: {
      tags: ['07 - Danh Mục Ngày Nghỉ Lễ (Holidays)'],
      summary: '[🔒 Admin / TCCB] Xóa ngày nghỉ lễ khỏi hệ thống',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: {
          description: 'Xóa ngày nghỉ lễ thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },

  // 18. Cổng thông tin công khai Giảng viên
};
