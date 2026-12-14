import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import * as catalog from '../controllers/catalogController.js';
import * as booking from '../controllers/bookingController.js';
import * as payment from '../controllers/paymentController.js';
import { quoteDelivery, limitDeliveryQuotes, getDeliveryMap, searchDeliveryMap, reverseDeliveryMap, getDeliveryTile, limitDeliveryMapQueries } from '../controllers/deliveryController.js';
import { bookingUpload, limitBookingUploads } from '../middlewares/bookingUpload.js';
import { chatOwner, limitChat, getChat, postChat, deleteChat } from '../controllers/chatController.js';
import { carPhotoUpload } from '../middlewares/carPhotoUpload.js';

import {
  readSession,
  requireUser,
  requireAdmin,
  limitAuth,
  protectOrigin,
} from '../middlewares/auth.js';
import { send } from '../utils/http.js';

const router = Router();
router.use(protectOrigin, readSession);

// Đọc công khai; bootstrap tự lọc dữ liệu riêng tư theo phiên đăng nhập.
router.get('/bootstrap', catalog.bootstrap);
router.get('/chat', chatOwner, getChat);
router.post('/chat', chatOwner, limitChat, postChat);
router.delete('/chat', chatOwner, limitChat, deleteChat);
router.get('/cars', catalog.listCars);
router.get('/cars/:id', catalog.getCar);
router.post('/contact', limitAuth, catalog.contact);
router.get('/auth/me', (req, res) => send(res, req.user));
router.post('/auth/register', limitAuth, auth.register);
router.post('/auth/verify-email', limitAuth, auth.verifyEmail);
router.post('/auth/resend-verification', limitAuth, auth.resendVerification);
router.post('/auth/login', limitAuth, auth.login);
router.post('/auth/logout', auth.logout);
router.post('/auth/forgot-password', limitAuth, auth.forgotPassword);
router.post('/auth/reset-password', limitAuth, auth.resetPassword);
router.get('/auth/demo-accounts', auth.demoAccounts);
router.post('/auth/demo-switch', auth.demoSwitch);
router.patch('/auth/profile', requireUser, auth.profile);
router.post('/auth/change-password', requireUser, auth.changePassword);

// Các chức năng khách hàng và Admin đều kiểm tra phiên ở backend.
router.post('/delivery/quote', requireUser, limitDeliveryQuotes, quoteDelivery);
router.get('/delivery/map', requireUser, getDeliveryMap);
router.get('/delivery/search', requireUser, limitDeliveryMapQueries, searchDeliveryMap);
router.post('/delivery/reverse', requireUser, limitDeliveryMapQueries, reverseDeliveryMap);
router.get('/delivery/tiles/:z/:x/:y.png', requireUser, getDeliveryTile);
router.get('/bookings', requireUser, booking.listBookings);
router.get('/bookings/:id', requireUser, booking.getBooking);
router.get('/bookings/:id/license/:side', requireUser, booking.licensePhoto);
router.post('/bookings', requireUser, limitBookingUploads, bookingUpload, booking.postBooking);
router.patch('/bookings/:id', requireUser, booking.patchBooking);
router.post('/reviews', requireUser, booking.postReview);
router.post('/payments/sepay-checkout', requireUser, payment.createSePayPayment);
router.post('/payments/sepay-ipn', payment.sepayIpn);
// Chỉ Admin được truy cập các API quản lý danh mục.
router.get('/admin/:collection', requireAdmin, catalog.listRecords);
router.post('/admin/:collection', requireAdmin, carPhotoUpload, catalog.createRecord);
router.patch('/admin/:collection/:id', requireAdmin, carPhotoUpload, catalog.updateRecord);
export default router;
