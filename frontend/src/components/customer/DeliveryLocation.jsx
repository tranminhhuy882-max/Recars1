import { useState } from 'react';
import DeliveryMap from './DeliveryMap';
import { money } from '../../utils/booking';

export default function DeliveryLocation({ order }) {
  const [showMap, setShowMap] = useState(false);
  if (order.receiveMethod !== 'delivery') return null;
  const point = Number.isFinite(order.deliveryLat) && Number.isFinite(order.deliveryLng)
    ? { latitude: order.deliveryLat, longitude: order.deliveryLng } : null;
  return (
    <div className="delivery-details">
      <strong>{order.mode === 'driver' ? 'Tài xế đón tận nơi' : 'Giao xe tận nơi'}</strong>
      <p>{order.deliveryResolvedAddress || order.location}</p>
      {order.mode === 'driver' && <p className="small-text">Không thu phí giao xe.</p>}
      {order.deliveryLocationAccuracy === 'pin' && <p className="small-text">Giao xe theo ghim khách đã chọn và xác nhận.</p>}
      {order.deliveryLocationAccuracy === 'street' && (
        <p className="small-text">Khách chọn vị trí gợi ý theo đường; cần đối chiếu ghim và địa chỉ chi tiết khi giao xe.</p>
      )}
      {order.deliveryResolvedAddress && order.deliveryResolvedAddress !== order.location && (
        <p className="small-text">Địa chỉ khách nhập: {order.location}</p>
      )}
      {order.deliveryQuoteId && (
        <p className="small-text">
          {order.deliveryFree
            ? `Miễn phí giao xe · ${order.deliveryAreaName}`
            : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(order.deliveryDistanceMeters / 1000)} km từ Đại học Quy Nhơn · Phí giao ${money(order.deliveryFee)}`}
        </p>
      )}
      {point && <button type="button" className="btn outline" onClick={() => setShowMap((value) => !value)} aria-expanded={showMap}>
        {showMap ? 'Ẩn bản đồ' : 'Xem vị trí trên bản đồ'}
      </button>}
      {showMap && point && <DeliveryMap point={point} routeGeometry={order.deliveryRouteGeometry} readOnly />}
    </div>
  );
}
