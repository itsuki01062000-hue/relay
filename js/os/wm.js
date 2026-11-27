// Window manager: create, focus, drag, resize, snap, minimize, maximize.
import { h, clamp, animate } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { store } from '../core/store.js';
import { playSound } from '../core/sound.js';

const TOP = 54;
const DOCK_SPACE = 96;
const GAP = 8;

const windows = new Set();
let zTop = 100;
let focused = null;
let cascade = 0;
let preview = null;

const layer = () => document.getElementById('windows');
export const workArea = () => ({ x: GAP, y: TOP, w: innerWidth - GAP * 2, h: Math.max(220, innerHeight - TOP - DOCK_SPACE) });
const snapRect = (side) => {
  const wa = workArea();
  const half = (wa.w - GAP) / 2;
  if (side === 'left') return { x: wa.x, y: wa.y, w: half, h: wa.h };
  if (side === 'right') return { x: wa.x + half + GAP, y: wa.y, w: half, h: wa.h };
  return wa;
};

export const getWindows = () => [...windows];
export const focusedWindow = () => focused;
export const findWindow = (appId) => [...windows].find((w) => w.appId === appId);

function saveBounds(win) {
  if (win.maximized || win.snapped || win.minimized) return;
  const all = store.get('winBounds', {});
  all[win.appId] = { x: win.el.offsetLeft, y: win.el.offsetTop, w: win.el.offsetWidth, h: win.el.offsetHeight };
  store.set('winBounds', all);
}

function focusWindow(win) {
  if (!windows.has(win)) return;
  if (win.minimized) win.restore();
  if (focused !== win) {
    focused?.el.classList.remove('focused');
    focused = win;
    win.el.classList.add('focused');
  }
  win.el.style.zIndex = ++zTop;
  if (zTop > 3800) {
    const sorted = [...windows].sort((a, b) => +a.el.style.zIndex - +b.el.style.zIndex);
    zTop = 100;
    sorted.forEach((w) => { w.el.style.zIndex = ++zTop; });
  }
  bus.emit('wm:focus', win);
}

function focusNext(except) {
  const next = [...windows]
    .filter((w) => w !== except && !w.minimized)
    .sort((a, b) => +b.el.style.zIndex - +a.el.style.zIndex)[0];
  if (next) focusWindow(next);
  else {
    focused?.el.classList.remove('focused');
    focused = null;
    bus.emit('wm:focus', null);
  }
}

function showPreview(zone, z) {
  if (!preview) { preview = h('div', { class: 'snap-preview' }); layer().append(preview); }
  if (!zone) { preview.classList.remove('on'); return; }
  const r = snapRect(zone);
  Object.assign(preview.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', zIndex: z - 1 });
  preview.classList.add('on');
}

/**
 * createWindow({ appId, title, iconEl, width, height, minWidth, minHeight, className, onClose, resizable, remember })
 */
export function createWindow(o) {
  const wa = workArea();
  const saved = o.remember === false ? null : store.get('winBounds', {})[o.appId];
  const w = Math.min(saved?.w || o.width || 760, wa.w);
  const ht = Math.min(saved?.h || o.height || 520, wa.h);
  let x;
  let y;
  if (saved && saved.x > -w + 80 && saved.x < innerWidth - 80 && saved.y >= 0 && saved.y < innerHeight - 80) {
    x = saved.x;
    y = saved.y;
  } else {
    const off = (cascade++ % 6) * 28;
    x = clamp(wa.x + (wa.w - w) / 2 - 40 + off, wa.x, wa.x + wa.w - w);
    y = clamp(wa.y + (wa.h - ht) / 2 - 10 + off * 0.6, wa.y, wa.y + wa.h - ht);
  }

  const minW = o.minWidth || 320;
  const minH = o.minHeight || 220;
  const el = h('section', { class: `win ${o.className || ''}`.trim(), role: 'dialog', 'aria-label': o.title, tabindex: '-1', dataset: { app: o.appId } });
  const iconBox = h('span', { class: 'win-icon' }, o.iconEl || null);
  const titleEl = h('span', { class: 'win-title', text: o.title });
  const slot = h('div', { class: 'win-slot' });
  const btnMin = h('button', { class: 'win-ctrl min', type: 'button', 'aria-label': 'Minimize', title: 'Minimize', html: svg('minimize', 15) });
  const btnMax = h('button', { class: 'win-ctrl max', type: 'button', 'aria-label': 'Maximize', title: 'Maximize', html: svg('maximize', 13) });
  const btnClose = h('button', { class: 'win-ctrl close', type: 'button', 'aria-label': 'Close', title: 'Close', html: svg('close', 14) });
  const head = h('header', { class: 'win-head' }, iconBox, titleEl, slot, h('div', { class: 'win-ctrls' }, btnMin, btnMax, btnClose));
  const body = h('div', { class: 'win-body' });
  el.append(head, body);
  if (o.resizable !== false) for (const d of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) el.append(h('div', { class: `rz rz-${d}`, dataset: { dir: d } }));
  Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: ht + 'px' });

  const bounds = () => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  const apply = (r) => Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  const applyAnimated = (r) => {
    el.classList.add('animating');
    apply(r);
    clearTimeout(el._animT);
    el._animT = setTimeout(() => { el.classList.remove('animating'); bus.emit('wm:resize', win); }, 260);
  };
  const setMaxIcon = (restored) => {
    btnMax.innerHTML = svg(restored ? 'maximize' : 'restore', restored ? 13 : 14);
    btnMax.setAttribute('aria-label', restored ? 'Maximize' : 'Restore');
    btnMax.title = restored ? 'Maximize' : 'Restore';
  };

  const win = {
    el, head, body, slot, appId: o.appId, title: o.title,
    minimized: false, maximized: false, snapped: null, restoreBounds: null,
    setTitle(t) {
      win.title = t;
      titleEl.textContent = t;
      el.setAttribute('aria-label', t);
      if (focused === win) bus.emit('wm:focus', win);
    },
    setIcon(node) { iconBox.replaceChildren(node); },
    focus() { focusWindow(win); },
    isFocused: () => focused === win,
    maximize() {
      if (!win.maximized && !win.snapped) win.restoreBounds = bounds();
      win.maximized = true;
      win.snapped = null;
      el.classList.add('maximized');
      setMaxIcon(false);
      applyAnimated(snapRect('max'));
    },
    snap(side) {
      if (!win.maximized && !win.snapped) win.restoreBounds = bounds();
      win.snapped = side;
      win.maximized = false;
      el.classList.remove('maximized');
      setMaxIcon(false);
      applyAnimated(snapRect(side));
    },
    unmaximize() {
      win.maximized = false;
      win.snapped = null;
      el.classList.remove('maximized');
      setMaxIcon(true);
      applyAnimated(win.restoreBounds || { x: wa.x + 40, y: wa.y + 20, w: Math.min(o.width || 760, wa.w), h: Math.min(o.height || 520, wa.h) });
    },
    toggleMax() { (win.maximized || win.snapped) ? win.unmaximize() : win.maximize(); },
    minimize() {
      if (win.minimized) return;
      win.minimized = true;
      const r = el.getBoundingClientRect();
      const target = document.querySelector(`#dock [data-app="${CSS.escape(o.appId)}"]`);
      let to = 'translateY(60px) scale(.5)';
      if (target) {
        const t = target.getBoundingClientRect();
        to = `translate(${t.left + t.width / 2 - (r.left + r.width / 2)}px, ${t.top + t.height / 2 - (r.top + r.height / 2)}px) scale(${Math.max(0.04, t.width / r.width)})`;
      }
      const anim = animate(el, [{ transform: 'none', opacity: 1 }, { transform: to, opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.5,0,.75,.2)' });
      anim.finished.then(() => { if (win.minimized) el.classList.add('min'); anim.cancel?.(); });
      if (focused === win) focusNext(win);
      playSound('pop');
      bus.emit('wm:change');
    },
    restore() {
      if (!win.minimized) return;
      win.minimized = false;
      el.classList.remove('min');
      const r = el.getBoundingClientRect();
      const target = document.querySelector(`#dock [data-app="${CSS.escape(o.appId)}"]`);
      let from = 'translateY(60px) scale(.5)';
      if (target) {
        const t = target.getBoundingClientRect();
        from = `translate(${t.left + t.width / 2 - (r.left + r.width / 2)}px, ${t.top + t.height / 2 - (r.top + r.height / 2)}px) scale(${Math.max(0.04, t.width / r.width)})`;
      }
      const anim = animate(el, [{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1)' });
      anim.finished.then(() => anim.cancel?.());
      focusWindow(win);
      bus.emit('wm:change');
    },
    close() {
      if (!windows.has(win)) return;
      if (o.beforeClose && o.beforeClose() === false) return;
      windows.delete(win);
      el.classList.add('closing');
      const anim = animate(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95)' }], { duration: 170, easing: 'ease-in' });
      anim.finished.then(() => el.remove());
      if (!anim.effect) el.remove();
      playSound('close');
      if (focused === win) { focused = null; focusNext(win); }
      try { o.onClose?.(); } catch (e) { console.error(e); }
      bus.emit('wm:change');
    },
  };

  btnMin.addEventListener('click', (e) => { e.stopPropagation(); win.minimize(); });
  btnMax.addEventListener('click', (e) => { e.stopPropagation(); win.toggleMax(); });
  btnClose.addEventListener('click', (e) => { e.stopPropagation(); win.close(); });
  el.addEventListener('pointerdown', () => { if (focused !== win || +el.style.zIndex !== zTop) focusWindow(win); }, true);
  head.addEventListener('dblclick', (e) => { if (!e.target.closest('button, input, select, a, [data-nodrag]')) win.toggleMax(); });

  // --- dragging (with edge snapping) ---
  head.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, input, select, textarea, a, [data-nodrag]')) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let started = false;
    let ox = 0;
    let oy = 0;
    let zone = null;
    head.setPointerCapture(e.pointerId);
    const move = (ev) => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        started = true;
        document.body.classList.add('wm-busy');
        if (win.maximized || win.snapped) {
          const rb = win.restoreBounds || bounds();
          const ratio = (sx - el.offsetLeft) / el.offsetWidth;
          win.maximized = false;
          win.snapped = null;
          el.classList.remove('maximized');
          setMaxIcon(true);
          apply({ x: sx - rb.w * ratio, y: Math.max(0, sy - 20), w: rb.w, h: rb.h });
        }
        ox = sx - el.offsetLeft;
        oy = sy - el.offsetTop;
      }
      el.style.left = ev.clientX - ox + 'px';
      el.style.top = Math.max(0, ev.clientY - oy) + 'px';
      zone = ev.clientX <= 3 ? 'left' : ev.clientX >= innerWidth - 4 ? 'right' : ev.clientY <= 4 ? 'max' : null;
      showPreview(zone, +el.style.zIndex);
    };
    const up = () => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      document.body.classList.remove('wm-busy');
      showPreview(null);
      if (!started) return;
      if (zone === 'max') win.maximize();
      else if (zone) win.snap(zone);
      else {
        const b = bounds();
        apply({ ...b, x: clamp(b.x, -b.w + 100, innerWidth - 100), y: clamp(b.y, 0, innerHeight - 60) });
        saveBounds(win);
      }
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  });

  // --- resizing from any edge or corner ---
  el.addEventListener('pointerdown', (e) => {
    const dir = e.target.dataset?.dir;
    if (!dir || e.button !== 0 || win.maximized) return;
    e.preventDefault();
    e.stopPropagation();
    focusWindow(win);
    const start = bounds();
    const sx = e.clientX;
    const sy = e.clientY;
    win.snapped = null;
    setMaxIcon(true);
    e.target.setPointerCapture(e.pointerId);
    document.body.classList.add('wm-busy');
    const handle = e.target;
    const move = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      let { x: nx, y: ny, w: nw, h: nh } = start;
      if (dir.includes('e')) nw = Math.max(minW, start.w + dx);
      if (dir.includes('s')) nh = Math.max(minH, start.h + dy);
      if (dir.includes('w')) { nw = Math.max(minW, start.w - dx); nx = start.x + start.w - nw; }
      if (dir.includes('n')) { nh = Math.max(minH, start.h - dy); ny = Math.max(0, start.y + start.h - nh); nh = start.y + start.h - ny; }
      apply({ x: nx, y: ny, w: nw, h: nh });
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      document.body.classList.remove('wm-busy');
      saveBounds(win);
      bus.emit('wm:resize', win);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });

  layer().append(el);
  windows.add(win);
  focusWindow(win);
  const anim = animate(el, [{ opacity: 0, transform: 'translateY(16px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1.12)' });
  anim.finished.then(() => anim.cancel?.());
  bus.emit('wm:change');
  return win;
}

/** Minimize everything; call again to bring them back. */
let stash = null;
export function toggleDesktop() {
  const visible = [...windows].filter((w) => !w.minimized);
  if (visible.length) {
    stash = visible;
    visible.forEach((w) => w.minimize());
  } else if (stash) {
    stash.filter((w) => windows.has(w)).forEach((w) => w.restore());
    stash = null;
  }
}

// Keep windows on screen when the browser window changes size.
addEventListener('resize', () => {
  for (const w of windows) {
    if (w.maximized) Object.assign(w.el.style, rectStyle(snapRect('max')));
    else if (w.snapped) Object.assign(w.el.style, rectStyle(snapRect(w.snapped)));
    else {
      const b = { x: w.el.offsetLeft, y: w.el.offsetTop };
      w.el.style.left = clamp(b.x, -w.el.offsetWidth + 100, innerWidth - 100) + 'px';
      w.el.style.top = clamp(b.y, 0, innerHeight - 60) + 'px';
    }
  }
});
const rectStyle = (r) => ({ left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });

// Clicking into a web page inside a window should focus that window.
addEventListener('blur', () => {
  setTimeout(() => {
    const a = document.activeElement;
    if (a?.tagName !== 'IFRAME') return;
    const w = [...windows].find((x) => x.el.contains(a));
    if (w && w !== focused) focusWindow(w);
  });
});
