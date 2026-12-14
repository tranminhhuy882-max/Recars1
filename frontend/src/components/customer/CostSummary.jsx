import { money } from '../../utils/booking';

// Bảng chi phí chung giúp người dùng luôn thấy riêng tiền cọc và tiền còn lại.
export default function CostSummary({ cost }) {
  return (
    <div className="cost-summary">
      <div className="summary-row">
        <span>Tiền xe · {cost.days} ngày</span>
        <strong>{money(cost.rental ?? cost.total - (cost.driverFee || 0) - (cost.deliveryFee || 0))}</strong>
      </div>
      {/* Chỉ hiện dòng phí tài xế khi hình thức thuê có phát sinh khoản này. */}
      {cost.driverFee > 0 && (
        <div className="summary-row">
          <span>Phí tài xế · {cost.days} ngày</span>
          <strong>{money(cost.driverFee)}</strong>
        </div>
      )}
      {cost.receiveMethod === 'delivery' && (
        <div className="summary-row delivery-fee-row">
          <span>Phí giao xe</span>
          <strong>{cost.deliveryFee == null ? 'Chưa tính' : cost.deliveryFee === 0 ? 'Miễn phí' : money(cost.deliveryFee)}</strong>
        </div>
      )}
      <div className="summary-row total">
        <span>{cost.deliveryFeePending ? 'Tổng tạm tính' : 'Tổng chi phí'}</span>
        <strong>{money(cost.total)}</strong>
      </div>
      {cost.deliveryFeePending && <p className="small-text muted">Chưa bao gồm phí giao xe. Hãy tính phí trước khi đặt xe.</p>}
      {/* Tách tiền cọc cần thanh toán trước khỏi tổng chi phí. */}
      <div className="deposit-box">
        <div className="summary-row">
          <span>{cost.deliveryFeePending ? 'Cọc dự kiến' : 'Tiền cọc'} ({Math.round((cost.rate ?? cost.deposit / cost.total) * 100)}%)</span>
          <strong>{money(cost.deposit)}</strong>
        </div>
        <small>Thanh toán trực tuyến để giữ xe</small>
      </div>
      {/* remaining là phần tiền còn lại sau khi trừ cọc. */}
      <div className="summary-row">
        <span>Còn lại khi nhận xe</span>
        <strong>{money(cost.remaining)}</strong>
      </div>
    </div>
  );
}
