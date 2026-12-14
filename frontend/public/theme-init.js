// Áp dụng màu đã lưu trước khi trang hiển thị để tránh chớp nền sáng.
(() => {
  let theme = 'light';
  try {
    if (localStorage.getItem('recars-theme') === 'dark') theme = 'dark';
  } catch {
    // Vẫn dùng được giao diện khi trình duyệt chặn bộ nhớ cục bộ.
  }
  document.documentElement.dataset.theme = theme;
})();
