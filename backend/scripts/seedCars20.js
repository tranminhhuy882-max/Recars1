import mongoose from 'mongoose';
import connectDatabase from '../config/database.js';
import Car from '../models/Car.js';
import { catalogCars20 } from './data/carCatalog20.js';

try {
  // Kiểm tra toàn bộ dữ liệu trước khi ghi; chạy lại không ghi đè xe hoặc ảnh admin đã sửa.
  await Promise.all(catalogCars20.map((values) => new Car(values).validate()));
  await connectDatabase();
  await Car.init();
  const result = await Car.bulkWrite(catalogCars20.map((car) => ({
    updateOne: { filter: { _id: car._id }, update: { $setOnInsert: car }, upsert: true },
  })));
  console.log(JSON.stringify({ added: result.upsertedCount, alreadyPresent: result.matchedCount, total: await Car.countDocuments() }));
} catch (error) {
  console.error('Không thể thêm bộ 20 xe:', error.name, error.code || '');
  if (error instanceof TypeError) console.error(error.stack);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
