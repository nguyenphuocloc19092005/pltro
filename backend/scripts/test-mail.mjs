/**
 * Checks the SMTP settings in backend/.env without starting NestJS.
 *
 *   node scripts/test-mail.mjs nguoi-nhan@gmail.com
 */
import 'dotenv/config';
import nodemailer from 'nodemailer';

const to = process.argv[2];
if (!to) {
  console.error('Cách dùng: node scripts/test-mail.mjs <email-nguoi-nhan>');
  process.exit(1);
}

const host = process.env.SMTP_HOST ?? '';
const port = Number(process.env.SMTP_PORT ?? '587');
const user = process.env.SMTP_USER ?? '';
const pass = process.env.SMTP_PASS ?? '';

console.log(`SMTP_HOST = ${host || '(trống)'}`);
console.log(`SMTP_PORT = ${port}`);
console.log(`SMTP_USER = ${user || '(trống)'}`);
// Never print the secret itself: only its shape.
console.log(`SMTP_PASS = ${pass ? `${pass.length} ký tự${/\s/.test(pass) ? ', CÓ DẤU CÁCH (sai)' : ''}` : '(trống)'}`);

if (!host) {
  console.error('\nSMTP_HOST đang trống: backend chỉ in email ra terminal ([DEV MAIL]). Kiểm tra lại file backend/.env.');
  process.exit(1);
}

const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });

try {
  await transporter.verify();
  console.log('\n[1/2] Đăng nhập SMTP: OK');
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || user,
    to,
    subject: 'PLtro - Email thử',
    text: 'Nếu bạn đọc được email này thì cấu hình SMTP của PLtro đã đúng.',
  });
  console.log(`[2/2] Đã gửi tới ${to}. Mã: ${info.messageId}`);
  console.log('Kiểm tra hộp thư, kể cả mục Spam.');
} catch (error) {
  console.error('\nLỖI:', error instanceof Error ? error.message : error);
  if (String(error).includes('535') || String(error).includes('Invalid login')) {
    console.error('=> Sai SMTP_USER hoặc mật khẩu ứng dụng, hoặc tài khoản (vd. email trường) không cho đăng nhập SMTP.');
  }
  process.exitCode = 1;
}
