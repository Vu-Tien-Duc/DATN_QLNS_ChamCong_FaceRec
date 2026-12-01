// Đặc tả OpenAPI cho Đơn nghỉ phép và Môn học
module.exports = {
  '/api/don-nghi-phep': {
    post: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Cá nhân] Tạo đơn xin nghỉ phép / dạy bù / đổi ca / giải trình',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['loai_don', 'ly_do', 'ngay_bat_dau', 'ngay_ket_thuc'],
              properties: {
                loai_don: { type: 'string', enum: ['nghi_phep', 'day_bu', 'doi_ca', 'nghi_om', 'viec_rieng', 'giai_trinh_cong', 'giai_trinh_thieu_check_out'], example: 'nghi_phep' },
                ngay_bat_dau: { type: 'string', format: 'date', example: '2026-09-15' },
                ngay_ket_thuc: { type: 'string', format: 'date', example: '2026-09-17' },
                nua_ngay: { type: 'boolean', example: false, description: 'Nghỉ nửa ngày (0.5 ngày)' },
                so_tiet_nghi: { type: 'integer', example: 3, description: 'Số tiết nghỉ giảng dạy (nếu có)' },
                lich_trinh_id: { type: 'string', format: 'uuid', description: 'Bắt buộc khi loai_don là day_bu hoặc doi_ca' },
                ca_thay_the_id: { type: 'string', format: 'uuid', description: 'ID ca thay thế (khi đổi ca)' },
                giang_vien_day_thay_id: { type: 'string', format: 'uuid', description: 'ID giảng viên dạy thay (khi đổi ca)' },
                ngay_day_bu: { type: 'string', format: 'date', description: 'Ngày dạy bù (bắt buộc với day_bu, tùy chọn với doi_ca)' },
                ly_do: { type: 'string', example: 'Đi tham dự hội thảo khoa học quốc tế' },
                tep_dinh_kem: { type: 'string', example: 'https://cdn.university.edu.vn/giay-moi-hoi-thao.pdf' },
                nhat_ky_id: { type: 'string', format: 'uuid', description: 'Bắt buộc khi loai_don là giai_trinh_thieu_check_out' },
              },
            },
          },
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['loai_don', 'ly_do', 'ngay_bat_dau', 'ngay_ket_thuc'],
              properties: {
                loai_don: { type: 'string', enum: ['nghi_phep', 'day_bu', 'doi_ca', 'nghi_om', 'viec_rieng', 'giai_trinh_cong', 'giai_trinh_thieu_check_out'] },
                ngay_bat_dau: { type: 'string', format: 'date' },
                ngay_ket_thuc: { type: 'string', format: 'date' },
                nua_ngay: { type: 'boolean' },
                so_tiet_nghi: { type: 'integer' },
                lich_trinh_id: { type: 'string', format: 'uuid' },
                ca_thay_the_id: { type: 'string', format: 'uuid' },
                giang_vien_day_thay_id: { type: 'string', format: 'uuid' },
                ngay_day_bu: { type: 'string', format: 'date' },
                ly_do: { type: 'string' },
                nhat_ky_id: { type: 'string', format: 'uuid' },
                file: { type: 'string', format: 'binary', description: 'Tệp minh chứng đính kèm' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Gửi đơn thành công' },
        400: { description: 'Thiếu dữ liệu hoặc ngày kết thúc trước ngày bắt đầu' },
      },
    },
    get: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Xác thực] Danh sách đơn xin nghỉ phép (Phân quyền theo vai trò)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'trang_thai', in: 'query', schema: { type: 'string', enum: ['pending', 'pending_bgh', 'approved', 'rejected', 'cancelled'] }, description: 'Lọc trạng thái' },
        { name: 'loai_don', in: 'query', schema: { type: 'string', enum: ['nghi_phep', 'day_bu', 'doi_ca', 'nghi_om', 'viec_rieng', 'giai_trinh_cong', 'giai_trinh_thieu_check_out'] }, description: 'Lọc loại đơn' },
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo ID người làm đơn' },
      ],
      responses: {
        200: { description: 'Lấy danh sách đơn thành công' },
      },
    },
  },

  '/api/don-nghi-phep/giang-vien-day-thay': {
    get: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Cá nhân] Danh sách giảng viên đang công tác phục vụ chọn dạy thay khi đổi ca',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy danh sách giảng viên dạy thay thành công' },
      },
    },
  },

  '/api/don-nghi-phep/so-du': {
    get: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Cá nhân / Xác thực] Xem số ngày phép còn lại trong năm (Leave Balance)',
      description: 'Tính tổng ngày phép tiêu chuẩn, ngày đã sử dụng, ngày đang chờ duyệt và ngày còn lại khả dụng trong năm.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'ID người dùng cần tra cứu (Mặc định là chính mình)' },
        { name: 'nam', in: 'query', schema: { type: 'integer', example: 2026 }, description: 'Năm cần tra cứu (Mặc định là năm hiện tại)' },
      ],
      responses: {
        200: {
          description: 'Tính toán hạn mức phép thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Tính số dư ngày phép thành công.',
                data: {
                  nguoi_dung_id: '00000000-0000-4000-8000-000000000001',
                  nam: 2026,
                  han_muc_phep_nam: 12,
                  so_ngay_da_nghi: 3,
                  so_ngay_cho_duyet: 1,
                  so_ngay_con_lai: 9,
                  so_ngay_kha_dung: 8,
                  is_admin: false,
                },
              },
            },
          },
        },
      },
    },
  },

  '/api/don-nghi-phep/{id}': {
    get: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Xác thực] Xem chi tiết một đơn xin nghỉ',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        200: { description: 'Lấy chi tiết thành công' },
        404: { description: 'Không tìm thấy đơn' },
      },
    },
  },

  '/api/don-nghi-phep/{id}/phe-duyet': {
    put: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Admin / Trưởng khoa] Phê duyệt đơn xin nghỉ (Hỗ trợ Optimistic Locking qua phien_ban)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ghi_chu_duyet: { type: 'string', example: 'Đồng ý cho nghỉ phép, khoa đã bố trí giảng viên dạy thay.' },
                so_tiet_xac_nhan: { type: 'integer', example: 3, description: 'Số tiết thực dạy xác nhận khi duyệt đơn giải trình thiếu check-out' },
                phien_ban: { type: 'integer', example: 1763628000000, description: 'Timestamp cap_nhat_luc (ms) kiểm soát khóa lạc quan' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Duyệt đơn thành công' },
        409: { description: 'Xung đột phiên bản dữ liệu (Optimistic Locking Conflict)' },
      },
    },
  },

  '/api/don-nghi-phep/{id}/tu-choi': {
    put: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Admin / Trưởng khoa] Từ chối đơn xin nghỉ',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ly_do_tu_choi'],
              properties: {
                ly_do_tu_choi: { type: 'string', example: 'Trùng lịch thi kết thúc học phần, đề nghị chọn ngày khác.' },
                phien_ban: { type: 'integer', example: 1763628000000, description: 'Timestamp cap_nhat_luc (ms) kiểm soát khóa lạc quan' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Từ chối đơn thành công' },
        409: { description: 'Xung đột phiên bản dữ liệu (Optimistic Locking Conflict)' },
      },
    },
  },

  '/api/don-nghi-phep/{id}/huy': {
    put: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Người tạo đơn / Admin] Hủy đơn xin nghỉ phép đã nộp',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                phien_ban: { type: 'integer', example: 1763628000000, description: 'Timestamp cap_nhat_luc (ms) kiểm soát khóa lạc quan' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Hủy đơn thành công' },
        400: { description: 'Đơn đã được phê duyệt, không thể tự hủy' },
        404: { description: 'Không tìm thấy đơn' },
        409: { description: 'Xung đột phiên bản dữ liệu (Optimistic Locking Conflict)' },
      },
    },
  },

  // 9. Tải lên tệp đính kèm,

  '/api/mon-hoc': {
    get: {
      tags: ['05 - Danh Mục Môn Học & Học Phần (Subjects)'],
      summary: '[🔒 Xác thực] Lấy danh sách môn học/học phần đào tạo',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'tim_kiem', in: 'query', schema: { type: 'string' }, description: 'Tìm theo mã hoặc tên môn học' },
        { name: 'phong_ban_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo khoa/bộ môn (tự mở rộng cây đơn vị con)' },
        { name: 'kich_hoat', in: 'query', schema: { type: 'boolean' }, description: 'Lọc trạng thái hoạt động' },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 50 } },
      ],
      responses: {
        200: {
          description: 'Lấy danh sách môn học thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    post: {
      tags: ['05 - Danh Mục Môn Học & Học Phần (Subjects)'],
      summary: '[🔒 Admin / BGH / Đào tạo / Trưởng khoa / Trưởng BM / Phó ủy quyền] Tạo môn học/học phần mới',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ma_mon', 'ten_mon'],
              properties: {
                ma_mon: { type: 'string', example: 'INT3105' },
                ten_mon: { type: 'string', example: 'Lập trình Web nâng cao' },
                so_tin_chi: { type: 'integer', minimum: 1, example: 3 },
                phong_ban_id: { type: 'string', format: 'uuid', example: '00000000-0000-4000-8000-000000000001' },
                mo_ta: { type: 'string', example: 'Học phần Lập trình Web chuyên ngành CNTT' },
                kich_hoat: { type: 'boolean', default: true },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Tạo môn học thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/mon-hoc/{id}': {
    get: {
      tags: ['05 - Danh Mục Môn Học & Học Phần (Subjects)'],
      summary: '[🔒 Xác thực] Lấy thông tin chi tiết một môn học',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: {
          description: 'Lấy chi tiết môn học thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    put: {
      tags: ['05 - Danh Mục Môn Học & Học Phần (Subjects)'],
      summary: '[🔒 Admin / BGH / Đào tạo / Trưởng khoa / Trưởng BM / Phó ủy quyền] Cập nhật thông tin môn học',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ma_mon: { type: 'string', example: 'INT3105' },
                ten_mon: { type: 'string', example: 'Lập trình Web nâng cao (2026)' },
                so_tin_chi: { type: 'integer', minimum: 1, example: 3 },
                phong_ban_id: { type: 'string', format: 'uuid', example: '00000000-0000-4000-8000-000000000001' },
                mo_ta: { type: 'string', example: 'Cập nhật đề cương học phần' },
                kich_hoat: { type: 'boolean', example: true },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Cập nhật môn học thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
    delete: {
      tags: ['05 - Danh Mục Môn Học & Học Phần (Subjects)'],
      summary: '[🔒 Admin / TCCB] Xóa môn học khỏi hệ thống (chặn nếu còn lịch tham chiếu)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: {
          description: 'Xóa môn học thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },

};
