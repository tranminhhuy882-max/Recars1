import { fail } from '../utils/http.js';

export function deliveryPoint(value) {
  let point = value;
  if (typeof point === 'string' && point.length <= 160) {
    try { point = JSON.parse(point); } catch { fail(400, 'Ghim giao xe chưa hợp lệ. Vui lòng chọn lại trên bản đồ.'); }
  }
  if (!point || typeof point !== 'object' || Array.isArray(point) ||
      !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
      Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180)
    fail(400, 'Vui lòng chọn điểm nhận xe trên bản đồ.');
  return { latitude: Math.round(point.latitude * 1e6) / 1e6, longitude: Math.round(point.longitude * 1e6) / 1e6 };
}

export const sameDeliveryPoint = (a, b) => a.latitude === b.latitude && a.longitude === b.longitude;
