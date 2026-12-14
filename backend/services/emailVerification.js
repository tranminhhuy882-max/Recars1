import { randomBytes, randomInt } from 'node:crypto';
import User from '../models/User.js';
import PendingRegistration from '../models/PendingRegistration.js';
import { hashPassword, verifyPassword } from './password.js';
import { mailConfigured, sendVerificationEmail } from './mail.js';
import { fail } from '../utils/http.js';
import { text } from '../validators/input.js';

const CODE_LIFETIME = 10 * 60 * 1000;
const RESEND_DELAY = 60 * 1000;
const MAX_ATTEMPTS = 5;
const unavailableCode = () => fail(400, 'Mã không đúng, đã hết hạn hoặc đã dùng. Nếu nhập sai 5 lần, hãy gửi lại mã.');

function readId(body) {
  const id = text(body, 'verificationId', 64, 64);
  if (!/^[a-f0-9]{64}$/.test(id)) unavailableCode();
  return id;
}

async function createCode(verificationId) {
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  // Scrypt có salt; không lưu mã 6 số dạng rõ hoặc hash nhanh dễ dò.
  return { code, codeHash: await hashPassword(`email:${verificationId}:${code}`) };
}

function requireMail() {
  if (!mailConfigured())
    fail(503, 'Chưa cấu hình email gửi mã xác minh. Vui lòng liên hệ quản trị viên.');
}

async function deliver(pending, verificationId, code) {
  try {
    await sendVerificationEmail(pending.email, code);
  } catch {
    await PendingRegistration.updateOne(
      { _id: pending.id, verificationId, codeHash: pending.codeHash, deliveryState: 'sending' },
      { $set: { deliveryState: 'failed', nextSendAt: new Date(0) } },
    );
    fail(503, 'Không gửi được email xác minh. Kiểm tra cấu hình gửi email và thử lại.');
  }
  const ready = await PendingRegistration.updateOne(
    { _id: pending.id, verificationId, codeHash: pending.codeHash, deliveryState: 'sending' },
    { $set: { deliveryState: 'ready' } },
  );
  if (!ready.modifiedCount) fail(409, 'Yêu cầu xác minh vừa thay đổi. Vui lòng đăng ký lại.');
  return {
    verificationRequired: true,
    verificationId,
    email: pending.email,
    nextSendAt: pending.nextSendAt,
    expiresAt: pending.codeExpiresAt,
    message: 'Đã gửi mã 6 số đến email của bạn. Mã có hiệu lực trong 10 phút.',
  };
}

export async function startRegistration(body) {
  requireMail();
  if (body?.confirm !== undefined && body.password !== body.confirm)
    fail(400, 'Mật khẩu xác nhận chưa trùng khớp.');
  const values = {
    name: text(body, 'name', 2, 80),
    email: text(body, 'email').toLowerCase(),
    phone: text(body, 'phone'),
    passwordHash: await hashPassword(body?.password),
  };
  // Dùng cùng validation với User nhưng chưa ghi tài khoản vào database.
  await new User(values).validate();
  if (await User.exists({ email: values.email }))
    fail(409, 'Email đã được đăng ký. Vui lòng đăng nhập hoặc khôi phục mật khẩu.');

  const verificationId = randomBytes(32).toString('hex');
  const { code, codeHash } = await createCode(verificationId);
  const now = Date.now();
  let pending;
  try {
    // Unique email + điều kiện thời gian chặn gửi đồng thời/đăng ký lặp để né cooldown.
    pending = await PendingRegistration.findOneAndUpdate(
      { email: values.email, nextSendAt: { $lte: new Date(now) }, deliveryState: { $ne: 'verified' } },
      { $set: {
        ...values, verificationId, codeHash, attempts: 0, deliveryState: 'sending',
        codeExpiresAt: new Date(now + CODE_LIFETIME),
        nextSendAt: new Date(now + RESEND_DELAY),
        expiresAt: new Date(now + 24 * 60 * 60 * 1000),
      } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).select('+codeHash');
  } catch (error) {
    if (error.code === 11000) fail(429, 'Email này vừa yêu cầu mã. Hãy chờ 60 giây trước khi đăng ký lại.');
    throw error;
  }
  return deliver(pending, verificationId, code);
}

export async function resendRegistration(body) {
  requireMail();
  const verificationId = readId(body);
  const { code, codeHash } = await createCode(verificationId);
  const now = Date.now();
  const pending = await PendingRegistration.findOneAndUpdate(
    {
      verificationId, nextSendAt: { $lte: new Date(now) },
      expiresAt: { $gt: new Date(now) }, deliveryState: { $ne: 'verified' },
    },
    { $set: {
      codeHash, attempts: 0, deliveryState: 'sending',
      codeExpiresAt: new Date(now + CODE_LIFETIME), nextSendAt: new Date(now + RESEND_DELAY),
    } },
    { returnDocument: 'after' },
  ).select('+codeHash');
  if (!pending) fail(429, 'Chưa thể gửi lại mã. Chờ đủ 60 giây; nếu đăng ký quá 24 giờ, hãy đăng ký lại.');
  return deliver(pending, verificationId, code);
}

export async function verifyRegistration(body) {
  const verificationId = readId(body);
  const code = text(body, 'code', 6, 6);
  if (!/^\d{6}$/.test(code)) unavailableCode();
  // Tăng lần thử bằng một thao tác có điều kiện, kể cả request đến đồng thời.
  const pending = await PendingRegistration.findOneAndUpdate(
    {
      verificationId, deliveryState: { $in: ['ready', 'verified'] },
      codeExpiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS },
    },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' },
  ).select('+codeHash');
  if (!pending || !(await verifyPassword(`email:${verificationId}:${code}`, pending.codeHash)))
    unavailableCode();

  // Nếu đang gửi lại mã hoặc đăng ký lại, response cũ không thể tạo tài khoản.
  const claimed = await PendingRegistration.findOneAndUpdate(
    {
      _id: pending.id, verificationId, codeHash: pending.codeHash,
      codeExpiresAt: { $gt: new Date() }, deliveryState: { $in: ['ready', 'verified'] },
    },
    { $set: { deliveryState: 'verified' } },
    { returnDocument: 'after' },
  ).select('+passwordHash');
  if (!claimed) unavailableCode();

  // ID cố định giúp retry sau lỗi ghi không tạo hai tài khoản. Không cấp phiên ở đây.
  await User.findOneAndUpdate(
    { _id: claimed.id },
    { $setOnInsert: {
      name: claimed.name, email: claimed.email, phone: claimed.phone,
      passwordHash: claimed.passwordHash, role: 'customer', active: true, emailVerified: true,
    } },
    { upsert: true, runValidators: true },
  );
  await PendingRegistration.deleteOne({ _id: claimed.id, verificationId });
  return { email: claimed.email, message: 'Email đã được xác minh. Bạn có thể đăng nhập.' };
}
