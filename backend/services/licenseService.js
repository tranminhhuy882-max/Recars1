import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { fail } from '../utils/http.js';

const MAX_SIZE = 5 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function imageSignature(buffer) {
  return buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP');
}

async function preparePhoto(file, side) {
  const label = side === 'front' ? 'mặt trước' : 'mặt sau';
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0)
    fail(400, `Vui lòng tải ảnh ${label} bằng lái xe.`);
  if (file.buffer.length > MAX_SIZE) fail(413, `Ảnh ${label} bằng lái không được lớn hơn 5MB.`);
  if (!TYPES.has(file.mimetype) || !imageSignature(file.buffer))
    fail(400, `Ảnh ${label} phải là tệp JPG, PNG hoặc WebP hợp lệ.`);
  try {
    const image = sharp(file.buffer, { limitInputPixels: 40000000, failOn: 'error', animated: false });
    const metadata = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1)
      fail(400, `Ảnh ${label} phải là ảnh tĩnh JPG, PNG hoặc WebP.`);
    if (Math.max(metadata.width || 0, metadata.height || 0) < 300 ||
        Math.min(metadata.width || 0, metadata.height || 0) < 150)
      fail(400, `Ảnh ${label} quá nhỏ. Vui lòng chụp rõ toàn bộ bằng lái.`);
    // Áp dụng chiều ảnh, giới hạn dung lượng, loại metadata; không cắt nội dung bằng lái.
    const result = await image.rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 }).toBuffer();
    if (result.length > 3 * 1024 * 1024) fail(400, `Ảnh ${label} quá lớn sau xử lý. Vui lòng chọn ảnh nhỏ hơn.`);
    return result;
  } catch (error) {
    if (error.status) throw error;
    fail(400, `Không đọc được ảnh ${label}. Vui lòng chọn ảnh JPG, PNG hoặc WebP khác.`);
  }
}

export async function prepareLicensePhotos(mode, files = {}) {
  if (mode === 'driver') return { licenseProvided: false };
  if (mode !== 'self') fail(400, 'Hình thức thuê không hợp lệ.');
  if (!files.licenseFront || !files.licenseBack)
    fail(400, 'Thuê tự lái cần ảnh mặt trước và mặt sau bằng lái xe.');
  const front = await preparePhoto(files.licenseFront, 'front');
  const back = await preparePhoto(files.licenseBack, 'back');
  if (createHash('sha256').update(front).digest('hex') === createHash('sha256').update(back).digest('hex'))
    fail(400, 'Hai mặt bằng lái phải là hai ảnh khác nhau. Vui lòng kiểm tra ảnh mặt trước và mặt sau.');
  return { licenseProvided: true, licenseFront: front, licenseBack: back };
}
