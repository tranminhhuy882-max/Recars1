import { useSyncExternalStore } from 'react';

const storageKey = 'recars-theme';
const changeEvent = 'recars-theme-change';
const getTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

function subscribe(onChange) {
  const onStorage = (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    document.documentElement.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light';
    onChange();
  };
  window.addEventListener(changeEvent, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

// Màu được dùng chung giữa các nút, giữ khi đổi trang và đồng bộ giữa các tab.
export default function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light');
  const toggleTheme = () => {
    const nextTheme = getTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nextTheme;
    try {
      localStorage.setItem(storageKey, nextTheme);
    } catch {
      // Đổi màu vẫn hoạt động trong phiên khi không thể lưu lựa chọn.
    }
    window.dispatchEvent(new Event(changeEvent));
  };
  return { theme, toggleTheme };
}
