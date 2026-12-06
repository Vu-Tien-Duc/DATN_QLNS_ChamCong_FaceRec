// Contract/adapter nhỏ cho Mailer (tách phụ thuộc Nodemailer/SMTP khỏi nghiệp vụ gửi thư)
const defaultMailerConfig = require('../config/mailer');

const createMailerAdapter = (impl = defaultMailerConfig.transporter) => {
  const target = impl && typeof impl.sendMail === 'function' ? impl : impl?.transporter;
  if (!target || typeof target.sendMail !== 'function') {
    throw new Error('Mailer adapter không hợp lệ (thiếu phương thức sendMail).');
  }
  return {
    sendMail: (mailOptions) => target.sendMail(mailOptions),
  };
};

// Tạo mailer giả ghi nhận thư đã gửi để kiểm thử không cần SMTP server
const createFakeMailerAdapter = ({ shouldFail = false } = {}) => {
  const sentEmails = [];
  return {
    sentEmails,
    async sendMail(mailOptions) {
      if (shouldFail) {
        throw new Error('Simulated SMTP delivery failure');
      }
      const record = { ...mailOptions, messageId: `fake-mail-${sentEmails.length + 1}` };
      sentEmails.push(record);
      return record;
    },
  };
};

module.exports = {
  createMailerAdapter,
  createFakeMailerAdapter,
};
