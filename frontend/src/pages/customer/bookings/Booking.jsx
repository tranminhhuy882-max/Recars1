import { carImageUrl } from '../../../services/api';
import { Button, Empty, Field, Link, PageTitle } from '../../../components/common/UI';
import CostSummary from '../../../components/customer/CostSummary';
import LicenseUpload from '../../../components/customer/LicenseUpload';
import { today, dateAfter, money, shortDate, getCarAvailabilityInfo } from '../../../utils/booking';
import useBooking from './useBooking';
import DeliveryMap from '../../../components/customer/DeliveryMap';
import { DELIVERY_ORIGIN, FREE_DELIVERY_WARDS } from '../../../../../shared/delivery.mjs';

// Đơn được tạo sau khi kiểm tra lại ngày thuê và xung đột giữ xe.

export default function Booking({ id, params }) {
  // Nhận dữ liệu và hàm xử lý từ hook, bên dưới chỉ dựng giao diện.
  const {
    data, car, start, setStart, end, setEnd, mode, setMode, error, busy, cost, submit,
    receiveMethod, changeReceiveMethod, deliveryAddress, changeDeliveryAddress,
    deliveryAddressConfirmed, validDeliveryAddress, confirmDeliveryAddress,
    deliveryQuote, quoteBusy, quoteError, calculateDelivery,
    deliveryPoint, changeDeliveryPoint, suggestDeliveryAddress,
    licenseFront, licenseBack, licenseError, changeLicensePhoto,
  } = useBooking({ id, params });
  // Xe bị ẩn hoặc không tồn tại thì hướng khách về trang chọn xe.
  if (!car)
    return (
      <Empty title="Xe không còn khả dụng">
        <Link to="/cars" className="btn">
          Chọn xe khác
        </Link>
      </Empty>
    );
  // Chưa đăng nhập thì hiện nút đăng nhập, giữ lại đường dẫn đặt xe để quay về.
  if (!data.user)
    return (
      <div className="container page">
        <Empty
          title="Đăng nhập để tiếp tục đặt xe"
          text="Đăng nhập hoặc tạo tài khoản để lưu và theo dõi đơn thuê."
        >
          <Link
            to={`/login?next=${encodeURIComponent(`/booking/${id}?${params}`)}`}
            className="btn"
          >
            Đăng nhập
          </Link>
        </Empty>
      </div>
    );

  const availabilityInfo = getCarAvailabilityInfo(data.availability, car.id, start, end);

  return (
    <div className="container page">
      {/* Hiển thị vị trí hiện tại trong quy trình đặt xe. */}
      <div className="progress-steps">
        <span className="active">Chọn xe</span>
        <span className="active">Thông tin đặt xe</span>
        <span>Thanh toán cọc</span>
      </div>
      <PageTitle
        eyebrow="HÀNH TRÌNH CỦA BẠN"
        title="Hoàn tất thông tin đặt xe"
        text="Kiểm tra lịch trình và chi phí trước khi xác nhận."
      />
      {/* Gửi form sẽ gọi submit trong useBooking.js; JSX chỉ dựng các ô nhập. */}
      <form onSubmit={submit} className="detail-layout">
        <div className="panel">
          <h2>Thông tin chuyến đi</h2>
          {availabilityInfo && (
            <div className={`booking-availability-alert ${availabilityInfo.state}`} role="status">
              <div>
                <strong>Thông báo lịch xe</strong>
                <p>{availabilityInfo.message}</p>
              </div>
              {availabilityInfo.nextFreeDate && availabilityInfo.nextFreeDate !== start && (
                <button
                  type="button"
                  className="btn outline small"
                  onClick={() => {
                    setStart(availabilityInfo.nextFreeDate);
                    setEnd(dateAfter(availabilityInfo.nextFreeDate, 1));
                  }}
                >
                  Chọn từ {shortDate(availabilityInfo.nextFreeDate)}
                </button>
              )}
            </div>
          )}
          {/* Ngày nhận/trả liên kết với start/end; đổi ô nhập sẽ cập nhật dự tính chi phí. */}
          <div className="form-grid">
            <Field
              label="Ngày nhận xe"
              type="date"
              min={today()}
              value={start}
              required
              onChange={(e) => setStart(e.target.value)}
            />
            <Field
              label="Ngày trả xe"
              type="date"
              min={dateAfter(start, 1)}
              value={end}
              required
              onChange={(e) => setEnd(e.target.value)}
            />
            <Field label="Hình thức thuê">
              <select value={mode} onChange={(e) => setMode(e.target.value)} disabled={busy}>
                {car.modes.map((m) => (
                  <option value={m} key={m}>
                    {m === 'self' ? 'Tự lái' : 'Có tài xế'}
                  </option>
                ))}
              </select>
            </Field>
            {mode === 'self' && (
              <Field label="Cách nhận xe">
                <select value={receiveMethod} onChange={(e) => changeReceiveMethod(e.target.value)} disabled={busy}>
                  <option value="pickup">Nhận tại điểm xe</option>
                  <option value="delivery">Giao xe tận nơi</option>
                </select>
              </Field>
            )}
            {mode === 'self' && receiveMethod === 'pickup' && (
              <Field
                label="Địa điểm nhận xe"
                name="location"
                defaultValue={car.location || 'Quy Nhơn'}
                required
                maxLength={150}
              />
            )}
            <Field
              label="Địa điểm trả xe"
              name="dropoff"
              defaultValue="Quy Nhơn"
              required
              maxLength={150}
            />
          </div>
          {mode === 'driver' && (
            <section className="driver-pickup" aria-labelledby="driver-pickup-title">
              <h3 id="driver-pickup-title">Địa chỉ tài xế đến đón</h3>
              <p className="small-text muted" id="driver-pickup-help">
                Tài xế mang xe đến địa chỉ của bạn. Không thu thêm phí giao xe.
              </p>
              <Field
                label="Địa chỉ đón khách" name="location" value={deliveryAddress}
                onChange={(e) => changeDeliveryAddress(e.target.value)}
                placeholder="Số nhà, tên đường, phường/xã và khu vực"
                autoComplete="street-address" aria-describedby="driver-pickup-help"
                minLength={10} maxLength={300} required disabled={busy}
              />
            </section>
          )}
          {mode === 'self' && receiveMethod === 'delivery' && (
            <section className="delivery-address" aria-labelledby="delivery-address-title">
              <h3 id="delivery-address-title">Địa chỉ giao xe</h3>
              <p className="small-text"><strong>Điểm xuất phát:</strong> {DELIVERY_ORIGIN}</p>
              <p className="muted small-text" id="delivery-address-help">
                Chọn đúng ghim nhận xe trên bản đồ, kiểm tra địa chỉ chi tiết rồi tính phí. Vùng màu xanh được miễn phí giao xe.
              </p>
              <details className="delivery-free-wards small-text">
                <summary>Xem khu vực miễn phí</summary>
                <p>Địa giới của 12 phường trước sáp nhập: {FREE_DELIVERY_WARDS.join(', ')}.</p>
              </details>
              <DeliveryMap point={deliveryPoint} onPointChange={changeDeliveryPoint} onSuggestedAddress={suggestDeliveryAddress}
                routeGeometry={deliveryQuote?.routeGeometry} disabled={busy} />
              <Field
                label="Địa chỉ nhận xe tận nơi"
                name="location"
                value={deliveryAddress}
                onChange={(e) => changeDeliveryAddress(e.target.value)}
                placeholder="Ví dụ: 12 Nguyễn Huệ, Quy Nhơn"
                autoComplete="street-address"
                aria-describedby="delivery-address-help delivery-map-help"
                minLength={10}
                maxLength={300}
                disabled={busy}
                required
              />
              <div className="delivery-address-actions">
                <Button type="button" variant="outline" onClick={calculateDelivery} disabled={!validDeliveryAddress || !deliveryPoint || quoteBusy || busy}>
                  {quoteBusy ? 'Đang tính phí giao xe…' : 'Tính phí giao xe'}
                </Button>
              </div>
              {quoteError && <p className="error" role="alert">{quoteError}</p>}
              {deliveryQuote && (
                <div className="delivery-quote" role="status">
                  <strong>Điểm giao xe bạn đã chọn</strong>
                  <p>{deliveryQuote.address}</p>
                  {deliveryQuote.locationAccuracy === 'street' && (
                    <p className="small-text">Bạn đã chọn vị trí gợi ý theo đường. Phí giao tính cho ghim này; vui lòng kiểm tra đúng nơi nhận xe.</p>
                  )}
                  {deliveryQuote.locationAccuracy === 'pin' && <p className="small-text">Phí được tính theo ghim đã chọn. Hãy đối chiếu ghim và địa chỉ chi tiết trước khi xác nhận.</p>}
                  <p>
                    {deliveryQuote.freeDelivery
                      ? `Trong vùng miễn phí · ${deliveryQuote.freeAreaName}`
                      : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(deliveryQuote.distanceMeters / 1000)} km đường ô tô một chiều · Đơn giá ${money(deliveryQuote.pricePerKm)}/km`}
                  </p>
                  <p><strong>Phí giao xe: {deliveryQuote.freeDelivery ? 'Miễn phí (0đ)' : money(deliveryQuote.deliveryFee)}</strong></p>
                  {deliveryQuote.freeDelivery && Number.isFinite(deliveryQuote.distanceMeters) && <p>{new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(deliveryQuote.distanceMeters / 1000)} km đường ô tô một chiều · Phí 0đ</p>}
                  {deliveryQuote.routeWarning && <p className="small-text">{deliveryQuote.routeWarning}</p>}
                  <small>Báo phí có hiệu lực 15 phút. Hãy kiểm tra đúng địa điểm trước khi xác nhận.</small>
                </div>
              )}
              <div className="delivery-address-actions">
                <Button
                  type="button"
                  onClick={confirmDeliveryAddress}
                  disabled={!deliveryQuote || deliveryAddressConfirmed || quoteBusy || busy}
                >
                  {deliveryAddressConfirmed ? 'Đã xác nhận địa chỉ và phí' : 'Xác nhận địa chỉ và phí giao xe'}
                </Button>
              </div>
              <p className="muted small-text" id="delivery-map-help">
                Khi sửa địa chỉ hoặc di chuyển ghim, hãy tính lại phí rồi xác nhận.
              </p>
              <p className="delivery-address-status small-text" role="status">
                {deliveryAddressConfirmed
                  ? `Địa chỉ giao xe đã xác nhận: ${deliveryAddress.trim()}`
                  : 'Vui lòng tính phí và xác nhận địa chỉ chính xác trước khi đặt xe.'}
              </p>
            </section>
          )}
          {/* Hình thức có tài xế cần thông báo phí và quy tắc Admin phân công sau cọc. */}
          {mode === 'driver' && (
            <div className="notice">
              Phí tài xế: 500.000đ/ngày. Tài xế được phân công sau khi bạn thanh toán cọc thành công.
              Phí giao xe đến địa chỉ đón là 0đ.
            </div>
          )}
          {mode === 'self' && (
            <LicenseUpload
              front={licenseFront} back={licenseBack} onChange={changeLicensePhoto}
              disabled={busy} error={licenseError}
            />
          )}
          {/* Điền sẵn thông tin tài khoản; khách có thể sửa liên hệ riêng cho đơn này. */}
          <h2>Thông tin người thuê</h2>
          <div className="form-grid">
            <Field
              label="Họ và tên"
              name="name"
              defaultValue={data.user.name}
              required
              maxLength={80}
            />
            <Field
              label="Số điện thoại"
              name="phone"
              defaultValue={data.user.phone}
              type="tel"
              pattern="0[0-9]{9}"
              title="Số điện thoại gồm 10 chữ số, bắt đầu bằng 0"
              required
            />
          </div>
          <Field label="Ghi chú">
            <textarea
              name="note"
              placeholder="Thời gian nhận xe, yêu cầu hỗ trợ…"
              rows={3}
              maxLength={500}
            />
          </Field>
          {/* required buộc khách đồng ý chính sách trước khi gửi form. */}
          <label className="checkbox">
            <input type="checkbox" required />
            Tôi đã đọc và đồng ý với{' '}
            <Link to="/policy" className="text-link">
              chính sách thuê xe
            </Link>
            .
          </label>
          {/* Chỉ hiện đoạn này khi hook trả về thông báo lỗi. */}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
        {/* Cột tóm tắt xe, chi phí dự tính và nút xác nhận đặt xe. */}
        <aside className="panel booking-aside">
          <img className="summary-photo" src={carImageUrl(car.image)} alt={car.name} />
          <h2>{car.name}</h2>
          <p className="muted">
            {car.seats} chỗ · {car.gear}
          </p>
          <CostSummary cost={cost} />
          <Button className="full" disabled={cost.days <= 0 || busy || quoteBusy}>
            {busy ? 'Đang tạo đơn…' : 'Xác nhận đặt xe'}
          </Button>
          <p className="small-text muted">
            Bạn có 4 giờ để thanh toán tiền cọc. Đơn chưa cọc sẽ tự hết hạn.
          </p>
        </aside>
      </form>
    </div>
  );
}
