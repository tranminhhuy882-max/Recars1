import mongoose from 'mongoose';
import { schema, requiredText } from './schema.js';
import { CAR_TYPES } from '../../shared/carCatalog.mjs';
import { isCarImageReference } from '../../shared/carImages.mjs';

// Giá ở database là nguồn tính tiền chính thức, không lấy giá do frontend gửi lên.
const carSchema = schema({
  name: requiredText,
  brand: requiredText,
  plate: { ...requiredText, unique: true },
  type: { type: String, enum: CAR_TYPES, required: true },
  seats: { type: Number, min: 2, max: 45, required: true, validate: Number.isInteger },
  price: {
    type: Number,
    min: 1000,
    max: 100000000,
    required: true,
    validate: Number.isSafeInteger,
  },
  gear: { type: String, enum: ['Tự động', 'Số sàn'], required: true },
  fuel: { type: String, enum: ['Xăng', 'Dầu diesel', 'Điện'], required: true },
  location: { ...requiredText, default: 'Quy Nhơn' },
  image: { ...requiredText, maxlength: 2000, validate: isCarImageReference },
  gallery: [{ type: String, maxlength: 2000, validate: isCarImageReference }],
  modes: {
    type: [{ type: String, enum: ['self', 'driver'] }],
    default: ['self', 'driver'],
    validate: (value) => value.length > 0,
  },
  active: { type: Boolean, default: true },
  description: { type: String, trim: true, maxlength: 1500, default: '' },
  amenities: {
    type: [{ type: String, trim: true, minlength: 1, maxlength: 80 }],
    default: [],
    validate: (items) => items.length <= 20 && new Set(items).size === items.length,
  },
  isSample: { type: Boolean, default: false },
});
export default mongoose.model('Car', carSchema);
