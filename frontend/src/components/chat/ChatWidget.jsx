import { carImageUrl } from '../../services/api';
import { useEffect, useRef } from 'react';
import { Icon, Link } from '../common/UI';
import { money } from '../../utils/booking';
import useChat from './useChat';
import './chat.css';

const suggestions = [
  ['Tìm xe phù hợp', 'Mình muốn tìm xe phù hợp. Bạn có thể tư vấn không?'],
  ['Tiền thuê và cọc', 'Cách tính tiền thuê và tiền cọc của ReCars như thế nào?'],
  ['Thuê tự lái cần gì?', 'Thuê xe tự lái cần những giấy tờ gì?'],
  ['Giao xe tận nơi', 'Chính sách giao xe tận nơi của ReCars như thế nào?'],
];

function ChatText({ text }) {
  return text.split(/(\*\*[^*\n]{1,200}\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : part);
}

function CarSuggestions({ cars, close }) {
  return <div className="chat-cars">{cars.map((car) => <article className="chat-car" key={car.id}>
    <img src={carImageUrl(car.image)} alt="" loading="lazy" />
    <div><strong>{car.name}</strong><p>{car.seats} chỗ · {car.gear}</p><b>{money(car.price)}/ngày</b>
      <p>{car.availabilityChecked ? `${car.start} → ${car.end} · Còn lịch khi tra cứu` : 'Chưa kiểm tra lịch trống'}</p>
      <div className="chat-car-actions"><Link to={car.href} onClick={close}>Xem xe</Link>
        <Link to={car.bookingHref} onClick={close}>Tiếp tục đặt xe <span aria-hidden="true">→</span></Link></div>
    </div>
  </article>)}</div>;
}

function Estimate({ cost }) {
  return <div className="chat-estimate">
    <strong>Dự tính · {cost.carName}</strong>
    <p>{cost.days} ngày · {cost.mode === 'self' ? 'Tự lái' : 'Có tài xế'}</p>
    <dl><div><dt>Tiền thuê xe</dt><dd>{money(cost.rental)}</dd></div>
      {cost.driverFee > 0 && <div><dt>Phí tài xế</dt><dd>{money(cost.driverFee)}</dd></div>}
      <div><dt>Tổng dự tính</dt><dd>{money(cost.total)}</dd></div>
      <div><dt>Cọc {Math.round(cost.rate * 100)}%</dt><dd>{money(cost.deposit)}</dd></div>
      <div><dt>Còn lại</dt><dd>{money(cost.remaining)}</dd></div></dl>
    <p>{cost.excludesSelfDelivery ? 'Chưa gồm phí giao xe tận nơi. ' : 'Không thu thêm phí giao xe. '}Giá và lịch được kiểm tra lại khi đặt xe.</p>
  </div>;
}

export default function ChatWidget() {
  const chat = useChat();
  const launcher = useRef(null), input = useRef(null), log = useRef(null), panel = useRef(null);
  const close = () => { chat.setOpen(false); launcher.current?.focus(); };
  useEffect(() => {
    if (!chat.open) return;
    const escape = (event) => { if (event.key === 'Escape') { event.preventDefault(); close(); } };
    document.addEventListener('keydown', escape);
    panel.current?.focus();
    return () => document.removeEventListener('keydown', escape);
  }, [chat.open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat.open, chat.messages, chat.pending, chat.error]);
  useEffect(() => {
    if (chat.open && !chat.loading && !chat.busy && chat.configured) input.current?.focus();
  }, [chat.open, chat.loading, chat.busy, chat.configured]);

  return <div className="chat-widget">
    {chat.open && <section className="chat-panel" id="recars-chat" role="dialog" aria-modal="false" aria-labelledby="chat-title" ref={panel} tabIndex={-1}>
      <header className="chat-header">
        <span className="chat-avatar"><Icon name="chat" size={23} /></span>
        <div><h2 id="chat-title">ReCars hỗ trợ bạn</h2><p>Trợ lý AI · Tìm xe & tư vấn thuê</p></div>
        <button className="chat-icon-button" type="button" aria-label="Đóng khung chat" onClick={close}><span aria-hidden="true">×</span></button>
      </header>
      <div className="chat-toolbar"><Link to="/contact" onClick={close}>Liên hệ ReCars <Icon name="chevron" size={14} /></Link>
        <button type="button" onClick={chat.clear} disabled={chat.busy || chat.loading || !chat.messages.length}>Xóa trò chuyện</button></div>
      <div className="chat-messages" ref={log} role="log" aria-label="Nội dung trò chuyện" aria-live="polite" aria-relevant="additions" aria-busy={chat.busy}>
        <div className="chat-message assistant"><span className="chat-speaker">ReCars AI</span>
          <p>Chào bạn! Mình có thể giúp tìm xe, dự tính chi phí và giải thích thủ tục thuê. Bạn đang cần hỗ trợ gì?</p></div>
        {!chat.messages.length && <div className="chat-suggestions">{suggestions.map(([label, message]) =>
          <button type="button" key={label} onClick={() => chat.send(message)} disabled={chat.busy || chat.loading || !chat.configured}>{label}<Icon name="chevron" size={14} /></button>)}</div>}
        {chat.loading && <p className="chat-status" role="status">Đang tải trò chuyện…</p>}
        {chat.messages.map((message) => <div className={`chat-message ${message.role}`} key={message.id}>
          <span className="chat-speaker">{message.role === 'user' ? 'Bạn' : 'ReCars AI'}</span>
          <p>{message.role === 'assistant' ? <ChatText text={message.text} /> : message.text}</p>
          {message.cars?.length > 0 && <CarSuggestions cars={message.cars} close={close} />}
          {message.estimate && <Estimate cost={message.estimate} />}
        </div>)}
        {chat.pending && <div className="chat-message user"><span className="chat-speaker">Bạn</span><p>{chat.pending}</p></div>}
        {chat.pending && <p className="chat-status" role="status"><span className="chat-typing" aria-hidden="true">•••</span> ReCars đang trả lời…</p>}
        {chat.configured === false && <div className="chat-notice">Trợ lý AI chưa sẵn sàng. Bạn có thể <Link to="/cars" onClick={close}>xem danh sách xe</Link> hoặc <Link to="/contact" onClick={close}>liên hệ ReCars</Link> để được hỗ trợ.
          <button type="button" onClick={chat.load} disabled={chat.loading}>Kiểm tra lại</button></div>}
        {chat.error && <div className="chat-error" role="alert"><p>{chat.error}</p>
          {chat.configured === null && <button type="button" onClick={chat.load}>Thử kết nối lại</button>}</div>}
      </div>
      <form className="chat-compose" onSubmit={(event) => { event.preventDefault(); chat.send(); }}>
        <label className="sr-only" htmlFor="chat-draft">Tin nhắn cho ReCars AI</label>
        <textarea id="chat-draft" ref={input} value={chat.draft} onChange={(event) => chat.setDraft(event.target.value)} maxLength={2000} rows={2}
          placeholder="Bạn muốn thuê xe như thế nào?" disabled={chat.busy || chat.loading || !chat.configured}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); chat.send(); } }} />
        <button type="submit" aria-label="Gửi tin nhắn" disabled={chat.busy || chat.loading || !chat.configured || !chat.draft.trim()}><Icon name="send" size={20} /></button>
      </form>
      <p className="chat-privacy">Chỉ tư vấn thông tin công khai. Không gửi thông tin cá nhân, giấy tờ hoặc ảnh bằng lái.</p>
    </section>}
    <button ref={launcher} type="button" className="chat-launcher" aria-label={chat.open ? 'Đóng trợ lý ReCars' : 'Mở trợ lý ReCars'} aria-expanded={chat.open} aria-controls="recars-chat" onClick={() => chat.open ? close() : chat.setOpen(true)}>
      <Icon name="chat" size={23} /><span>{chat.open ? 'Đóng chat' : 'Chat với ReCars'}</span>
    </button>
  </div>;
}
