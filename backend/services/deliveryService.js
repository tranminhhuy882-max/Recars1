import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import DeliveryQuote from '../models/DeliveryQuote.js';
import { fail } from '../utils/http.js';
import { text } from '../validators/input.js';
import { deliveryPoint, sameDeliveryPoint } from '../validators/deliveryPoint.js';
import { drivingRoute, reverseDeliveryLocation } from './deliveryMapService.js';
import { DELIVERY_ORIGIN, DELIVERY_ORIGIN_POINT, DELIVERY_PRICE_PER_KM } from '../../shared/delivery.mjs';

const zoneText = readFileSync(new URL('../config/free-delivery-zone.geojson', import.meta.url), 'utf8');
const zone = JSON.parse(zoneText);
const zoneHash = createHash('sha256').update(zoneText).digest('hex');
if (JSON.stringify(zone.features?.map((f) => f.properties?.code).sort()) !== JSON.stringify(['21583', '21592']) ||
    zone.features.some((f) => !['Polygon', 'MultiPolygon'].includes(f.geometry?.type)))
  throw new Error('Dữ liệu vùng giao xe miễn phí không hợp lệ.');

export function deliveryPricePerKm() {
  const value = Number(process.env.DELIVERY_PRICE_PER_KM || DELIVERY_PRICE_PER_KM);
  if (!Number.isSafeInteger(value) || value <= 0 || value > 1000000) fail(503, 'Đơn giá giao xe chưa hợp lệ.');
  return value;
}

export function deliveryMapConfig() {
  return { origin: DELIVERY_ORIGIN, originPoint: DELIVERY_ORIGIN_POINT, pricePerKm: deliveryPricePerKm(), freeZone: zone };
}

export function findFreeDeliveryArea(longitude, latitude) {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90)
    fail(400, 'Tọa độ không hợp lệ.');
  return zone.features.find((feature) => booleanPointInPolygon([longitude, latitude], feature))?.properties || null;
}

export function deliveryPolicyVersion() {
  return createHash('sha256').update([zoneHash, DELIVERY_ORIGIN, JSON.stringify(DELIVERY_ORIGIN_POINT), deliveryPricePerKm(), 'geoapify-selected-pin-v1'].join('|')).digest('hex');
}

export function calculateDeliveryFee(distanceMeters, pricePerKm) {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0 || !Number.isSafeInteger(pricePerKm) || pricePerKm <= 0)
    fail(502, 'Quãng đường giao xe chưa hợp lệ.');
  const fee = Math.round(distanceMeters * pricePerKm / 1000);
  if (!Number.isSafeInteger(fee)) fail(502, 'Quãng đường giao xe chưa hợp lệ.');
  return fee;
}

export async function createDeliveryQuote(body, user) {
  const address = text(body, 'address', 10, 300);
  // Điểm nhận phải do khách chọn rõ ràng. Không tự suy ra từ tên hay tâm phường.
  const destination = deliveryPoint(body.deliveryPoint);
  const area = findFreeDeliveryArea(destination.longitude, destination.latitude);
  if (!area) await reverseDeliveryLocation(destination);
  let route = { distanceMeters: null, routeGeometry: null };
  let routeWarning = '';
  try { route = await drivingRoute(destination); }
  catch (error) {
    if (!area || ![502, 503].includes(error.status)) throw error;
    routeWarning = 'Ghim nằm trong vùng miễn phí. Chưa tải được tuyến đường; bạn có thể tính lại để xem tuyến.';
  }
  if (!route.routeGeometry && !routeWarning) routeWarning = 'Đã tính được số km; chưa có hình tuyến đường để hiển thị.';
  const pricePerKm = deliveryPricePerKm();
  const quote = await DeliveryQuote.create({
    userId: user.id, requestAddress: address, address,
    ...destination, locationAccuracy: 'pin', origin: DELIVERY_ORIGIN,
    freeDelivery: Boolean(area), freeAreaName: area?.fullName || '',
    ...route, pricePerKm, deliveryFee: area ? 0 : calculateDeliveryFee(route.distanceMeters, pricePerKm),
    policyVersion: deliveryPolicyVersion(), expiresAt: new Date(Date.now() + 15 * 60000),
  });
  return {
    id: quote.id, requestAddress: address, address, ...destination,
    origin: quote.origin, locationAccuracy: 'pin', freeDelivery: quote.freeDelivery,
    freeAreaName: quote.freeAreaName, ...route, routeWarning,
    pricePerKm, deliveryFee: quote.deliveryFee, expiresAt: quote.expiresAt,
  };
}

function staleQuote() {
  throw Object.assign(new Error('Báo phí đã hết hạn hoặc địa chỉ/ghim đã thay đổi. Vui lòng tính và xác nhận lại.'), { status: 409, code: 'DELIVERY_QUOTE_EXPIRED' });
}

export async function resolveDeliveryQuote(body, user, address) {
  const id = text(body, 'deliveryQuoteId', 1, 80);
  const point = deliveryPoint(body.deliveryPoint);
  const quote = await DeliveryQuote.findOne({ _id: id, userId: user.id, expiresAt: { $gt: new Date() } });
  if (!quote || new Date(quote.expiresAt).getTime() <= Date.now() || quote.requestAddress !== address ||
      quote.policyVersion !== deliveryPolicyVersion() || quote.locationAccuracy !== 'pin' ||
      !sameDeliveryPoint(point, { latitude: quote.latitude, longitude: quote.longitude })) staleQuote();
  return { deliveryQuoteId: quote.id, deliveryResolvedAddress: quote.address,
    deliveryLat: quote.latitude, deliveryLng: quote.longitude, deliveryLocationAccuracy: quote.locationAccuracy,
    deliveryOrigin: quote.origin, deliveryFree: quote.freeDelivery, deliveryAreaName: quote.freeAreaName,
    deliveryDistanceMeters: quote.distanceMeters, deliveryRouteGeometry: quote.routeGeometry,
    deliveryPricePerKm: quote.pricePerKm, deliveryFee: quote.deliveryFee };
}
