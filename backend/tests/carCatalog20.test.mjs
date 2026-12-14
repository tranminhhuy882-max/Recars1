import test from 'node:test';
import assert from 'node:assert/strict';
import Car from '../models/Car.js';
import { catalogCars20 } from '../scripts/data/carCatalog20.js';
import { cars } from '../scripts/data/fixtures.js';
import { carImageCredit } from '../../shared/carIllustrations.mjs';

test('20 complete sample cars use stable unique identities and leave existing inventory intact', async () => {
  // Mongoose gọi default với null khi upsert; crypto.randomUUID không nhận null làm options.
  const defaultId = Car.schema.path('_id').defaultValue;
  assert.match(defaultId(null), /^[a-f0-9-]{36}$/);
  assert.notEqual(defaultId(null), defaultId(null));
  assert.equal(catalogCars20.length, 20);
  assert.equal(new Set(catalogCars20.map((car) => car._id)).size, 20);
  assert.equal(new Set(catalogCars20.map((car) => car.plate)).size, 20);
  assert.equal(new Set(catalogCars20.map((car) => car.description)).size, 20);
  assert.deepEqual(Object.fromEntries(['Hatchback', 'Sedan', 'SUV', 'MPV', 'Thể thao'].map((type) => [type, catalogCars20.filter((car) => car.type === type).length])), { Hatchback: 4, Sedan: 5, SUV: 6, MPV: 4, 'Thể thao': 1 });
  assert.equal(cars.length, 26);
  assert.ok(cars.find((car) => car._id === 'santafe'));
  for (const car of catalogCars20) {
    await new Car(car).validate();
    assert.ok(car.description.length > 100);
    assert.ok(car.amenities.length >= 4);
    assert.ok(car.image.startsWith('/api/car-images/'));
    assert.equal(carImageCredit(car.image)?.carId, car._id);
    assert.equal(car.isSample, true);
    assert.equal(car.active, true);
    assert.match(car.plate, /^MAU-\d{3}$/);
    assert.deepEqual(car.gallery, []);
  }
});

test('car details reject oversized descriptions and malformed equipment lists', async () => {
  for (const patch of [
    { description: 'x'.repeat(1501) },
    { amenities: ['Điều hòa', 'Điều hòa'] },
    { amenities: ['x'.repeat(81)] },
    { amenities: Array.from({ length: 21 }, (_, i) => 'Item ' + i) },
    { image: '/images/arbitrary.svg' },
  ]) await assert.rejects(new Car({ ...catalogCars20[0], ...patch }).validate(), (error) => error.name === 'ValidationError');
});
