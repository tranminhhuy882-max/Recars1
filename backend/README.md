# Backend ReCars

Express/Mongoose kết nối MongoDB. React gửi HTTP đến backend, không truy cập database trực tiếp.
Xem [cách chạy toàn dự án](../README.md) và [bản đồ mã nguồn](../docs/PROJECT_STRUCTURE.md).

## Chạy từ thư mục backend

```powershell
npm install
npm run dev
```

`npm start` chạy không theo dõi thay đổi. Backend đọc `.env`, kết nối MongoDB và chờ index trước khi mở cổng 5000. `/api/health` trả tình trạng MongoDB.

## Cấu hình

Sao chép `.env.example` thành `.env` khi chưa có; điền giá trị riêng và khởi động lại backend sau khi thay đổi.

| Nhóm biến | Mục đích |
| --- | --- |
| MONGODB_URI, PORT | Kết nối database và cổng API |
| CLIENT_ORIGIN, API_ORIGIN | Origin frontend/backend và cookie |
| SEPAY_MERCHANT_ID, SEPAY_SECRET_KEY | Tạo giao dịch SePay Sandbox |
| SEPAY_IPN_SECRET_KEY | Xác thực thông báo SePay, phải khớp cấu hình bên cổng |
| GEOAPIFY_API_KEY, DELIVERY_PRICE_PER_KM | Địa chỉ, bản đồ, tuyến đường và đơn giá giao |
| GEMINI_API_KEY, GEMINI_MODEL, CHAT_AI_ENABLED | Chatbot Gemini |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, MAIL_FROM | Email xác minh, khôi phục mật khẩu và liên hệ |
| CONTACT_EMAIL | Hộp thư nhận liên hệ |
| CAR_UPLOAD_DIR (tùy chọn) | Ổ đĩa bền vững lưu ảnh; mặc định uploads/cars |

Khóa riêng chỉ đặt trong `.env`; file mẫu để trống các thông tin xác thực. Không ghi khóa vào React, log hoặc Git.

## Tổ chức API

Tất cả đường dẫn dưới đây có tiền tố `/api`. `routes/api.js` ghép kiểm tra phiên, quyền và controller. Backend kiểm tra chủ sở hữu của dữ liệu; không tin userId hay giá từ client.

| API | Quyền / công việc |
| --- | --- |
| GET /bootstrap | Xe công khai; dữ liệu riêng được lọc theo phiên |
| GET /cars, GET /cars/:id | Xe đang hoạt động, bộ lọc và phân trang |
| POST /auth/register, /auth/verify-email, /auth/resend-verification | Đăng ký và xác minh email |
| POST /auth/login, /auth/logout, /auth/forgot-password, /auth/reset-password | Phiên và khôi phục mật khẩu |
| PATCH /auth/profile; POST /auth/change-password | Người đã đăng nhập |
| GET /delivery/map, /delivery/search, /delivery/tiles/:z/:x/:y.png | Người đã đăng nhập, cấu hình và bản đồ |
| POST /delivery/reverse, /delivery/quote | Người đã đăng nhập, địa chỉ và báo phí theo ghim |
| GET/POST /bookings; GET/PATCH /bookings/:id | Chủ đơn hoặc admin tùy thao tác |
| GET /bookings/:id/license/:side | Ảnh bằng lái riêng: chủ đơn hoặc admin |
| POST /reviews | Chủ đơn đã hoàn thành, mỗi chuyến một đánh giá |
| POST /payments/sepay-checkout | Chủ đơn chờ cọc, tạo form SePay Sandbox |
| POST /payments/sepay-ipn | Kiểm tra x-secret-key và dữ liệu giao dịch |
| GET/POST/PATCH /admin/:collection… | Admin, các danh mục được cho phép |
| GET/POST/DELETE /chat | Hội thoại theo người dùng hoặc cookie khách |
| POST /contact | Gửi email liên hệ, có giới hạn tần suất |
| GET /car-images/:filename | Ảnh xe WebP công khai có tên UUID hợp lệ |

## Đặt xe và thanh toán

Tự lái phải có ảnh mặt trước và sau bằng lái. Nhận tại điểm xe không có phí giao; giao tận nơi cần báo phí đã xác nhận. Có tài xế chỉ cần địa chỉ đón, không tính phí giao và không yêu cầu bằng lái; phí tài xế 500.000đ/ngày.

Backend lấy giá xe từ MongoDB, tự tính tổng tiền và cọc: tự lái 30%, có tài xế 20%. Đơn tạo mới giữ tối đa **4 giờ**; chưa cọc thì hết hạn và nhả lịch. Index chặn trùng xe/tài xế theo lịch. Trạng thái: pending → paid → confirmed → renting → completed; có cancelled/expired.

Thanh toán hiện dùng **SePay Sandbox**. Chỉ IPN đã xác thực, khớp số tiền và giao dịch mới ghi nhận cọc. Trở về trang kết quả không tự xác nhận trả tiền. Giao dịch lặp không ghi nhận hai lần; tiền đến trễ hoặc đơn hủy được đánh dấu để đối soát/hoàn tiền, không tự chuyển tiền hoàn.

Địa chỉ IPN công khai phải trỏ đến `/api/payments/sepay-ipn`. localhost chỉ dùng kiểm thử trên máy; cần kết nối phù hợp để cổng thanh toán gửi được callback. Chưa kiểm thử giao dịch qua cổng thật nếu chưa có cấu hình Sandbox của chủ dự án.

## Bản đồ và phí giao

Leaflet hiển thị, Geoapify cung cấp nền dựa trên OSM, gợi ý địa chỉ, reverse geocoding và tuyến đường. Chỉ tọa độ ghim khách chọn được dùng báo phí; tên địa điểm hoặc tâm phường không tự xác nhận vị trí.

`config/free-delivery-zone.geojson` lưu vùng miễn phí; `delivery-boundaries-LICENSE.txt` lưu nguồn dữ liệu. Ngoài vùng tính toàn bộ quãng đường ô tô một chiều từ Đại học Quy Nhơn: số mét / 1.000 × 5.000đ. Báo phí có hạn 15 phút, ràng buộc người dùng, địa chỉ, tọa độ và phiên bản chính sách. Lỗi lấy đường ngoài vùng không tự coi là miễn phí.

Khóa Geoapify chỉ ở backend. Tile được proxy và cache có giới hạn; cấu hình, tile và các API tra bản đồ yêu cầu đăng nhập.

## Ảnh xe và dữ liệu mẫu

Trong Admin → Quản lý xe → Thêm/Sửa: chọn 1 ảnh chính và tối đa 8 ảnh bổ sung, JPG/PNG/WebP tĩnh, tối đa 5MB/tệp. Backend giải mã, kiểm tra, xoay, thu nhỏ tối đa 2400 × 1800px và chuyển WebP. File nằm trong `uploads/cars`, MongoDB lưu `/api/car-images/<uuid>.webp`.

Nếu lưu xe thất bại, file mới được dọn. Ảnh cũ bị thay vẫn được giữ vì đơn đã đặt có thể tham chiếu đến nó. Ảnh bằng lái lưu riêng có phân quyền, không nằm trong thư mục ảnh công khai. Khi triển khai, sao lưu cả MongoDB và ổ ảnh, các backend phải chia sẻ kho ảnh.

`scripts/data/fixtures.js` chứa 6 xe cũ và tài xế; `scripts/data/carCatalog20.js` chứa 20 mẫu thêm. `npm run seed` chỉ thêm ID chưa có, không ghi đè dữ liệu/ảnh admin đã sửa. Giá, biển số MAU và trang bị mẫu cần chỉnh theo xe thực tế.

Ảnh minh họa 26 xe nằm trên ổ đĩa, nguồn/giấy phép trong `../shared/car-image-credits.json`. `npm run images:install` chỉ gán cho placeholder hoặc ảnh mẫu cũ, giữ ảnh admin upload. Trang chi tiết ghi tác giả, giấy phép và việc chuyển WebP.

## Email và chatbot

Đăng ký mới lưu yêu cầu tạm, gửi mã email 6 số. Mã hết hạn sau 10 phút, tối đa 5 lần thử; gửi lại chờ 60 giây. Xác minh thành công mới tạo tài khoản. Quên mật khẩu gửi liên kết đặt lại có thời hạn. SMTP lỗi hoặc thiếu cấu hình phải trả lỗi, không giả vờ đã gửi.

Gemini chỉ nhận hội thoại phục vụ tư vấn, có công cụ đọc xe/lịch và dự tính giá. Không gửi đơn riêng hoặc ảnh giấy tờ; chatbot không đặt/hủy đơn hoặc xác nhận thanh toán. Lịch sử được giới hạn, ràng buộc owner và tự hết hạn. `config/chatPolicy.js` cung cấp chính sách, `services/chatTools.js` đọc dữ liệu công khai.

## Kiểm thử

`npm test` chạy bộ kiểm tra chức năng bằng model/HTTP giả lập và 26 file ảnh trên ổ đĩa; không sửa database thật hoặc gửi thanh toán thật. Có các lệnh riêng `test:delivery`, `test:chat`, `test:catalog`, `test:car-photos`, `test:payments`.

`npm run test:email` riêng cần MongoDB và dùng database kiểm thử ngẫu nhiên, SMTP giả lập. Cần kiểm tra nhận email thật và IPN Sandbox riêng sau khi cấu hình dịch vụ thực tế.
