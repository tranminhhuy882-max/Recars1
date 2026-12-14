import mongoose from 'mongoose';
import { schema, requiredText, phone } from './schema.js';

// Chỉ tạo User sau khi khách chứng minh đã nhận được email.
const pendingSchema = schema({
  email: { ...requiredText, lowercase: true, unique: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  name: requiredText,
  phone,
  passwordHash: { type: String, required: true, select: false },
  verificationId: { type: String, required: true, unique: true, select: false },
  codeHash: { type: String, required: true, select: false },
  codeExpiresAt: { type: Date, required: true },
  nextSendAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  deliveryState: { type: String, enum: ['sending', 'ready', 'failed', 'verified'], required: true },
  expiresAt: { type: Date, required: true },
});

// Dọn dữ liệu đăng ký dở sau 24 giờ; mã vẫn được kiểm tra hết hạn riêng.
pendingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('PendingRegistration', pendingSchema);
