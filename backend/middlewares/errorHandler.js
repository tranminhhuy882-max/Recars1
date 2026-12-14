// Chuẩn hóa lỗi MongoDB thành mã HTTP và thông báo dễ hiểu.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = error.message;
  if (error.name === 'MulterError') {
    status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = req.carPhotoUpload
      ? error.code === 'LIMIT_FILE_SIZE' ? 'Mỗi ảnh xe không được lớn hơn 5MB.' : 'Chỉ chọn một ảnh chính và tối đa 8 ảnh bổ sung, kèm thông tin xe hợp lệ.'
      : error.code === 'LIMIT_FILE_SIZE'
      ? 'Mỗi ảnh bằng lái không được lớn hơn 5MB.'
      : 'Chỉ tải một ảnh mặt trước và một ảnh mặt sau bằng lái, kèm thông tin đặt xe hợp lệ.';
  } else if (error.code === 11000) {
    status = 409;
    message = 'Dữ liệu đã tồn tại hoặc lịch xe/tài xế vừa được giữ. Vui lòng kiểm tra lại.';
  } else if (['ValidationError', 'CastError', 'StrictModeError'].includes(error.name)) {
    status = 400;
    message = 'Dữ liệu không hợp lệ. Kiểm tra các trường vừa nhập.';
  }
  // Giữ lỗi nội bộ ở backend, trả thông báo chung cho người dùng.
  if (status >= 500 && !error.status) {
    console.error(error.name, error.message);
    message = 'Hệ thống chưa thể xử lý yêu cầu. Vui lòng thử lại.';
  }
  res.status(status).json({
    success: false, message,
    ...(error.code === 'DELIVERY_QUOTE_EXPIRED' ? { code: error.code } : {}),
  });
}
