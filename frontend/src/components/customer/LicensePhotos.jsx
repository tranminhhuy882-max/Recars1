import { useState } from 'react';
import { Button } from '../common/UI';
import { apiFileUrl } from '../../services/api';

export default function LicensePhotos({ order }) {
  const [open, setOpen] = useState(false);
  if (order.mode !== 'self') return null;
  return (
    <section className="license-documents">
      <h3>Bằng lái xe người thuê</h3>
      {order.licenseProvided ? (
        <>
          <p className="small-text muted">Đã nhận ảnh mặt trước và mặt sau.</p>
          <Button type="button" variant="outline small" onClick={() => setOpen(!open)}>
            {open ? 'Ẩn ảnh bằng lái' : 'Xem ảnh bằng lái'}
          </Button>
          {open && (
            <div className="license-photo-grid">
              {['front', 'back'].map((side) => {
                const title = side === 'front' ? 'Mặt trước' : 'Mặt sau';
                const href = apiFileUrl(`/bookings/${encodeURIComponent(order.id)}/license/${side}`);
                return (
                  <a key={side} href={href} target="_blank" rel="noopener noreferrer">
                    <strong>{title}</strong>
                    <img src={href} crossOrigin="use-credentials" className="license-preview" alt={`${title} bằng lái người thuê`} loading="lazy" />
                    <span className="small-text">Mở ảnh đầy đủ (tab mới)</span>
                  </a>
                );
              })}
            </div>
          )}
        </>
      ) : <p className="small-text muted">Đơn này chưa lưu ảnh bằng lái.</p>}
    </section>
  );
}
