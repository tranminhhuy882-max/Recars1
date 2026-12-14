import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import User from '../models/User.js';
import { deliveryMapConfig } from '../services/deliveryService.js';
import { searchDeliveryLocations, reverseDeliveryLocation, safeRouteGeometry, deliveryTile } from '../services/deliveryMapService.js';
import { deliveryPoint } from '../validators/deliveryPoint.js';
const nativeFetch = globalThis.fetch;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
const status = (value) => (error) => error.status === value;
function env(t) {
  const previous = process.env.GEOAPIFY_API_KEY;
  process.env.GEOAPIFY_API_KEY = 'secret-map-key-' + t.name;
  t.after(() => { if (previous === undefined) delete process.env.GEOAPIFY_API_KEY; else process.env.GEOAPIFY_API_KEY = previous; });
}
test('map config supplies actual free boundary and university origin without credentials', (t) => {
  env(t); const config = deliveryMapConfig();
  assert.equal(config.freeZone.features.length, 2);
  assert.equal(config.originPoint.latitude, 13.7593966);
  assert.equal(JSON.stringify(config).includes(process.env.GEOAPIFY_API_KEY), false);
});

test('autocomplete rejects the wrong school despite confidence 1 and never automatically selects a quote', async (t) => {
  env(t);
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input); assert.equal(url.pathname, '/v1/geocode/autocomplete');
    assert.equal(url.searchParams.get('filter'), 'countrycode:vn');
    return Response.json({ results: [{ country_code: 'vn', lat: 13.77, lon: 109.226,
      result_type: 'amenity', formatted: 'Trường Trung học phổ thông Quốc học Quy Nhơn, An Nhơn', rank: { confidence: 1 } }] });
  });
  assert.deepEqual((await searchDeliveryLocations('Trường THPT số 3 An Nhơn')).locations, []);
});

test('ward/city centroids navigate only; street suggestions require customer pin inspection', async (t) => {
  env(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ results: [
    { country_code: 'vn', lat: 13.83, lon: 109.18, result_type: 'city', formatted: 'Tuy Phước, Việt Nam' },
    { country_code: 'vn', lat: 13.84, lon: 109.18, result_type: 'street', formatted: 'Đường A, Tuy Phước' },
    { country_code: 'us', lat: 13.84, lon: 109.18, result_type: 'street', formatted: 'Not Vietnam' },
    { country_code: 'vn', lat: 92, lon: 109.18, result_type: 'street', formatted: 'Invalid' },
  ] }));
  const result = await searchDeliveryLocations('Tuy Phước');
  assert.equal(result.locations.length, 2);
  assert.equal(result.locations[0].navigational, true);
  assert.equal(result.locations[1].navigational, false);
  assert.match(result.locations[0].note, /tâm khu vực/);
  assert.equal(result.deliveryFee, undefined);
});

test('reverse geocoding labels the pin but never moves it to provider coordinates', async (t) => {
  env(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ results: [{ country_code: 'vn', formatted: 'Tên gợi ý', lat: 1, lon: 2 }] }));
  const point = { latitude: 13.858425, longitude: 109.188993 };
  const result = await reverseDeliveryLocation(point);
  assert.equal(result.latitude, point.latitude); assert.equal(result.longitude, point.longitude);
});

test('typed coordinates must be finite numbers and support bounded multipart JSON', () => {
  assert.deepEqual(deliveryPoint('{"latitude":13.83100001,"longitude":109.18300001}'), { latitude: 13.831, longitude: 109.183 });
  for (const value of [null, [], 'x'.repeat(200), { latitude: '13', longitude: 109 }, { latitude: Infinity, longitude: 109 }])
    assert.throws(() => deliveryPoint(value), status(400));
});

test('route preview allows valid road GeoJSON and rejects malformed or oversized geometry', () => {
  const valid = { type: 'LineString', coordinates: [[109.2, 13.7], [109.3, 13.8]] };
  assert.deepEqual(safeRouteGeometry(valid), valid);
  for (const value of [{ type: 'Polygon', coordinates: [] }, { type: 'LineString', coordinates: [[109, 13], [NaN, 13]] },
    { type: 'LineString', coordinates: Array.from({ length: 10001 }, () => [109, 13]) }]) assert.equal(safeRouteGeometry(value), null);
});

test('tile proxy uses only a fixed provider URL, validates indices and caches bounded PNG responses', async (t) => {
  env(t); const calls = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input); calls.push(url);
    assert.equal(url.hostname, 'maps.geoapify.com');
    assert.match(url.pathname, /^\/v1\/tile\/osm-bright\/13\/6581\/3780\.png$/);
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  });
  const args = { z: '13', x: '6581', y: '3780' };
  assert.deepEqual(await deliveryTile(args), png); assert.deepEqual(await deliveryTile(args), png);
  assert.equal(calls.length, 1);
  for (const args of [{ z: '20', x: '0', y: '0' }, { z: '2', x: '4', y: '0' }, { z: '2', x: '0', y: '../private' }])
    await assert.rejects(deliveryTile(args), status(400));
  assert.equal(calls.length, 1);
});

test('tile failures cannot expose credentials or pass HTML back as a map image', async (t) => {
  env(t);
  t.mock.method(globalThis, 'fetch', async () => new Response('secret-map-key-error', { headers: { 'content-type': 'text/html' } }));
  await assert.rejects(deliveryTile({ z: '0', x: '0', y: '0' }), (e) => e.status === 502 && !e.message.includes('secret-map-key'));
});

test('map config/search/reverse/tile endpoints require a user and never return API key', async (t) => {
  env(t);
  t.mock.method(User, 'findOne', async () => ({ id: 'map-test-user', role: 'customer' }));
  t.mock.method(globalThis, 'fetch', async (input) => new URL(input).hostname === 'maps.geoapify.com'
    ? new Response(png, { headers: { 'content-type': 'image/png' } }) : Response.json({ results: [] }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/delivery';
  const headers = { Cookie: 'recars_session=' + 'a'.repeat(64) };
  for (const path of ['/map', '/search?text=Quy%20Nhon', '/tiles/0/0/0.png']) {
    assert.equal((await nativeFetch(root + path)).status, 401);
    const result = await nativeFetch(root + path, { headers }); assert.equal(result.status, 200);
    if (!path.includes('/tiles/')) assert.equal((await result.text()).includes(process.env.GEOAPIFY_API_KEY), false);
    else { assert.equal(result.headers.get('content-type'), 'image/png'); assert.equal(result.headers.get('x-content-type-options'), 'nosniff'); }
  }
  const reverse = await nativeFetch(root + '/reverse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(reverse.status, 401);
});
