// The floating top bar: app menu (left), the island (center), status + panels (right).
import { h, $, fmtTime, timeAgo } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { settings, setSetting, effectiveTheme } from '../core/settings.js';
import { lofi, MOODS } from '../core/lofi.js';
import { timer, fmtDuration } from '../core/timer.js';
import { slider } from '../core/ui.js';
import { playSound } from '../core/sound.js';
import { engine, ENGINE_NAMES, useEngine } from '../proxy/engine.js';
import { openApp, getApp, appIcon } from './apps.js';
import { focusedWindow, getWindows, toggleDesktop } from './wm.js';
import { openMenu, openPopover, closePopover } from './menu.js';
import { notifications, toast } from './notify.js';
import { WALLPAPERS } from './wallpaper.js';

export function initTopbar() {
  const bar = $('#topbar');
  const appBtn = h('button', { class: 'tb-app', type: 'button', 'aria-haspopup': 'menu' }, h('span', { class: 'tb-app-icon' }), h('span', { class: 'tb-app-name', text: 'Relay' }), h('span', { class: 'tb-caret', html: svg('down', 12) }));
  const orb = h('button', { class: 'tb-orb', type: 'button', 'aria-label': 'Open App Library', title: 'App Library' }, h('span', { class: 'orb-mini' }));
  const left = h('div', { class: 'tb-pill tb-left' }, orb, appBtn);

  const islandStatus = h('span', { class: 'island-status' });
  const islandTime = h('span', { class: 'island-time' });
  const islandDate = h('span', { class: 'island-date' });
  const island = h('button', { class: 'tb-pill island', type: 'button', 'aria-label': 'Control Center', 'aria-haspopup': 'dialog' }, islandStatus, islandTime, islandDate);

  const engineChip = h('button', { class: 'tb-engine', type: 'button', 'aria-haspopup': 'dialog' }, h('span', { class: 'engine-dot' }), h('span', { class: 'engine-label', text: 'Starting…' }));
  const searchBtn = h('button', { class: 'tb-btn', type: 'button', 'aria-label': 'Search (Ctrl K)', title: 'Search  ·  Ctrl K', html: svg('search', 17) });
  const badge = h('span', { class: 'tb-badge', hidden: true });
  const bellBtn = h('button', { class: 'tb-btn', type: 'button', 'aria-label': 'Notifications', title: 'Notifications', 'aria-haspopup': 'dialog' }, h('span', { html: svg('bell', 17) }), badge);
  const ccBtn = h('button', { class: 'tb-btn', type: 'button', 'aria-label': 'Control Center', title: 'Control Center', 'aria-haspopup': 'dialog', html: svg('sparkle', 17) });
  const right = h('div', { class: 'tb-pill tb-right' }, engineChip, searchBtn, bellBtn, ccBtn);
  bar.replaceChildren(left, island, right);

  orb.addEventListener('click', () => { playSound('click'); bus.emit('launcher:open'); });
  appBtn.addEventListener('click', () => appMenu(appBtn));
  island.addEventListener('click', () => controlCenter(island));
  ccBtn.addEventListener('click', () => controlCenter(ccBtn));
  bellBtn.addEventListener('click', () => notificationCenter(bellBtn));
  engineChip.addEventListener('click', () => enginePanel(engineChip));
  searchBtn.addEventListener('click', () => bus.emit('spotlight:open'));

  // --- live parts ---
  const updateApp = () => {
    const w = focusedWindow();
    const app = w ? getApp(w.appId) : null;
    appBtn.querySelector('.tb-app-name').textContent = app ? app.name : 'Desktop';
    appBtn.querySelector('.tb-app-icon').replaceChildren(app ? appIcon(app, 16) : h('span', { html: svg('desktop', 15) }));
  };
  bus.on('wm:focus', updateApp);
  bus.on('wm:change', updateApp);
  updateApp();

  const updateClock = () => {
    const d = new Date();
    islandTime.textContent = fmtTime(d, { h24: settings.clock24 });
    islandDate.textContent = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  };
  updateClock();
  setInterval(updateClock, 1000);

  const updateStatus = () => {
    const t = timer.state;
    const s = lofi.state;
    island.classList.toggle('has-status', s.playing || t.running || t.remaining > 0);
    if (t.running || t.remaining > 0) {
      islandStatus.replaceChildren(h('span', { class: 'island-ico', html: svg('timer', 14) }), h('span', { text: fmtDuration(t.remaining) }));
      island.style.setProperty('--island-tint', '#ffb020');
    } else if (s.playing) {
      islandStatus.replaceChildren(h('span', { class: 'eq' }, h('i'), h('i'), h('i'), h('i')), h('span', { class: 'island-mood', text: s.mood.name }));
      island.style.setProperty('--island-tint', s.mood.colors[0]);
    } else islandStatus.replaceChildren();
  };
  bus.on('lofi', updateStatus);
  bus.on('timer', updateStatus);
  updateStatus();

  const updateEngine = () => {
    const label = engineChip.querySelector('.engine-label');
    engineChip.dataset.state = engine.status === 'starting' ? 'starting' : engine.active;
    label.textContent = engine.status === 'starting' ? 'Starting…' : ENGINE_NAMES[engine.active];
    engineChip.title = engine.status === 'starting' ? 'Proxy engine is starting' : `Pages load with ${ENGINE_NAMES[engine.active]}`;
  };
  bus.on('engine', updateEngine);
  updateEngine();

  const updateBadge = () => {
    const n = notifications.unread;
    badge.hidden = !n;
    badge.textContent = n > 9 ? '9+' : String(n);
  };
  bus.on('notifications', updateBadge);
  updateBadge();
}

function appMenu(anchor) {
  const w = focusedWindow();
  const r = anchor.getBoundingClientRect();
  const app = w ? getApp(w.appId) : null;
  openMenu(r.left, r.bottom + 8, app ? [
    { header: app.name },
    w.appId === 'browser' ? { label: 'New tab', icon: 'plus', action: () => openApp('browser', { newTab: true }) } : null,
    { label: 'Minimize', icon: 'minimize', action: () => w.minimize() },
    { label: w.maximized ? 'Restore size' : 'Maximize', icon: 'maximize', action: () => w.toggleMax() },
    { label: 'Snap left', icon: 'back', action: () => w.snap('left') },
    { label: 'Snap right', icon: 'forward', action: () => w.snap('right') },
    '-',
    { label: `Close ${app.name}`, icon: 'close', action: () => w.close() },
    getWindows().length > 1 ? { label: 'Close all windows', icon: 'trash', danger: true, action: () => getWindows().forEach((x) => x.close()) } : null,
  ] : [
    { header: 'Desktop' },
    { label: 'App Library', icon: 'library', action: () => bus.emit('launcher:open') },
    { label: 'New browser tab', icon: 'compass', action: () => openApp('browser', { newTab: true }) },
    { label: 'Settings', icon: 'gear', action: () => openApp('settings') },
    { label: 'About Relay', icon: 'info', action: () => openApp('about') },
  ]);
}

function tile(iconName, label, on, onClick) {
  const b = h('button', { class: 'cc-tile' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(!!on) },
    h('span', { class: 'cc-tile-ico', html: svg(iconName, 18) }), h('span', { class: 'cc-tile-label', text: label }));
  b.addEventListener('click', () => {
    const next = !b.classList.contains('on');
    b.classList.toggle('on', next);
    b.setAttribute('aria-pressed', String(next));
    playSound('click');
    onClick(next);
  });
  return b;
}

function controlCenter(anchor) {
  const s = lofi.state;
  const moodIds = Object.keys(MOODS);
  const playBtn = h('button', { class: 'cc-play', type: 'button', 'aria-label': s.playing ? 'Pause' : 'Play', html: svg(s.playing ? 'pause' : 'play', 18) });
  const musicTitle = h('div', { class: 'cc-music-title', text: s.playing ? s.track.title : 'Lo-Fi Radio' });
  const musicSub = h('div', { class: 'cc-music-sub', text: s.mood.name });
  const off = bus.on('lofi', (st) => {
    playBtn.innerHTML = svg(st.playing ? 'pause' : 'play', 18);
    musicTitle.textContent = st.playing ? st.track.title : 'Lo-Fi Radio';
    musicSub.textContent = st.mood.name;
  });
  playBtn.addEventListener('click', () => lofi.toggle());

  const content = h('div', { class: 'cc' },
    h('div', { class: 'cc-grid' },
      tile(effectiveTheme() === 'dark' ? 'moon' : 'sun', 'Dark mode', effectiveTheme() === 'dark', (v) => setSetting('theme', v ? 'dark' : 'light')),
      tile('bell', 'Focus', notifications.focusMode, (v) => { notifications.setFocusMode(v); toast(v ? 'Focus on: notifications are silenced' : 'Focus off', { icon: 'bell' }); }),
      tile('volume', 'Sounds', settings.sounds, (v) => setSetting('sounds', v)),
      tile('wave', 'Smooth scroll', settings.smoothScroll, (v) => setSetting('smoothScroll', v)),
      tile('bolt', 'Battery saver', settings.performance, (v) => setSetting('performance', v)),
      tile('layout', 'Widgets', Object.values(settings.widgets).some(Boolean), (v) => setSetting('widgets', Object.fromEntries(Object.keys(settings.widgets).map((k) => [k, v]))))),
    h('div', { class: 'cc-music', style: `--m1:${s.mood.colors[0]};--m2:${s.mood.colors[1]}` },
      h('div', { class: 'cc-music-text' }, musicTitle, musicSub),
      h('button', { class: 'cc-mood', type: 'button', 'aria-label': 'Next mood', html: svg('shuffle', 16), onClick: () => lofi.setMood(moodIds[(moodIds.indexOf(lofi.state.mood.id) + 1) % moodIds.length]) }),
      playBtn),
    h('div', { class: 'cc-slider' }, h('span', { html: svg('volume', 16) }), slider({ min: 0, max: 100, value: Math.round(lofi.volume * 100), label: 'Music volume', onInput: (v) => lofi.setVolume(v / 100) })),
    h('div', { class: 'cc-slider' }, h('span', { html: svg('eye', 16) }), slider({ min: 0, max: 40, value: settings.blur, label: 'Glass blur', onInput: (v) => setSetting('blur', v) })),
    h('div', { class: 'cc-walls' }, WALLPAPERS.filter((w) => w.preview).map((w) => h('button', {
      class: 'cc-wall' + (settings.wallpaper === w.id ? ' on' : ''), type: 'button', title: w.name, 'aria-label': `${w.name} wallpaper`, style: `background:${w.preview}`,
      onClick: (e) => { setSetting('wallpaper', w.id); e.currentTarget.parentElement.querySelectorAll('.cc-wall').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); },
    }))),
    h('div', { class: 'cc-actions' },
      h('button', { class: 'btn', type: 'button', onClick: () => { closePopover(); toggleDesktop(); } }, h('span', { html: svg('desktop', 15) }), h('span', { text: 'Desktop' })),
      h('button', { class: 'btn', type: 'button', onClick: () => { closePopover(); openApp('settings'); } }, h('span', { html: svg('gear', 15) }), h('span', { text: 'Settings' })),
      h('button', { class: 'btn', type: 'button', onClick: () => { closePopover(); bus.emit('lock'); } }, h('span', { html: svg('lock', 15) }), h('span', { text: 'Lock' }))));
  openPopover(anchor, content, { align: anchor.classList.contains('island') ? 'center' : 'right', className: 'cc-pop', onClose: off, width: 340 });
}

function notificationCenter(anchor) {
  const listEl = h('div', { class: 'nc-list' });
  const draw = () => {
    const items = notifications.list;
    listEl.replaceChildren(...(items.length ? items.map((n) => h('div', { class: 'nc-item' + (n.read ? '' : ' unread') },
      h('span', { class: 'nc-ico', html: svg(n.icon || 'bell', 16) }),
      h('div', { class: 'nc-text' }, h('div', { class: 'nc-title', text: n.title }), n.body ? h('div', { class: 'nc-body', text: n.body }) : null, h('div', { class: 'nc-time', text: timeAgo(n.t) })),
      h('button', { class: 'nc-x', type: 'button', 'aria-label': 'Dismiss', html: svg('close', 13), onClick: () => { notifications.remove(n.id); draw(); } })))
      : [h('div', { class: 'nc-empty' }, h('span', { html: svg('bell', 28) }), h('div', { text: "You're all caught up" }))]));
  };
  draw();
  const content = h('div', { class: 'nc' },
    h('div', { class: 'nc-head' }, h('strong', { text: 'Notifications' }),
      h('button', { class: 'link-btn', type: 'button', text: 'Clear all', onClick: () => { notifications.clear(); draw(); } })),
    listEl);
  if (openPopover(anchor, content, { align: 'right', className: 'nc-pop', width: 340 })) notifications.markRead();
}

function enginePanel(anchor) {
  const rows = h('div', { class: 'eng-rows' });
  const choose = async (pref) => {
    setSetting('engine', pref);
    const used = await useEngine(pref);
    toast(`New pages will use ${ENGINE_NAMES[used]}`, { icon: 'shield' });
    draw();
  };
  const draw = () => {
    const opts = [
      ['auto', 'Automatic', 'Best available engine (recommended)'],
      ['scramjet', 'Scramjet', 'Newest engine, works with the most sites'],
      ['uv', 'Ultraviolet', 'Older engine, a good second try'],
      ['lite', 'Lite', 'Simple server proxy; no service worker needed'],
    ];
    rows.replaceChildren(...opts.map(([id, name, hint]) => {
      const state = id === 'auto' ? 'ok' : id === 'lite' ? 'ok' : engine.available[id] ? 'ok' : engine.errors[id] ? 'err' : 'idle';
      return h('button', { class: 'eng-row' + (settings.engine === id ? ' on' : ''), type: 'button', onClick: () => choose(id) },
        h('span', { class: `eng-state ${state}` }),
        h('span', { class: 'eng-text' }, h('strong', { text: name }), h('span', { text: engine.errors[id] && id !== 'auto' ? `Unavailable: ${engine.errors[id]}` : hint })),
        settings.engine === id ? h('span', { class: 'eng-check', html: svg('check', 16) }) : null);
    }));
  };
  draw();
  const off = bus.on('engine', draw);
  const content = h('div', { class: 'eng' },
    h('div', { class: 'eng-head' }, h('span', { html: svg('shield', 18) }), h('div', {}, h('strong', { text: 'Proxy engine' }), h('div', { class: 'muted', text: engine.status === 'starting' ? 'Starting up…' : `Now using ${ENGINE_NAMES[engine.active]}` }))),
    rows,
    h('p', { class: 'eng-note', text: "If a site won't load, open the ⋯ menu in its window and reload it with another engine." }));
  openPopover(anchor, content, { align: 'right', className: 'eng-pop', width: 360, onClose: off });
}
