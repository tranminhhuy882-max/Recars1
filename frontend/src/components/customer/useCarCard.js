import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getCarAvailabilityInfo } from '../../utils/booking';

// Hook quản lý dữ liệu và sự kiện; không chứa mã hiển thị JSX.
export default function useCarCard({ car, query = '' }) {
  const { data } = useApp();
  // Lưu trạng thái nút trái tim trong lần xem hiện tại; không ghi vào database.
  const [liked, setLiked] = useState(false);
  // Giữ bộ lọc ngày/hình thức thuê trên liên kết đến trang chi tiết xe.
  const suffix = query ? `?${query}` : '';
  const params = new URLSearchParams(query);
  const availabilityInfo = getCarAvailabilityInfo(
    data.availability,
    car.id,
    params.get('start') || null,
    params.get('end') || null,
  );

  return { liked, setLiked, suffix, availabilityInfo };
}
