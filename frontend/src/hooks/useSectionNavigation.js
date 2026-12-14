import { useEffect, useRef, useState } from 'react';

// Theo dõi vị trí các khu vực trang chủ, không thay URL khi người dùng cuộn.
export default function useSectionNavigation(path) {
  const headerRef = useRef(null);
  const [activeSection, setActiveSection] = useState('/');

  useEffect(() => {
    if (path !== '/') return;
    const sections = [...document.querySelectorAll('[data-nav-section]')];
    let frame = 0;
    const update = () => {
      frame = 0;
      const headerHeight = headerRef.current?.offsetHeight || 0;
      const readingLine = headerHeight + Math.min(120, window.innerHeight * 0.2);
      let current = '/';
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= readingLine) {
          current = section.dataset.navSection;
        }
      }
      // Chân trang có thể thấp hơn màn hình, nên vẫn đánh dấu khi đã cuộn tới cuối.
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (atBottom && sections.length) current = sections.at(-1).dataset.navSection;
      setActiveSection(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);
    for (const element of [document.querySelector('main'), headerRef.current, ...sections]) {
      if (element) observer.observe(element);
    }
    update();
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [path]);

  const scrollToSection = (event, to) => {
    // Giữ cách mở trang riêng/tab mới khi dùng phím bổ trợ hoặc ở ngoài trang chủ.
    if (path !== '/' || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = [...document.querySelectorAll('[data-nav-section]')]
      .find((section) => section.dataset.navSection === to);
    if (!target) return;
    event.preventDefault();
    const headerHeight = headerRef.current?.offsetHeight || 0;
    const top = to === '/' ? 0 : window.scrollY + target.getBoundingClientRect().top - headerHeight - 20;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: Math.max(0, top), behavior });
  };

  const activePath = path === '/' ? activeSection : path.startsWith('/cars/') ? '/cars' : path;
  return { headerRef, activePath, scrollToSection };
}
