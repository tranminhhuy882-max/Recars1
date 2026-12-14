import { schema } from './schema.js';
import mongoose from 'mongoose';

// Báo giá thuộc một khách và một địa chỉ; TTL chỉ dọn dữ liệu, service vẫn kiểm tra hạn.
const quoteSchema = schema({
  userId: { type: String, required: true, index: true },
  requestAddress: { type: String, required: true, maxlength: 300 },
  address: { type: String, required: true, maxlength: 500 },
  latitude: { type: Number, required: true, min: -90, max: 90 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
  locationAccuracy: { type: String, enum: ['building', 'street', 'pin'], default: 'building' },
  origin: { type: String, required: true, maxlength: 200 },
  freeDelivery: { type: Boolean, required: true },
  freeAreaName: { type: String, default: '' },
  distanceMeters: { type: Number, min: 0, default: null },
  routeGeometry: { type: mongoose.Schema.Types.Mixed, default: null },
  pricePerKm: { type: Number, required: true, min: 1 },
  deliveryFee: { type: Number, required: true, min: 0 },
  policyVersion: { type: String, required: true },
  expiresAt: { type: Date, required: true },
});
quoteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('DeliveryQuote', quoteSchema);
