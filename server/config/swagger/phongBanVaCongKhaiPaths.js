// Swagger Paths: Departments & Public Faculty
module.exports = {
  '/api/phong-ban': {
    get: {
      tags: ['03 - Cơ Cấu Tổ Chức & Phòng Ban (Departments)'],
      summary: '[🔒 Xác thực] Lấy danh sách Khoa / Bộ môn / Phòng ban (phẳng, cây hoặc phân trang)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'cay', in: 'query', schema: { type: 'boolean', default: false }, description: 'Trả về cấu trúc dạng cây phân cấp (true/false)' },
        { name: 'loai_don_vi', in: 'query', schema: { type: 'string', enum: ['khoa', 'bo_mon', 'phong_ban'] }, description: 'Lọc theo loại đơn vị' },
        { name: 'don_vi_cha_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo ID đơn vị cha (hoặc "null" cho cấp trường)' },
        { name: 'trang', in: 'query', schema: { type: 'integer' }, description: 'Số trang (khi dùng phân trang)' },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer' }, description: 'Số lượng mỗi trang (khi dùng phân trang)' },
      ],
      responses: {
        200: { description: 'Lấy danh sách thành công' },
      },
    },
    post: {
      tags: ['03 - Cơ Cấu Tổ Chức & Phòng Ban (Departments)'],
      summary: '[🔒 Admin / BGH] Tạo mới Khoa / Phòng ban / Bộ môn',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ten_phong_ban', 'loai_don_vi'],
              properties: {
                ten_phong_ban: { type: 'string', example: 'Bộ môn Khoa học Dữ liệu' },
                loai_don_vi: { type: 'string', enum: ['khoa', 'bo_mon', 'phong_ban'], example: 'bo_mon' },
                don_vi_cha_id: { type: 'string', format: 'uuid', nullable: true },
                truong_don_vi_id: { type: 'string', format: 'uuid', nullable: true },
                vi_do: { type: 'number', example: 20.9752 },
                kinh_do: { type: 'number', example: 105.7628 },
                ban_kinh_met: { type: 'integer', example: 200 },
                toa_do: {
                  type: 'object',
                  properties: {
                    vi_do: { type: 'number', example: 20.9752 },
                    kinh_do: { type: 'number', example: 105.7628 },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Tạo đơn vị thành công' },
        400: { description: 'Thiếu thông tin bắt buộc hoặc vi phạm quy tắc phân cấp / tọa độ / truong_don_vi_id không hợp lệ' },
      },
    },
  },

  '/api/phong-ban/cay': {
    get: {
      tags: ['03 - Cơ Cấu Tổ Chức & Phòng Ban (Departments)'],
      summary: '[🔒 Xác thực] Lấy cây cơ cấu tổ chức phân cấp (Trường > Khoa > Bộ môn)',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy cây tổ chức thành công' },
      },
    },
  },

  '/api/phong-ban/{id}': {
    get: {
      tags: ['03 - Cơ Cấu Tổ Chức & Phòng Ban (Departments)'],
      summary: '[🔒 Xác thực] Lấy chi tiết Khoa / Phòng ban',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Lấy chi tiết thành công' },
        404: { description: 'Không tìm thấy phòng ban' },
      },
    },
    put: {
      tags: ['03 - Cơ Cấu Tổ Chức & Phòng Ban (Departments)'],
      summary: '[🔒 Admin / BGH] Cập nhật thông tin Khoa / Phòng ban',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ten_phong_ban: { type: 'string', example: 'Khoa CNTT & Truyền thông' },
                loai_don_vi: { type: 'string', enum: ['khoa', 'bo_mon', 'phong_ban'] },
                don_vi_cha_id: { type: 'string', format: 'uuid', nullable: true },
                truong_don_vi_id: { type: 'string', format: 'uuid', nullable: true },
                vi_do: { type: 'number', example: 20.9752 },
                kinh_do: { type: 'number', example: 105.7628 },
                ban_kinh_met: { type: 'integer', example: 200 },
                toa_do: {
                  type: 'object',
                  properties: {
                    vi_do: { type: 'number', example: 20.9752 },
                    kinh_do: { type: 'number', example: 105.7628 },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cập nhật thành công' },
      },
    },
    delete: {
      tags: ['03 - Cơ Cấu Tổ Chức & Phòng Ban (Departments)'],
      summary: '[🔒 Admin / BGH] Xóa Khoa / Phòng ban (Ràng buộc nhân sự, môn học & đơn vị con)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Xóa thành công' },
        400: { description: 'Không thể xóa do còn nhân sự, môn học hoặc đơn vị con trực thuộc' },
      },
    },
  },

  // 5. Cổng thông tin công khai & Health Check
  '/api/health': {
    get: {
      tags: ['17 - Cổng Thông Tin Giảng Viên Công Khai (Public Faculty)'],
      summary: '[Public] Kiểm tra trạng thái hoạt động API',
      security: [],
      responses: {
        200: { description: 'Hệ thống hoạt động bình thường' },
      },
    },
  },
  '/api/cong-khai/giang-vien': {
    get: {
      tags: ['17 - Cổng Thông Tin Giảng Viên Công Khai (Public Faculty)'],
      summary: '[Public] Lấy danh bạ đội ngũ giảng viên NTU',
      description: 'Lấy danh sách giảng viên đang công tác cùng cơ cấu khoa/đơn vị trực thuộc.',
      security: [],
      responses: {
        200: { description: 'Lấy danh bạ giảng viên thành công' },
      },
    },
  },
  '/api/cong-khai/avatar/{userId}': {
    get: {
      tags: ['17 - Cổng Thông Tin Giảng Viên Công Khai (Public Faculty)'],
      summary: '[Public] Phục vụ ảnh đại diện công khai của giảng viên',
      security: [],
      parameters: [{ name: 'userId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' }, description: 'UUID giảng viên' }],
      responses: {
        200: { description: 'Ảnh đại diện công khai' },
        400: { description: 'UUID không hợp lệ' },
        404: { description: 'Không tìm thấy ảnh đại diện' },
      },
    },
  },
};
