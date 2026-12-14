import multer from 'multer';
import { fail } from '../utils/http.js';

const uploads = new Map();
export function limitBookingUploads(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  const now = Date.now();
  for (const [key, value] of uploads) if (value.until <= now) uploads.delete(key);
  const key = req.user.id;
  const value = uploads.get(key) || { count: 0, until: now + 60000 };
  if (uploads.size >= 10000 && !uploads.has(key)) fail(429, 'Hệ thống đang bận. Vui lòng thử lại sau.');
  value.count += 1;
  uploads.set(key, value);
  if (value.count > 10) fail(429, 'Bạn đã tải ảnh nhiều lần. Vui lòng chờ một phút rồi thử lại.');
  next();
}

// Chỉ dùng cho tạo đơn sau middleware đăng nhập. Không lưu ảnh vào thư mục public.
export const bookingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2, fields: 20, fieldSize: 4096, parts: 22 },
}).fields([{ name: 'licenseFront', maxCount: 1 }, { name: 'licenseBack', maxCount: 1 }]);
