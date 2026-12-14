import { useEffect, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { api } from '../../../services/api';
import { navigate } from '../../../hooks/useLocation';
import { rememberRegistration } from './useVerifyEmail';

const RESET_STORAGE_KEY = 'recars.pendingReset';

function readPendingReset() {
  try { return JSON.parse(sessionStorage.getItem(RESET_STORAGE_KEY) || 'null'); }
  catch { return null; }
}

function savePendingReset(data) {
  try {
    sessionStorage.setItem(RESET_STORAGE_KEY, JSON.stringify({
      email: data.email, nextSendAt: data.nextSendAt,
    }));
  } catch { /* Bỏ qua khi trình duyệt chặn sessionStorage. */ }
}

function clearPendingReset() {
  try { sessionStorage.removeItem(RESET_STORAGE_KEY); } catch { /* Bỏ qua */ }
}

// Xác thực thật do backend xử lý; frontend không lưu hoặc kiểm tra mật khẩu thay server.
export default function useAuth({ type, params }) {
  // show bật/tắt xem mật khẩu; error giữ lỗi; busy khóa nút trong lúc gửi API.
  const { refresh, notify } = useApp();
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  // Một form dùng cho nhiều trang: các cờ này cho biết đang xử lý trang nào.
  const register = type === 'register',
    forgot = type === 'forgot-password',
    reset = type === 'reset-password';

  const pendingReset = reset ? readPendingReset() : null;
  const initialEmail = params.get('email') || pendingReset?.email || '';
  const [resetEmail, setResetEmail] = useState(initialEmail);
  const [nextSendAt, setNextSendAt] = useState(
    () => pendingReset?.nextSendAt || new Date(0).toISOString(),
  );
  const [now, setNow] = useState(Date.now());
  const resendSeconds = Math.max(0, Math.ceil((Date.parse(nextSendAt) - now) / 1000)) || 0;

  useEffect(() => {
    if (!reset) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [reset]);

  const changeOtpCode = (event) => {
    setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6));
    setError('');
  };

  const resendResetOtp = async () => {
    if (resendBusy || busy || resendSeconds > 0) return;
    const email = resetEmail.trim().toLowerCase();
    if (!email) return setError('Vui lòng nhập email để nhận lại mã OTP.');
    setResendBusy(true);
    setError('');
    try {
      const result = await api('/auth/forgot-password', { method: 'POST', body: { email } });
      savePendingReset(result);
      setNextSendAt(result.nextSendAt || new Date(Date.now() + 60000).toISOString());
      setNow(Date.now());
      setOtpCode('');
      notify(result.message);
    } catch (err) {
      if (err.status === 429) {
        const retryAt = new Date(Date.now() + 60000).toISOString();
        setNextSendAt(retryAt);
        setNow(Date.now());
      }
      setError(err.message);
    } finally {
      setResendBusy(false);
    }
  };

  const submit = async (event) => {
    // Ngăn tải lại trang, đọc form rồi kiểm tra mật khẩu xác nhận nếu cần.
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    if ((register || reset) && values.password !== values.confirm)
      return setError('Mật khẩu xác nhận chưa trùng khớp.');
    if (reset && !/^\d{6}$/.test(otpCode))
      return setError('Vui lòng nhập đủ 6 chữ số OTP.');
    setBusy(true);
    try {
      if (forgot) {
        // Yêu cầu backend gửi mã OTP 6 số qua email để đặt lại mật khẩu.
        const result = await api('/auth/forgot-password', { method: 'POST', body: values });
        savePendingReset(result);
        notify(result.message);
        navigate(`/reset-password?${new URLSearchParams({ email: result.email || values.email })}`);
      } else if (reset) {
        // Gửi email, mã OTP 6 số và mật khẩu mới để đặt lại mật khẩu.
        const email = (values.email || resetEmail).trim().toLowerCase();
        const result = await api('/auth/reset-password', {
          method: 'POST',
          body: { email, code: otpCode, password: values.password, confirm: values.confirm },
        });
        clearPendingReset();
        notify(result.message);
        navigate(`/login?${new URLSearchParams({ email })}`);
      } else if (register) {
        const result = await api('/auth/register', { method: 'POST', body: values });
        const next = params.get('next') || '';
        if (result.verificationRequired) {
          rememberRegistration(result, next);
          const query = new URLSearchParams({ id: result.verificationId, email: result.email });
          if (next.startsWith('/') && !next.startsWith('//')) query.set('next', next);
          navigate(`/verify-email?${query}`);
          notify(result.message);
        } else {
          const query = new URLSearchParams({ email: values.email });
          if (next.startsWith('/') && !next.startsWith('//')) query.set('next', next);
          navigate(`/login?${query}`);
          notify(result.message);
        }
      } else {
        // Đăng ký/đăng nhập; backend cấp cookie rồi frontend tải lại tài khoản.
        await api('/auth/login', { method: 'POST', body: values });
        const fresh = await refresh();
        // Ưu tiên trang khách muốn quay lại; nếu không có thì đến Admin/tài khoản.
        const next = params.get('next');
        navigate(
          next?.startsWith('/') && !next.startsWith('//')
            ? next
            : fresh.user?.role === 'admin'
              ? '/admin'
              : '/account',
        );
        notify('Đăng nhập thành công.');
      }
    } catch (err) {
      // Hiện thông báo từ API ngay trên form.
      setError(err.message);
    } finally {
      // Cho phép thao tác lại sau khi yêu cầu đã kết thúc.
      setBusy(false);
    }
  };
  // Auth.jsx nhận các cờ, trạng thái và hàm gửi form ở đây.
  return {
    show, setShow, error, busy, resendBusy, register, forgot, reset,
    otpCode, changeOtpCode, resetEmail, setResetEmail, resendSeconds, resendResetOtp, submit,
  };
}
