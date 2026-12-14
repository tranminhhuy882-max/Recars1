import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingLocation } from '../validators/bookingLocation.js';
import { createBooking, today } from '../services/bookingService.js';
import Booking from '../models/Booking.js';
import Car from '../models/Car.js';
import DeliveryQuote from '../models/DeliveryQuote.js';
import { deliveryPolicyVersion } from '../services/deliveryService.js';
import { licenseFiles } from './helpers/licenseFixtures.mjs';

const address = '12 Nguyễn Huệ, Quy Nhơn';
const delivery = {
  receiveMethod: 'delivery', location: address, dropoff: 'Quy Nhơn',
  deliveryAddressConfirmed: true,
};
const badRequest = (error) => error.status === 400;

test('delivery rejects missing confirmation and truthy values from direct API requests', () => {
  for (const confirmation of [undefined, false, 'true', 1, {}]) {
    assert.throws(() => bookingLocation({ ...delivery, deliveryAddressConfirmed: confirmation }), badRequest);
  }
});

test('delivery rejects blank, incomplete, oversized and non-text addresses', () => {
  for (const location of ['', '   ', 'Quy Nhơn', 'x'.repeat(301), { $ne: null }]) {
    assert.throws(() => bookingLocation({ ...delivery, location }), badRequest);
  }
  assert.throws(() => bookingLocation({ ...delivery, dropoff: '' }), badRequest);
  assert.throws(() => bookingLocation({ ...delivery, receiveMethod: 'unknown' }), badRequest);
  assert.throws(() => bookingLocation({ ...delivery, receiveMethod: null }), badRequest);
});

test('legacy pickup requests remain valid and do not claim delivery confirmation', () => {
  assert.deepEqual(bookingLocation({ location: 'Quy Nhơn', dropoff: 'Quy Nhơn' }), {
    receiveMethod: 'pickup', location: 'Quy Nhơn', dropoff: 'Quy Nhơn',
    deliveryAddressConfirmed: false,
  });
  assert.equal(bookingLocation({ ...delivery, receiveMethod: 'pickup' }).deliveryAddressConfirmed, false);
});

test('creating a delivery order persists the confirmed address and computes prices on the server', async (t) => {
  t.mock.method(DeliveryQuote, 'findOne', async () => ({
    id: 'test-quote', requestAddress: address, address, latitude: 13.756, longitude: 109.219,
    origin: 'Đại học Quy Nhơn', freeDelivery: true, freeAreaName: 'Phường Quy Nhơn Nam',
    distanceMeters: null, pricePerKm: 5000, deliveryFee: 0, locationAccuracy: 'pin',
    expiresAt: new Date(Date.now() + 60000), policyVersion: deliveryPolicyVersion(),
  }));
  t.mock.method(Booking, 'updateMany', async () => ({ modifiedCount: 0 }));
  t.mock.method(Car, 'findOne', async () => ({
    name: 'Xe kiểm thử', image: '/car.jpg', price: 1000000, modes: ['self', 'driver'],
  }));
  let saved;
  t.mock.method(Booking, 'create', async (values) => { saved = values; return values; });
  const start = today();
  const end = new Date(Date.parse(start) + 2 * 86400000).toISOString().slice(0, 10);
  const beforeCreation = Date.now();
  const order = await createBooking({
    ...delivery, deliveryQuoteId: 'test-quote', deliveryPoint: { latitude: 13.756, longitude: 109.219 }, location: `  ${address}  `, carId: 'test-car', mode: 'self', start, end,
    name: 'Khách kiểm thử', phone: '0901234567', total: 1, deposit: 1,
    expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
  }, { id: 'test-user' }, await licenseFiles());
  assert.equal(saved, order);
  assert.equal(order.location, address);
  assert.equal(order.receiveMethod, 'delivery');
  assert.equal(order.deliveryAddressConfirmed, true);
  assert.equal(order.dropoff, 'Quy Nhơn');
  assert.equal(order.total, 2000000);
  assert.equal(order.deposit, 600000);
  assert.equal(order.userId, 'test-user');
  const fourHours = 4 * 60 * 60 * 1000;
  assert.ok(order.expiresAt.getTime() >= beforeCreation + fourHours);
  assert.ok(order.expiresAt.getTime() <= Date.now() + fourHours);
  const document = new Booking(order);
  await document.validate();
  assert.equal(document.toJSON().receiveMethod, 'delivery');
  assert.equal(document.toJSON().location, address);
  assert.equal(document.toJSON().licenseProvided, true);
  assert.equal(document.toJSON().licenseFront, undefined);
  assert.equal(document.toJSON().licenseBack, undefined);
});

test('unconfirmed delivery is rejected before creating or holding an order', async (t) => {
  const create = t.mock.method(Booking, 'create', async () => assert.fail('Invalid order was saved'));
  const update = t.mock.method(Booking, 'updateMany', async () => assert.fail('Database was touched'));
  await assert.rejects(createBooking({ ...delivery, deliveryAddressConfirmed: false }, { id: 'test-user' }), badRequest);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 0);
});
