import nodemailer from 'nodemailer';
import { fail } from '../utils/http.js';

// Bí mật SMTP hoặc webhook chỉ đặt trong backend/.env, không đưa vào mã frontend.
function webhookUrl() {
  const url = process.env.MAIL_WEBHOOK_URL?.trim();
  return url && /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url) ? url : '';
}

function smtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASSWORD &&
    process.env.MAIL_FROM,
  );
}

export function mailConfigured() {
  return Boolean(webhookUrl() || smtpConfigured());
}

async function sendViaWebhook(payload) {
  const url = webhookUrl();
  const secret = process.env.MAIL_WEBHOOK_SECRET?.trim();
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(secret ? { ...payload, secret } : payload),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error(`Mail webhook error: HTTP ${response.status} from ${url}`);
    throw new Error(`Mail webhook failed with status ${response.status}`);
  }
  const text = await response.text().catch(() => '');
  try {
    const data = JSON.parse(text);
    if (data?.success === false || data?.ok === false || data?.error) {
      throw new Error(data.error || data.message || 'Mail webhook rejected request.');
    }
  } catch (err) {
    if (err instanceof SyntaxError) return;
    throw err;
  }
}

function createSmtpTransport(connectionTimeout = 8000) {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    requireTLS: process.env.SMTP_SECURE !== 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    connectionTimeout,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

export async function sendVerificationEmail(email, code) {
  if (!mailConfigured()) fail(503, 'Chưa cấu hình email xác minh tài khoản.');
  const subject = 'ReCars – Mã xác minh đăng ký tài khoản';
  const text = `Mã xác minh ReCars của bạn: ${code}\n\nMã có hiệu lực trong 10 phút và chỉ dùng để xác minh đăng ký. Không chia sẻ mã với người khác.\nNếu bạn không đăng ký ReCars, hãy bỏ qua email này.`;
  if (webhookUrl()) {
    await sendViaWebhook({ to: email, email, subject, text, body: text, message: text, code, otp: code, type: 'register' });
    return;
  }
  const result = await createSmtpTransport().sendMail({ from: process.env.MAIL_FROM, to: email, subject, text });
  if (!result.accepted?.includes(email)) throw new Error('Verification email was not accepted.');
}

// Gửi liên hệ đến hộp thư nhóm; chưa có cấu hình thì báo rõ, không giả vờ đã gửi.
export async function sendContactEmail({ name, email, message }) {
  if (!mailConfigured() || !process.env.CONTACT_EMAIL) fail(503, 'Chưa cấu hình hộp thư liên hệ.');
  const subject = 'ReCars – Liên hệ từ website';
  const text = `Họ tên: ${name}\nEmail: ${email}\n\n${message}`;
  if (webhookUrl()) {
    await sendViaWebhook({ to: process.env.CONTACT_EMAIL, email: process.env.CONTACT_EMAIL, replyTo: email, subject, text, body: text, message: text, type: 'contact' });
    return;
  }
  await createSmtpTransport(10000).sendMail({
    from: process.env.MAIL_FROM,
    to: process.env.CONTACT_EMAIL,
    replyTo: email,
    subject,
    text,
  });
}

export async function sendResetEmail(email, code) {
  if (!mailConfigured())
    fail(503, 'Chưa cấu hình email khôi phục mật khẩu. Vui lòng liên hệ quản trị viên.');
  const subject = 'ReCars – Mã OTP đặt lại mật khẩu';
  const text = `Mã OTP đặt lại mật khẩu ReCars của bạn: ${code}\n\nMã có hiệu lực trong 10 phút và chỉ dùng một lần. Không chia sẻ mã với người khác.\nNếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.`;
  if (webhookUrl()) {
    await sendViaWebhook({ to: email, email, subject, text, body: text, message: text, code, otp: code, type: 'reset' });
    return;
  }
  const result = await createSmtpTransport().sendMail({ from: process.env.MAIL_FROM, to: email, subject, text });
  if (!result.accepted?.includes(email)) throw new Error('Reset OTP email was not accepted.');
}
