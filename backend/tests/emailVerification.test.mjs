import test, { before, beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import app from '../app.js';
import User from '../models/User.js';
import PendingRegistration from '../models/PendingRegistration.js';
import { verifyPassword } from '../services/password.js';

const database = `recars_test_registration_${randomUUID().replaceAll('-', '')}`;
const form = { name: 'Registration test', email: 'register@example.com', phone: '0901234567', password: 'Test-password-2026', confirm: 'Test-password-2026' };
let server, origin, sentEmails = [];

function assertTestDatabase() {
  assert.equal(mongoose.connection.name, database);
  assert.match(database, /^recars_test_registration_[a-f0-9]{32}$/);
}

function setSmtpEnv(enabled) {
  const value = enabled ? 'test' : '';
  process.env.MAIL_WEBHOOK_URL = '';
  process.env.SMTP_HOST = enabled ? 'smtp.example.com' : '';
  process.env.SMTP_USER = value;
  process.env.SMTP_PASSWORD = value;
  process.env.MAIL_FROM = enabled ? 'no-reply@recars.test' : '';
}

before(async () => {
  setSmtpEnv(true);
  mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async (mail) => {
      sentEmails.push(mail);
      return { accepted: [mail.to] };
    },
  }));
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017', { dbName: database, serverSelectionTimeoutMS: 5000 });
  assertTestDatabase();
  await Promise.all([User.init(), PendingRegistration.init()]);
  server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  origin = `http://127.0.0.1:${server.address().port}/api`;
});

beforeEach(async () => {
  assertTestDatabase();
  setSmtpEnv(true);
  await Promise.all([User.deleteMany({}), PendingRegistration.deleteMany({})]);
  sentEmails = [];
});

after(async () => {
  mock.restoreAll();
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  if (mongoose.connection.readyState === 1) { assertTestDatabase(); await mongoose.connection.dropDatabase(); }
  await mongoose.disconnect();
});

async function request(path, body, cookie) {
  const response = await fetch(origin + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, cookie: response.headers.get('set-cookie'), result: await response.json() };
}

function extractOtp(mail) {
  const match = mail?.text?.match(/\b(\d{6})\b/);
  assert.ok(match, `Expected 6-digit OTP in email text: ${mail?.text}`);
  return match[1];
}

test('Register sends 6-digit OTP email, verifies OTP, creates customer user, and allows session login', async () => {
  const reg = await request('/auth/register', { ...form, role: 'admin', active: false, emailVerified: true });
  assert.equal(reg.status, 201, JSON.stringify(reg.result));
  assert.equal(reg.cookie, null);
  assert.equal(reg.result.data.verificationRequired, true);
  assert.match(reg.result.data.verificationId, /^[a-f0-9]{64}$/);
  assert.equal(await User.countDocuments(), 0);
  assert.equal(sentEmails.length, 1);

  const otp = extractOtp(sentEmails[0]);
  const verify = await request('/auth/verify-email', { verificationId: reg.result.data.verificationId, code: otp });
  assert.equal(verify.status, 200, JSON.stringify(verify.result));

  const user = await User.findOne({ email: form.email }).select('+passwordHash');
  assert.equal(user.role, 'customer');
  assert.equal(user.active, true);
  assert.equal(user.emailVerified, true);
  assert.equal(await verifyPassword(form.password, user.passwordHash), true);
  assert.equal(await PendingRegistration.countDocuments(), 0);

  const login = await request('/auth/login', { email: form.email, password: form.password });
  assert.equal(login.status, 200, JSON.stringify(login.result));
  assert.match(login.cookie, /recars_session=/);
  const me = await request('/auth/me', undefined, login.cookie.split(';')[0]);
  assert.equal(me.result.data.email, form.email);
  assert.equal(me.result.data.passwordHash, undefined);
  assert.equal(me.result.data.sessionHash, undefined);
});

test('Register rejects invalid details, missing SMTP, and wrong/reused OTP', async () => {
  for (const extra of [{ email: 'invalid' }, { phone: '123' }, { name: 'x' }, { password: 'short', confirm: 'short' }, { confirm: 'different' }]) {
    const r = await request('/auth/register', { ...form, ...extra });
    assert.equal(r.status, 400, JSON.stringify(r.result));
  }
  setSmtpEnv(false);
  const noSmtp = await request('/auth/register', form);
  assert.equal(noSmtp.status, 503);

  setSmtpEnv(true);
  const reg = await request('/auth/register', form);
  const otp = extractOtp(sentEmails[0]);
  const wrongOtp = otp === '000000' ? '111111' : '000000';
  assert.equal((await request('/auth/verify-email', { verificationId: reg.result.data.verificationId, code: wrongOtp })).status, 400);
  assert.equal((await request('/auth/verify-email', { verificationId: reg.result.data.verificationId, code: otp })).status, 200);
  assert.equal((await request('/auth/verify-email', { verificationId: reg.result.data.verificationId, code: otp })).status, 400);
});

test('Forgot password sends 6-digit OTP, resets password, and invalidates existing session', async () => {
  const reg = await request('/auth/register', form);
  const regOtp = extractOtp(sentEmails[0]);
  assert.equal((await request('/auth/verify-email', { verificationId: reg.result.data.verificationId, code: regOtp })).status, 200);

  const login = await request('/auth/login', { email: form.email, password: form.password });
  const oldCookie = login.cookie.split(';')[0];

  const forgot = await request('/auth/forgot-password', { email: form.email });
  assert.equal(forgot.status, 200, JSON.stringify(forgot.result));
  assert.equal(sentEmails.length, 2);
  const resetOtp = extractOtp(sentEmails[1]);

  // Cooldown 60s
  assert.equal((await request('/auth/forgot-password', { email: form.email })).status, 429);

  // Wrong OTP rejected
  const wrongOtp = resetOtp === '000000' ? '111111' : '000000';
  assert.equal((await request('/auth/reset-password', { email: form.email, code: wrongOtp, password: 'New-Password-2026', confirm: 'New-Password-2026' })).status, 400);

  // Valid OTP resets password and invalidates old session
  const reset = await request('/auth/reset-password', { email: form.email, code: resetOtp, password: 'New-Password-2026', confirm: 'New-Password-2026' });
  assert.equal(reset.status, 200, JSON.stringify(reset.result));

  const meAfterReset = await request('/auth/me', undefined, oldCookie);
  assert.equal(meAfterReset.result.data, null);

  // Cannot reuse OTP
  assert.equal((await request('/auth/reset-password', { email: form.email, code: resetOtp, password: 'Another-Password-2026', confirm: 'Another-Password-2026' })).status, 400);

  // Old password rejected, new password works
  assert.equal((await request('/auth/login', { email: form.email, password: form.password })).status, 401);
  assert.equal((await request('/auth/login', { email: form.email, password: 'New-Password-2026' })).status, 200);
});
