// Swagger Paths: Health, Auth, Users, Departments & Public Faculty
module.exports = {
  '/api/suc-khoe': {
    get: {
      tags: ['17 - Hạ Tầng & Kiểm Tra Hệ Thống (Health Check)'],
      summary: '[🔓 Public] Kiểm tra trạng thái máy chủ và 24 bảng SQL Server CSDL 3NF',
      responses: {
        200: {
          description: 'Hệ thống hoạt động bình thường',
          content: {
            'application/json': {
              example: {
                status: 'OK',
                database: 'CONNECTED',
                uptimeSeconds: 3600,
                environment: 'development',
                message: 'Hệ thống Quản lý Chấm công Trường Đại học đang hoạt động bình thường.',
                collectionsCount: 14,
                collections: [
                  'nguoi_dung',
                  'mau_khuon_mat',
                  'phong_ban',
                  'ca_lam_viec',
                  'mon_hoc',
                  'lich_trinh',
                  'ngay_nghi_le',
                  'luot_quet_cham_cong',
                  'nhat_ky_cham_cong',
                  'don_nghi_phep',
                  'phieu_luong',
                  'ma_lam_moi',
                  'cau_hinh_he_thong',
                  'nhat_ky_kiem_toan',
                ],
                timestamp: '2026-10-18T12:00:00.000Z',
              },
            },
          },
        },
      },
    },
  },

  // 2. Xác thực & Phiên đăng nhập
  '/api/xac-thuc/dang-nhap': {
    post: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔓 Public] Đăng nhập người dùng (Rate Limit 5 lần/15p, JWT Access & Refresh Token)',
      description: 'Đăng nhập vào hệ thống bằng Email hoặc Mã cán bộ và Mật khẩu.\n\n**Danh sách tài khoản Demo (`khoiTaoDuLieuMau.js` - Mật khẩu mặc định: `123456`):**\n- Quản trị viên (Admin): `admin@ntu.edu.vn`\n- Hiệu trưởng (BGH): `hieutruong@ntu.edu.vn`\n- Trưởng khoa CNTT: `truongkhoa.cntt@ntu.edu.vn`\n- Giảng viên: `ducvt.gv@ntu.edu.vn`\n- Tổ chức cán bộ (TCCB): `tccb@ntu.edu.vn`\n- Kế toán: `ketoan@ntu.edu.vn`',
      security: [],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'mat_khau'],
              properties: {
                email: { type: 'string', example: 'admin@ntu.edu.vn', description: 'Email hoặc Mã cán bộ' },
                mat_khau: { type: 'string', example: '123456' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Đăng nhập thành công',
          content: {
            'application/json': {
              example: {
                success: true,
                message: 'Đăng nhập thành công.',
                data: {
                  token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
                  ma_lam_moi: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
                  nguoi_dung: {
                    id: '00000000-0000-4000-8000-000000000001',
                    ho_ten: 'Quản Trị Viên Hệ Thống',
                    email: 'admin@ntu.edu.vn',
                    vai_tro_chinh: 'admin',
                    don_vi_chinh_id: '00000000-0000-4000-8000-000000000010',
                    han_muc_phep_nam: 15,
                    kich_hoat: true,
                  },
                },
              },
            },
          },
        },
        401: { description: 'Tài khoản hoặc mật khẩu không chính xác' },
        403: { description: 'Tài khoản bị vô hiệu hóa hoặc đã nghỉ việc (chỉ trả về sau khi khớp mật khẩu)' },
        429: { description: 'Đăng nhập sai quá 5 lần trong 15 phút' },
      },
    },
  },

  '/api/xac-thuc/ho-so': {
    get: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔒 Cá nhân] Lấy thông tin cá nhân hiện tại của người dùng đang đăng nhập',
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: 'Lấy thông tin thành công',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiResponse' },
            },
          },
        },
        401: { description: 'Chưa xác thực hoặc Token không hợp lệ' },
      },
    },
  },

  '/api/xac-thuc/lam-moi-token': {
    post: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔓 Public] Cấp mới Access Token từ Refresh Token',
      description: 'Đọc Refresh Token (ma_lam_moi) từ httpOnly cookie hoặc JSON Request Body để cấp mới Access Token 15 phút (có Grace Period 15s chống Race Condition).',
      security: [],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ma_lam_moi: { type: 'string', example: 'eyJhbGciOiJIUzI1Ni...' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cấp token mới thành công' },
        400: { description: 'Thiếu Refresh Token trong Cookie hoặc Body' },
        403: { description: 'Refresh token không hợp lệ, đã hết hạn hoặc phát hiện tái sử dụng bất thường' },
      },
    },
  },

  '/api/xac-thuc/dang-xuat': {
    post: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔓/🔒 Phiên] Đăng xuất khỏi hệ thống (Blacklist Access Token, xóa Refresh Token & clear Cookie)',
      description: 'Đưa Access Token hiện tại vào Blacklist (chấp nhận cả token vừa hết hạn qua Bearer Header), xóa Refresh Token trong CSDL và xóa httpOnly cookie.',
      security: [{ BearerAuth: [] }, {}],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ma_lam_moi: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Đăng xuất thành công' },
      },
    },
  },

  '/api/xac-thuc/quen-mat-khau': {
    post: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔓 Public] Yêu cầu mã OTP đặt lại mật khẩu (Hạn 10 phút, Cooldown 60s)',
      description: 'Gửi mã OTP 6 chữ số đến email để xác thực yêu cầu đổi mật khẩu mới. Luôn trả HTTP 200 đồng nhất để chống dò tài khoản.',
      security: [],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email'],
              properties: {
                email: { type: 'string', example: 'ducvt.gv@ntu.edu.vn' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Phản hồi đồng nhất: Nếu email tồn tại và đang hoạt động, OTP đã được gửi' },
        400: { description: 'Thiếu email' },
        429: { description: 'Yêu cầu OTP quá nhanh trong vòng 60 giây hoặc vượt rate limit' },
      },
    },
  },

  '/api/xac-thuc/dat-lai-mat-khau': {
    post: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔓 Public] Xác thực OTP và đặt lại mật khẩu mới',
      description: 'Nhập mã OTP 6 số còn hiệu lực (< 10 phút) và mật khẩu mới để đổi mật khẩu (thu hồi toàn bộ phiên cũ và clear cookie).',
      security: [],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'ma_otp', 'mat_khau_moi'],
              properties: {
                email: { type: 'string', example: 'ducvt.gv@ntu.edu.vn' },
                ma_otp: { type: 'string', example: '123456' },
                mat_khau_moi: { type: 'string', example: 'new_password123' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Đặt lại mật khẩu thành công' },
        400: { description: 'Email hoặc mã OTP không hợp lệ hoặc đã hết hạn (hoặc mật khẩu dưới 6 ký tự / trùng mật khẩu cũ)' },
      },
    },
  },

  '/api/xac-thuc/doi-mat-khau': {
    put: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔒 Cá nhân] Đổi mật khẩu tài khoản đang đăng nhập',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['mat_khau_hien_tai', 'mat_khau_moi'],
              properties: {
                mat_khau_hien_tai: { type: 'string', example: '123456' },
                mat_khau_moi: { type: 'string', example: 'new_secret_pass_2026' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Đổi mật khẩu thành công' },
        400: { description: 'Mật khẩu hiện tại không chính xác, mật khẩu mới trùng mật khẩu cũ hoặc dưới 6 ký tự' },
      },
    },
  },

  '/api/xac-thuc/anh-dai-dien': {
    put: {
      tags: ['01 - Xác Thực & Phiên Làm Việc (Auth)'],
      summary: '[🔒 Cá nhân] Cập nhật ảnh đại diện cá nhân (PUT - Upload file JPG/PNG/WEBP tối đa 5MB hoặc URL HTTPS)',
      security: [{ BearerAuth: [] }],
      requestBody: {
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                anh_dai_dien: { type: 'string', format: 'binary', description: 'File ảnh JPG/PNG/WEBP (<= 5MB)' },
              },
            },
          },
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                anh_dai_dien: { type: 'string', nullable: true, example: '/api/tai-tep/tep/avatar_user.png' },
                anh_dai_dien_base64: { type: 'string', description: 'Ảnh mã hóa base64 tối đa 5MB' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cập nhật ảnh đại diện thành công' },
        400: { description: 'Ảnh hoặc đường dẫn không hợp lệ' },
      },
    },
  },

  // 3. Quản lý nhân sự
  '/api/nguoi-dung': {
    get: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Admin / BGH / TCCB / Lãnh đạo đơn vị] Lấy danh sách người dùng (có lọc đệ quy theo đơn vị & vai trò kiêm nhiệm)',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'vai_tro',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong', 'giang_vien', 'nhan_vien'],
          },
          description: 'Lọc theo vai trò (bao gồm vai trò chính và vai trò kiêm nhiệm còn hiệu lực)',
        },
        { name: 'don_vi_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Lọc theo mã đơn vị (tự động mở rộng bộ môn con nếu là Khoa)' },
        { name: 'kich_hoat', in: 'query', schema: { type: 'boolean' }, description: 'Lọc theo trạng thái kích hoạt (true/false)' },
        { name: 'tim_kiem', in: 'query', schema: { type: 'string' }, description: 'Tìm kiếm theo họ tên, email hoặc mã cán bộ' },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 }, description: 'Số trang' },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 20 }, description: 'Số lượng mỗi trang (tối đa 100)' },
      ],
      responses: {
        200: { description: 'Lấy danh sách thành công' },
        403: { description: 'Không có quyền truy cập' },
      },
    },
    post: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Admin / BGH / TCCB] Thêm mới tài khoản nhân sự & hồ sơ cán bộ (Ghi Audit Log)',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['ho_ten', 'email', 'mat_khau', 'ma_can_bo'],
              properties: {
                ho_ten: { type: 'string', example: 'TS. Lê Thanh Sơn' },
                email: { type: 'string', example: 'lethanhson@ntu.edu.vn' },
                mat_khau: { type: 'string', example: 'password123' },
                ma_can_bo: { type: 'string', example: 'GV001' },
                vai_tro_chinh: {
                  type: 'string',
                  enum: ['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong', 'giang_vien', 'nhan_vien'],
                  example: 'giang_vien',
                },
                don_vi_chinh_id: { type: 'string', format: 'uuid', nullable: true },
                so_dien_thoai: { type: 'string', example: '0901234567' },
                chuc_vu: { type: 'string', example: 'Giảng viên' },
                loai_nhan_su: { type: 'string', enum: ['giang_vien', 'can_bo_quan_ly', 'chuyen_vien', 'nhan_vien'] },
                loai_hop_dong: { type: 'string', enum: ['toan_thoi_gian', 'ban_thoi_gian', 'thinh_giang', 'hop_dong_vu_viec'] },
                hoc_ham: { type: 'string', enum: ['giao_su', 'pho_giao_su', 'khong'] },
                hoc_vi: { type: 'string', enum: ['tien_si', 'thac_si', 'cu_nhan', 'ky_su', 'khac'] },
                he_so_luong: { type: 'number', example: 2.34, description: 'Cho phép >= 0 đối với thỉnh giảng / hợp đồng vụ việc' },
                so_nguoi_phu_thuoc: { type: 'integer', example: 0 },
                han_muc_phep_nam: { type: 'integer', example: 12 },
                danh_sach_vai_tro: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      ma_vai_tro: { type: 'string' },
                      pham_vi: { type: 'string', enum: ['toan_truong', 'khoa', 'bo_mon', 'phong_ban'] },
                      don_vi_id: { type: 'string', format: 'uuid', nullable: true },
                      duoc_uy_quyen: { type: 'boolean' },
                      tu_ngay: { type: 'string', format: 'date' },
                      den_ngay: { type: 'string', format: 'date', nullable: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Tạo người dùng thành công' },
        400: { description: 'Dữ liệu không hợp lệ hoặc vi phạm quy tắc phòng ban - vai trò' },
        403: { description: 'Không đủ thẩm quyền tạo tài khoản hoặc gán vai trò cấp cao' },
        409: { description: 'Email hoặc Mã cán bộ đã tồn tại' },
      },
    },
  },

  '/api/nguoi-dung/{id}': {
    get: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Chính chủ / Admin / BGH / TCCB / Lãnh đạo đơn vị] Xem chi tiết hồ sơ cán bộ',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Lấy thông tin thành công' },
        403: { description: 'Ngoài phạm vi quản lý đơn vị' },
        404: { description: 'Không tìm thấy người dùng' },
      },
    },
    put: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Chính chủ / Admin / BGH / TCCB / Lãnh đạo đơn vị] Cập nhật thông tin hồ sơ nhân sự (Ghi Audit Log)',
      description: 'Chính chủ và Lãnh đạo đơn vị bị giới hạn danh sách trường được phép cập nhật (không thể tự sửa hệ số lương, người phụ thuộc, loại hợp đồng, email hay vai trò). Khóa tài khoản / nghỉ việc / đổi mật khẩu sẽ thu hồi phiên và gỡ vector khuôn mặt khỏi RAM AI.',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                ho_ten: { type: 'string', example: 'TS. Trần Thị Bích' },
                don_vi_chinh_id: { type: 'string', format: 'uuid' },
                vai_tro_chinh: {
                  type: 'string',
                  enum: ['admin', 'bgh', 'tccb', 'dao_tao', 'ke_toan', 'truong_khoa', 'pho_khoa', 'truong_bo_mon', 'pho_bo_mon', 'truong_phong', 'pho_phong', 'giang_vien', 'nhan_vien'],
                },
                kich_hoat: { type: 'boolean' },
                trang_thai_lam_viec: { type: 'string', enum: ['dang_lam_viec', 'tam_nghi', 'da_nghi_viec'] },
                he_so_luong: { type: 'number', example: 2.67 },
                han_muc_phep_nam: { type: 'integer', example: 14 },
                so_nguoi_phu_thuoc: { type: 'integer', example: 1 },
                ma_can_bo: { type: 'string', example: 'GV001' },
                so_dien_thoai: { type: 'string', example: '0901234567' },
                hoc_ham: { type: 'string', enum: ['giao_su', 'pho_giao_su', 'khong'] },
                hoc_vi: { type: 'string', enum: ['tien_si', 'thac_si', 'cu_nhan', 'ky_su', 'khac'] },
                danh_sach_vai_tro: { type: 'array', items: { type: 'object' } },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Cập nhật thành công' },
        403: { description: 'Không đủ quyền sửa tài khoản cấp cao hoặc ngoài phạm vi đơn vị' },
        404: { description: 'Không tìm thấy người dùng' },
      },
    },
    delete: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Admin / BGH] Vô hiệu hóa người dùng (Soft Delete: kich_hoat = false, thu hồi phiên & RAM AI, Ghi Audit Log)',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Vô hiệu hóa tài khoản thành công' },
        403: { description: 'Chỉ BGH mới có quyền khóa Admin/BGH' },
        404: { description: 'Không tìm thấy người dùng' },
      },
    },
  },

  '/api/nguoi-dung/{id}/khuon-mat': {
    post: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Admin / BGH / TCCB / Lãnh đạo đơn vị] Đăng ký Face ID đa góc từ ảnh (512 chiều)',
      description: 'Gửi tối đa 10 ảnh góc độ JPEG, PNG hoặc WebP dạng multipart/form-data (kèm bắt buộc dong_y_thu_thap=true theo NĐ 13/2023/NĐ-CP). Face Service trích xuất embedding 512 chiều; backend mã hóa AES-256-GCM và lưu vào bảng mau_khuon_mat.',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' }, description: 'ID người dùng cần gán Face ID (không được tự đăng ký)' }],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['images', 'dong_y_thu_thap'],
              properties: {
                images: { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: 10 },
                cac_goc_mau: { type: 'string', description: 'Mảng JSON hoặc danh sách góc mặt' },
                mo_hinh_ai: { type: 'string', default: 'buffalo_s' },
                dong_y_thu_thap: { type: 'string', enum: ['true', 'false'], description: 'Bắt buộc true theo NĐ 13/2023/NĐ-CP' },
                ghi_de: { type: 'string', enum: ['true', 'false'], description: 'Ghi đè nếu phát hiện trùng khuôn mặt' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Đăng ký Face ID thành công' },
        400: { description: 'Thiếu đồng thuận NĐ 13/2023, ảnh không đúng chữ ký nhị phân hoặc không hợp lệ 512 chiều' },
        403: { description: 'Cấm tự đăng ký hoặc ngoài phạm vi đơn vị quản lý' },
        404: { description: 'Không tìm thấy người dùng' },
        409: { description: 'Khuôn mặt đã được đăng ký cho nhân sự khác (USER_FACE_ALREADY_REGISTERED)' },
      },
    },
    delete: {
      tags: ['02 - Quản Lý Người Dùng (Users)'],
      summary: '[🔒 Admin / BGH / TCCB / Lãnh đạo đơn vị] Xóa vĩnh viễn dữ liệu Face ID của nhân sự',
      description: 'Xóa sạch mẫu khuôn mặt khỏi mau_khuon_mat, hủy ảnh trên MinIO và gỡ khỏi RAM Index theo NĐ 13/2023/NĐ-CP (cấm tự xóa).',
      security: [{ BearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' }, description: 'ID người dùng cần xóa Face ID' }],
      responses: {
        200: { description: 'Xóa Face ID thành công' },
        403: { description: 'Cấm tự xóa hoặc ngoài phạm vi đơn vị quản lý' },
        404: { description: 'Không tìm thấy người dùng' },
      },
    },
  },

  // 4. Khoa & Phòng ban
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

  // 5. Ca làm việc,

  '/api/cong-khai/giang-vien/thong-ke': {
    get: {
      tags: ['17 - Cổng Thông Tin Giảng Viên Công Khai (Public Faculty)'],
      summary: '[🌐 Public] Lấy số liệu thống kê tổng quan danh bạ giảng viên',
      description: 'Trả về tổng số giảng viên, số GS, PGS, Tiến sĩ, tỷ lệ TS trở lên và danh sách các khoa đào tạo.',
      security: [],
      responses: {
        200: { description: 'Lấy số liệu thống kê thành công' },
      },
    },
  },
  '/api/cong-khai/giang-vien': {
    get: {
      tags: ['17 - Cổng Thông Tin Giảng Viên Công Khai (Public Faculty)'],
      summary: '[🌐 Public] Lấy danh bạ giảng viên (hỗ trợ phân trang, tìm kiếm & bộ lọc)',
      description: 'Lấy danh sách giảng viên đang công tác, hỗ trợ lọc theo Khoa, Học hàm, Học vị, từ khóa tìm kiếm. Áp dụng chuẩn bảo mật Zero Data Leakage.',
      security: [],
      parameters: [
        { name: 'tim_kiem', in: 'query', schema: { type: 'string' }, description: 'Từ khóa tìm kiếm theo họ tên hoặc email' },
        { name: 'phong_ban_id', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Mã định danh Khoa/Viện hoặc Bộ môn (mở rộng bộ môn con nếu là Khoa)' },
        { name: 'hoc_ham', in: 'query', schema: { type: 'string', enum: ['tat_ca', 'giao_su', 'pho_giao_su'] } },
        { name: 'hoc_vi', in: 'query', schema: { type: 'string', enum: ['tat_ca', 'tien_si', 'thac_si', 'ky_su', 'cu_nhan'] } },
        { name: 'trang', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'gioi_han', in: 'query', schema: { type: 'integer', default: 12 } },
      ],
      responses: {
        200: { description: 'Lấy danh bạ giảng viên thành công' },
      },
    },
  },
  '/api/cong-khai/giang-vien/{id}': {
    get: {
      tags: ['17 - Cổng Thông Tin Giảng Viên Công Khai (Public Faculty)'],
      summary: '[🌐 Public] Lấy chi tiết hồ sơ khoa học của giảng viên theo ID',
      description: 'Trả về tiểu sử khoa học, chức vụ, học vị, hướng nghiên cứu, phòng làm việc và danh sách môn học đảm nhiệm.',
      security: [],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Mã ID giảng viên' }],
      responses: {
        200: { description: 'Lấy hồ sơ giảng viên thành công' },
        404: { description: 'Không tìm thấy hồ sơ giảng viên' },
      },
    },
  }
};
