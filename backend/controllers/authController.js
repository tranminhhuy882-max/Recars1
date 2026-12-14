import { randomBytes, randomInt } from 'node:crypto';
import User from '../models/User.js';
import { hashPassword, verifyPassword, hashToken } from '../services/password.js';
import { mailConfigured, sendResetEmail } from '../services/mail.js';
import { fail, send } from '../utils/http.js';
import { text } from '../validators/input.js';
import { startRegistration, resendRegistration, verifyRegistration } from '../services/emailVerification.js';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 7 * 86400000,
});

// Mỗi lần đăng nhập phát token mới và chỉ lưu hash trong MongoDB.
async function createSession(res, user) {
  const token = randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user.id },
    { sessionHash: hashToken(token), sessionExpires: new Date(Date.now() + 7 * 86400000) },
  );
  res.cookie('recars_session', token, cookieOptions());
  return user;
}
export async function register(req, res) {
  send(res, await startRegistration(req.body), 201);
}
export async function verifyEmail(req, res) {
  send(res, await verifyRegistration(req.body));
}
export async function resendVerification(req, res) {
  send(res, await resendRegistration(req.body));
}
export async function login(req, res) {
  const email = text(req.body, 'email').toLowerCase();
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await verifyPassword(req.body?.password, user.passwordHash)))
    fail(401, 'Email hoặc mật khẩu không đúng.');
  if (!user.active) fail(403, 'Tài khoản đã bị khóa.');
  send(res, await createSession(res, user));
}
export async function logout(req, res) {
  if (req.user)
    await User.updateOne({ _id: req.user.id }, { $unset: { sessionHash: 1, sessionExpires: 1 } });
  res.clearCookie('recars_session', { ...cookieOptions(), maxAge: undefined });
  send(res, null);
}
export async function profile(req, res) {
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { name: text(req.body, 'name', 2, 80), phone: text(req.body, 'phone') },
    { returnDocument: 'after', runValidators: true },
  );
  send(res, user);
}
export async function changePassword(req, res) {
  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!(await verifyPassword(req.body?.currentPassword, user.passwordHash)))
    fail(400, 'Mật khẩu hiện tại không đúng.');
  user.passwordHash = await hashPassword(req.body?.newPassword);
  await user.save();
  send(res, await createSession(res, user));
}

const RESET_OTP_LIFETIME = 10 * 60 * 1000;
const RESET_RESEND_DELAY = 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;
const invalidResetOtp = () =>
  fail(400, 'Mã OTP không đúng, đã hết hạn hoặc đã dùng. Nếu nhập sai 5 lần, hãy yêu cầu gửi lại mã.');

// Trả cùng thông báo cho email tồn tại/không tồn tại; OTP không trả qua API.
export async function forgotPassword(req, res) {
  const email = text(req.body, 'email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Email chưa đúng định dạng.');
  if (!mailConfigured()) fail(503, 'Chưa cấu hình SMTP để gửi email khôi phục mật khẩu.');
  const now = Date.now();
  const expiresAt = new Date(now + RESET_OTP_LIFETIME);
  const nextSendAt = new Date(now + RESET_RESEND_DELAY);
  const user = await User.findOne({ email, active: true }).select('+resetNextSendAt');
  if (user) {
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const resetHash = await hashPassword(`reset:${email}:${code}`);
    const updated = await User.findOneAndUpdate(
      {
        _id: user.id,
        $or: [{ resetNextSendAt: null }, { resetNextSendAt: { $exists: false } }, { resetNextSendAt: { $lte: new Date(now) } }],
      },
      { $set: { resetHash, resetExpires: expiresAt, resetAttempts: 0, resetNextSendAt: nextSendAt } },
      { returnDocument: 'after' },
    );
    if (!updated) fail(429, 'Bạn vừa yêu cầu mã OTP. Vui lòng chờ 60 giây trước khi gửi lại.');
    try {
      await sendResetEmail(email, code);
    } catch {
      await User.updateOne(
        { _id: user.id, resetHash },
        { $unset: { resetHash: 1, resetExpires: 1, resetAttempts: 1, resetNextSendAt: 1 } },
      );
      fail(503, 'Không gửi được email OTP. Vui lòng kiểm tra địa chỉ email và thử lại.');
    }
  }
  send(res, {
    email,
    nextSendAt,
    expiresAt,
    message: 'Nếu email hợp lệ, mã OTP 6 số đã được gửi đến hộp thư của bạn.',
  });
}

export async function resetPassword(req, res) {
  if (req.body?.confirm !== undefined && req.body.password !== req.body.confirm)
    fail(400, 'Mật khẩu xác nhận chưa trùng khớp.');
  const email = text(req.body, 'email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalidResetOtp();
  const code = text(req.body, 'code', 6, 6);
  if (!/^\d{6}$/.test(code)) invalidResetOtp();
  const passwordHash = await hashPassword(req.body?.password);

  const user = await User.findOneAndUpdate(
    { email, active: true, resetExpires: { $gt: new Date() }, resetAttempts: { $lt: RESET_MAX_ATTEMPTS } },
    { $inc: { resetAttempts: 1 } },
    { returnDocument: 'after' },
  ).select('+resetHash');
  if (!user || !user.resetHash || !(await verifyPassword(`reset:${email}:${code}`, user.resetHash)))
    invalidResetOtp();

  const updated = await User.findOneAndUpdate(
    { _id: user.id, resetHash: user.resetHash, resetExpires: { $gt: new Date() }, active: true },
    {
      $set: { passwordHash },
      $unset: { resetHash: 1, resetExpires: 1, resetAttempts: 1, resetNextSendAt: 1, sessionHash: 1, sessionExpires: 1 },
    },
    { returnDocument: 'after' },
  );
  if (!updated) invalidResetOtp();
  res.clearCookie('recars_session', { ...cookieOptions(), maxAge: undefined });
  send(res, { message: 'Đã đặt lại mật khẩu. Vui lòng đăng nhập.' });
}

// Chỉ dùng khi phát triển/demo; production tắt hoàn toàn.
export async function demoAccounts(_req, res) {
  if (process.env.NODE_ENV === 'production') fail(404, 'Không tìm thấy API.');
  const users = await User.find({ active: true })
    .select('name email role')
    .sort({ role: 1, name: 1 })
    .limit(30)
    .lean();
  send(res, users);
}

export async function demoSwitch(req, res) {
  if (process.env.NODE_ENV === 'production') fail(404, 'Không tìm thấy API.');
  const userId = text(req.body, 'userId', 1, 64);
  const user = await User.findOne({ _id: userId, active: true });
  if (!user) fail(404, 'Tài khoản demo không tồn tại hoặc đã bị khóa.');
  send(res, await createSession(res, user));
}
