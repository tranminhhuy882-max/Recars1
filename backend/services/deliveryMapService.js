import { createHash } from 'node:crypto';
import { fail } from '../utils/http.js';
import { deliveryPoint } from '../validators/deliveryPoint.js';
import { DELIVERY_ORIGIN_POINT } from '../../shared/delivery.mjs';

const unavailable = 'Chưa tải được dữ liệu bản đồ hoặc tuyến đường. Vui lòng thử lại sau.';
export function geoapifyKey() {
  const key = process.env.GEOAPIFY_API_KEY?.trim();
  if (!key) fail(503, unavailable);
  return key;
}
export async function geoapifyJson(path, params) {
  const url = new URL(path, 'https://api.geoapify.com');
  url.search = new URLSearchParams({ ...params, apiKey: geoapifyKey() }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (!response.ok) { await response.body?.cancel(); fail(response.status === 429 ? 503 : 502, unavailable); }
    return await response.json();
  } catch (error) {
    if ([502, 503].includes(error.status)) throw error;
    fail(502, unavailable);
  }
}

const normalizeName = (value) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const nameTokens = (value) => normalizeName(value).replace(/\bthpt\b/g, 'trung hoc pho thong').replace(/\bthcs\b/g, 'trung hoc co so').replace(/\bdh\b/g, 'dai hoc').split(' ').filter((s) => s && !['truong', 'so'].includes(s));
function nameMatches(query, result) {
  const name = query.split(',')[0];
  if (!/^(?:truong|thpt|thcs|dai hoc|dh|trung hoc|tieu hoc|mam non|benh vien|phong kham|trung tam|khach san|resort|sieu thi|nha hang|chung cu|san bay|ben xe)\b/.test(normalizeName(name))) return true;
  const returned = new Set(nameTokens(result.name || result.formatted?.split(',')[0]));
  return nameTokens(name).every((token) => returned.has(token));
}

export async function searchDeliveryLocations(value) {
  if (typeof value !== 'string' || value.trim().length < 3 || value.length > 300) fail(400, 'Nhập ít nhất 3 ký tự để tìm địa chỉ.');
  const query = value.trim();
  const result = await geoapifyJson('/v1/geocode/autocomplete', {
    text: query, format: 'json', lang: 'vi', limit: '5', filter: 'countrycode:vn',
    bias: `proximity:${DELIVERY_ORIGIN_POINT.longitude},${DELIVERY_ORIGIN_POINT.latitude}`,
  });
  if (!Array.isArray(result?.results)) fail(502, unavailable);
  const locations = [];
  for (const row of result.results) {
    if (row.country_code !== 'vn' || !Number.isFinite(row.lat) || !Number.isFinite(row.lon) ||
        Math.abs(row.lat) > 90 || Math.abs(row.lon) > 180 ||
        typeof row.formatted !== 'string' || !row.formatted.trim() || row.formatted.length > 500 || !nameMatches(query, row)) continue;
    const point = deliveryPoint({ latitude: row.lat, longitude: row.lon });
    const key = `${point.latitude},${point.longitude}|${row.formatted}`;
    if (locations.some((item) => item.key === key)) continue;
    const precise = ['building', 'amenity'].includes(row.result_type);
    const navigational = !precise && row.result_type !== 'street';
    locations.push({ key, address: row.formatted, ...point, navigational,
      note: navigational ? 'Đây là tâm khu vực. Hãy phóng to và bấm đúng điểm nhận.' : 'Vị trí gợi ý. Hãy kiểm tra và kéo ghim đến đúng nơi nhận xe.' });
  }
  return { locations };
}

export async function reverseDeliveryLocation(point) {
  const result = await geoapifyJson('/v1/geocode/reverse', {
    lat: String(point.latitude), lon: String(point.longitude), format: 'json', lang: 'vi', limit: '1',
  });
  const match = result?.results?.[0];
  if (match?.country_code !== 'vn') fail(422, 'Chưa xác định được ghim tại Việt Nam. Vui lòng chọn lại nơi nhận xe.');
  return { address: typeof match.formatted === 'string' ? match.formatted.slice(0, 500) : '', ...point };
}

export function safeRouteGeometry(geometry) {
  if (!geometry || !['LineString', 'MultiLineString'].includes(geometry.type) || !Array.isArray(geometry.coordinates)) return null;
  const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
  let count = 0;
  if (!lines.length || !lines.every((line) => Array.isArray(line) && line.length >= 2 && line.every((pair) => {
    count++;
    return count <= 10000 && Array.isArray(pair) && pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]) && Math.abs(pair[0]) <= 180 && Math.abs(pair[1]) <= 90;
  }))) return null;
  return { type: geometry.type, coordinates: geometry.type === 'LineString'
    ? geometry.coordinates.map(([lon, lat]) => [lon, lat])
    : geometry.coordinates.map((line) => line.map(([lon, lat]) => [lon, lat])) };
}

export async function drivingRoute(point) {
  const result = await geoapifyJson('/v1/routing', {
    waypoints: `${DELIVERY_ORIGIN_POINT.latitude},${DELIVERY_ORIGIN_POINT.longitude}|${point.latitude},${point.longitude}`,
    mode: 'drive', units: 'metric', type: 'balanced', format: 'geojson',
  });
  const feature = result?.features?.[0], route = feature?.properties;
  if (!route || route.distance_units?.toLowerCase() !== 'meters' || !Number.isFinite(route.distance) || route.distance < 0) fail(502, unavailable);
  return { distanceMeters: route.distance, routeGeometry: safeRouteGeometry(feature.geometry) };
}

const tiles = new Map(), pendingTiles = new Map();
export async function deliveryTile(params) {
  const values = ['z', 'x', 'y'].map((name) => {
    const value = params[name];
    if (typeof value !== 'string' || !/^\d{1,7}$/.test(value)) fail(400, 'Ô bản đồ chưa hợp lệ.');
    return Number(value);
  });
  const [z, x, y] = values;
  if (z > 19 || x >= 2 ** z || y >= 2 ** z) fail(400, 'Ô bản đồ chưa hợp lệ.');
  const key = geoapifyKey();
  const cacheKey = createHash('sha256').update(key + '|' + values.join('/')).digest('hex');
  if (tiles.get(cacheKey)?.until > Date.now()) return tiles.get(cacheKey).data;
  if (pendingTiles.has(cacheKey)) return pendingTiles.get(cacheKey);
  if (pendingTiles.size >= 48) fail(503, unavailable);
  const task = (async () => {
    const url = new URL(`https://maps.geoapify.com/v1/tile/osm-bright/${z}/${x}/${y}.png`);
    url.searchParams.set('apiKey', key);
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!response.ok || !response.headers.get('content-type')?.includes('image/png')) {
        await response.body?.cancel(); fail(502, unavailable);
      }
      const reader = response.body.getReader(), chunks = [];
      let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 512 * 1024) fail(502, unavailable);
          chunks.push(Buffer.from(value));
        }
      } finally { await reader.cancel().catch(() => {}); }
      const data = Buffer.concat(chunks);
      if (!data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) fail(502, unavailable);
      for (const [id, tile] of tiles) if (tile.until <= Date.now()) tiles.delete(id);
      if (tiles.size >= 192) tiles.delete(tiles.keys().next().value);
      tiles.set(cacheKey, { data, until: Date.now() + 600000 });
      return data;
    } catch (error) { if (error.status) throw error; fail(502, unavailable); }
  })();
  pendingTiles.set(cacheKey, task);
  try { return await task; } finally { pendingTiles.delete(cacheKey); }
}
