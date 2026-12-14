import multer from 'multer';
import { fail } from '../utils/http.js';
import { CAR_IMAGE_MAX_BYTES, CAR_GALLERY_MAX, CAR_IMAGE_TYPES } from '../../shared/carImages.mjs';

const attempts = new Map();
let activeUploads = 0;
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CAR_IMAGE_MAX_BYTES, files: 1 + CAR_GALLERY_MAX, fields: 20, parts: 21 + CAR_GALLERY_MAX, fieldSize: 20000 },
  fileFilter(req, file, callback) {
    if (!CAR_IMAGE_TYPES.includes(file.mimetype)) return callback(Object.assign(new Error('Ảnh xe phải là JPG, PNG hoặc WebP.'), { status: 400 }));
    callback(null, true);
  },
}).fields([{ name: 'coverPhoto', maxCount: 1 }, { name: 'galleryPhotos', maxCount: CAR_GALLERY_MAX }]);

// Router đã requireAdmin trước bước nhận file. Không áp dụng cho các danh mục khác.
export function carPhotoUpload(req, res, next) {
  if (req.params.collection !== 'cars' || !req.is('multipart/form-data')) return next();
  req.carPhotoUpload = true;
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
  const key = req.user.id;
  if (attempts.size >= 10000 && !attempts.has(key)) fail(429, 'Hệ thống tải ảnh đang bận.');
  const entry = attempts.get(key) || { count: 0, until: now + 60000 };
  entry.count++; attempts.set(key, entry);
  if (entry.count > 10) fail(429, 'Bạn tải ảnh nhiều lần. Vui lòng chờ một phút rồi thử lại.');
  if (activeUploads >= 2) fail(503, 'Hệ thống đang xử lý ảnh. Bạn vui lòng thử lại sau.');
  activeUploads++;
  let released = false;
  const release = () => { if (!released) { released = true; activeUploads--; } };
  req.carPhotoRelease = release;
  res.once('finish', release);
  res.once('close', () => { if (!req.carPhotoProcessing) release(); });
  parser(req, res, (error) => {
    if (error) { release(); return next(error); }
    req.carPhotoProcessing = true;
    next();
  });
}
