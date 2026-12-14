import mongoose from 'mongoose';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import records from '../../shared/car-image-credits.json' with { type: 'json' };
import { carPhotoDirectory } from '../services/carPhotoService.js';
import Car from '../models/Car.js';
try {
  for (const record of records) await access(join(carPhotoDirectory(), record.image.split('/').pop()));
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const result = { updated: 0, retained: 0, missing: 0 };
  for (const photo of records) {
    const car = await Car.findById(photo.carId);
    if (!car) { result.missing++; continue; }
    if (car.image === photo.image || (car.image !== '/images/car-placeholder.svg' && !car.image.startsWith('https://images.unsplash.com/'))) { result.retained++; continue; }
    const changed = await Car.updateOne({ _id: car.id, image: car.image }, { $set: { image: photo.image, gallery: (car.gallery || []).filter((image) => image !== car.image) } }, { runValidators: true });
    if (changed.modifiedCount) result.updated++; else result.retained++;
  }
  console.log(JSON.stringify(result));
} catch (error) { console.error('Install illustrations failed:', error.name, error.code || ''); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
