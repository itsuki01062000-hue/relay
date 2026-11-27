// The Dock: pinned + running apps, magnification, drag to reorder, drag up to remove.
import { h, $, prefersReducedMotion } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { settings } from '../core/settings.js';
import { playSound } from '../core/sound.js';
import { getApp, appIcon, openApp, isRunning, runningIds, getRunning } from './apps.js';
import { focusedWindow, toggleDesktop } from './wm.js';
import { openMenu } from './menu.js';
import { places } from './places.js';
import { toast } from './notify.js';

const dockEl = () => $('#dock');
let suppressClick = false;

export function initDock() {
  render();
  bus.on('apps:changed', render);
  bus.on('places', render);
  bus.on('apps:catalog', render);
  bus.on('wm:focus', updateState);
  bus.on('wm:change', updateState);
  bus.on('app:launch', bounce);
  bus.on('settings', ({ key }) => { if (key === 'dockSize') render(); });
  const el = dockEl();
  el.addEventListener('pointermove', magnify);
  el.addEventListener('pointerleave', resetMagnify);
  el.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.dock-item')) return;
    e.preventDefault();
    openMenu(e.clientX, e.clientY, [
      { header: 'Dock' },
      { label: 'Magnify on hover', checked: settings.dockMagnify, action: () => import('../core/settings.js').then((m) => m.setSetting('dockMagnify', !settings.dockMagnify)) },
      { label: 'Dock settings…', icon: 'gear', action: () => openApp('settings', { section: 'desktop' }) },
    ]);
  });
}

function render() {
  const pinned = places.dock;
  const extra = runningIds().filter((id) => !pinned.includes(id) && id !== 'library');
  const items = [item('library'), h('span', { class: 'dock-sep' })];
  pinned.filter((id) => id !== 'library').forEach((id) => items.push(item(id)));
  if (extra.length) {
    items.push(h('span', { class: 'dock-sep' }));
    extra.forEach((id) => items.push(item(id)));
  }
  items.push(h('span', { class: 'dock-sep' }));
  const desk = h('button', { class: 'dock-item dock-desktop', type: 'button', 'aria-label': 'Show desktop', dataset: { label: 'Show desktop' } },
    h('span', { class: 'app-icon glyph', style: `--s:${settings.dockSize}px`, html: svg('desktop', Math.round(settings.dockSize * 0.46)) }));
  desk.addEventListener('click', () => { playSound('click'); toggleDesktop(); });
  items.push(desk);
  dockEl().replaceChildren(...items);
  updateState();
}

function item(id) {
  const app = getApp(id);
  const btn = h('button', { class: 'dock-item', type: 'button', 'aria-label': app.name, dataset: { app: id, label: app.name } },
    appIcon(app, settings.dockSize), h('span', { class: 'dock-dot', 'aria-hidden': 'true' }));
  btn.addEventListener('click', () => { if (!suppressClick) activate(id); });
  btn.addEventListener('contextmenu', (e) => { e.preventDefault(); menuFor(id, e.clientX, e.clientY); });
  if (places.isPinned(id) && id !== 'library') enableDrag(btn, id);
  return btn;
}

function activate(id) {
  const app = getApp(id);
  if (!app) return;
  if (app.action) { playSound('click'); app.action(); return; }
  const r = getRunning(id);
  if (!r) { openApp(id); return; }
  if (r.win.minimized) r.win.restore();
  else if (r.win.isFocused()) r.win.minimize();
  else r.win.focus();
}

function updateState() {
  const f = focusedWindow();
  for (const it of dockEl().querySelectorAll('.dock-item[data-app]')) {
    const id = it.dataset.app;
    const r = getRunning(id);
    it.classList.toggle('running', isRunning(id));
    it.classList.toggle('focused', !!f && f.appId === id && !f.minimized);
    it.classList.toggle('minimized', !!r?.win?.minimized);
  }
}

function bounce(id) {
  const it = dockEl().querySelector(`.dock-item[data-app="${CSS.escape(id)}"]`);
  if (!it || prefersReducedMotion()) return;
  it.classList.remove('bounce');
  void it.offsetWidth;
  it.classList.add('bounce');
  setTimeout(() => it.classList.remove('bounce'), 900);
}

function magnify(e) {
  if (!settings.dockMagnify || prefersReducedMotion() || dockEl().classList.contains('dragging')) return;
  for (const it of dockEl().querySelectorAll('.dock-item')) {
    const r = it.getBoundingClientRect();
    const d = Math.abs(e.clientX - (r.left + r.width / 2));
    const s = 1 + 0.46 * Math.max(0, 1 - (d / 160) ** 2);
    it.style.setProperty('--m', s.toFixed(3));
  }
}

function resetMagnify() {
  for (const it of dockEl().querySelectorAll('.dock-item')) it.style.setProperty('--m', '1');
}

function menuFor(id, x, y) {
  const app = getApp(id);
  const r = getRunning(id);
  openMenu(x, y, [
    { header: app.name },
    r ? { label: r.win.minimized ? 'Show window' : 'Bring to front', icon: 'eye', action: () => (r.win.minimized ? r.win.restore() : r.win.focus()) }
      : { label: 'Open', icon: 'external', action: () => openApp(id) },
    app.url ? { label: 'Open in a Browser tab', icon: 'compass', action: () => openApp('browser', { url: app.url, newTab: true }) } : null,
    '-',
    id === 'library' ? null : places.isPinned(id)
      ? { label: 'Remove from Dock', icon: 'pin', action: () => places.unpin(id) }
      : { label: 'Keep in Dock', icon: 'pin', action: () => places.pin(id) },
    places.onDesktop(id)
      ? { label: 'Remove from Desktop', icon: 'desktop', action: () => places.removeFromDesktop(id) }
      : { label: 'Add to Desktop', icon: 'desktop', action: () => places.addToDesktop(id) },
    r ? '-' : null,
    r ? { label: r.win.maximized ? 'Restore size' : 'Maximize', icon: 'maximize', action: () => { r.win.focus(); r.win.toggleMax(); } } : null,
    r ? { label: 'Quit', icon: 'close', danger: true, action: () => r.win.close() } : null,
  ]);
}

function enableDrag(btn, id) {
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let dragging = false;
    const move = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 8) return;
        dragging = true;
        resetMagnify();
        dockEl().classList.add('dragging');
        btn.classList.add('dragging');
      }
      btn.style.transform = `translate(${dx}px, ${Math.min(0, dy)}px)`;
      btn.classList.toggle('removing', dy < -80);
    };
    const up = (ev) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      if (!dragging) return;
      suppressClick = true;
      setTimeout(() => { suppressClick = false; });
      dockEl().classList.remove('dragging');
      btn.classList.remove('dragging', 'removing');
      btn.style.transform = '';
      if (ev.clientY - sy < -80) {
        places.unpin(id);
        playSound('pop');
        toast(`${getApp(id).name} removed from the Dock`, { icon: 'pin' });
        return;
      }
      const others = places.dock.filter((x) => x !== id && x !== 'library');
      const centers = others.map((x) => {
        const r = dockEl().querySelector(`.dock-item[data-app="${CSS.escape(x)}"]`)?.getBoundingClientRect();
        return r ? r.left + r.width / 2 : 0;
      });
      let idx = centers.findIndex((c) => ev.clientX < c);
      if (idx < 0) idx = others.length;
      others.splice(idx, 0, id);
      places.setDock(others);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });
}
