import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { calculate, today, dateAfter } from '../../../utils/booking';
import { navigate } from '../../../hooks/useLocation';
import { api } from '../../../services/api';

// Bảng giá trên frontend là dự tính; backend tính lại theo giá xe trong MongoDB.
export default function useBooking({ id, params }) {
  // Lấy dữ liệu chung, hàm tạo bản ghi và hàm hiện thông báo.
  const { data, add, notify } = useApp();
  // Tìm xe đang hoạt động có mã trùng id trên URL.
  const car = data.cars.find((item) => item.id === id && item.active);
  // Lấy ngày từ URL; nếu chưa có thì đặt ngày nhận sau 1 ngày, trả sau 3 ngày.
  const [start, setStart] = useState(params.get('start') || dateAfter(today(), 1));
  const [end, setEnd] = useState(params.get('end') || dateAfter(today(), 3));
  // Chọn hình thức thuê mà xe hỗ trợ; self là tự lái, driver là có tài xế.
  const [mode, setMode] = useState(
    car?.modes.includes(params.get('mode')) ? params.get('mode') : car?.modes[0] || 'self',
  );
  const [receiveMethod, setReceiveMethod] = useState('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const deliveryAddressManual = useRef(false);
  const [deliveryPoint, setDeliveryPoint] = useState(null);
  const [deliveryAddressConfirmed, setDeliveryAddressConfirmed] = useState(false);
  const [deliveryQuote, setDeliveryQuote] = useState(null);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [licenseFront, setLicenseFront] = useState(null);
  const [licenseBack, setLicenseBack] = useState(null);
  const [licenseError, setLicenseError] = useState('');
  const quoteSequence = useRef(0);
  const quoteController = useRef(null);
  // error giữ thông báo lỗi; busy khóa nút trong lúc đang gửi yêu cầu.
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const validDeliveryAddress = deliveryAddress.trim().length >= 10 && deliveryAddress.length <= 300;
  const clearQuote = () => {
    quoteSequence.current += 1;
    quoteController.current?.abort();
    setDeliveryQuote(null);
    setDeliveryAddressConfirmed(false);
    setQuoteBusy(false);
    setQuoteError('');
    setError('');
  };
  const changeDeliveryAddress = (value) => {
    clearQuote();
    deliveryAddressManual.current = true;
    setDeliveryAddress(value);
  };
  const changeDeliveryPoint = (value) => {
    clearQuote();
    if (!deliveryAddressManual.current) setDeliveryAddress('');
    setDeliveryPoint(value ? {
      latitude: Math.round(value.latitude * 1e6) / 1e6,
      longitude: Math.round(value.longitude * 1e6) / 1e6,
    } : null);
  };
  const suggestDeliveryAddress = (value) => setDeliveryAddress((current) => current.trim() ? current : value.slice(0, 300));
  const changeReceiveMethod = (value) => {
    clearQuote();
    setReceiveMethod(value);
  };
  const changeMode = (value) => {
    clearQuote();
    setMode(value);
    setDeliveryPoint(null);
    setLicenseError('');
    if (value === 'driver') { setLicenseFront(null); setLicenseBack(null); }
  };
  const changeLicensePhoto = (side, file) => {
    const update = side === 'front' ? setLicenseFront : setLicenseBack;
    setLicenseError('');
    setError('');
    if (!file) { update(null); return true; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size === 0) {
      update(null);
      setLicenseError('Vui lòng chọn ảnh JPG, PNG hoặc WebP hợp lệ.');
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      update(null);
      setLicenseError('Mỗi ảnh bằng lái không được lớn hơn 5MB.');
      return false;
    }
    update(file);
    return true;
  };
  useEffect(() => () => {
    quoteSequence.current += 1;
    quoteController.current?.abort();
  }, []);
  useEffect(() => {
    if (!deliveryQuote) return;
    const expire = () => {
      setDeliveryQuote(null);
      setDeliveryAddressConfirmed(false);
      setQuoteError('Báo phí đã hết hạn. Vui lòng tính và xác nhận lại phí giao xe.');
    };
    const remaining = Date.parse(deliveryQuote.expiresAt) - Date.now();
    if (remaining <= 0) { expire(); return; }
    const timer = setTimeout(expire, remaining);
    return () => clearTimeout(timer);
  }, [deliveryQuote]);

  const calculateDelivery = async () => {
    if (mode !== 'self' || !validDeliveryAddress || !deliveryPoint || receiveMethod !== 'delivery' || busy) return;
    clearQuote();
    const request = ++quoteSequence.current;
    const controller = new AbortController();
    quoteController.current = controller;
    setQuoteBusy(true);
    try {
      const result = await api('/delivery/quote', {
        method: 'POST', signal: controller.signal, timeout: 45000,
        body: { address: deliveryAddress.trim(), deliveryPoint },
      });
      if (request !== quoteSequence.current) return;
      setDeliveryQuote(result);
    } catch (err) {
      if (request === quoteSequence.current) {
        setQuoteError(err.message);
      }
    } finally {
      if (request === quoteSequence.current) setQuoteBusy(false);
    }
  };
  // Dự tính chi phí để khách xem trước; backend sẽ tự tính lại khi tạo đơn.
  const cost = {
    ...calculate(car?.price || 0, start, end, mode, mode === 'self' ? deliveryQuote?.deliveryFee || 0 : 0),
    receiveMethod: mode === 'driver' ? 'delivery' : receiveMethod,
    deliveryFee: mode === 'self' && receiveMethod === 'delivery' ? deliveryQuote?.deliveryFee ?? null : 0,
    deliveryDistanceMeters: mode === 'self' ? deliveryQuote?.distanceMeters : null,
    deliveryFeePending: mode === 'self' && receiveMethod === 'delivery' && !deliveryQuote,
  };

  const submit = async (event) => {
    // Ngăn trình duyệt tải lại trang và đọc các ô có thuộc tính name trong form.
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    delete values.licenseFront;
    delete values.licenseBack;
    // Ngày sai thì báo lỗi ngay trên màn hình và dừng gửi đơn.
    if (!cost.days || start < today())
      return setError('Ngày nhận phải từ hôm nay và ngày trả phải sau ngày nhận.');
    if (mode === 'driver' && !validDeliveryAddress)
      return setError('Vui lòng nhập địa chỉ đón cụ thể để tài xế đến nhận khách.');
    if (mode === 'self' && (!licenseFront || !licenseBack))
      return setLicenseError('Vui lòng chụp hoặc tải đủ mặt trước và mặt sau bằng lái xe.');
    if (mode === 'self' && receiveMethod === 'delivery' && (!validDeliveryAddress || !deliveryPoint || !deliveryQuote || quoteBusy ||
        !deliveryAddressConfirmed || Date.parse(deliveryQuote.expiresAt) <= Date.now()))
      return setError('Vui lòng tính phí và xác nhận địa chỉ giao xe trước khi đặt xe.');
    // Bắt đầu gửi: khóa nút đặt xe và xóa thông báo lỗi cũ.
    setBusy(true);
    setError('');
    try {
      // add gọi API tạo đơn; ...values lấy các thông tin khách vừa nhập.
      const payload = {
        ...values, carId: id, start, end, mode,
        receiveMethod: mode === 'driver' ? 'delivery' : receiveMethod,
        location: mode === 'driver' || receiveMethod === 'delivery' ? deliveryAddress.trim() : values.location,
        deliveryAddressConfirmed: mode === 'self' && receiveMethod === 'delivery' && deliveryAddressConfirmed,
        ...(mode === 'self' && receiveMethod === 'delivery'
          ? { deliveryQuoteId: deliveryQuote.id, deliveryPoint: JSON.stringify(deliveryPoint) } : {}),
      };
      let body = payload;
      if (mode === 'self') {
        body = new FormData();
        for (const [key, value] of Object.entries(payload)) body.append(key, String(value));
        body.append('licenseFront', licenseFront);
        body.append('licenseBack', licenseBack);
      }
      const order = await add('bookings', body);
      notify('Đã tạo đơn. Bạn có tối đa 4 giờ để thanh toán cọc.');
      // Tạo thành công thì mở trang thanh toán theo mã đơn backend trả về.
      navigate(`/payment/${order.id}`);
    } catch (err) {
      if (err.code === 'DELIVERY_QUOTE_EXPIRED') clearQuote();
      // Nếu API báo lỗi hoặc mất kết nối, hiện nội dung lỗi cho khách.
      setError(err.message);
    } finally {
      // Dù thành công hay thất bại, kết thúc trạng thái đang gửi.
      setBusy(false);
    }
  };
  // Cung cấp các giá trị và hàm để Booking.jsx nối vào form.
  return {
    data, car, start, setStart, end, setEnd, mode, setMode: changeMode, error, busy, cost, submit,
    receiveMethod, changeReceiveMethod, deliveryAddress, changeDeliveryAddress,
    deliveryAddressConfirmed, validDeliveryAddress,
    deliveryQuote, quoteBusy, quoteError, calculateDelivery,
    deliveryPoint, changeDeliveryPoint, suggestDeliveryAddress,
    licenseFront, licenseBack, licenseError, changeLicensePhoto,
    confirmDeliveryAddress: () => {
      if (validDeliveryAddress && deliveryPoint && deliveryQuote && !quoteBusy && Date.parse(deliveryQuote.expiresAt) > Date.now()) {
        setDeliveryAddressConfirmed(true);
        setError('');
      }
    },
  };
}
