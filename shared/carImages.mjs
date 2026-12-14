import { CAR_PLACEHOLDER } from './carDefaults.mjs';
export const CAR_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CAR_GALLERY_MAX = 8;
export const CAR_IMAGE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
export const CAR_IMAGE_FILENAME = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.webp$/;
export const isLocalCarImage = (value) => typeof value === 'string' && value.startsWith('/api/car-images/') && CAR_IMAGE_FILENAME.test(value.slice('/api/car-images/'.length));
export const isCarImageReference = (value) => typeof value === 'string' && value.length <= 2000 && (value === CAR_PLACEHOLDER || /^https:\/\//.test(value) || isLocalCarImage(value));
