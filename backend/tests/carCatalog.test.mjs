import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import Car from '../models/Car.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { hashToken } from '../services/password.js';
import { CAR_TYPES } from '../../shared/carCatalog.mjs';
import { runChatTool } from '../services/chatTools.js';

test('catalog API combines car type and maximum price', async (t) => {
  const filters = [];
  t.mock.method(Booking, 'updateMany', async () => ({}));
  t.mock.method(Car, 'find', (filter) => {
    filters.push(structuredClone(filter));
    return { sort: () => ({ skip: () => ({ limit: async () => [] }) }) };
  });
  t.mock.method(Car, 'countDocuments', async () => 0);
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/cars';
  for (const [query, expected] of [
    ['?type=MPV', { active: true, type: 'MPV' }],
    ['?type=Hatchback&maxPrice=1500000', { active: true, type: 'Hatchback', price: { $lte: 1500000 } }],
    ['?maxPrice=2000000', { active: true, price: { $lte: 2000000 } }],
  ]) {
    assert.equal((await fetch(root + query)).status, 200);
    assert.deepEqual(filters.at(-1), expected);
  }
  assert.equal((await fetch(root + '?type=wrong')).status, 400);
});

test('admin can save Hatchback and MPV while a customer cannot write', async (t) => {
  const admin = 'a'.repeat(64), customer = 'b'.repeat(64);
  t.mock.method(User, 'findOne', async ({ sessionHash }) => sessionHash === hashToken(admin)
    ? { id: 'admin', role: 'admin' } : { id: 'customer', role: 'customer' });
  t.mock.method(Car, 'create', async (values) => { const car = new Car(values); await car.validate(); return car; });
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin/cars';
  const payload = { name: 'Xe kiểm thử', brand: 'Toyota', plate: 'TEST-PLATE', type: 'MPV', seats: 7, price: 800000,
    gear: 'Tự động', fuel: 'Xăng', image: 'https://example.com/car.jpg', modes: ['self'] };
  const request = (token, body) => fetch(url, { method: 'POST', headers: { Cookie: 'recars_session=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await request(customer, payload)).status, 403);
  for (const type of ['Hatchback', 'MPV']) {
    assert.ok(CAR_TYPES.includes(type));
    const result = await request(admin, { ...payload, type });
    assert.equal(result.status, 201);
    const saved = (await result.json()).data;
    assert.equal(saved.type, type); assert.equal(saved.price, 800000);
  }
  assert.equal((await request(admin, { ...payload, type: 'invalid-type' })).status, 400);
});

test('chat search applies the requested car type and maximum price', async (t) => {
  let captured;
  t.mock.method(Car, 'find', (filter) => {
    captured = filter; return { select: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }) };
  });
  await runChatTool('searchAvailableCars', { type: 'MPV', maxPrice: 1500000 });
  assert.deepEqual(captured, { active: true, type: 'MPV', price: { $lte: 1500000 } });
  for (const args of [{ type: { $ne: '' } }, { type: 'invalid' }])
    await assert.rejects(runChatTool('searchAvailableCars', args), (error) => error.status === 400);
});
