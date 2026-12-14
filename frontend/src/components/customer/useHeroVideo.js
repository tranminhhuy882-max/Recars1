import { useEffect, useRef, useState } from 'react';

// Tách xử lý video khỏi JSX; tôn trọng lựa chọn giảm chuyển động và dừng khi ẩn tab.
export default function useHeroVideo() {
  const videoRef = useRef(null);
  const [requested, setRequested] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => { if (preference.matches) setRequested(false); };
    preference.addEventListener('change', change);
    return () => preference.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || failed) return;
    const update = () => {
      if (!requested || document.hidden) video.pause();
      else {
        video.muted = true;
        // Trình duyệt chặn tự phát vẫn giữ ảnh và cho phép bấm Phát video.
        video.play().catch(() => setPlaying(false));
      }
    };
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [requested, failed]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video || failed) return;
    if (video.paused) {
      setRequested(true);
      video.muted = true;
      video.play().catch(() => setPlaying(false));
    } else {
      setRequested(false);
      video.pause();
    }
  };

  return {
    videoRef, playing, ready, failed, toggle,
    onReady: () => setReady(true),
    onPlaying: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onError: () => { setFailed(true); setPlaying(false); },
  };
}
