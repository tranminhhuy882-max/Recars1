import { useEffect, useRef, useState } from 'react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { navigate } from '../../../hooks/useLocation';

const STORAGE_KEY = 'recars.pendingRegistration';

function storedRegistration() {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null'); }
  catch { return null; }
}

export function rememberRegistration(data, next = '') {
  // Chỉ lưu thông tin yêu cầu; không lưu mật khẩu hay mã xác minh vào trình duyệt.
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      verificationId: data.verificationId, email: data.email, nextSendAt: data.nextSendAt, next,
    }));
  } catch { /* URL vẫn cho phép tiếp tục khi trình duyệt chặn sessionStorage. */ }
}

export default function useVerifyEmail({ params }) {
  const { notify } = useApp();
  const [initial] = useState(() => {
    const stored = storedRegistration();
    const id = params.get('id') || stored?.verificationId || '';
    const matching = stored?.verificationId === id ? stored : null;
    return {
      verificationId: id,
      email: params.get('email') || matching?.email || '',
      next: params.get('next') || matching?.next || '',
      nextSendAt: matching?.nextSendAt || new Date(Date.now() + 60000).toISOString(),
    };
  });
  const valid = /^[a-f0-9]{64}$/.test(initial.verificationId);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [nextSendAt, setNextSendAt] = useState(initial.nextSendAt);
  const [now, setNow] = useState(Date.now());
  const lock = useRef(false);
  const seconds = Math.max(0, Math.ceil((Date.parse(nextSendAt) - now) / 1000)) || 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const changeCode = (event) => {
    setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (lock.current || !valid) return;
    if (!/^\d{6}$/.test(code)) return setError('Vui lòng nhập đủ 6 chữ số.');
    lock.current = true;
    setBusy('verify'); setError(''); setMessage('');
    try {
      const result = await api('/auth/verify-email', {
        method: 'POST', body: { verificationId: initial.verificationId, code },
      });
      try {
        if (storedRegistration()?.verificationId === initial.verificationId)
          sessionStorage.removeItem(STORAGE_KEY);
      } catch { /* Không phụ thuộc quyền truy cập bộ nhớ trình duyệt. */ }
      notify(result.message);
      const query = new URLSearchParams({ email: result.email });
      if (initial.next.startsWith('/') && !initial.next.startsWith('//')) query.set('next', initial.next);
      navigate(`/login?${query}`);
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false; setBusy('');
    }
  };

  const resend = async () => {
    if (lock.current || seconds > 0 || !valid) return;
    lock.current = true;
    setBusy('resend'); setError(''); setMessage('');
    try {
      const result = await api('/auth/resend-verification', {
        method: 'POST', body: { verificationId: initial.verificationId },
      });
      rememberRegistration(result, initial.next);
      setNextSendAt(result.nextSendAt); setNow(Date.now()); setCode('');
      setMessage('Đã gửi mã mới. Chỉ mã trong email mới nhất còn hiệu lực.');
    } catch (err) {
      // Tránh lặp nút gửi khi thời gian trên máy khác thời gian server.
      if (err.status === 429 || err.status === 503) {
        const retryAt = new Date(Date.now() + 60000).toISOString();
        setNextSendAt(retryAt); setNow(Date.now());
        rememberRegistration({ ...initial, nextSendAt: retryAt }, initial.next);
      }
      setError(err.message);
    } finally {
      lock.current = false; setBusy('');
    }
  };

  return { valid, email: initial.email, code, changeCode, error, message, busy, seconds, submit, resend };
}
