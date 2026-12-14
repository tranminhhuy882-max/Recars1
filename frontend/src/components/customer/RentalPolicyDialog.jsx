import { useRef } from 'react';
import { Button, Modal } from '../common/UI';
import { rentalPolicy } from '../../constants/rentalPolicy';

export default function RentalPolicyDialog({ onClose }) {
  const closing = useRef(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    onClose();
  };
  return (
    <Modal title={rentalPolicy.title} onClose={close} className="booking-policy-dialog">
      <p className="muted">{rentalPolicy.text}</p>
      <div className="booking-policy-content">
        {rentalPolicy.blocks.map(([title, text]) => (
          <section className="info-block" key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </section>
        ))}
      </div>
      <div className="booking-policy-actions">
        <Button type="button" className="full" onClick={close}>Quay lại đặt xe</Button>
      </div>
    </Modal>
  );
}
