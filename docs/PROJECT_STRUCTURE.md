# Tìm code ReCars ở đâu?

## Sơ đồ thư mục

```text
frontend/
  public/                 Logo, ảnh và video đang dùng
  src/
    pages/admin/          Giao diện admin và hook xử lý
    pages/customer/       Trang chủ, xe, đặt thuê, thanh toán, tài khoản
    components/           Thẻ xe, bản đồ, upload ảnh, chat, modal dùng lại
    layouts/              Header, footer, khung trang
    context/              AppContext và dữ liệu chung
    routes/               Chọn trang theo URL
    services/             Hàm gọi HTTP
    hooks/                Hook dùng chung
    constants/            Menu và danh sách cố định
    utils/                Hàm hỗ trợ
    styles/               CSS
backend/
  app.js                  Ghép middleware, route và xử lý lỗi
  server.js               Kết nối MongoDB, mở API, chạy job
  routes/                 Khai báo URL API
  middlewares/            Phiên, quyền, giới hạn và upload
  controllers/            Nhận yêu cầu, trả kết quả
  services/               Nghiệp vụ thuê xe, phí, ảnh, thanh toán và chat
  models/                 Cấu trúc MongoDB
  validators/             Kiểm tra dữ liệu đầu vào
  config/                 Database, chatbot và ranh giới giao miễn phí
  jobs/                   Hết hạn giữ xe, đồng bộ thanh toán
  scripts/
    data/                 fixtures.js và carCatalog20.js: dữ liệu mẫu
    seed.js               Khởi tạo dữ liệu còn thiếu
    seedCars20.js          Thêm riêng bộ 20 xe
    installCarIllustrations.js  Gán ảnh minh họa đã lưu
  tests/                  Kiểm thử theo chức năng; helpers là dữ liệu hỗ trợ
  uploads/cars/           File ảnh xe, tách khỏi mã nguồn
shared/                   Loại xe, quy tắc ảnh/giao xe, nguồn ảnh
docs/                     Tài liệu hướng dẫn mã nguồn
```

## Hỏi chức năng nào, tìm file nào?

| Chức năng | Giao diện và xử lý frontend | Backend chính |
| --- | --- | --- |
| Khung admin | pages/admin/Admin.jsx | middlewares/auth.js |
| Thêm/sửa xe, tài xế | pages/admin/EntityManager.jsx + useEntityManager.js | controllers/catalogController.js |
| Upload ảnh xe | pages/admin/CarPhotoUpload.jsx | services/carPhotoService.js |
| Quản lý đơn | pages/admin/AdminBookings.jsx + useAdminBookings.js | services/bookingService.js |
| Lọc xe trang chủ | pages/customer/home/Home.jsx + useHome.js | Dữ liệu đã tải từ /bootstrap |
| Chi tiết xe | pages/customer/cars/CarDetail.jsx + useCarDetail.js | models/Car.js |
| Đặt xe | pages/customer/bookings/Booking.jsx + useBooking.js | controllers/bookingController.js |
| Tính phí giao | components/customer/DeliveryMap.jsx + useBooking.js | services/deliveryService.js + deliveryMapService.js |
| Thanh toán | pages/customer/payments/Payment.jsx + usePayment.js | services/sepayService.js |
| Đăng nhập/đăng ký | pages/customer/auth/ | controllers/authController.js + services/emailVerification.js |
| Chatbot | components/chat/ | services/chatService.js + chatTools.js |

## Cách lần theo một lần bấm nút

Giao diện `.jsx` → xem `onClick` hoặc `onSubmit` → tìm hàm trong hook `use…js` → xem URL gọi qua `services/api.js` → tìm URL ở `backend/routes/api.js` → middleware → controller → service → model → kết quả HTTP → cập nhật state → giao diện vẽ lại.

Ví dụ lưu xe:

```text
EntityManager.jsx → useEntityManager.js → context/useAppState.js
→ services/api.js → POST /api/admin/cars
→ requireAdmin → carPhotoUpload → catalogController.createRecord
→ carPhotoService.saveCarWithPhotos → Car + uploads/cars
→ JSON → cập nhật danh sách → đóng form, báo đã lưu
```

Ví dụ bấm tab SUV: Home.jsx → setCategory → useHome.js lọc xe → CarCard. Mỗi tab hiện tối đa 3 xe; bước đổi tab không gọi MongoDB.

Không đổi tên hoặc gộp file chỉ để giảm số lượng: giao diện và hook được tách để biết rõ nơi hiển thị và nơi xử lý.
