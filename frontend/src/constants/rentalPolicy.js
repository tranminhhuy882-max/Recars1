// Cùng nội dung cho trang chính sách và hộp xem khi đang đặt xe.
export const rentalPolicy = {
      eyebrow: 'THÔNG TIN CẦN BIẾT',
      title: 'Chính sách thuê xe',
      text: 'Quy định nghiệp vụ trong phạm vi đồ án ReCars.',
      blocks: [
        [
          'Tiền cọc',
          'Thuê tự lái: cọc 30%, thanh toán 70% còn lại. Thuê có tài xế: cọc 20% tổng tiền xe và phí tài xế, còn lại 80%.',
        ],
        [
          'Thời hạn giữ xe',
          'Sau khi tạo đơn, xe được giữ tối đa 4 giờ chờ thanh toán cọc. Đơn chưa cọc sẽ tự hết hạn và xe được giải phóng.',
        ],
        [
          'Tài xế',
          'Khách hàng không tự chọn tài xế. Admin chỉ phân công tài xế sau khi tiền cọc được thanh toán thành công.',
        ],
        [
          'Hủy đơn và hoàn tiền',
          'Đơn chờ thanh toán hoặc chờ xác nhận có thể hủy trong tài khoản. Với đơn đã cọc, cần liên hệ nhóm để xử lý hoàn tiền và đối soát giao dịch. Hệ thống không tự hoàn tiền khi hủy đơn.',
        ],
        [
          'Đánh giá',
          'Chỉ người có đơn thuê đã hoàn thành mới được gửi đánh giá. Mỗi đơn được đánh giá một lần.',
        ],
        [
          'Môi trường thanh toán',
          'Website sử dụng SePay Sandbox cho giao dịch thử nghiệm. Khi cổng thanh toán chưa được cấu hình, hệ thống sẽ thông báo và không cho tạo giao dịch.',
        ],
      ],
    };
