import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

export default function useChat() {
  const { data } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [configured, setConfigured] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const sequence = useRef(0);
  const controller = useRef(null);
  const loaded = useRef(false);
  const retry = useRef(null);
  const sending = useRef(false);
  const identity = data.user?.id || 'guest';

  useEffect(() => {
    sequence.current++;
    controller.current?.abort();
    loaded.current = false; retry.current = null; sending.current = false;
    setMessages([]); setDraft(''); setPending(''); setBusy(false); setLoading(false); setError(''); setConfigured(null);
    return () => { sequence.current++; controller.current?.abort(); };
  }, [identity]);

  const load = async () => {
    if (sending.current) return;
    const current = ++sequence.current;
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    setLoading(true); setError('');
    try {
      const result = await api('/chat', { signal: request.signal });
      if (sequence.current !== current) return;
      setMessages(result.messages); setConfigured(result.configured); loaded.current = true;
    } catch (err) { if (sequence.current === current) setError(err.message); }
    finally { if (sequence.current === current) setLoading(false); }
  };
  useEffect(() => {
    if (open && !loaded.current) load();
  }, [open, identity]);

  const send = async (value = draft) => {
    const text = value.trim();
    if (!text || text.length > 2000 || sending.current || loading || !configured) return;
    sending.current = true;
    const current = ++sequence.current;
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    const requestId = retry.current?.text === text ? retry.current.id : crypto.randomUUID();
    retry.current = { text, id: requestId };
    setBusy(true); setPending(text); setDraft(''); setError('');
    try {
      const result = await api('/chat', { method: 'POST', body: { message: text, requestId }, signal: request.signal, timeout: 50000 });
      if (sequence.current !== current) return;
      setMessages(result.messages); setConfigured(result.configured); retry.current = null;
    } catch (err) {
      if (sequence.current === current) { setError(err.message); setDraft(text); }
    } finally {
      if (sequence.current === current) { setBusy(false); setPending(''); sending.current = false; }
    }
  };

  const clear = async () => {
    if (sending.current || loading) return;
    sending.current = true;
    const current = ++sequence.current;
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    setBusy(true); setError('');
    try {
      const result = await api('/chat', { method: 'DELETE', signal: request.signal });
      if (sequence.current !== current) return;
      setMessages(result.messages); setConfigured(result.configured); setDraft(''); retry.current = null;
    } catch (err) { if (sequence.current === current) setError(err.message); }
    finally { if (sequence.current === current) { setBusy(false); sending.current = false; } }
  };
  return { open, setOpen, messages, draft, setDraft, configured, loading, busy, error, pending, send, clear, load };
}
