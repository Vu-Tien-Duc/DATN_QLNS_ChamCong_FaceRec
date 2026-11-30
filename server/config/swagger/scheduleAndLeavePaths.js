// Swagger Paths: Shifts, Schedules, Leave Requests, Subjects & Holidays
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

  // 7. Chấm công & Điểm danh,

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

  // 17. Danh mục ngày nghỉ lễ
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
