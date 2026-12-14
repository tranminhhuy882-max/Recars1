# Lịch sử kiểm thử dự án ReCars

Tài liệu ghi nhận kết quả chạy kiểm thử tự động thực tế của dự án **ReCars** (`backend` & `frontend`).

## Tổng quan phiên kiểm thử

- **Thời gian:** 07/12/2026 (07:43 GMT+7)
- **Môi trường:** Windows, Node.js `v24.14.0`, MongoDB local (`recars`)
- **Tổng số test case tự động:** **79** (**78 PASS**, **1 FAIL**)
- **Build giao diện (`npm run build`):** **PASS** (`vite v8.4.0`, 85 modules, 649ms)

| Bộ kiểm thử | Lệnh chạy | Số test | Pass | Fail | Thời gian | Trạng thái |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Backend Unit & API Integration (10 file) | `npm test` | 73 | 72 | 1 | 12.86s | Có 1 lỗi mock |
| Xác thực & Đăng ký tài khoản (MongoDB test riêng) | `npm run test:email` | 6 | 6 | 0 | 2.17s | PASS |
| Build Frontend Production | `npm run build` | — | — | — | 0.65s | PASS |

---

## Chi tiết từng nhóm kiểm thử

### 1. Đặt xe & Giao xe tận nơi (`backend/tests/bookingDelivery.test.mjs`) — 5/5 PASS
- [x] `delivery rejects missing confirmation and truthy values from direct API requests` (3.29ms)
- [x] `delivery rejects blank, incomplete, oversized and non-text addresses` (0.75ms)
- [x] `legacy pickup requests remain valid and do not claim delivery confirmation` (2.03ms)
- [x] `creating a delivery order persists the confirmed address and computes prices on the server` (153.65ms)
- [x] `unconfirmed delivery is rejected before creating or holding an order` (0.91ms)

### 2. Ảnh bằng lái & Phân quyền đơn thuê (`backend/tests/bookingLicense.test.mjs`) — 11/11 PASS
- [x] `driver needs an address only: quote, confirmation and license images are not required` (47.36ms)
- [x] `driver still requires a concrete address and cannot use a blank location` (2.32ms)
- [x] `self-drive rejects missing front/back photos before creating an order` (19.68ms)
- [x] `uploaded images are decoded, optimized to WebP, and stripped of metadata` (62.05ms)
- [x] `fake images, wrong MIME, oversized files, tiny images and duplicate sides are rejected` (65.77ms)
- [x] `driver mode ignores accidentally submitted identity images and does not retain them` (2.03ms)
- [x] `booking JSON never exposes license image bytes, including a newly-created document` (73.21ms)
- [x] `HTTP self-drive multipart booking stores both photos and returns only a presence flag` (150.51ms)
- [x] `HTTP driver booking works with JSON and never resolves a delivery quote` (48.42ms)
- [x] `HTTP uploads require login, require both sides, enforce file limits and reject unknown upload fields` (78.00ms)
- [x] `only the owner and admin may read private images; responses cannot be publicly cached` (69.03ms)

### 3. Danh mục xe (`backend/tests/carCatalog.test.mjs` & `carCatalog20.test.mjs`) — 4/5 PASS
- [x] `catalog API combines car type and maximum price` (105.34ms)
- [x] `admin can save Hatchback and MPV while a customer cannot write` (133.79ms)
- [ ] **FAIL:** `chat search applies the requested car type and maximum price` (`tests/carCatalog.test.mjs:55`, 10015.53ms)
  - **Lỗi:** `MongooseError: Operation 'cars.countDocuments()' buffering timed out after 10000ms`
  - **Nguyên nhân:** File test giả lập `Car.find` nhưng chưa giả lập thêm hàm `Car.countDocuments` mới bổ sung trong `chatTools.js`.
- [x] `20 complete sample cars use stable unique identities and leave existing inventory intact` (47.53ms)
- [x] `car details reject oversized descriptions and malformed equipment lists` (11.97ms)

### 4. Ảnh xe & Ảnh minh họa (`backend/tests/carIllustrations.test.mjs` & `carPhotos.test.mjs`) — 6/6 PASS
- [x] `all 26 illustrations are actual local WebP files with source and license information` (108.57ms)
- [x] `illustration defaults preserve admin-uploaded photos and credit only the actual illustration` (1.88ms)
- [x] `car photo decoder rejects invalid contents and optimizes real images` (82.68ms)
- [x] `multipart admin upload writes files and serves public WebP; customers cannot upload` (400.09ms)
- [x] `editing retains selected photos and old cover; failed database save rolls new files back` (241.13ms)
- [x] `admin replaces a sample placeholder and saves custom details with uploaded files` (35.72ms)

### 5. Trợ lý AI / Boxchat (`backend/tests/chat.test.mjs`) — 18/18 PASS
- [x] `rejects oversized, invalid and obvious personal/secret input before sending it to the provider` (4.09ms)
- [x] `missing key fails clearly without inventing a reply or calling the provider` (4.80ms)
- [x] `ordinary Gemini answer has no secret and does not accept client tool history` (8.96ms)
- [x] `follow-up context keeps public car IDs so a referenced car can be looked up again` (4.22ms)
- [x] `search tool filters only active cars, reuses overlap rules, and exposes no private fields` (3.74ms)
- [x] `tool parameters cannot inject MongoDB operators, unsupported modes, dates or functions` (1.06ms)
- [x] `quotes use actual DB price, server driver/deposit rules and do not guess self delivery` (2.39ms)
- [x] `unavailable or deleted cars cannot produce a positive availability claim or estimate` (1.81ms)
- [x] `function calls preserve thought signatures; cards/prices come from the server, not generated text` (8.72ms)
- [x] `provider errors are sanitized, quota has no retry loop, and partial responses are not presented as complete` (8.52ms)
- [x] `history is scoped to owner, successful messages are paired, and retry IDs are idempotent` (6.01ms)
- [x] `failed generation releases the lock and never saves an invented assistant reply` (4.48ms)
- [x] `a busy conversation blocks simultaneous messages and clearing across backend instances` (2.93ms)
- [x] `guest cookie is opaque, private and does not collide with logged-in identity` (1.30ms)
- [x] `expired history is not sent to Gemini and the active lease renews TTL before generation` (4.40ms)
- [x] `HTTP chat works for guests, isolates cookies/users, rejects cross-origin writes, and never trusts client owner/history` (192.49ms)
- [x] `search distinguishes all matching cars from the four suggestions sent to Gemini` (6.82ms)
- [x] `empty or short search results report their actual count without claiming a checked schedule` (0.47ms)

### 6. Bản đồ giao xe (`backend/tests/deliveryMap.test.mjs`) — 9/9 PASS
- [x] `map config supplies actual free boundary and university origin without credentials` (4.88ms)
- [x] `autocomplete rejects the wrong school despite confidence 1 and never automatically selects a quote` (8.20ms)
- [x] `ward/city centroids navigate only; street suggestions require customer pin inspection` (2.71ms)
- [x] `reverse geocoding labels the pin but never moves it to provider coordinates` (1.36ms)
- [x] `typed coordinates must be finite numbers and support bounded multipart JSON` (1.42ms)
- [x] `route preview allows valid road GeoJSON and rejects malformed or oversized geometry` (2.44ms)
- [x] `tile proxy uses only a fixed provider URL, validates indices and caches bounded PNG responses` (5.45ms)
- [x] `tile failures cannot expose credentials or pass HTML back as a map image` (2.17ms)
- [x] `map config/search/reverse/tile endpoints require a user and never return API key` (174.92ms)

### 7. Tính phí giao xe & Báo giá (`backend/tests/deliveryPricing.test.mjs`) — 14/14 PASS
- [x] `actual boundary includes the intended two wards and boundary points, excludes outer districts` (6.36ms)
- [x] `one-way fee uses actual meters and VND rounding without rounding up every km` (0.32ms)
- [x] `typing a name, a Google link, a fake candidate or an invalid point cannot auto-create a quote` (2.72ms)
- [x] `selected inner-city pin is free by geometry and includes a road preview` (17.24ms)
- [x] `an outside pin uses exact chosen coordinates, a fixed university origin and full road distance` (5.76ms)
- [x] `outside missing routes and provider failures cannot create a false free quote` (2.40ms)
- [x] `geometry-proven free pin remains free if preview fails, with no invented road distance` (3.68ms)
- [x] `non-metric or missing route distance cannot produce an outside price` (2.38ms)
- [x] `outside foreign pins cannot produce a quote` (1.72ms)
- [x] `point, address, owner, expiry and policy are all bound to the stored quote` (4.80ms)
- [x] `tiny float differences normalize consistently between JSON quotes and multipart checkout` (3.51ms)
- [x] `driver mode ignores delivery fee in both frontend and backend pricing` (1.05ms)
- [x] `booking persists selected point and route and ignores client fee/total/geometry` (162.80ms)
- [x] `HTTP quote requires login and an explicit pin, returning no provider credentials` (105.81ms)

### 8. Thanh toán SePay (`backend/tests/payments.test.mjs`) — 5/5 PASS
- [x] `payment configuration reflects SePay credentials` (3.30ms)
- [x] `SePay checkout requires a session and rejects missing gateway configuration` (165.62ms)
- [x] `SePay checkout uses the server deposit and returns a signed form without the secret` (27.63ms)
- [x] `SePay IPN validates secret and malformed paid notifications before touching transactions` (18.49ms)
- [x] `retired payment endpoints are unavailable` (17.62ms)

### 9. Đăng ký & Xác thực tài khoản (`backend/tests/emailVerification.test.mjs`) — 6/6 PASS
- [x] `Register without SMTP; store hashed password and do not grant admin privileges` (404.07ms)
- [x] `New user can immediately log in and read the session without email verification` (107.23ms)
- [x] `Reject duplicate email regardless of case without changing the first account` (92.29ms)
- [x] `Concurrent registrations cannot create two users for one email` (59.18ms)
- [x] `Reject invalid details and mismatched password confirmation` (89.54ms)
- [x] `Incorrect password and blocked accounts remain rejected` (125.04ms)
