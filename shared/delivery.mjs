// Điểm xuất phát chung cho giao xe; dùng cho cả backend và frontend.
export const DELIVERY_ORIGIN = 'Đại học Quy Nhơn, 170 An Dương Vương, Quy Nhơn, Việt Nam';
// Ghim cơ sở Đại học Quy Nhơn đã đối chiếu; không tra lại theo tên mỗi lần tính phí.
export const DELIVERY_ORIGIN_POINT = Object.freeze({ latitude: 13.7593966, longitude: 109.2172639 });
export const DELIVERY_PRICE_PER_KM = 5000;
export const FREE_DELIVERY_WARDS = [
  'Đống Đa', 'Thị Nại', 'Trần Hưng Đạo', 'Lê Hồng Phong', 'Lê Lợi', 'Hải Cảng',
  'Trần Phú', 'Lý Thường Kiệt', 'Ngô Mây', 'Quang Trung', 'Nguyễn Văn Cừ', 'Ghềnh Ráng',
];
