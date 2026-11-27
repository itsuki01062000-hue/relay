// Eased wheel scrolling for Relay's own scroll areas. Nested scrollers keep their own scrolling,
// and a scroller hands the wheel to its parent once it reaches an edge.
import { settings } from './settings.js';

function canScroll(node, axis, delta) {
  const style = getComputedStyle(node);
  const overflow = axis === 'y' ? style.overflowY : style.overflowX;
  if (!/(auto|scroll)/.test(overflow)) return false;
  if (axis === 'y') {
    if (node.scrollHeight <= node.clientHeight + 1) return false;
    return delta < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1;
  }
  if (node.scrollWidth <= node.clientWidth + 1) return false;
  return delta < 0 ? node.scrollLeft > 0 : node.scrollLeft + node.clientWidth < node.scrollWidth - 1;
}

/**
 * Makes `el` scroll smoothly. axis 'x' also turns vertical wheel turns into sideways scrolling.
 * Returns { scrollTo(pos) } for animated programmatic scrolling.
 */
export function smooth(el, { axis = 'y', ease = 0.14 } = {}) {
  el.dataset.smooth = axis;
  const prop = axis === 'y' ? 'scrollTop' : 'scrollLeft';
  const max = () => (axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth);
  let target = null;
  let raf = 0;
  let k = ease;

  const step = () => {
    const cur = el[prop];
    const next = cur + (target - cur) * k;
    if (Math.abs(target - next) < 0.6) {
      el[prop] = target;
      raf = 0;
      target = null;
      return;
    }
    el[prop] = next;
    raf = requestAnimationFrame(step);
  };

  el.addEventListener('wheel', (e) => {
    if (!settings.smoothScroll || e.ctrlKey || document.documentElement.classList.contains('reduce-motion')) return;
    const horizontalGesture = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (axis === 'y' && horizontalGesture) return;
    let delta = axis === 'y' ? e.deltaY : (horizontalGesture ? e.deltaX : e.deltaY);
    if (e.deltaMode === 1) delta *= 36;
    else if (e.deltaMode === 2) delta *= axis === 'y' ? el.clientHeight : el.clientWidth;

    // Something scrollable between the pointer and this element gets the wheel first.
    for (let n = e.target; n && n !== el; n = n.parentElement) {
      if (n.dataset?.smooth || canScroll(n, axis, delta)) return;
    }
    const m = max();
    if (m <= 0) return;
    const base = target ?? el[prop];
    const next = Math.max(0, Math.min(m, base + delta));
    if (next === base) return; // at an edge: let the page/parent handle it
    e.preventDefault();
    // Trackpads send many small fractional deltas; follow them more tightly.
    k = Math.abs(delta) < 40 && !Number.isInteger(e.deltaY) ? 0.35 : ease;
    target = next;
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: false });

  el.addEventListener('scroll', () => { if (!raf) target = null; }, { passive: true });

  return {
    scrollTo(pos) {
      if (!settings.smoothScroll || document.documentElement.classList.contains('reduce-motion')) { el[prop] = pos; return; }
      target = Math.max(0, Math.min(max(), pos));
      k = ease;
      if (!raf) raf = requestAnimationFrame(step);
    },
  };
}
