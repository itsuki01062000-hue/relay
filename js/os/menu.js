// Context menus (with submenus + keyboard) and anchored popovers.
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { playSound } from '../core/sound.js';

let menu = null; // { el, sub, cleanup }

export function closeMenu() {
  if (!menu) return;
  menu.cleanup();
  menu.el.remove();
  menu.sub?.remove();
  menu = null;
}

/**
 * items: [{ label, icon, shortcut, action, disabled, danger, checked, children }, '-', { header }]
 */
export function openMenu(x, y, items) {
  closeMenu();
  closePopover();
  const el = build(items, false);
  document.body.append(el);
  place(el, x, y);
  const outside = (e) => { if (!el.contains(e.target) && !menu?.sub?.contains(e.target)) closeMenu(); };
  const onKey = (e) => keyNav(e);
  const onBlur = () => closeMenu();
  setTimeout(() => {
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onBlur);
  });
  menu = {
    el,
    sub: null,
    cleanup() {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onBlur);
    },
  };
  el.querySelector('.ctx-item:not(:disabled)')?.focus({ preventScroll: true });
  return el;
}

function build(items, isSub) {
  const el = h('div', { class: 'ctx' + (isSub ? ' ctx-sub' : ''), role: 'menu' });
  for (const it of items) {
    if (!it) continue;
    if (it === '-') { el.append(h('div', { class: 'ctx-sep', role: 'separator' })); continue; }
    if (it.header) { el.append(h('div', { class: 'ctx-head', text: it.header })); continue; }
    const iconHTML = it.checked != null ? (it.checked ? svg('check', 15) : '') : it.icon ? svg(it.icon, 15) : '';
    const btn = h('button', {
      class: 'ctx-item' + (it.danger ? ' danger' : '') + (it.children ? ' has-sub' : ''),
      type: 'button', role: 'menuitem', disabled: !!it.disabled,
    },
    h('span', { class: 'ctx-ico', html: iconHTML }),
    h('span', { class: 'ctx-label', text: it.label }),
    it.shortcut ? h('span', { class: 'ctx-kbd', text: it.shortcut }) : null,
    it.children ? h('span', { class: 'ctx-arrow', html: svg('forward', 13) }) : null);
    if (it.children) {
      const open = () => openSub(btn, it.children);
      btn.addEventListener('pointerenter', open);
      btn.addEventListener('click', open);
    } else {
      btn.addEventListener('pointerenter', () => { if (!isSub) closeSub(); });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMenu();
        playSound('click');
        it.action?.();
      });
    }
    el.append(btn);
  }
  return el;
}

function openSub(btn, items) {
  if (!menu) return;
  if (menu.sub?.dataset.for === btn.textContent) return;
  closeSub();
  const sub = build(items, true);
  sub.dataset.for = btn.textContent;
  document.body.append(sub);
  const r = btn.getBoundingClientRect();
  place(sub, r.right - 2, r.top - 5, r.left + 2);
  menu.sub = sub;
}

function closeSub() {
  if (!menu?.sub) return;
  menu.sub.remove();
  menu.sub = null;
}

function place(el, x, y, flipX) {
  const r = el.getBoundingClientRect();
  let left = x;
  let top = y;
  if (left + r.width > innerWidth - 8) left = flipX != null ? flipX - r.width : innerWidth - r.width - 8;
  if (top + r.height > innerHeight - 8) top = Math.max(8, innerHeight - r.height - 8);
  el.style.left = Math.max(8, left) + 'px';
  el.style.top = top + 'px';
}

function keyNav(e) {
  if (!menu) return;
  const inSub = menu.sub && menu.sub.contains(document.activeElement);
  const scope = inSub ? menu.sub : menu.el;
  const items = [...scope.querySelectorAll('.ctx-item:not(:disabled)')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); if (inSub) { const owner = [...menu.el.querySelectorAll('.has-sub')].find((b) => b.textContent === menu.sub.dataset.for); closeSub(); owner?.focus(); } else closeMenu(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  else if (e.key === 'ArrowRight' && document.activeElement?.classList.contains('has-sub')) {
    e.preventDefault();
    document.activeElement.click();
    menu.sub?.querySelector('.ctx-item')?.focus();
  } else if (e.key === 'ArrowLeft' && inSub) {
    e.preventDefault();
    const owner = [...menu.el.querySelectorAll('.has-sub')].find((b) => b.textContent === menu.sub.dataset.for);
    closeSub();
    owner?.focus();
  } else if (e.key === 'Enter' || e.key === ' ') {
    if (i >= 0) { e.preventDefault(); items[i].click(); }
  }
}

/* ---------------- popovers ---------------- */
let pop = null;

export function closePopover() {
  if (!pop) return;
  const { el, anchor, cleanup, onClose } = pop;
  pop = null;
  cleanup();
  anchor?.setAttribute('aria-expanded', 'false');
  el.classList.add('leaving');
  setTimeout(() => el.remove(), 160);
  onClose?.();
}

export const popoverOpenFor = (anchor) => pop?.anchor === anchor;

/** Opens `content` under `anchor`. Calling again with the same anchor closes it (toggle). */
export function openPopover(anchor, content, { align = 'center', className = '', onClose, width } = {}) {
  if (pop?.anchor === anchor) { closePopover(); return null; }
  closePopover();
  closeMenu();
  const el = h('div', { class: 'popover ' + className, role: 'dialog' }, content);
  if (width) el.style.width = width + 'px';
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth;
  let left = align === 'right' ? r.right - w : align === 'left' ? r.left : r.left + r.width / 2 - w / 2;
  left = Math.max(8, Math.min(innerWidth - w - 8, left));
  el.style.left = left + 'px';
  el.style.top = r.bottom + 10 + 'px';
  el.style.setProperty('--origin-x', `${r.left + r.width / 2 - left}px`);
  anchor.setAttribute('aria-expanded', 'true');

  const outside = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target) && !e.target.closest?.('.ctx')) closePopover(); };
  const onKey = (e) => { if (e.key === 'Escape') { closePopover(); anchor.focus(); } };
  const onBlur = () => { if (!document.hasFocus()) closePopover(); };
  setTimeout(() => {
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
  });
  pop = {
    el, anchor, onClose,
    cleanup() {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    },
  };
  return el;
}
