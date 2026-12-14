// Ngày được tính theo UTC để khoảng thuê không lệch khi đổi múi giờ.
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
export const dateAfter = (date, count) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
// Hiển thị số tiền theo VND, ví dụ 1000000 thành dạng 1.000.000 ₫.
export const money = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
// Đổi ngày YYYY-MM-DD thành cách hiển thị ngày/tháng/năm cho người Việt.
export const shortDate = (value) =>
  new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('vi-VN');

// Dự tính chung cho giao diện; backend vẫn đọc giá database và tự tính khi tạo đơn.
export function calculate(price, start, end, mode, requestedDeliveryFee = 0) {
  const deliveryFee = mode === 'driver' ? 0 : requestedDeliveryFee;
  // 86.400.000 là số mili giây một ngày; ngày trả không tính là một ngày thuê thêm.
  const days = Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 86400000)) || 0;
  const rental = price * days;
  const driverFee = mode === 'driver' ? days * 500000 : 0;
  // Cọc có tài xế là 20% tổng gồm phí tài xế; tự lái là 30% tiền xe.
  const total = rental + driverFee + deliveryFee;
  const rate = mode === 'driver' ? 0.2 : 0.3;
  const deposit = Math.round(total * rate);
  return { days, rental, driverFee, deliveryFee, total, rate, deposit, remaining: total - deposit };
}

// Ước tính trạng thái cho việc lọc lịch trên giao diện; job backend mới lưu hết hạn thật.
export function expireBookings(bookings, now = Date.now()) {
  return bookings.map((order) =>
    order.status === 'pending' && now >= Date.parse(order.createdAt) + 3 * 86400000
      ? { ...order, status: 'expired' }
      : order,
  );
}
// Xe trống khi không có đơn đang giữ lịch giao với [start, end); có thể bỏ qua một mã đơn.
export function isAvailable(bookings, carId, start, end, ignoreId) {
  return !expireBookings(bookings).some(
    (order) =>
      order.id !== ignoreId &&
      order.carId === carId &&
      !['cancelled', 'expired', 'completed'].includes(order.status) &&
      start < order.end &&
      end > order.start,
  );
}

// Tính trạng thái đặt trước và thời gian còn lại để thuê được xe.
export function getCarAvailabilityInfo(availability, carId, selectedStart = null, selectedEnd = null, now = Date.now()) {
  const refDate = today();
  const active = (availability || [])
    .filter((order) => {
      if (order.carId !== carId) return false;
      if (['cancelled', 'expired', 'completed'].includes(order.status)) return false;
      if (order.status === 'pending' && order.expiresAt && Date.parse(order.expiresAt) <= now) return false;
      return order.end > refDate;
    })
    .sort((a, b) => a.start.localeCompare(b.start));

  if (!active.length) return null;

  const mergeContiguousEnd = (initialEnd) => {
    let endDate = initialEnd;
    for (const item of active) {
      if (item.start <= endDate && item.end > endDate) endDate = item.end;
    }
    return endDate;
  };

  const current = active.find((order) => order.start <= refDate && refDate < order.end);
  if (current) {
    const nextFreeDate = mergeContiguousEnd(current.end);
    const daysUntilFree = Math.max(
      1,
      Math.round((Date.parse(`${nextFreeDate}T00:00:00Z`) - Date.parse(`${refDate}T00:00:00Z`)) / 86400000),
    );
    if (current.status === 'pending' && current.expiresAt) {
      const minutesLeft = Math.max(1, Math.ceil((Date.parse(current.expiresAt) - now) / 60000));
      return {
        state: 'pending_now',
        badge: `Đang giữ chỗ · còn ${minutesLeft} phút`,
        message: `Xe đã có khách đặt trước (đang chờ cọc, mở lại sau ${minutesLeft} phút nếu chưa thanh toán) · Có thể thuê lại từ ${shortDate(nextFreeDate)} (còn ${daysUntilFree} ngày nữa).`,
        nextFreeDate,
        daysUntilFree,
        minutesLeft,
      };
    }
    return {
      state: 'booked_now',
      badge: `Đã đặt trước · còn ${daysUntilFree} ngày`,
      message: `Xe đã có khách đặt trước đến ${shortDate(nextFreeDate)} · Còn ${daysUntilFree} ngày nữa sẽ thuê được (từ ${shortDate(nextFreeDate)}).`,
      nextFreeDate,
      daysUntilFree,
    };
  }

  const conflict =
    selectedStart && selectedEnd
      ? active.find((order) => selectedStart < order.end && selectedEnd > order.start)
      : null;

  if (conflict) {
    const nextFreeDate = mergeContiguousEnd(conflict.end);
    const daysUntilFree = Math.max(
      1,
      Math.round((Date.parse(`${nextFreeDate}T00:00:00Z`) - Date.parse(`${refDate}T00:00:00Z`)) / 86400000),
    );
    if (conflict.status === 'pending' && conflict.expiresAt) {
      const minutesLeft = Math.max(1, Math.ceil((Date.parse(conflict.expiresAt) - now) / 60000));
      return {
        state: 'conflict_pending',
        badge: `Đang giữ chỗ · còn ${minutesLeft} phút`,
        message: `Xe đã có khách đặt trước từ ${shortDate(conflict.start)} đến ${shortDate(conflict.end)} (đang chờ cọc, mở lại sau ${minutesLeft} phút nếu chưa thanh toán) · Thuê được từ ${shortDate(nextFreeDate)}.`,
        nextFreeDate,
        daysUntilFree,
        minutesLeft,
      };
    }
    return {
      state: 'conflict_selected',
      badge: `Đã đặt ${shortDate(conflict.start)} – ${shortDate(conflict.end)}`,
      message: `Xe đã có khách đặt trước từ ${shortDate(conflict.start)} đến ${shortDate(conflict.end)} · Có thể thuê lại từ ${shortDate(nextFreeDate)} (còn ${daysUntilFree} ngày nữa tính từ hôm nay).`,
      nextFreeDate,
      daysUntilFree,
    };
  }

  const upcoming = active[0];
  return {
    state: 'upcoming',
    badge: `Đã đặt ${shortDate(upcoming.start)} – ${shortDate(upcoming.end)}`,
    message: `Xe đã có khách đặt trước từ ${shortDate(upcoming.start)} đến ${shortDate(upcoming.end)}. Bạn vẫn có thể đặt cho các ngày trống khác.`,
    nextFreeDate: mergeContiguousEnd(upcoming.end),
  };
}
