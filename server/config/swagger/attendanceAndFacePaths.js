// Swagger Paths: Attendance, File Uploads & Face Biometrics
module.exports = {
  '/api/cham-cong/vao-ca': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Điểm danh đầu ca (Check-in GPS / QR / Manual)',
      description: 'Hệ thống tự động tìm lịch dạy phù hợp của người dùng trong khoảng [startTime - 30p, endTime] và đánh giá trạng thái Đúng giờ / Đi muộn.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                phuong_thuc: { type: 'string', enum: ['gps_mobile', 'thu_cong_admin'], default: 'gps_mobile', example: 'gps_mobile' },
                thiet_bi_id: { type: 'string', example: 'MOBILE_APP' },
                vi_do: { type: 'number', example: 20.9752 },
                kinh_do: { type: 'number', example: 105.7628 },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Điểm danh Check-in thành công' },
        400: { description: 'Đã check-in ca này rồi hoặc không có lịch phù hợp trong khung giờ hiện tại' },
      },
    },
  },

  '/api/cham-cong/tan-ca': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Điểm danh kết thúc ca (Check-out)',
      description: 'Tự động tìm kiếm bản ghi check-in mở gần nhất trong ngày để đóng ca và cập nhật thời gian check-out.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                phuong_thuc: { type: 'string', enum: ['gps_mobile', 'thu_cong_admin'], default: 'gps_mobile', example: 'gps_mobile' },
                ca_id: { type: 'string', format: 'uuid' },
                cham_cong_id: { type: 'string', format: 'uuid' },
                thiet_bi_id: { type: 'string', example: 'MOBILE_APP' },
                vi_do: { type: 'number', example: 20.9752 },
                kinh_do: { type: 'number', example: 105.7628 },
                do_chinh_xac: { type: 'number', example: 20 },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Điểm danh Check-out thành công' },
        404: { description: 'Không tìm thấy lượt check-in mở nào trong ngày' },
      },
    },
  },

  '/api/cham-cong/lich-su': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Xác thực] Lịch sử chấm công (Phân quyền: GV cá nhân, Trưởng khoa xem khoa, Admin toàn trường)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'nguoi_dung_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo nhân sự' },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo đơn vị / khoa' },
        { name: 'trang_thai', in: 'query', schema: { type: 'string', enum: ['on_time', 'late', 'early_leave', 'thieu_check_out', 'absent', 'excused_absence'] }, description: 'Lọc theo trạng thái' },
        { name: 'phuong_thuc', in: 'query', schema: { type: 'string', enum: ['face_ai', 'qr_code', 'gps_mobile', 'thu_cong_admin', 'system_auto'] }, description: 'Lọc theo phương thức chấm công' },
        { name: 'co_gian_lan', in: 'query', schema: { type: 'boolean' }, description: 'Lọc bản ghi có cờ cảnh báo gian lận' },
        { name: 'tu_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Từ ngày (YYYY-MM-DD)' },
        { name: 'den_ngay', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Đến ngày (YYYY-MM-DD)' },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 }, description: 'Số trang' },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 20 }, description: 'Số bản ghi / trang' },
      ],
      responses: {
        200: { description: 'Lấy lịch sử chấm công thành công' },
      },
    },
  },

  '/api/cham-cong/lich-su-cua-toi': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Tra cứu lịch sử chấm công của chính tài khoản đang đăng nhập',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy lịch sử chấm công cá nhân thành công' },
      },
    },
  },

  '/api/cham-cong/{id}': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Xác thực] Xem chi tiết bản ghi chấm công',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Lấy thông tin thành công' },
      },
    },
  },

  '/api/cham-cong/{id}/dieu-chinh': {
    put: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Admin / BGH / Trưởng khoa] Điều chỉnh bản ghi chấm công (Ghi Audit Log)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ly_do_ghi_de'],
              properties: {
                trang_thai: { type: 'string', enum: ['on_time', 'late', 'early_leave', 'absent', 'excused_absence', 'thieu_check_out'], example: 'on_time' },
                thoi_gian_vao: { type: 'string', format: 'date-time' },
                thoi_gian_ra: { type: 'string', format: 'date-time' },
                ly_do_ghi_de: { type: 'string', example: 'Điều chỉnh bổ sung do giảng viên quên quẹt thẻ có sự xác nhận' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Điều chỉnh chấm công thành công' },
      },
    },
  },

  '/api/cham-cong/quet-vang-mat': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Admin] Kích hoạt thủ công tiến trình quét vắng mặt',
      description: 'Kích hoạt thủ công tiến trình cron kiểm tra vắng mặt ngay lập tức mà không cần đợi cuối ngày.',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'ngay',
          in: 'query',
          schema: { type: 'string', format: 'date', example: '2026-09-14' },
          description: 'Ngày cần kiểm tra (YYYY-MM-DD). Mặc định là hôm nay.',
        },
      ],
      responses: {
        200: { description: 'Kích hoạt tiến trình quét vắng mặt thành công' },
        403: { description: 'Không có quyền truy cập (Chỉ Admin)' },
      },
    },
  },

  '/api/cham-cong/khuon-mat': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Điểm danh nhận diện khuôn mặt Face ID (Vào ca / Tan ca)',
      description: 'Bắt buộc xác thực JWT (BearerAuth) và đối khớp chính chủ kèm rate limit 15 req/phút. Gửi ảnh multipart/form-data để Face Service nhận diện bằng InsightFace 512D, tự động gom khối ca dạy liên tục và ghi nhận điểm danh.',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'bat_dong_bo',
          in: 'query',
          required: false,
          schema: { type: 'boolean', default: false },
          description: 'Nếu true, đẩy lượt chấm công vào hàng đợi BullMQ Redis xử lý bất đồng bộ.',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['image'],
              properties: {
                image: {
                  type: 'string',
                  format: 'binary',
                  description: 'Ảnh JPEG/PNG chụp từ camera gửi tới InsightFace (tối đa 5MB)',
                },
                loai_thao_tac: {
                  type: 'string',
                  enum: ['check_in', 'check_out'],
                  default: 'check_in',
                  description: 'Loại thao tác chấm công: vào ca (check_in) hoặc tan ca (check_out)',
                },
                vi_do: { type: 'number', example: 20.9752, description: 'Vĩ độ GPS' },
                kinh_do: { type: 'number', example: 105.7628, description: 'Kinh độ GPS' },
                do_chinh_xac: { type: 'number', example: 15, description: 'Sai số GPS (mét)' },
                toa_do: { type: 'string', description: 'Chuỗi JSON tọa độ { vi_do, kinh_do } (tùy chọn thay cho vi_do/kinh_do rời)' },
                thiet_bi_id: { type: 'string', example: 'STATION_CAMERA_01' },
                xac_thuc_chi_xem: { type: 'boolean', default: false, description: 'Chỉ xác thực khuôn mặt, chưa ghi bản ghi chấm công' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Điểm danh Face ID thành công' },
        400: { description: 'Ảnh không hợp lệ hoặc chưa đến/quá khung giờ chấm công' },
        401: { description: 'Thiếu hoặc sai Bearer Token' },
        403: { description: 'Khuôn mặt không khớp tài khoản đang đăng nhập hoặc ngoài phạm vi GPS' },
        404: { description: 'Không nhận diện được khuôn mặt' },
        409: { description: 'Đã hoàn tất điểm danh cho khối ca / ca hiện tại' },
      },
    },
  },

  '/api/cham-cong/khoi-hom-nay': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Xem thông tin khối ca dạy / lịch chấm công áp dụng hôm nay',
      description: 'Đánh giá điều kiện điểm danh hôm nay của tài khoản đang đăng nhập, trả về khối ca dạy liên tục (nếu có), tên ca, khung giờ, cơ sở và trạng thái cho phép check-in.',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy thông tin khối ca hôm nay thành công' },
      },
    },
  },

  '/api/cham-cong/qr/tao-ma': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Máy chấm công / Lãnh đạo] Sinh mã QR Động TOTP (Hiệu lực 20s) phục vụ điểm danh Máy chấm công / Lớp học',
      description: 'Yêu cầu header x-terminal-key (máy Kiosk) hoặc BearerAuth của tài khoản lãnh đạo/quản trị. Sinh chuỗi mã hóa ký HMAC-SHA256 kèm timestamp hiệu lực 20 giây.',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'x-terminal-key',
          in: 'header',
          required: false,
          schema: { type: 'string' },
          description: 'Khóa bảo mật của máy chấm công Kiosk (thay thế cho Bearer Token).',
        },
      ],
      responses: {
        200: {
          description: 'Sinh mã QR động thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Sinh mã QR động thành công.',
                data: {
                  qrToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
                  expiresIn: 20,
                  generatedAt: '2026-09-23T12:00:00.000Z',
                },
              },
            },
          },
        },
      },
    },
  },

  '/api/cham-cong/qr/quet-ma': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Quét mã QR Động trên di động để điểm danh vào ca / tan ca',
      description: 'Giảng viên dùng điện thoại di động quét mã QR động hiển thị trên máy chiếu / Máy chấm công kết hợp xác thực tọa độ GPS khuôn viên trường (Geofence).',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ma_qr'],
              properties: {
                ma_qr: { type: 'string', description: 'Token trích xuất từ mã QR động' },
                vi_do: { type: 'number', example: 20.9752 },
                kinh_do: { type: 'number', example: 105.7628 },
                do_chinh_xac: { type: 'number', example: 15 },
                toa_do: {
                  type: 'object',
                  properties: {
                    vi_do: { type: 'number', example: 20.9752 },
                    kinh_do: { type: 'number', example: 105.7628 },
                  },
                },
                thiet_bi_id: { type: 'string', example: 'MOBILE_CLIENT_IPHONE15' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Điểm danh qua QR thành công' },
        400: { description: 'Mã QR đã hết hạn, không hợp lệ hoặc vị trí GPS ngoài khuôn viên' },
      },
    },
  },

  '/api/cham-cong/cau-hinh-khuon-vien': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Máy chấm công / Xác thực] Lấy cấu hình tọa độ khuôn viên trường & bán kính Geofencing GPS',
      description: 'Yêu cầu BearerAuth hoặc header x-terminal-key. Trả về tọa độ trung tâm khuôn viên trường đại học và bán kính hợp lệ (mét) cho phép điểm danh di động.',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'x-terminal-key',
          in: 'header',
          required: false,
          schema: { type: 'string' },
          description: 'Khóa bảo mật của máy chấm công Kiosk (thay thế cho Bearer Token).',
        },
      ],
      responses: {
        200: {
          description: 'Lấy cấu hình thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                data: {
                  name: 'Trường Đại học Nguyễn Trãi (NTU)',
                  lat: 20.9752,
                  lng: 105.7628,
                  radiusMeters: 500,
                },
              },
            },
          },
        },
      },
    },
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Admin] Cập nhật tọa độ khuôn viên trường & bán kính Geofencing GPS',
      description: 'Chỉ Quản trị viên (Admin) mới có quyền hiệu chỉnh tọa độ trung tâm và bán kính cho phép chấm công GPS.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['vi_do', 'kinh_do', 'ban_kinh_met'],
              properties: {
                ten_co_so: { type: 'string', example: 'Khuôn viên Cơ sở Chính' },
                vi_do: { type: 'number', example: 20.9752 },
                kinh_do: { type: 'number', example: 105.7628 },
                ban_kinh_met: { type: 'integer', example: 600 },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cập nhật cấu hình khuôn viên thành công' },
        403: { description: 'Chỉ Admin mới có quyền thực hiện' },
      },
    },
  },

  '/api/cham-cong/{id}/minh-chung': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Xác thực] Lấy ảnh chụp minh chứng điểm danh của bản ghi chấm công',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      responses: {
        200: { description: 'Lấy ảnh minh chứng thành công' },
        404: { description: 'Không tìm thấy minh chứng ảnh' },
      },
    },
  },

  '/api/cham-cong/hang-doi/thong-ke': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Admin/Kiểm tra] Thống kê hàng đợi chấm công bất đồng bộ BullMQ Redis',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy thống kê hàng đợi thành công' },
      },
    },
  },

  '/api/cham-cong/chi-so-vector/thong-ke': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Admin/Kiểm tra] Trạng thái RAM FAISS Index 512D tìm kiếm siêu tốc',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Lấy thống kê FAISS thành công' },
      },
    },
  },

  '/api/cham-cong/chi-so-vector/dong-bo': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Admin] Đồng bộ lại FAISS Index từ CSDL SQL Server lên RAM',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Đồng bộ FAISS Index thành công' },
      },
    },
  },

  '/api/cham-cong/thu-thach-mat-that': {
    get: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Sinh thử thách cử động sống (Liveness Challenge)',
      description: 'Trả về chuỗi hành động ngẫu nhiên (LOOK_UP, LOOK_DOWN, TURN_LEFT, TURN_RIGHT) kèm chữ ký HMAC hạn 120s.',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'Sinh thử thách thành công' },
      },
    },
  },

  '/api/cham-cong/xac-thuc-mat-that': {
    post: {
      tags: ['09 - Quản Lý Chấm Công (Attendance & PunchLog)'],
      summary: '[🔒 Cá nhân] Xác minh ảnh khuôn mặt theo thử thách cử động sống',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['image', 'challengeToken'],
              properties: {
                image: { type: 'string', format: 'binary' },
                challengeToken: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Xác minh liveness thành công' },
        400: { description: 'Thử thách không hợp lệ hoặc không phát hiện đúng cử động' },
      },
    },
  },

  // 8. Đơn nghỉ phép, dạy bù & đổi ca,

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
