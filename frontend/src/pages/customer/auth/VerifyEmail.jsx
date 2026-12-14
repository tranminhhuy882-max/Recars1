import { Button, Field, Link } from '../../../components/common/UI';
import useVerifyEmail from './useVerifyEmail';

// JSX chỉ hiển thị; chức năng nằm trong hook, định dạng nằm trong CSS riêng.
export default function VerifyEmail({ params }) {
  const { valid, email, code, changeCode, error, message, busy, seconds, submit, resend } = useVerifyEmail({ params });
  return (
    <div className="container page verification-page">
      <section className="panel verification-panel">
        <span className="eyebrow">HOÀN TẤT ĐĂNG KÝ RECARS</span>
        <h1>Xác minh email</h1>
        {!valid ? (
          <>
            <p>Chưa có yêu cầu xác minh trên trình duyệt này. Hãy đăng ký để nhận mã qua email.</p>
            <Link to="/register" className="btn full">Đăng ký tài khoản</Link>
          </>
        ) : (
          <>
            <p>Nhập mã 6 số được gửi đến <strong className="verification-email">{email || 'email đã đăng ký'}</strong>.</p>
            <p className="muted">Mã có hiệu lực trong 10 phút. Kiểm tra cả thư mục Spam (thư rác) nếu chưa thấy email.</p>
            <form onSubmit={submit}>
              <Field label="Mã xác minh">
                <input
                  className="verification-code" name="code" aria-label="Mã xác minh 6 số"
                  type="text" inputMode="numeric" autoComplete="one-time-code"
                  pattern="[0-9]{6}" minLength={6} maxLength={6} required
                  value={code} onChange={changeCode} readOnly={Boolean(busy)}
                  placeholder="000000" autoFocus
                />
              </Field>
              {error && <p className="error" role="alert">{error}</p>}
              {message && <p role="status">{message}</p>}
              <Button className="full" disabled={Boolean(busy) || code.length !== 6}>
                {busy === 'verify' ? 'Đang xác minh…' : 'Xác minh email'}
              </Button>
            </form>
            <div className="verification-resend">
              <p className="muted">Bạn chưa nhận được mã?</p>
              <button type="button" className="btn ghost full" onClick={resend} disabled={Boolean(busy) || seconds > 0}>
                {busy === 'resend' ? 'Đang gửi…' : seconds > 0 ? `Gửi lại mã sau ${seconds} giây` : 'Gửi lại mã'}
              </button>
            </div>
            <p className="auth-switch"><Link to="/register" className="text-link">Nhập sai email? Đăng ký lại</Link></p>
          </>
        )}
        <p className="auth-switch"><Link to="/login" className="text-link">Về trang đăng nhập</Link></p>
      </section>
    </div>
  );
}
