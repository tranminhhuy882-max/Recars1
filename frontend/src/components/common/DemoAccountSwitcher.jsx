import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export default function DemoAccountSwitcher() {
  const { data, refresh, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [switchingId, setSwitchingId] = useState('');
  const [error, setError] = useState('');
  const [disabled, setDisabled] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleMenu = async () => {
    const next = !open;
    setOpen(next);
    if (!next || accounts.length > 0) return;
    setLoading(true);
    setError('');
    try {
      const list = await api('/auth/demo-accounts');
      setAccounts(Array.isArray(list) ? list : []);
    } catch (err) {
      if (err.status === 404) setDisabled(true);
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const switchTo = async (account) => {
    if (switchingId) return;
    setSwitchingId(account._id);
    setError('');
    try {
      await api('/auth/demo-switch', { method: 'POST', body: { userId: account._id } });
      await refresh();
      setOpen(false);
      notify(`Đã chuyển sang tài khoản ${account.name}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSwitchingId('');
    }
  };

  if (disabled) return null;

  return (
    <div className="demo-switcher" ref={containerRef}>
      <button
        type="button"
        className="demo-switcher-trigger"
        onClick={toggleMenu}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Chuyển nhanh tài khoản (Demo)"
      >
        <span aria-hidden="true">⇄</span>
        <span>Đổi TK</span>
      </button>

      {open && (
        <div className="demo-switcher-menu" role="menu" aria-label="Chuyển nhanh tài khoản">
          <div className="demo-switcher-head">
            <strong>Chuyển nhanh tài khoản (Demo)</strong>
            <span>Chọn tài khoản để đổi phiên ngay</span>
          </div>
          {loading && <p className="demo-switcher-empty">Đang tải danh sách…</p>}
          {error && <p className="demo-switcher-error" role="alert">{error}</p>}
          {!loading && !error && accounts.length === 0 && (
            <p className="demo-switcher-empty">Chưa có tài khoản hoạt động.</p>
          )}
          <div className="demo-switcher-list">
            {accounts.map((account) => {
              const current = data.user?._id === account._id || data.user?.id === account._id;
              const badge = account.role === 'admin' ? 'AD' : 'KH';
              return (
                <button
                  key={account._id}
                  type="button"
                  role="menuitem"
                  className={current ? 'demo-switcher-item active' : 'demo-switcher-item'}
                  disabled={Boolean(switchingId)}
                  onClick={() => switchTo(account)}
                >
                  <span className="demo-switcher-info">
                    <strong>{account.name}</strong>
                    <small>{account.email}</small>
                  </span>
                  <span className={account.role === 'admin' ? 'demo-role-badge admin' : 'demo-role-badge'}>
                    {switchingId === account._id ? '…' : badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
