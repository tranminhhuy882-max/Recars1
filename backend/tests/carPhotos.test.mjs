import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import sharp from 'sharp';
import app from '../app.js';
import Car from '../models/Car.js';
import User from '../models/User.js';
import { hashToken } from '../services/password.js';
import { prepareCarPhoto, saveCarWithPhotos } from '../services/carPhotoService.js';
import { CAR_IMAGE_FILENAME } from '../../shared/carImages.mjs';
import { catalogCars20 } from '../scripts/data/carCatalog20.js';

const pixels = () => sharp({ create: { width: 600, height: 400, channels: 3, background: '#448899' } }).jpeg().toBuffer();
const values = { name: 'Xe kiểm thử', brand: 'Toyota', plate: 'TEST-IMAGES', type: 'MPV', seats: '7', price: '800000', gear: 'Tự động', fuel: 'Xăng', location: 'Quy Nhơn', modes: '["self","driver"]', gallery: '[]' };
const photo = async () => ({ buffer: await pixels(), mimetype: 'image/jpeg', originalname: '../../private.jpg' });
async function directory(t) {
  const folder = await mkdtemp(join(tmpdir(), 'recars-car-images-'));
  const previous = process.env.CAR_UPLOAD_DIR;
  process.env.CAR_UPLOAD_DIR = folder;
  t.after(async () => {
    if (previous === undefined) delete process.env.CAR_UPLOAD_DIR; else process.env.CAR_UPLOAD_DIR = previous;
    assert.equal(dirname(resolve(folder)), resolve(tmpdir()));
    assert.ok(basename(folder).startsWith('recars-car-images-'));
    await rm(folder, { recursive: true, force: true });
  });
  return folder;
}

test('car photo decoder rejects invalid contents and optimizes real images', async () => {
  const image = await prepareCarPhoto(await photo());
  assert.match(image.filename, CAR_IMAGE_FILENAME);
  const metadata = await sharp(image.buffer).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 600);
  assert.equal(metadata.exif, undefined);
  for (const file of [
    { buffer: Buffer.from('<svg></svg>'), mimetype: 'image/jpeg' },
    { buffer: Buffer.from([255, 216, 255]), mimetype: 'image/jpeg' },
    { buffer: Buffer.alloc(5 * 1024 * 1024 + 1), mimetype: 'image/png' },
    { buffer: await sharp({ create: { width: 80, height: 80, channels: 3, background: 'red' } }).png().toBuffer(), mimetype: 'image/png' },
  ]) await assert.rejects(prepareCarPhoto(file), (error) => [400, 413].includes(error.status));
});

test('multipart admin upload writes files and serves public WebP; customers cannot upload', async (t) => {
  const folder = await directory(t);
  const admin = 'a'.repeat(64), customer = 'b'.repeat(64);
  t.mock.method(User, 'findOne', async ({ sessionHash }) => ({ id: 'photo-http-' + sessionHash, role: sessionHash === hashToken(admin) ? 'admin' : 'customer' }));
  t.mock.method(Car, 'create', async (data) => { const car = new Car(data); await car.validate(); return car; });
  const server = await new Promise((done) => { const server = app.listen(0, '127.0.0.1', () => done(server)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const request = async (token, { main = true, gallery = 1, mime = 'image/jpeg', bytes, extra = false } = {}) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(values)) body.append(key, value);
    const blob = new Blob([bytes || await pixels()], { type: mime });
    if (main) body.append('coverPhoto', blob, 'cover.jpg');
    for (let i = 0; i < gallery; i++) body.append('galleryPhotos', blob, 'side.jpg');
    if (extra) body.append('unexpectedPhoto', blob, 'extra.jpg');
    return fetch(base + '/api/admin/cars', { method: 'POST', headers: token ? { Cookie: 'recars_session=' + token } : {}, body });
  };
  assert.equal((await request(null)).status, 401);
  assert.equal((await request(customer)).status, 403);
  assert.deepEqual(await readdir(folder), []);
  for (const [options, status] of [
    [{ main: false }, 400], [{ mime: 'image/svg+xml' }, 400],
    [{ bytes: Buffer.from('<svg/>') }, 400], [{ gallery: 9 }, 400],
    [{ extra: true }, 400], [{ bytes: Buffer.alloc(5 * 1024 * 1024 + 1) }, 413],
  ]) {
    const response = await request(admin, options);
    assert.equal(response.status, status, await response.text());
    assert.deepEqual(await readdir(folder), []);
  }
  const response = await request(admin);
  assert.equal(response.status, 201, response.status === 201 ? '' : await response.text());
  const saved = (await response.json()).data;
  assert.ok(saved.image.startsWith('/api/car-images/'));
  assert.equal(saved.gallery.length, 1);
  assert.equal((await readdir(folder)).length, 2);
  const publicPhoto = await fetch(base + saved.image);
  assert.equal(publicPhoto.status, 200);
  assert.equal(publicPhoto.headers.get('content-type'), 'image/webp');
  assert.equal(publicPhoto.headers.get('x-content-type-options'), 'nosniff');
  assert.match(publicPhoto.headers.get('cache-control'), /immutable/);
  assert.equal((await sharp(Buffer.from(await publicPhoto.arrayBuffer())).metadata()).format, 'webp');
  for (const path of ['/api/car-images/.env', '/api/car-images/private.jpg', '/api/car-images/00000000-0000-4000-8000-000000000000.webp'])
    assert.equal((await fetch(base + path)).status, 404);
});

test('editing retains selected photos and old cover; failed database save rolls new files back', async (t) => {
  const folder = await directory(t);
  let existing;
  t.mock.method(Car, 'create', async (data) => { existing = new Car(data); await existing.validate(); return existing; });
  await saveCarWithPhotos(values, { coverPhoto: [await photo()], galleryPhotos: [await photo()] });
  const oldCover = existing.image, oldGallery = [...existing.gallery];
  t.mock.method(Car, 'findById', async () => existing);
  const update = t.mock.method(Car, 'findOneAndUpdate', async (_, { $set }) => new Car({ ...existing.toObject(), ...$set }));
  const saved = await saveCarWithPhotos({ gallery: JSON.stringify(oldGallery) }, { coverPhoto: [await photo()], galleryPhotos: [await photo()] }, existing.id);
  assert.notEqual(saved.image, oldCover);
  assert.equal(saved.gallery.length, 2);
  assert.equal(saved.gallery[0], oldGallery[0]);
  assert.equal((await readdir(folder)).length, 4);
  assert.equal((await sharp(await readFile(join(folder, basename(oldCover)))).metadata()).format, 'webp');
  const before = (await readdir(folder)).sort();
  update.mock.mockImplementation(async () => null);
  await assert.rejects(saveCarWithPhotos({ gallery: '[]' }, { coverPhoto: [await photo()] }, existing.id), (error) => error.status === 409);
  assert.deepEqual((await readdir(folder)).sort(), before);
  t.mock.method(Car, 'create', async () => { throw Object.assign(new Error('duplicate'), { code: 11000 }); });
  await assert.rejects(saveCarWithPhotos(values, { coverPhoto: [await photo()] }), (error) => error.code === 11000);
  assert.deepEqual((await readdir(folder)).sort(), before);
  for (const bad of [{ gallery: '["https://example.com/unowned.jpg"]' }, { price: 'not-a-number' }])
    await assert.rejects(saveCarWithPhotos(bad, { coverPhoto: [await photo()] }, existing.id), (error) => error.status === 400);
  await assert.rejects(saveCarWithPhotos({ ...values, type: 'wrong' }, { coverPhoto: [await photo()] }), (error) => error.name === 'ValidationError');
  await assert.rejects(saveCarWithPhotos(values, { coverPhoto: [await photo()], galleryPhotos: [{ buffer: Buffer.from('broken'), mimetype: 'image/jpeg' }] }));
  assert.deepEqual((await readdir(folder)).sort(), before);
  existing.image = 'https://example.com/legacy.jpg';
  update.mock.mockImplementation(async (_, { $set }) => new Car({ ...existing.toObject(), ...$set }));
  assert.equal((await saveCarWithPhotos({ gallery: '[]' }, {}, existing.id)).image, existing.image);
  assert.deepEqual((await readdir(folder)).sort(), before);
});

test('admin replaces a sample placeholder and saves custom details with uploaded files', async (t) => {
  const folder = await directory(t);
  let existing = new Car(catalogCars20[0]);
  t.mock.method(Car, 'findById', async () => existing);
  t.mock.method(Car, 'findOneAndUpdate', async (_, { $set }) => {
    existing = new Car({ ...existing.toObject(), ...$set });
    await existing.validate();
    return existing;
  });
  const saved = await saveCarWithPhotos({
    description: 'Mô tả do admin cập nhật theo xe thật.',
    amenities: '["Điều hòa","Cổng sạc USB"]', isSample: 'false', gallery: '[]',
  }, { coverPhoto: [await photo()] }, existing.id);
  assert.match(basename(saved.image), CAR_IMAGE_FILENAME);
  assert.equal(saved.isSample, false);
  assert.deepEqual([...saved.amenities], ['Điều hòa', 'Cổng sạc USB']);
  assert.equal(saved.description, 'Mô tả do admin cập nhật theo xe thật.');
  const image = saved.image;
  assert.equal((await saveCarWithPhotos({ description: 'Mô tả mới.' }, {}, existing.id)).image, image);
  assert.equal((await readdir(folder)).length, 1);
});
