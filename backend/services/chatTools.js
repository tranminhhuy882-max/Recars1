import Car from '../models/Car.js';
import Booking from '../models/Booking.js';
import { calculateCost, rentalDates, expirePendingBookings } from './bookingService.js';
import { rentalChatPolicy } from '../config/chatPolicy.js';
import { fail } from '../utils/http.js';
import { CAR_TYPES } from '../../shared/carCatalog.mjs';

const str = (description) => ({ type: 'STRING', description });
const modeSchema = { type: 'STRING', enum: ['self', 'driver'], description: 'self: tự lái; driver: có tài xế' };
const dates = { start: str('Ngày nhận YYYY-MM-DD; hỏi khách nếu chưa biết'), end: str('Ngày trả YYYY-MM-DD, sau ngày nhận') };
export const chatToolDeclarations = [
  { name: 'searchAvailableCars', description: 'Tìm xe đang hoạt động theo số chỗ, giá/ngày, hình thức thuê; kiểm tra lịch nếu có đủ ngày.',
    parameters: { type: 'OBJECT', properties: { ...dates, mode: modeSchema,
      type: { type: 'STRING', enum: CAR_TYPES, description: 'Kiểu thân xe khách yêu cầu' },
      seats: { type: 'INTEGER', minimum: 2, maximum: 45 }, maxPrice: { type: 'INTEGER', minimum: 1000, description: 'Ngân sách VND/ngày; không phải tổng chuyến' } } } },
  { name: 'getCarDetails', description: 'Tra thông tin công khai của một xe từ mã xe do công cụ trước đó trả về.',
    parameters: { type: 'OBJECT', properties: { carId: str('Mã xe chính xác từ công cụ') }, required: ['carId'] } },
  { name: 'estimateRentalCost', description: 'Tính giá và kiểm tra lịch một xe. Kết quả chưa bao gồm phí giao xe tự lái.',
    parameters: { type: 'OBJECT', properties: { carId: str('Mã xe chính xác từ công cụ'), ...dates, mode: modeSchema }, required: ['carId', 'start', 'end', 'mode'] } },
  { name: 'getRentalPolicy', description: 'Tra chính sách thuê xe hiện hành của ReCars.', parameters: { type: 'OBJECT', properties: {} } },
];

function validateArgs(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) fail(400, 'Thông tin tìm xe chưa hợp lệ.');
  for (const key of ['start', 'end', 'carId'])
    if (args[key] !== undefined && (typeof args[key] !== 'string' || !args[key].trim() || args[key].length > 100))
      fail(400, `Thông tin ${key} chưa hợp lệ. Vui lòng cung cấp lại.`);
  if (args.mode !== undefined && !['self', 'driver'].includes(args.mode)) fail(400, 'Hãy chọn tự lái hoặc có tài xế.');
  if (args.type !== undefined && !CAR_TYPES.includes(args.type)) fail(400, 'Kiểu xe chưa hợp lệ.');
  for (const [key, min, max] of [['seats', 2, 45], ['maxPrice', 1000, 100000000]]) {
    if (args[key] !== undefined && (!Number.isSafeInteger(args[key]) || args[key] < min || args[key] > max))
      fail(400, 'Số chỗ hoặc ngân sách chưa hợp lệ.');
  }
  if (args.start !== undefined || args.end !== undefined) rentalDates(args.start, args.end);
}

export function publicChatCar(car, args = {}) {
  const params = new URLSearchParams();
  for (const key of ['start', 'end', 'mode']) if (args[key]) params.set(key, args[key]);
  const id = String(car.id || car._id);
  return { id, name: car.name, brand: car.brand, type: car.type, seats: car.seats, gear: car.gear, fuel: car.fuel,
    price: car.price, modes: car.modes, image: car.image,
    href: `/cars/${encodeURIComponent(id)}`,
    bookingHref: `/booking/${encodeURIComponent(id)}${params.size ? '?' + params : ''}`,
    availabilityChecked: Boolean(args.start && args.end), start: args.start, end: args.end };
}

export async function runChatTool(name, args) {
  if (!chatToolDeclarations.some((tool) => tool.name === name)) fail(400, 'Công cụ này không được hỗ trợ.');
  validateArgs(args);
  if (name === 'getRentalPolicy') return { policy: rentalChatPolicy() };
  if (name === 'searchAvailableCars') {
    const filter = { active: true };
    if (args.mode) filter.modes = args.mode;
    if (args.seats) filter.seats = args.seats;
    if (args.maxPrice) filter.price = { $lte: args.maxPrice };
    if (args.type) filter.type = args.type;
    if (args.start && args.end) {
      await expirePendingBookings();
      filter._id = { $nin: await Booking.distinct('carId', { holding: true, start: { $lt: args.end }, end: { $gt: args.start } }) };
    }
    const [cars, totalMatches] = await Promise.all([
      Car.find(filter).select('_id name brand type seats gear fuel price modes image').sort({ price: 1 }).limit(4).lean(),
      Car.countDocuments(filter),
    ]);
    return { cars: cars.map((car) => publicChatCar(car, args)), totalMatches, shownCount: cars.length,
      hasMore: totalMatches > cars.length, availabilityChecked: Boolean(args.start && args.end),
      note: args.start && args.end ? 'Lịch tại thời điểm tra cứu; kiểm tra lại khi đặt.' : 'Chưa kiểm tra lịch trống vì chưa có ngày nhận và trả.' };
  }
  if (!args.carId) fail(400, 'Vui lòng chọn một xe trước.');
  const car = await Car.findOne({ _id: args.carId, active: true }).select('_id name brand type seats gear fuel price modes image').lean();
  if (!car) return { notFound: true, message: 'Xe không còn hoạt động hoặc không tồn tại.' };
  if (name === 'getCarDetails') return { cars: [publicChatCar(car)] };
  if (!args.mode || !car.modes.includes(args.mode)) fail(400, 'Xe không hỗ trợ hình thức thuê đã chọn.');
  const { days } = rentalDates(args.start, args.end);
  await expirePendingBookings();
  if (await Booking.exists({ carId: args.carId, holding: true, start: { $lt: args.end }, end: { $gt: args.start } }))
    return { unavailable: true, message: 'Xe đã có lịch trong khoảng ngày này. Hãy tìm xe khác hoặc đổi ngày.' };
  return { cars: [publicChatCar(car, args)], estimate: { carId: args.carId, carName: car.name, start: args.start, end: args.end, mode: args.mode,
    ...calculateCost(car.price, days, args.mode), excludesSelfDelivery: args.mode === 'self',
    note: 'Dự tính tại thời điểm tra cứu. Giá và lịch được kiểm tra lại trên form đặt xe; chưa giữ xe.' } };
}
