<<<<<<< HEAD
# Recars1
=======
# ReCars

Ứng dụng thuê xe gồm React/Vite ở frontend, Express/Mongoose ở backend và MongoDB.

## Cấu trúc chính

```text
frontend/   Giao diện khách hàng, admin và tài nguyên tĩnh
backend/    API, nghiệp vụ, model, kiểm thử và ảnh upload
shared/     Giá trị, quy tắc và nguồn ảnh dùng chung
docs/       Hướng dẫn tìm và đọc mã nguồn
```

Mở đúng thư mục `Recars_moi_nhom_anh_em` trong VS Code. Xem [sơ đồ và nơi tìm code](docs/PROJECT_STRUCTURE.md) hoặc [hướng dẫn backend/API](backend/README.md).
Báo cáo Word được giữ riêng trong thư mục `../reports/`.

## Chạy trên máy

Yêu cầu Node.js 24.14.x hoặc phiên bản 24 mới hơn, npm và MongoDB đang hoạt động.

Nếu chưa cài thư viện:

```powershell
npm install
npm --prefix backend install
```

Lần đầu, sao chép `backend/.env.example` thành `backend/.env` và điền cấu hình riêng. Chỉ sao chép khi chưa có `.env`; không ghi đè cấu hình đã dùng.

Mở hai terminal tại thư mục dự án:

```powershell
# Terminal 1: Express + MongoDB
npm run dev:backend
```

```powershell
# Terminal 2: React + Vite
npm run dev
```

Web: http://localhost:5173 — Admin: http://localhost:5173/#/admin — API: http://localhost:5000/api/health.
Frontend gọi `/api`; Vite chuyển tiếp đến backend cổng 5000. Nếu Windows chặn bước tạo cấu hình Vite tạm, chạy `npm run dev -w frontend -- --configLoader native`.

## Các lệnh dùng thường xuyên

| Lệnh tại thư mục dự án | Công việc |
| --- | --- |
| `npm run dev` | Chạy frontend |
| `npm run dev:backend` | Chạy backend có tự tải lại |
| `npm run build` | Build giao diện vào frontend/dist |
| `npm run preview` | Xem bản frontend đã build; vẫn cần backend |
| `npm test` | Kiểm tra backend bằng dữ liệu giả và ảnh cục bộ, không đổi MongoDB thật |
| `npm run test:email` | Kiểm tra xác minh email trên database kiểm thử riêng |
| `npm run seed` | Thêm dữ liệu ban đầu còn thiếu; không xóa dữ liệu hiện có |
| `npm run seed:cars20` | Thêm riêng bộ 20 mẫu xe còn thiếu |
| `npm run images:install` | Gán ảnh minh họa đã có trên ổ đĩa; giữ ảnh admin upload |

## Dữ liệu cần giữ

- MongoDB: tài khoản, xe, đơn thuê, thanh toán và hội thoại.
- `backend/uploads/cars/`: ảnh xe thật; không nằm trong Git, phải sao lưu cùng database.
- `backend/.env`: cấu hình riêng của máy, không đưa lên Git.
- `backend/.recars-accounts.txt`: thông tin tài khoản lúc khởi tạo, có thể khác mật khẩu đã đổi.
- `shared/car-image-credits.json` và các file LICENSE: nguồn và giấy phép tài nguyên.

Ứng dụng hiện dùng SePay Sandbox cho thanh toán thử, Geoapify cho địa chỉ/bản đồ/tuyến đường, Gemini cho chatbot và SMTP cho email.
Đơn mới chờ thanh toán cọc tối đa 4 giờ. Giá và thông số có gắn dữ liệu mẫu cần được cập nhật theo xe thực tế.
>>>>>>> main
