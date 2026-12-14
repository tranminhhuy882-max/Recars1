import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import { sepayConfigured } from '../services/sepayService.js';

function environment(t, values) {
  const before = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}
async function http(t) {
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  return 'http://127.0.0.1:' + server.address().port + '/api';
}
const cookie = { Cookie: 'recars_session=' + 'a'.repeat(64), 'Content-Type': 'application/json' };

test('payment configuration reflects SePay credentials', (t) => {
  environment(t, { SEPAY_MERCHANT_ID: undefined, SEPAY_SECRET_KEY: undefined });
  assert.equal(sepayConfigured(), false);
  process.env.SEPAY_MERCHANT_ID = 'test-merchant';
  assert.equal(sepayConfigured(), false);
  process.env.SEPAY_SECRET_KEY = 'test-secret';
  assert.equal(sepayConfigured(), true);
});

test('SePay checkout requires a session and rejects missing gateway configuration', async (t) => {
  environment(t, { SEPAY_MERCHANT_ID: undefined, SEPAY_SECRET_KEY: undefined });
  t.mock.method(User, 'findOne', async () => ({ id: 'payment-owner', role: 'customer' }));
  const base = await http(t);
  assert.equal((await fetch(base + '/payments/sepay-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"bookingId":"test-order"}' })).status, 401);
  const result = await fetch(base + '/payments/sepay-checkout', { method: 'POST', headers: cookie, body: '{"bookingId":"test-order"}' });
  assert.equal(result.status, 503);
  assert.match((await result.json()).message, /SePay/);
});

test('SePay checkout uses the server deposit and returns a signed form without the secret', async (t) => {
  environment(t, { SEPAY_MERCHANT_ID: 'test-merchant', SEPAY_SECRET_KEY: 'sandbox-test-secret' });
  t.mock.method(User, 'findOne', async () => ({ id: 'payment-owner', role: 'customer' }));
  t.mock.method(Booking, 'updateMany', async () => ({}));
  t.mock.method(Booking, 'findOne', async () => ({ id: 'test-order', userId: 'payment-owner', status: 'pending', depositPaid: false, deposit: 240000 }));
  let stored;
  t.mock.method(Payment, 'create', async (data) => { stored = data; return { ...data, id: data._id }; });
  const base = await http(t);
  const response = await fetch(base + '/payments/sepay-checkout', { method: 'POST', headers: cookie, body: '{"bookingId":"test-order","amount":1}' });
  assert.equal(response.status, 200);
  const result = (await response.json()).data;
  assert.equal(stored.amount, 240000);
  assert.equal(Number(result.checkoutFormfields.order_amount), 240000);
  assert.match(new URL(result.checkoutURL).hostname, /sepay/);
  assert.equal(JSON.stringify(result).includes('sandbox-test-secret'), false);
});

test('SePay IPN validates secret and malformed paid notifications before touching transactions', async (t) => {
  environment(t, { SEPAY_IPN_SECRET_KEY: 'test-ipn-secret' });
  const read = t.mock.method(Payment, 'findById', async () => assert.fail('Invalid IPN reached payment records'));
  const base = await http(t);
  for (const [secret, expected] of [['wrong-secret', 401], ['test-ipn-secret', 400]]) {
    const response = await fetch(base + '/payments/sepay-ipn', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-secret-key': secret }, body: '{"notification_type":"ORDER_PAID"}' });
    assert.equal(response.status, expected);
  }
  assert.equal(read.mock.callCount(), 0);
});

test('retired payment endpoints are unavailable', async (t) => {
  const base = await http(t);
  assert.equal((await fetch(base + '/payments/checkout', { method: 'POST' })).status, 404);
  for (const path of ['/payments/vnpay-ipn', '/payments/vnpay-return']) assert.equal((await fetch(base + path)).status, 404);
});
