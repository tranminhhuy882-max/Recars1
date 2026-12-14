import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import app from '../app.js';
import Booking from '../models/Booking.js';
import Car from '../models/Car.js';
import User from '../models/User.js';
import DeliveryQuote from '../models/DeliveryQuote.js';
import { prepareLicensePhotos } from '../services/licenseService.js';
import { createBooking, today } from '../services/bookingService.js';
import { bookingLocation } from '../validators/bookingLocation.js';
import { hashToken } from '../services/password.js';
import { licenseFiles } from './helpers/licenseFixtures.mjs';

const errorStatus = (status) => (error) => error.status === status;
const owner = { id: 'license-test-owner', role: 'customer' };
const tokens = { owner: 'a'.repeat(64), other: 'b'.repeat(64), admin: 'c'.repeat(64) };
const users = { owner, other: { id: 'other-user', role: 'customer' }, admin: { id: 'admin-user', role: 'admin' } };

function payload(mode = 'self') {
  const start = today();
  return {
    carId: 'test-car', mode, start,
    end: new Date(Date.parse(start) + 2 * 86400000).toISOString().slice(0, 10),
    receiveMethod: 'pickup', location: mode === 'driver' ? '12 đường kiểm thử, Tuy Phước' : 'Quy Nhơn',
    dropoff: 'Quy Nhơn', name: 'Khách kiểm thử', phone: '0901234567',
  };
}

function databaseMocks(t) {
  const records = new Map();
  t.mock.method(Booking, 'updateMany', async () => ({ modifiedCount: 0 }));
  t.mock.method(Car, 'findOne', async () => ({ name: 'Xe kiểm thử', price: 1000000, modes: ['self', 'driver'] }));
  const create = t.mock.method(Booking, 'create', async (values) => {
    const document = new Booking(values);
    await document.validate();
    records.set(document.id, document);
    return document;
  });
  t.mock.method(Booking, 'findOne', (query) => ({
    select: async () => {
      const record = records.get(query._id);
      return record && (!query.userId || record.userId === query.userId) ? record : null;
    },
  }));
  return { records, create };
}

async function httpFixture(t) {
  const database = databaseMocks(t);
  t.mock.method(User, 'findOne', async (query) => {
    const name = Object.keys(tokens).find((name) => hashToken(tokens[name]) === query.sessionHash);
    return name ? users[name] : null;
  });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const origin = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, { role = 'owner', body, method = 'GET' } = {}) => fetch(origin + path, {
    method,
    headers: {
      ...(role ? { Cookie: `recars_session=${tokens[role]}` } : {}),
      ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  return { ...database, request };
}

async function multipart(values = payload(), files) {
  const body = new FormData();
  for (const [key, value] of Object.entries(values)) body.append(key, String(value));
  for (const [key, file] of Object.entries(files || await licenseFiles()))
    if (file) body.append(key, new Blob([file.buffer], { type: file.mimetype }), file.originalname || `${key}.jpg`);
  return body;
}

test('driver needs an address only: quote, confirmation and license images are not required', async (t) => {
  const { create } = databaseMocks(t);
  const quote = t.mock.method(DeliveryQuote, 'findOne', async () => assert.fail('Driver requested a delivery quote'));
  const order = await createBooking({
    ...payload('driver'), deliveryFee: 999999, deliveryQuoteId: 'expired', deliveryAddressConfirmed: false,
    licenseProvided: true, licenseFront: 'fake-image', total: 1,
  }, owner);
  assert.equal(order.mode, 'driver');
  assert.equal(order.receiveMethod, 'delivery');
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.driverFee, 1000000);
  assert.equal(order.total, 3000000);
  assert.equal(order.deposit, 600000);
  assert.equal(order.licenseProvided, false);
  assert.equal(order.licenseFront, undefined);
  assert.equal(quote.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 1);
});

test('driver still requires a concrete address and cannot use a blank location', () => {
  for (const location of ['', ' ', 'Quy Nhơn'])
    assert.throws(() => bookingLocation({ ...payload('driver'), location }), errorStatus(400));
});

test('self-drive rejects missing front/back photos before creating an order', async (t) => {
  const { create } = databaseMocks(t);
  const files = await licenseFiles();
  for (const input of [undefined, {}, { licenseFront: files.licenseFront }, { licenseBack: files.licenseBack }])
    await assert.rejects(createBooking({ ...payload(), licenseProvided: true }, owner, input), errorStatus(400));
  assert.equal(create.mock.callCount(), 0);
});

test('uploaded images are decoded, optimized to WebP, and stripped of metadata', async () => {
  const processed = await prepareLicensePhotos('self', await licenseFiles());
  assert.equal(processed.licenseProvided, true);
  for (const field of ['licenseFront', 'licenseBack']) {
    const metadata = await sharp(processed[field]).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.xmp, undefined);
    assert.ok(metadata.width >= 300);
    assert.ok(processed[field].length < 3 * 1024 * 1024);
  }
});

test('fake images, wrong MIME, oversized files, tiny images and duplicate sides are rejected', async () => {
  const valid = await licenseFiles();
  const cases = [
    { ...valid.licenseFront, buffer: Buffer.from('<svg onload="alert(1)"></svg>') },
    { ...valid.licenseFront, mimetype: 'application/pdf' },
    { ...valid.licenseFront, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) },
    { ...valid.licenseFront, buffer: Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0]) },
  ];
  for (const licenseFront of cases)
    await assert.rejects(prepareLicensePhotos('self', { ...valid, licenseFront }), (error) => [400, 413].includes(error.status));
  const tiny = await sharp({ create: { width: 80, height: 50, channels: 3, background: 'red' } }).jpeg().toBuffer();
  await assert.rejects(prepareLicensePhotos('self', { ...valid, licenseFront: { ...valid.licenseFront, buffer: tiny } }), errorStatus(400));
  await assert.rejects(prepareLicensePhotos('self', { licenseFront: valid.licenseFront, licenseBack: valid.licenseFront }), errorStatus(400));
});

test('driver mode ignores accidentally submitted identity images and does not retain them', async () => {
  assert.deepEqual(await prepareLicensePhotos('driver', await licenseFiles()), { licenseProvided: false });
});

test('booking JSON never exposes license image bytes, including a newly-created document', async (t) => {
  databaseMocks(t);
  const order = await createBooking(payload(), owner, await licenseFiles());
  assert.ok(order.licenseFront.length);
  const data = order.toJSON();
  assert.equal(data.licenseProvided, true);
  assert.equal(data.licenseFront, undefined);
  assert.equal(data.licenseBack, undefined);
  assert.equal(Booking.schema.path('licenseFront').options.select, false);
  assert.equal(Booking.schema.path('licenseBack').options.select, false);
});

test('HTTP self-drive multipart booking stores both photos and returns only a presence flag', async (t) => {
  const { request, records } = await httpFixture(t);
  const response = await request('/bookings', { method: 'POST', body: await multipart() });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.data.licenseProvided, true);
  assert.equal(result.data.licenseFront, undefined);
  assert.equal(result.data.licenseBack, undefined);
  assert.ok(records.get(result.data.id).licenseFront.length);
  assert.ok(records.get(result.data.id).licenseBack.length);
});

test('HTTP driver booking works with JSON and never resolves a delivery quote', async (t) => {
  const { request } = await httpFixture(t);
  t.mock.method(DeliveryQuote, 'findOne', async () => assert.fail('Driver attempted a delivery lookup'));
  const response = await request('/bookings', { method: 'POST', body: { ...payload('driver'), deliveryFee: 999999 } });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.data.deliveryFee, 0);
  assert.equal(result.data.licenseProvided, false);
  assert.equal(result.data.receiveMethod, 'delivery');
});

test('HTTP uploads require login, require both sides, enforce file limits and reject unknown upload fields', async (t) => {
  const { request, create } = await httpFixture(t);
  assert.equal((await request('/bookings', { role: null, method: 'POST', body: await multipart() })).status, 401);
  assert.equal((await request('/bookings', { method: 'POST', body: payload() })).status, 400);
  const valid = await licenseFiles();
  assert.equal((await request('/bookings', { method: 'POST', body: await multipart(payload(), { licenseFront: valid.licenseFront }) })).status, 400);
  assert.equal((await request('/bookings', { method: 'POST', body: await multipart(payload(), { wrongField: valid.licenseFront }) })).status, 400);
  const oversized = { ...valid.licenseFront, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) };
  assert.equal((await request('/bookings', { method: 'POST', body: await multipart(payload(), { licenseFront: oversized }) })).status, 413);
  assert.equal(create.mock.callCount(), 0);
});

test('only the owner and admin may read private images; responses cannot be publicly cached', async (t) => {
  const { request } = await httpFixture(t);
  const response = await request('/bookings', { method: 'POST', body: await multipart() });
  const { data } = await response.json();
  for (const side of ['front', 'back']) {
    const path = `/bookings/${data.id}/license/${side}`;
    assert.equal((await request(path, { role: null })).status, 401);
    assert.equal((await request(path, { role: 'other' })).status, 404);
    for (const role of ['owner', 'admin']) {
      const photo = await request(path, { role });
      assert.equal(photo.status, 200);
      assert.equal(photo.headers.get('content-type'), 'image/webp');
      assert.match(photo.headers.get('cache-control'), /no-store/);
      assert.equal(photo.headers.get('x-content-type-options'), 'nosniff');
      assert.ok((await photo.arrayBuffer()).byteLength > 0);
    }
  }
  assert.equal((await request(`/bookings/${data.id}/license/not-a-side`)).status, 400);
});
