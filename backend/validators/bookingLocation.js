import { fail } from '../utils/http.js';
import { text } from './input.js';

// Xác nhận địa chỉ/ghim là của khách hàng; phí được backend kiểm tra riêng.
export function bookingLocation(body) {
  const driver = body.mode === 'driver';
  const receiveMethod = driver ? 'delivery' : body.receiveMethod === undefined ? 'pickup' : body.receiveMethod;
  if (!['pickup', 'delivery'].includes(receiveMethod))
    fail(400, 'Cách nhận xe không hợp lệ.');
  const delivery = receiveMethod === 'delivery';
  const location = text(body, 'location', delivery ? 10 : 1, delivery ? 300 : 150);
  if (delivery && !driver && body.deliveryAddressConfirmed !== true)
    fail(400, 'Vui lòng xác nhận địa chỉ giao xe trước khi đặt xe.');
  return {
    receiveMethod,
    location,
    dropoff: text(body, 'dropoff', 1, 150),
    deliveryAddressConfirmed: delivery && !driver,
  };
}
