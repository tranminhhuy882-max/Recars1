// Frontend chỉ gọi HTTP; tuyệt đối không chứa mật khẩu database hoặc khóa thanh toán.
export const apiFileUrl = (path) => `${import.meta.env.VITE_API_BASE_URL || '/api'}${path}`;
export const carImageUrl = (value) => typeof value === 'string' && value.startsWith('/api/car-images/')
  ? apiFileUrl(value.slice(4)) : value;

export async function api(path, { method = 'GET', body, signal, timeout = 15000 } = {}) {
  let response;
  const multipart = body instanceof FormData;
  // Gọi backend; credentials gửi cookie đăng nhập, timeout dừng chờ sau 15 giây.
  try {
    response = await fetch(apiFileUrl(path), {
      method,
      credentials: 'include',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout),
      headers: body === undefined || multipart ? {} : { 'Content-Type': 'application/json' },
      // Đổi dữ liệu JavaScript thành chuỗi JSON trước khi gửi qua mạng.
      body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Không kết nối được backend. Kiểm tra server và thử lại.');
  }
  // Đọc JSON trả về; lỗi HTTP hoặc success=false sẽ được báo cho nơi gọi hàm.
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success)
    throw Object.assign(
      new Error(result?.message || 'Không kết nối được backend. Kiểm tra server và thử lại.'),
      { status: response.status, code: result?.code },
    );
  // Thành công thì chỉ trả phần data, giúp các trang dùng kết quả trực tiếp.
  return result.data;
}
