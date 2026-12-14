import sharp from 'sharp';
import { mkdir, open, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import Car from '../models/Car.js';
import { fail } from '../utils/http.js';
import { fields } from '../validators/input.js';
import { CAR_IMAGE_MAX_BYTES, CAR_GALLERY_MAX, CAR_IMAGE_TYPES, CAR_IMAGE_FILENAME } from '../../shared/carImages.mjs';

export const CAR_FIELDS = ['name', 'brand', 'plate', 'type', 'seats', 'price', 'gear', 'fuel', 'location', 'image', 'gallery', 'modes', 'active', 'description', 'amenities', 'isSample'];
export const carPhotoDirectory = () => resolve(process.env.CAR_UPLOAD_DIR || fileURLToPath(new URL('../uploads/cars/', import.meta.url)));

function jsonArray(value, label) {
  if (typeof value !== 'string' || value.length > 20000) fail(400, label + ' chưa hợp lệ.');
  let parsed;
  try { parsed = JSON.parse(value); } catch { fail(400, label + ' chưa hợp lệ.'); }
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) fail(400, label + ' chưa hợp lệ.');
  return parsed;
}

export async function prepareCarPhoto(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) fail(400, 'Vui lòng chọn tệp ảnh xe hợp lệ.');
  if (file.buffer.length > CAR_IMAGE_MAX_BYTES) fail(413, 'Mỗi ảnh xe không được lớn hơn 5MB.');
  const buffer = file.buffer;
  const signature = buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP');
  if (!CAR_IMAGE_TYPES.includes(file.mimetype) || !signature) fail(400, 'Ảnh xe phải là tệp JPG, PNG hoặc WebP hợp lệ.');
  try {
    const photo = sharp(buffer, { limitInputPixels: 40000000, failOn: 'error', animated: false });
    const info = await photo.metadata();
    if (!['jpeg', 'png', 'webp'].includes(info.format) || (info.pages || 1) > 1) fail(400, 'Vui lòng chọn ảnh xe tĩnh JPG, PNG hoặc WebP.');
    if (Math.max(info.width || 0, info.height || 0) < 300 || Math.min(info.width || 0, info.height || 0) < 150)
      fail(400, 'Ảnh xe quá nhỏ. Vui lòng chọn ảnh rõ hơn (ít nhất 300 × 150 pixel).');
    const processed = await photo.rotate().resize({ width: 2400, height: 1800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
    if (processed.length > 4 * 1024 * 1024) fail(400, 'Ảnh xe quá lớn sau xử lý. Vui lòng chọn ảnh nhỏ hơn.');
    const filename = randomUUID() + '.webp';
    return { buffer: processed, filename, reference: '/api/car-images/' + filename };
  } catch (error) {
    if (error.status) throw error;
    fail(400, 'Không đọc được ảnh xe. Vui lòng chọn tệp JPG, PNG hoặc WebP khác.');
  }
}

export async function saveCarWithPhotos(body, files = {}, id = null) {
  const existing = id ? await Car.findById(id) : null;
  if (id && !existing) fail(404, 'Không tìm thấy xe.');
  const coverFiles = files.coverPhoto || [], galleryFiles = files.galleryPhotos || [];
  if (Object.keys(files).some((key) => !['coverPhoto', 'galleryPhotos'].includes(key)) ||
      !Array.isArray(coverFiles) || !Array.isArray(galleryFiles) || coverFiles.length > 1 || galleryFiles.length > CAR_GALLERY_MAX)
    fail(400, 'Chỉ chọn một ảnh chính và tối đa 8 ảnh bổ sung.');
  if (!existing && coverFiles.length !== 1) fail(400, 'Vui lòng chọn ảnh chính cho xe mới.');
  const keep = body.gallery === undefined ? (existing?.gallery || []) : jsonArray(body.gallery, 'Danh sách ảnh bổ sung');
  if (keep.length + galleryFiles.length > CAR_GALLERY_MAX) fail(400, 'Chỉ lưu tối đa 8 ảnh bổ sung cho mỗi xe.');
  if (keep.some((value) => !existing?.gallery?.includes(value))) fail(400, 'Ảnh giữ lại phải thuộc bộ ảnh hiện tại của xe.');
  const values = fields(body, CAR_FIELDS);
  delete values.image; delete values.gallery;
  for (const name of ['price', 'seats']) if (values[name] !== undefined) {
    if (typeof values[name] !== 'string' || !values[name].trim() || !Number.isFinite(Number(values[name]))) fail(400, 'Giá thuê và số chỗ phải là số hợp lệ.');
    values[name] = Number(values[name]);
  }
  if (values.modes !== undefined) values.modes = jsonArray(values.modes, 'Hình thức thuê');
  if (values.amenities !== undefined) values.amenities = jsonArray(values.amenities, 'Tiện nghi');
  for (const key of ['active', 'isSample']) if (values[key] !== undefined) {
    if (!['true', 'false'].includes(values[key])) fail(400, 'Trạng thái xe chưa hợp lệ.');
    values[key] = values[key] === 'true';
  }
  // Giải mã hết các ảnh trước khi ghi bất kỳ file nào xuống ổ đĩa.
  const processed = [];
  for (const file of [...coverFiles, ...galleryFiles]) processed.push(await prepareCarPhoto(file));
  const image = coverFiles.length ? processed[0].reference : existing.image;
  const gallery = [...new Set([...keep, ...processed.slice(coverFiles.length).map((photo) => photo.reference)])];
  const patch = { ...values, image, gallery };
  const candidate = new Car({ ...(existing?.toObject ? existing.toObject() : existing || {}), ...patch });
  await candidate.validate();
  const created = [];
  try {
    if (processed.length) await mkdir(carPhotoDirectory(), { recursive: true });
    for (const photo of processed) {
      const path = join(carPhotoDirectory(), photo.filename);
      const handle = await open(path, 'wx', 0o644);
      created.push(path);
      try { await handle.writeFile(photo.buffer); } finally { await handle.close(); }
    }
    if (!existing) return await Car.create(patch);
    const filter = { _id: id, ...(existing.updatedAt ? { updatedAt: existing.updatedAt } : {}) };
    const saved = await Car.findOneAndUpdate(filter, { $set: patch }, { returnDocument: 'after', runValidators: true });
    if (!saved) fail(409, 'Xe vừa được cập nhật ở nơi khác. Vui lòng mở lại rồi thử lưu.');
    return saved;
  } catch (error) {
    // Chỉ xóa các file UUID vừa tạo của request thất bại; ảnh cũ/ảnh trong đơn đã đặt vẫn được giữ.
    await Promise.allSettled(created.map((path) => unlink(path)));
    throw error;
  }
}

export function serveCarPhoto(req, res, next) {
  if (!CAR_IMAGE_FILENAME.test(req.params.filename)) return next(Object.assign(new Error('Không tìm thấy ảnh xe.'), { status: 404 }));
  res.set({ 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' });
  res.sendFile(req.params.filename, { root: carPhotoDirectory(), dotfiles: 'deny', maxAge: '1y', immutable: true }, (error) => {
    if (!error) return;
    res.removeHeader('Cache-Control');
    next(Object.assign(new Error(error.status === 404 || error.code === 'ENOENT' ? 'Không tìm thấy ảnh xe.' : 'Chưa tải được ảnh xe.'), { status: error.status === 404 || error.code === 'ENOENT' ? 404 : 503 }));
  });
}
