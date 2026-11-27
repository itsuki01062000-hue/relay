// Desktop icons (click to open, drag to arrange), rubber-band selection, ripples and the desktop menu.
import { h, $, clamp, prefersReducedMotion } from '../core/dom.js';
import { store } from '../core/store.js';
import { bus } from '../core/bus.js';
import { settings, setSetting } from '../core/settings.js';
import { playSound } from '../core/sound.js';
import { getApp, appIcon, openApp, removeCustomApp } from './apps.js';
import { openMenu } from './menu.js';
import { toggleDesktop } from './wm.js';
import { places } from './places.js';
import { WALLPAPERS, nextWallpaper } from './wallpaper.js';
import { WIDGETS, toggleWidget } from './widgets.js';
import { toast } from './notify.js';

const CELL_W = 96;
const CELL_H = 104;
const PAD_X = 14;
const PAD_Y = 60;

let pos = store.get('iconPos', {});
const iconsEl = () => $('#icons');

function grid() {
  return {
    rows: Math.max(1, Math.floor((innerHeight - PAD_Y - 112) / CELL_H)),
    cols: Math.max(1, Math.floor((innerWidth - PAD_X * 2) / CELL_W)),
  };
}

function layout() {
  const { rows, cols } = grid();
  const taken = new Set();
  const out = {};
  const ids = places.desktop;
  for (const id of ids) {
    const p = pos[id];
    if (p && p.c < cols && p.r < rows && !taken.has(`${p.c},${p.r}`)) { out[id] = p; taken.add(`${p.c},${p.r}`); }
  }
  let c = 0;
  let r = 0;
  for (const id of ids) {
    if (out[id]) continue;
    while (taken.has(`${c},${r}`)) { r++; if (r >= rows) { r = 0; c++; } }
    out[id] = { c, r };
    taken.add(`${c},${r}`);
  }
  return out;
}

const cellXY = ({ c, r }) => ({ x: PAD_X + c * CELL_W, y: PAD_Y + r * CELL_H });

export function renderIcons() {
  const el = iconsEl();
  const map = layout();
  const nodes = places.desktop.map((id) => {
    const app = getApp(id);
    const { x, y } = cellXY(map[id]);
    const btn = h('button', { class: 'desk-icon', type: 'button', dataset: { app: id }, style: `left:${x}px;top:${y}px`, title: app.desc || app.name },
      appIcon(app, 54), h('span', { class: 'desk-label', text: app.name }));
    btn.addEventListener('pointerdown', (e) => startIconDrag(e, btn, id));
    btn.addEventListener('click', () => {
      if (btn._dragged) { btn._dragged = false; return; }
      openApp(id);
    });
    btn.addEventListener('contextmenu', (e) => { e.preventDefault(); select([btn]); iconMenu(id, e.clientX, e.clientY); });
    btn.addEventListener('keydown', (e) => keyNav(e, btn));
    return btn;
  });
  el.replaceChildren(...nodes);
}

function select(nodes) {
  for (const n of iconsEl().querySelectorAll('.desk-icon.selected')) n.classList.remove('selected');
  for (const n of nodes) n.classList.add('selected');
}

function keyNav(e, btn) {
  const dirs = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  if (!dirs[e.key]) return;
  e.preventDefault();
  const [dc, dr] = dirs[e.key];
  const map = layout();
  const me = map[btn.dataset.app];
  let best = null;
  let bestD = Infinity;
  for (const [id, p] of Object.entries(map)) {
    if (id === btn.dataset.app) continue;
    const vc = p.c - me.c;
    const vr = p.r - me.r;
    if ((dc && Math.sign(vc) !== dc) || (dr && Math.sign(vr) !== dr)) continue;
    const d = Math.abs(vc) * (dc ? 1 : 3) + Math.abs(vr) * (dr ? 1 : 3);
    if (d < bestD) { bestD = d; best = id; }
  }
  if (best) {
    const next = iconsEl().querySelector(`[data-app="${CSS.escape(best)}"]`);
    select([next]);
    next.focus();
  }
}

function startIconDrag(e, btn, id) {
  if (e.button !== 0) return;
  select([btn]);
  const sx = e.clientX;
  const sy = e.clientY;
  const ox = sx - btn.offsetLeft;
  const oy = sy - btn.offsetTop;
  let dragging = false;
  try { btn.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  const move = (ev) => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      dragging = true;
      btn.classList.add('dragging');
    }
    btn.style.left = ev.clientX - ox + 'px';
    btn.style.top = ev.clientY - oy + 'px';
  };
  const up = (ev) => {
    btn.removeEventListener('pointermove', move);
    btn.removeEventListener('pointerup', up);
    btn.removeEventListener('pointercancel', up);
    if (!dragging) return;
    btn._dragged = true;
    btn.classList.remove('dragging');
    const { rows, cols } = grid();
    const c = clamp(Math.round((ev.clientX - ox - PAD_X) / CELL_W), 0, cols - 1);
    const r = clamp(Math.round((ev.clientY - oy - PAD_Y) / CELL_H), 0, rows - 1);
    const map = layout();
    const other = Object.keys(map).find((k) => k !== id && map[k].c === c && map[k].r === r);
    if (other) pos[other] = map[id];
    pos[id] = { c, r };
    for (const k of Object.keys(map)) if (!pos[k]) pos[k] = map[k];
    store.set('iconPos', pos);
    renderIcons();
    iconsEl().querySelector(`[data-app="${CSS.escape(id)}"]`)?.classList.add('selected');
  };
  btn.addEventListener('pointermove', move);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
}

function iconMenu(id, x, y) {
  const app = getApp(id);
  openMenu(x, y, [
    { header: app.name },
    { label: 'Open', icon: 'external', action: () => openApp(id) },
    app.url ? { label: 'Open in a Browser tab', icon: 'compass', action: () => openApp('browser', { url: app.url, newTab: true }) } : null,
    app.url ? { label: 'Copy link', icon: 'link', action: () => navigator.clipboard?.writeText(app.url).then(() => toast('Link copied', { icon: 'copy' })) } : null,
    '-',
    places.isPinned(id) ? { label: 'Remove from Dock', icon: 'pin', action: () => places.unpin(id) } : { label: 'Keep in Dock', icon: 'pin', action: () => places.pin(id) },
    { label: 'Remove from Desktop', icon: 'desktop', action: () => places.removeFromDesktop(id) },
    app.custom ? '-' : null,
    app.custom ? { label: 'Delete this app', icon: 'trash', danger: true, action: () => { places.removeFromDesktop(id); places.unpin(id); removeCustomApp(id); } } : null,
  ]);
}

export function desktopMenu(x, y) {
  openMenu(x, y, [
    { label: 'App Library', icon: 'library', action: () => bus.emit('launcher:open') },
    { label: 'New browser tab', icon: 'compass', action: () => openApp('browser', { newTab: true }) },
    { label: 'New note', icon: 'note', action: () => openApp('notes', { newNote: true }) },
    '-',
    { label: 'Wallpaper', icon: 'image', children: [
      ...WALLPAPERS.filter((w) => w.id !== 'custom' || store.get('wallpaperImage', null)).map((w) => ({ label: w.name, checked: settings.wallpaper === w.id, action: () => setSetting('wallpaper', w.id) })),
      '-',
      { label: 'Next wallpaper', icon: 'shuffle', action: nextWallpaper },
      { label: 'Use my own photo…', icon: 'upload', action: () => openApp('settings', { section: 'appearance' }) },
    ] },
    { label: 'Widgets', icon: 'layout', children: WIDGETS.map((w) => ({ label: w.name, checked: !!settings.widgets[w.id], action: () => toggleWidget(w.id) })) },
    { label: 'Theme', icon: 'moon', children: [
      { label: 'Dark', checked: settings.theme === 'dark', action: () => setSetting('theme', 'dark') },
      { label: 'Light', checked: settings.theme === 'light', action: () => setSetting('theme', 'light') },
      { label: 'Match my device', checked: settings.theme === 'auto', action: () => setSetting('theme', 'auto') },
    ] },
    { label: 'Tidy up icons', icon: 'grid', action: () => { pos = {}; store.set('iconPos', pos); renderIcons(); } },
    '-',
    { label: 'Show desktop', icon: 'desktop', action: toggleDesktop },
    { label: 'Settings', icon: 'gear', action: () => openApp('settings') },
    { label: 'Lock Relay', icon: 'lock', action: () => bus.emit('lock') },
  ]);
}

function ripple(x, y) {
  if (prefersReducedMotion()) return;
  const r = h('span', { class: 'desk-ripple', style: `left:${x}px;top:${y}px` });
  document.getElementById('desktop').append(r);
  setTimeout(() => r.remove(), 900);
}

export function initDesktop() {
  renderIcons();
  bus.on('places', renderIcons);
  bus.on('apps:catalog', renderIcons);
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(renderIcons, 120); });

  const desk = document.getElementById('desktop');
  desk.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.desk-icon, .widget, .win')) return;
    e.preventDefault();
    desktopMenu(e.clientX, e.clientY);
  });

  // Rubber-band selection on empty desktop; a plain click leaves a ripple.
  desk.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.desk-icon, .widget, .win')) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let band = null;
    const icons = [...iconsEl().querySelectorAll('.desk-icon')];
    const move = (ev) => {
      if (!band) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        band = h('div', { class: 'select-band' });
        desk.append(band);
      }
      const x = Math.min(sx, ev.clientX);
      const y = Math.min(sy, ev.clientY);
      const w = Math.abs(ev.clientX - sx);
      const ht = Math.abs(ev.clientY - sy);
      Object.assign(band.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: ht + 'px' });
      select(icons.filter((ic) => {
        const r = ic.getBoundingClientRect();
        return r.right > x && r.left < x + w && r.bottom > y && r.top < y + ht;
      }));
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      if (band) band.remove();
      else { select([]); ripple(sx, sy); }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  });

  // Enter opens the selected icons; Delete removes them from the desktop.
  addEventListener('keydown', (e) => {
    const sel = [...iconsEl().querySelectorAll('.desk-icon.selected')];
    if (!sel.length || document.activeElement?.closest('.win, input, textarea, [contenteditable]')) return;
    if (e.key === 'Enter' && !document.activeElement?.classList.contains('desk-icon')) sel.forEach((b) => openApp(b.dataset.app));
    if (e.key === 'Delete' || e.key === 'Backspace') {
      sel.forEach((b) => places.removeFromDesktop(b.dataset.app));
      playSound('pop');
    }
  });
}
