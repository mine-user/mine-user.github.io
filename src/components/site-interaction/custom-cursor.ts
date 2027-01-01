export function initCustomCursor() {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const hasFinePointer = window.matchMedia(
    '(any-hover: hover) and (any-pointer: fine)',
  ).matches;
  if (!hasFinePointer) return () => {};

  if (document.getElementById('custom-cursor-dot')) return () => {};

  const styleEl = document.createElement('style');
  styleEl.id = 'custom-cursor-style';
  styleEl.textContent = `
    #custom-cursor-dot {
      position: fixed;
      top: 0;
      left: 0;
      width: 36px;
      height: 36px;
      background: #ffffff;
      border-radius: 50%;
      opacity: 0.35;
      box-shadow: 0 0 12px 2px rgba(255, 255, 255, 0.45), 0 0 24px 6px rgba(255, 255, 255, 0.2);
      z-index: 10086;
      pointer-events: none;
      transform: scale(1);
      transition: 0.2s ease-in-out;
      transition-property: opacity, transform, box-shadow;
    }

    #custom-cursor-dot.hidden {
      opacity: 0;
    }

    #custom-cursor-dot.hover {
      opacity: 0.2;
      transform: scale(2.2);
      box-shadow: 0 0 18px 4px rgba(255, 255, 255, 0.5), 0 0 36px 10px rgba(255, 255, 255, 0.25);
    }

    #custom-cursor-dot.active {
      opacity: 0.65;
      transform: scale(0.6);
      box-shadow: 0 0 8px 2px rgba(255, 255, 255, 0.7);
    }

    *, *::before, *::after {
      cursor: none !important;
    }
  `;
  document.head.appendChild(styleEl);

  const cursor = document.createElement('div');
  cursor.id = 'custom-cursor-dot';
  cursor.dataset.slot = 'custom-cursor';
  cursor.classList.add('hidden');
  document.body.appendChild(cursor);

  let frameId: number | undefined;
  let latestX = 0;
  let latestY = 0;

  const render = () => {
    frameId = undefined;
    // 独立的 translate 属性只负责位置，transform 仍留给 hover/press 缩放。
    // 位置不参与 CSS transition，避免快速移动时出现额外的缓动拖尾。
    cursor.style.setProperty('translate', `${latestX}px ${latestY}px`);
  };

  const scheduleRender = () => {
    if (frameId !== undefined) return;
    frameId = requestAnimationFrame(render);
  };

  const isPointerElement = (target: EventTarget | null): boolean => {
    let el = target as HTMLElement | null;
    while (el && el !== document.body) {
      const tag = el.tagName.toLowerCase();
      if (
        tag === 'a' ||
        tag === 'button' ||
        el.getAttribute('role') === 'button' ||
        el.hasAttribute('onclick') ||
        el.classList.contains('cursor-pointer')
      ) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  };

  const handleMouseOver = (e: MouseEvent) => {
    if (isPointerElement(e.target)) {
      cursor.classList.add('hover');
    } else {
      cursor.classList.remove('hover');
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    latestX = e.clientX - 18;
    latestY = e.clientY - 18;
    cursor.classList.remove('hidden');
    scheduleRender();
  };

  const handleMouseEnter = () => {
    cursor.classList.remove('hidden');
    scheduleRender();
  };

  const handleMouseLeave = () => {
    cursor.classList.add('hidden');
  };

  const handleMouseDown = () => cursor.classList.add('active');
  const handleMouseUp = () => cursor.classList.remove('active');

  document.addEventListener('mouseover', handleMouseOver, true);
  document.addEventListener('mousemove', handleMouseMove, { passive: true });
  document.addEventListener('mouseenter', handleMouseEnter);
  document.addEventListener('mouseleave', handleMouseLeave);
  document.addEventListener('mousedown', handleMouseDown);
  document.addEventListener('mouseup', handleMouseUp);

  // 清理函数
  return () => {
    if (frameId !== undefined) cancelAnimationFrame(frameId);
    document.removeEventListener('mouseover', handleMouseOver, true);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseenter', handleMouseEnter);
    document.removeEventListener('mouseleave', handleMouseLeave);
    document.removeEventListener('mousedown', handleMouseDown);
    document.removeEventListener('mouseup', handleMouseUp);
    cursor.remove();
    styleEl.remove();
  };
}
