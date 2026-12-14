import { createSePayCheckout, processSePayIpn } from '../services/sepayService.js';
import { send } from '../utils/http.js';
import { text } from '../validators/input.js';

export async function createSePayPayment(req, res) {
  send(res, await createSePayCheckout(text(req.body, 'bookingId'), req.user));
}

export async function sepayIpn(req, res) {
  try {
    const result = await processSePayIpn(req.headers['x-secret-key'], req.body);
    return res.status(result.status).json({ message: result.message });
  } catch (error) {
    console.error('SePay IPN:', error.message);
    return res.status(500).json({ message: 'Processing error' });
  }
}
