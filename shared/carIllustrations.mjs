import records from './car-image-credits.json' with { type: 'json' };
import { CAR_PLACEHOLDER } from './carDefaults.mjs';
const byImage = new Map(records.map((item) => [item.image, item]));
const byCar = new Map(records.map((item) => [item.carId, item]));
export const carImageCredit = (image) => byImage.get(image) || null;
export function withCarIllustration(car) {
  const photo = byCar.get(car._id);
  if (!photo || (car.image !== CAR_PLACEHOLDER && !car.image?.startsWith('https://images.unsplash.com/'))) return car;
  return { ...car, image: photo.image, gallery: (car.gallery || []).filter((image) => image !== car.image) };
}
