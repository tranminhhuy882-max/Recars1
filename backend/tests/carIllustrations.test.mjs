import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import records from '../../shared/car-image-credits.json' with { type: 'json' };
import { carImageCredit, withCarIllustration } from '../../shared/carIllustrations.mjs';
import { CAR_IMAGE_FILENAME } from '../../shared/carImages.mjs';
import { carPhotoDirectory } from '../services/carPhotoService.js';
import { cars } from '../scripts/data/fixtures.js';

test('all 26 illustrations are actual local WebP files with source and license information', async () => {
  assert.equal(records.length, 26);
  assert.equal(new Set(records.map((photo) => photo.carId)).size, 26);
  assert.equal(new Set(records.map((photo) => photo.image)).size, 26);
  for (const photo of records) {
    assert.match(photo.image.split('/').pop(), CAR_IMAGE_FILENAME);
    assert.match(photo.source, /^https:\/\/commons\.wikimedia\.org\//);
    assert.ok(photo.author);
    assert.match(photo.license, /^(CC BY|CC0|Public domain)/);
    const bytes = await readFile(join(carPhotoDirectory(), photo.image.split('/').pop()));
    const info = await sharp(bytes).metadata();
    assert.equal(info.format, 'webp');
    assert.ok(info.width >= 600 && info.width <= 1600);
    assert.ok(info.height >= 250 && info.height <= 1100);
    assert.equal(info.exif, undefined);
    assert.equal(cars.find((car) => car._id === photo.carId)?.image, photo.image);
    assert.equal(carImageCredit(photo.image)?.source, photo.source);
  }
});

test('illustration defaults preserve admin-uploaded photos and credit only the actual illustration', () => {
  const car = { _id: records[0].carId, image: '/images/car-placeholder.svg', gallery: ['/images/car-placeholder.svg', 'https://example.com/extra.jpg'] };
  const result = withCarIllustration(car);
  assert.equal(result.image, records[0].image);
  assert.deepEqual(result.gallery, ['https://example.com/extra.jpg']);
  assert.deepEqual(withCarIllustration(result), result);
  const uploaded = { ...car, image: '/api/car-images/00000000-0000-4000-8000-000000000001.webp' };
  assert.equal(withCarIllustration(uploaded), uploaded);
  assert.equal(carImageCredit(uploaded.image), null);
});
