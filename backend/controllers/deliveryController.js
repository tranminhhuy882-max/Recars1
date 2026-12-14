import { createDeliveryQuote, deliveryMapConfig } from '../services/deliveryService.js';
import { searchDeliveryLocations, reverseDeliveryLocation, deliveryTile } from '../services/deliveryMapService.js';
import { deliveryPoint } from '../validators/deliveryPoint.js';
import { fail, send } from '../utils/http.js';

const attempts = new Map();
export function limitDeliveryQuotes(req, res, next) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const key = req.user.id;
  const value = attempts.get(key) || { count: 0, until: now + 60000 };
  if (attempts.size >= 10000 && !attempts.has(key)) fail(429, 'Hệ thống đang bận. Vui lòng thử lại sau.');
  value.count += 1;
  attempts.set(key, value);
  if (value.count > 20) fail(429, 'Bạn đã tra địa chỉ nhiều lần. Vui lòng chờ một phút rồi thử lại.');
  next();
}

export async function quoteDelivery(req, res) {
  send(res, await createDeliveryQuote(req.body, req.user));
}

export const getDeliveryMap = (req, res) => send(res, deliveryMapConfig());
export const searchDeliveryMap = async (req, res) => send(res, await searchDeliveryLocations(req.query.text));
export const reverseDeliveryMap = async (req, res) => send(res, await reverseDeliveryLocation(deliveryPoint(req.body?.deliveryPoint)));
const mapAttempts = new Map();
export function limitDeliveryMapQueries(req, res, next) {
  const now = Date.now();
  for (const [key, value] of mapAttempts) if (value.until <= now) mapAttempts.delete(key);
  const key = req.user.id;
  if (mapAttempts.size >= 10000 && !mapAttempts.has(key)) fail(429, 'Bản đồ đang bận.');
  const entry = mapAttempts.get(key) || { count: 0, until: now + 60000 };
  entry.count++; mapAttempts.set(key, entry);
  if (entry.count > 60) fail(429, 'Bạn tra bản đồ quá nhanh. Vui lòng chờ một phút.');
  next();
}
const tileAttempts = new Map();
export async function getDeliveryTile(req, res) {
  const now = Date.now();
  for (const [key, entry] of tileAttempts) if (entry.until <= now) tileAttempts.delete(key);
  const key = req.user.id;
  if (tileAttempts.size >= 10000 && !tileAttempts.has(key)) fail(429, 'Bản đồ đang bận.');
  const entry = tileAttempts.get(key) || { count: 0, until: now + 60000 };
  entry.count++; tileAttempts.set(key, entry);
  if (entry.count > 300) fail(429, 'Bạn di chuyển bản đồ quá nhanh. Vui lòng thử lại sau một phút.');
  const tile = await deliveryTile(req.params);
  res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' }).send(tile);
}
