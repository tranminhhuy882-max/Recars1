import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import DeliveryQuote from '../models/DeliveryQuote.js';
import Booking from '../models/Booking.js';
import Car from '../models/Car.js';
import User from '../models/User.js';
import app from '../app.js';
import { hashToken } from '../services/password.js';
import { calculateCost, createBooking, today } from '../services/bookingService.js';
import { findFreeDeliveryArea, calculateDeliveryFee, createDeliveryQuote, resolveDeliveryQuote, deliveryPolicyVersion } from '../services/deliveryService.js';
import { DELIVERY_ORIGIN_POINT } from '../../shared/delivery.mjs';
import { calculate } from '../../frontend/src/utils/booking.js';
import { licenseFiles } from './helpers/licenseFixtures.mjs';

const inside = { latitude: 13.756, longitude: 109.219 }, outside = { latitude: 13.831, longitude: 109.183 };
const address = 'Địa chỉ chi tiết của khách, Quy Nhơn';
const user = { id: 'delivery-test-user', role: 'customer' };
const nativeFetch = globalThis.fetch;
const status = (value) => (error) => error.status === value;
const geometry = { type: 'MultiLineString', coordinates: [[[109.2172639, 13.7593966], [109.20, 13.80], [109.183, 13.831]]] };

function setup(t, { country = 'vn', routeError = false, route = { features: [{ properties: { distance: 12432, distance_units: 'meters' }, geometry }] } } = {}) {
  const previous = { key: process.env.GEOAPIFY_API_KEY, rate: process.env.DELIVERY_PRICE_PER_KM };
  process.env.GEOAPIFY_API_KEY = 'mock-key-' + t.name; process.env.DELIVERY_PRICE_PER_KM = '5000';
  t.after(() => {
    if (previous.key === undefined) delete process.env.GEOAPIFY_API_KEY; else process.env.GEOAPIFY_API_KEY = previous.key;
    if (previous.rate === undefined) delete process.env.DELIVERY_PRICE_PER_KM; else process.env.DELIVERY_PRICE_PER_KM = previous.rate;
  });
  const requests = [], quotes = new Map();
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input); requests.push(url);
    assert.equal(url.hostname, 'api.geoapify.com');
    if (url.pathname === '/v1/geocode/reverse') return Response.json({ results: [{ country_code: country, formatted: 'Tên khu vực từ nhà cung cấp' }] });
    assert.equal(url.pathname, '/v1/routing', 'Address search and origin geocoding must never run during pricing');
    if (routeError) throw new Error('Provider secret ' + process.env.GEOAPIFY_API_KEY);
    return Response.json(route);
  });
  t.mock.method(DeliveryQuote, 'create', async (values) => {
    const doc = new DeliveryQuote(values); await doc.validate(); quotes.set(doc.id, doc); return doc;
  });
  t.mock.method(DeliveryQuote, 'findOne', async (filter) => {
    const doc = quotes.get(filter._id);
    return doc && doc.userId === filter.userId && doc.expiresAt > filter.expiresAt.$gt ? doc : null;
  });
  return { requests, quotes };
}

test('actual boundary includes the intended two wards and boundary points, excludes outer districts', () => {
  const zone = JSON.parse(readFileSync(new URL('../config/free-delivery-zone.geojson', import.meta.url)));
  assert.deepEqual(zone.features.map((f) => f.properties.code).sort(), ['21583', '21592']);
  assert.equal(findFreeDeliveryArea(inside.longitude, inside.latitude).code, '21592');
  assert.equal(findFreeDeliveryArea(outside.longitude, outside.latitude), null);
  assert.equal(findFreeDeliveryArea(105.85, 21.03), null);
  assert.ok(findFreeDeliveryArea(...zone.features[0].geometry.coordinates[0][0][0]));
  assert.throws(() => findFreeDeliveryArea(NaN, 13), status(400));
});

test('one-way fee uses actual meters and VND rounding without rounding up every km', () => {
  assert.equal(calculateDeliveryFee(12432, 5000), 62160);
  assert.equal(calculateDeliveryFee(15001, 5000), 75005);
  assert.equal(calculateDeliveryFee(0, 5000), 0);
  assert.throws(() => calculateDeliveryFee(-1, 5000), status(502));
  assert.throws(() => calculateDeliveryFee(Infinity, 5000), status(502));
});

test('typing a name, a Google link, a fake candidate or an invalid point cannot auto-create a quote', async (t) => {
  const fixture = setup(t);
  for (const payload of [{}, { mapsLocation: '13.756,109.219' }, { candidateId: 'a'.repeat(64) },
    { deliveryPoint: { latitude: '13.756', longitude: 109.219 } }, { deliveryPoint: { latitude: 91, longitude: 109 } },
    { deliveryPoint: [13.756, 109.219] }, { deliveryPoint: '{broken' }]) {
    await assert.rejects(createDeliveryQuote({ address, ...payload }, user), status(400));
  }
  assert.equal(fixture.requests.length, 0); assert.equal(fixture.quotes.size, 0);
});

test('selected inner-city pin is free by geometry and includes a road preview', async (t) => {
  const fixture = setup(t);
  const quote = await createDeliveryQuote({ address, deliveryPoint: inside }, user);
  assert.equal(quote.freeDelivery, true); assert.equal(quote.deliveryFee, 0);
  assert.equal(quote.distanceMeters, 12432); assert.deepEqual(quote.routeGeometry, geometry);
  assert.equal(quote.locationAccuracy, 'pin'); assert.equal(quote.address, address);
  assert.deepEqual(fixture.requests.map((url) => url.pathname), ['/v1/routing']);
});

test('an outside pin uses exact chosen coordinates, a fixed university origin and full road distance', async (t) => {
  const fixture = setup(t);
  const quote = await createDeliveryQuote({ address: 'Có chữ Quy Nhơn vẫn ở ngoài vùng', deliveryPoint: outside, deliveryFee: 0 }, user);
  assert.equal(quote.freeDelivery, false); assert.equal(quote.deliveryFee, 62160);
  assert.equal(quote.distanceMeters, 12432); assert.equal(quote.latitude, outside.latitude);
  const route = fixture.requests.find((url) => url.pathname === '/v1/routing');
  assert.equal(route.searchParams.get('waypoints'), DELIVERY_ORIGIN_POINT.latitude + ',' + DELIVERY_ORIGIN_POINT.longitude + '|13.831,109.183');
  assert.equal(route.searchParams.get('mode'), 'drive');
  assert.equal(route.searchParams.get('units'), 'metric');
});

test('outside missing routes and provider failures cannot create a false free quote', async (t) => {
  const fixture = setup(t, { routeError: true });
  await assert.rejects(createDeliveryQuote({ address, deliveryPoint: outside }, user), (error) => error.status === 502 && !error.message.includes(process.env.GEOAPIFY_API_KEY));
  assert.equal(fixture.quotes.size, 0);
});

test('geometry-proven free pin remains free if preview fails, with no invented road distance', async (t) => {
  setup(t, { routeError: true });
  const quote = await createDeliveryQuote({ address, deliveryPoint: inside }, user);
  assert.equal(quote.deliveryFee, 0); assert.equal(quote.distanceMeters, null);
  assert.equal(quote.routeGeometry, null); assert.match(quote.routeWarning, /Chưa tải/);
});

test('non-metric or missing route distance cannot produce an outside price', async (t) => {
  setup(t, { route: { features: [{ properties: { distance: 12, distance_units: 'miles' } }] } });
  await assert.rejects(createDeliveryQuote({ address, deliveryPoint: outside }, user), status(502));
});

test('outside foreign pins cannot produce a quote', async (t) => {
  const fixture = setup(t, { country: 'us' });
  await assert.rejects(createDeliveryQuote({ address, deliveryPoint: { latitude: 37, longitude: -122 } }, user), status(422));
  assert.equal(fixture.quotes.size, 0);
});

test('point, address, owner, expiry and policy are all bound to the stored quote', async (t) => {
  const fixture = setup(t);
  const quote = await createDeliveryQuote({ address, deliveryPoint: inside }, user);
  const body = { deliveryQuoteId: quote.id, deliveryPoint: JSON.stringify(inside) };
  const resolved = await resolveDeliveryQuote(body, user, address);
  assert.equal(resolved.deliveryFee, 0); assert.deepEqual(resolved.deliveryRouteGeometry, geometry);
  await assert.rejects(resolveDeliveryQuote({ ...body, deliveryPoint: outside }, user, address), status(409));
  await assert.rejects(resolveDeliveryQuote(body, { id: 'other-user' }, address), status(409));
  await assert.rejects(resolveDeliveryQuote(body, user, 'Địa chỉ vừa thay đổi'), status(409));
  process.env.DELIVERY_PRICE_PER_KM = '6000';
  await assert.rejects(resolveDeliveryQuote(body, user, address), status(409));
  process.env.DELIVERY_PRICE_PER_KM = '5000';
  fixture.quotes.get(quote.id).expiresAt = new Date(Date.now() - 1000);
  await assert.rejects(resolveDeliveryQuote(body, user, address), (e) => e.code === 'DELIVERY_QUOTE_EXPIRED');
});

test('tiny float differences normalize consistently between JSON quotes and multipart checkout', async (t) => {
  setup(t);
  const point = { latitude: 13.75600001, longitude: 109.21900001 };
  const quote = await createDeliveryQuote({ address, deliveryPoint: point }, user);
  assert.equal(quote.latitude, 13.756);
  assert.equal((await resolveDeliveryQuote({ deliveryQuoteId: quote.id, deliveryPoint: JSON.stringify(point) }, user, address)).deliveryLat, 13.756);
});

test('driver mode ignores delivery fee in both frontend and backend pricing', () => {
  for (const mode of ['self', 'driver']) {
    const a = calculateCost(1000000, 3, mode, 62160), b = calculate(1000000, '2026-12-01', '2026-12-04', mode, 62160);
    for (const key of ['total', 'deposit', 'remaining', 'driverFee', 'deliveryFee']) assert.equal(a[key], b[key]);
    assert.equal(a.total, mode === 'driver' ? 4500000 : 3062160);
  }
});

test('booking persists selected point and route and ignores client fee/total/geometry', async (t) => {
  setup(t);
  const quote = await createDeliveryQuote({ address, deliveryPoint: outside }, user);
  t.mock.method(Booking, 'updateMany', async () => ({ modifiedCount: 0 }));
  t.mock.method(Car, 'findOne', async () => ({ name: 'Xe kiểm thử', price: 1000000, modes: ['self'] }));
  t.mock.method(Booking, 'create', async (values) => { const doc = new Booking(values); await doc.validate(); return doc.toJSON(); });
  const start = today(), end = new Date(Date.parse(start) + 3 * 86400000).toISOString().slice(0, 10);
  const order = await createBooking({ receiveMethod: 'delivery', location: address, dropoff: 'Quy Nhơn', deliveryAddressConfirmed: true,
    deliveryPoint: JSON.stringify(outside), deliveryQuoteId: quote.id, carId: 'test-car', mode: 'self', start, end,
    name: 'Khách kiểm thử', phone: '0901234567', deliveryFee: 0, total: 1, deliveryLat: 0, deliveryRouteGeometry: { fake: true },
  }, user, await licenseFiles());
  assert.equal(order.deliveryFee, 62160); assert.equal(order.deliveryLat, outside.latitude);
  assert.equal(order.total, 3062160); assert.deepEqual(order.deliveryRouteGeometry, geometry);
});

test('HTTP quote requires login and an explicit pin, returning no provider credentials', async (t) => {
  setup(t);
  const token = 'a'.repeat(64);
  t.mock.method(User, 'findOne', async (filter) => filter.sessionHash === hashToken(token) ? user : null);
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/delivery/quote';
  const request = (auth, point) => nativeFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Cookie: 'recars_session=' + token } : {}) }, body: JSON.stringify({ address, deliveryPoint: point }) });
  assert.equal((await request(false, inside)).status, 401);
  assert.equal((await request(true)).status, 400);
  const result = await request(true, inside); assert.equal(result.status, 200);
  const body = await result.json(); assert.equal(body.data.deliveryFee, 0);
  assert.equal(JSON.stringify(body).includes(process.env.GEOAPIFY_API_KEY), false);
});
