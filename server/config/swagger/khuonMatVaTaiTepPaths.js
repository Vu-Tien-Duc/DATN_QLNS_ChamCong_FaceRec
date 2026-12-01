// Swagger Paths: File Uploads & Face Biometrics
module.exports = {
  '/api/tai-tep': {
    post: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔒 Đã đăng nhập] Tải file minh chứng đính kèm (ảnh, PDF, tài liệu)',
      description: 'Hỗ trợ tải lên file minh chứng (giấy khám sức khỏe, minh chứng đổi ca...) với định dạng PNG, JPG, WEBP, PDF, DOC, DOCX. Giới hạn 10MB.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                file: {
                  type: 'string',
                  format: 'binary',
                  description: 'File tài liệu hoặc ảnh cần tải lên',
                },
              },
              required: ['file'],
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Tải lên file thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Tải lên file thành công.',
                data: {
                  originalName: 'giay_kham_benh.pdf',
                  filename: 'attachment-1726410000000-123456789.pdf',
                  mimetype: 'application/pdf',
                  size: 204800,
                  fileUrl: '/api/tai-tep/tep/attachment-1726410000000-123456789.pdf',
                },
              },
            },
          },
        },
        400: { description: 'File không hợp lệ hoặc vượt quá 10MB' },
      },
    },
  },

  '/api/tai-tep/tep/{filename}': {
    get: {
      tags: ['10 - Đơn Nghỉ Phép & Đổi Ca (Leave Requests)'],
      summary: '[🔓 Public] Tải xuống hoặc xem tệp đính kèm / ảnh minh chứng đã tải lên',
      security: [],
      parameters: [{ name: 'filename', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        200: { description: 'Nội dung tệp tin' },
        404: { description: 'Không tìm thấy tệp' },
      },
    },
  },

  // 10. Báo cáo & Thống kê,

  '/api/khuon-mat/phat-hien-tu-the': {
    post: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔒 Điểm danh/Đăng ký] Kiểm tra tư thế đầu 3D (Pitch, Yaw, Roll) & độ nét khuôn mặt',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                image: { type: 'string', format: 'binary' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Phát hiện tư thế khuôn mặt thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/khuon-mat/dang-ky-da-goc': {
    post: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔒 Admin / BGH / TCCB / Lãnh đạo đơn vị] Đăng ký khuôn mặt 5 góc chuẩn ArcFace 512D (cấm tự đăng ký)',
      description: 'Nhận 5 ảnh các góc (chính diện, trái, phải, ngửa, cúi), kiểm tra liveness/quality/đồng nhất danh tính, trích xuất 5 vector ArcFace 512D, mã hóa AES-256-GCM vào mau_khuon_mat và đồng bộ FAISS RAM.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['dong_y_thu_thap'],
              properties: {
                nguoi_dung_id: { type: 'string', format: 'uuid', description: 'ID nhân sự cấp dưới cần đăng ký' },
                ma_can_bo: { type: 'string', description: 'Mã cán bộ / UUID / Email nhân sự (dùng nếu không truyền nguoi_dung_id)' },
                ho_ten: { type: 'string' },
                dong_y_thu_thap: { type: 'string', enum: ['true', 'false'], description: 'Bắt buộc true theo NĐ 13/2023/NĐ-CP' },
                ghi_de: { type: 'string', enum: ['true', 'false'], default: 'false' },
                image_straight: { type: 'string', format: 'binary' },
                image_left: { type: 'string', format: 'binary' },
                image_right: { type: 'string', format: 'binary' },
                image_up: { type: 'string', format: 'binary' },
                image_down: { type: 'string', format: 'binary' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Đăng ký khuôn mặt 5 góc thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
        400: { description: 'Thiếu đồng thuận NĐ 13/2023, ảnh giả mạo/mờ/đa khuôn mặt hoặc không đồng nhất danh tính' },
        403: { description: 'Cấm tự đăng ký hoặc ngoài phạm vi đơn vị quản lý' },
        409: { description: 'Trùng lặp sinh trắc học với nhân sự khác (USER_FACE_ALREADY_REGISTERED)' },
      },
    },
  },
  '/api/khuon-mat/trang-thai-dang-ky': {
    get: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔒 Cá nhân] Kiểm tra trạng thái đã đăng ký khuôn mặt của chính mình',
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: 'Trạng thái khuôn mặt của bản thân',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/khuon-mat/trang-thai-dang-ky/{nguoiDungId}': {
    get: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔒 Chính chủ / Admin / BGH / TCCB / Lãnh đạo đơn vị cùng khoa] Kiểm tra trạng thái Face ID của người dùng',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'nguoiDungId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: {
          description: 'Trạng thái khuôn mặt của người dùng',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },
  '/api/khuon-mat/du-lieu/{nguoiDungId}': {
    delete: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔒 Admin / BGH / TCCB / Lãnh đạo đơn vị] Xóa vĩnh viễn dữ liệu mẫu khuôn mặt theo NĐ 13/2023 (cấm tự xóa)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'nguoiDungId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: {
          description: 'Xóa dữ liệu khuôn mặt thành công',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
        403: { description: 'Cấm tự xóa hoặc ngoài phạm vi đơn vị quản lý' },
      },
    },
  },
  '/api/khuon-mat/suc-khoe': {
    get: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔓 Public/Kiểm tra] Kiểm tra tình trạng kết nối tới Python FastAPI InsightFace Microservice',
      responses: {
        200: {
          description: 'Face Service đang hoạt động tốt',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiResponse' } } },
        },
      },
    },
  },

  '/api/khuon-mat/kiem-thu-nhan-dien': {
    post: {
      tags: ['08 - Sinh Trắc Học Khuôn Mặt (Face Biometrics)'],
      summary: '[🔒 Admin] Kiểm thử nhận diện khuôn mặt 1:N trực tiếp với ảnh mẫu',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['image'],
              properties: {
                image: { type: 'string', format: 'binary' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Trả về kết quả nhận diện kiểm thử' },
      },
    },
  },

  // 15. Cấu hình hệ thống tập trung
};
