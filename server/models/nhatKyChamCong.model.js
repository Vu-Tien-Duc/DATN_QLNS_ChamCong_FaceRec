// Mô hình bảng nhat_ky_cham_cong: tổng hợp chấm công theo ngày và ca làm việc.
const { DataTypes, Model, Op } = require('sequelize');
const { sequelize } = require('../config/db');
const { uuidPk, uuidFk, jsonText } = require('./modelHelpers');

// Tính số giờ công và cờ ghi đè thủ công từ dữ liệu có sẵn
class NhatKyChamCong extends Model {
  get so_gio_cong() {
    return Number((Number(this.thoi_luong_lam_viec_phut || 0) / 60).toFixed(2));
  }

  get ghi_de_thu_cong() {
    return Boolean(this.nguoi_ghi_de_id);
  }
}

NhatKyChamCong.init(
  {
    id: uuidPk(),
    nguoi_dung_id: uuidFk(false),
    ca_id: uuidFk(false),
    lich_trinh_id: uuidFk(true),
    ds_lich_trinh_id: jsonText('ds_lich_trinh_id'),
    ngay_cong: { type: DataTypes.DATEONLY, allowNull: false, validate: { isDate: true } },
    thoi_gian_vao: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    thoi_gian_ra: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    thoi_luong_lam_viec_phut: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
    di_muon_phut: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
    ve_som_phut: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
    so_tiet_thuc_day: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
    trang_thai: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'on_time',
      validate: {
        notEmpty: true,
        isIn: {
          args: [['on_time', 'late', 'early_leave', 'absent', 'excused_absence', 'thieu_check_out']],
          msg: 'Trạng thái chấm công không hợp lệ',
        },
      },
    },
    don_tu_id: uuidFk(true),
    co_gian_lan: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    da_chot: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    nguoi_ghi_de_id: uuidFk(true),
    ly_do_ghi_de: { type: DataTypes.STRING(500), allowNull: true, defaultValue: null },
  },
  {
    sequelize,
    modelName: 'NhatKyChamCong',
    tableName: 'nhat_ky_cham_cong',
    timestamps: true,
    createdAt: 'tao_luc',
    updatedAt: 'cap_nhat_luc',
    validate: {
      // Ràng buộc nghiệp vụ: giờ ra >= giờ vào (tối đa 24h) và bản ghi vắng mặt không chứa giờ vào/ra
      thoiGianHopLe() {
        const trangThai = this.trang_thai;
        const vaoMs = this.thoi_gian_vao ? new Date(this.thoi_gian_vao).getTime() : null;
        const raMs = this.thoi_gian_ra ? new Date(this.thoi_gian_ra).getTime() : null;

        if (vaoMs !== null && raMs !== null) {
          if (raMs < vaoMs) {
            throw new Error('Thời điểm ra không thể trước thời điểm vào');
          }
          if (raMs - vaoMs > 24 * 60 * 60 * 1000) {
            throw new Error('Khoảng thời gian giữa check-in và check-out không thể vượt quá 24 giờ');
          }
        }

        const laTrangThaiCoMat = ['on_time', 'late', 'early_leave', 'thieu_check_out'].includes(trangThai);
        if (laTrangThaiCoMat && vaoMs === null && !this.don_tu_id && !this.nguoi_ghi_de_id) {
          throw new Error('Bản ghi chấm công có mặt bắt buộc phải có thời điểm vào hoặc căn cứ đơn từ / ghi đè hợp lệ');
        }

        if ((trangThai === 'absent' || trangThai === 'excused_absence') && (vaoMs !== null || raMs !== null)) {
          throw new Error('Bản ghi vắng mặt không được chứa thời điểm vào hoặc thời điểm ra');
        }
      },
    },
    indexes: [
      { fields: ['ngay_cong'] },
      { fields: ['nguoi_dung_id', 'ngay_cong', 'lich_trinh_id'] },
      // Filtered Unique Index chống ghi trùng bản ghi chấm công cùng người dùng + ngày công + lịch trình
      {
        unique: true,
        name: 'UX_nhat_ky_cham_cong_user_day_schedule',
        fields: ['nguoi_dung_id', 'ngay_cong', 'lich_trinh_id'],
        where: { lich_trinh_id: { [Op.ne]: null } },
      },
      { fields: ['trang_thai'] },
    ],
  }
);

module.exports = NhatKyChamCong;
