// Desktop widgets. Drag any of them around; clicking opens the related app.
import { h, $, clamp, fmtTime, todayKey } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { bus } from '../core/bus.js';
import { settings, setSetting } from '../core/settings.js';
import { lofi, MOODS } from '../core/lofi.js';
import { visitedToday } from '../core/history.js';
import { getPlace, forecast, describe, weatherArt } from '../core/weather.js';
import { openApp } from './apps.js';

export const WIDGETS = [
  { id: 'clock', name: 'Clock' },
  { id: 'weather', name: 'Weather' },
  { id: 'music', name: 'Lo-Fi Radio' },
  { id: 'today', name: 'Today' },
  { id: 'sticky', name: 'Sticky note' },
];

const layer = () => $('#widgets');
let pos = store.get('widgetPos', {});
const cleanups = [];

export function toggleWidget(id) {
  setSetting('widgets', { ...settings.widgets, [id]: !settings.widgets[id] });
}

export function initWidgets() {
  render();
  bus.on('settings', ({ key }) => { if (['widgets', 'clock24', 'tempUnit'].includes(key)) render(); });
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(layout, 120); });
}

let sizeWatcher = null;

function render() {
  cleanups.splice(0).forEach((fn) => fn());
  sizeWatcher?.disconnect();
  const el = layer();
  el.replaceChildren();
  const builders = { clock: clockWidget, weather: weatherWidget, music: musicWidget, today: todayWidget, sticky: stickyWidget };
  for (const w of WIDGETS) {
    if (!settings.widgets[w.id]) continue;
    const node = builders[w.id]();
    node.classList.add('widget', `w-${w.id}`);
    node.dataset.widget = w.id;
    el.append(node);
    makeDraggable(node, w.id);
  }
  layout();
  // Widgets change height as their content loads (e.g. weather), so re-flow when they do.
  let pending = 0;
  sizeWatcher = new ResizeObserver(() => { cancelAnimationFrame(pending); pending = requestAnimationFrame(layout); });
  el.querySelectorAll('.widget').forEach((n) => sizeWatcher.observe(n));
}

// Widgets the user hasn't moved stack in columns from the right edge; a full column starts a new one.
function layout() {
  const TOP = 62;
  const COL = 264;
  let colRight = innerWidth - 20;
  let autoY = TOP;
  for (const node of layer().querySelectorAll('.widget')) {
    if (node.classList.contains('dragging')) continue;
    const p = pos[node.dataset.widget];
    if (p) { place(node, p.x, p.y); continue; }
    if (autoY > TOP && autoY + node.offsetHeight > innerHeight - 100) { colRight -= COL; autoY = TOP; }
    place(node, colRight - node.offsetWidth, autoY);
    autoY += node.offsetHeight + 14;
  }
}

function place(node, x, y) {
  node.style.left = clamp(x, 8, innerWidth - node.offsetWidth - 8) + 'px';
  node.style.top = clamp(y, 54, innerHeight - node.offsetHeight - 92) + 'px';
}

function makeDraggable(node, id) {
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, input, textarea, [contenteditable="true"], a')) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = sx - node.offsetLeft;
    const oy = sy - node.offsetTop;
    let dragging = false;
    try { node.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const move = (ev) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        dragging = true;
        node.classList.add('dragging');
      }
      place(node, ev.clientX - ox, ev.clientY - oy);
    };
    const up = () => {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      if (!dragging) return;
      node.classList.remove('dragging');
      node._dragged = true;
      setTimeout(() => { node._dragged = false; }, 0);
      pos[id] = { x: node.offsetLeft, y: node.offsetTop };
      store.set('widgetPos', pos);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
  });
  // a little tilt that follows the pointer
  node.addEventListener('pointermove', (e) => {
    if (node.classList.contains('dragging') || document.documentElement.classList.contains('reduce-motion')) return;
    const r = node.getBoundingClientRect();
    node.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -5}deg`);
    node.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 6}deg`);
  });
  node.addEventListener('pointerleave', () => { node.style.setProperty('--rx', '0deg'); node.style.setProperty('--ry', '0deg'); });
}

const clickable = (node, fn) => node.addEventListener('click', (e) => {
  if (node._dragged || e.target.closest('button, textarea, [contenteditable="true"]')) return;
  fn();
});

/* ---------------- clock ---------------- */
function clockWidget() {
  const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="${i % 3 ? 9 : 7}" x2="50" y2="${i % 3 ? 13 : 15}" transform="rotate(${i * 30} 50 50)"/>`).join('');
  const face = h('div', { class: 'clock-face', html: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" class="cf-ring"/><g class="cf-ticks">${ticks}</g><line class="cf-h" x1="50" y1="50" x2="50" y2="28"/><line class="cf-m" x1="50" y1="50" x2="50" y2="17"/><line class="cf-s" x1="50" y1="56" x2="50" y2="13"/><circle cx="50" cy="50" r="3.2" class="cf-pin"/></svg>` });
  const time = h('div', { class: 'wc-time' });
  const date = h('div', { class: 'wc-date' });
  const node = h('div', { class: 'widget-card', role: 'button', tabindex: '0', 'aria-label': 'Clock' }, face, h('div', { class: 'wc-text' }, time, date));
  const hEl = face.querySelector('.cf-h');
  const mEl = face.querySelector('.cf-m');
  const sEl = face.querySelector('.cf-s');
  let sTurns = 0;
  let lastS = -1;
  const tick = () => {
    const d = new Date();
    const s = d.getSeconds();
    if (s < lastS) sTurns++;
    lastS = s;
    sEl.style.transform = `rotate(${sTurns * 360 + s * 6}deg)`;
    mEl.style.transform = `rotate(${d.getMinutes() * 6 + s * 0.1}deg)`;
    hEl.style.transform = `rotate(${(d.getHours() % 12) * 30 + d.getMinutes() * 0.5}deg)`;
    time.textContent = fmtTime(d, { h24: settings.clock24 });
    date.textContent = d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  };
  tick();
  const id = setInterval(tick, 1000);
  cleanups.push(() => clearInterval(id));
  clickable(node, () => openApp('clock'));
  return node;
}

/* ---------------- weather ---------------- */
function weatherWidget() {
  const node = h('div', { class: 'widget-card', role: 'button', tabindex: '0', 'aria-label': 'Weather' });
  const draw = async () => {
    const place = getPlace();
    if (!place) {
      node.replaceChildren(
        h('div', { class: 'ww-empty' },
          h('div', { class: 'ww-art', html: weatherArt('partly', true, 54) }),
          h('div', {}, h('strong', { text: 'Weather' }), h('div', { class: 'muted', text: 'Add your city to see the forecast.' })),
          h('button', { class: 'btn small accent', type: 'button', text: 'Add city', onClick: () => openApp('weather') })));
      return;
    }
    node.replaceChildren(h('div', { class: 'muted', text: `Loading ${place.name}…` }));
    try {
      const data = await forecast(place);
      const c = data.current;
      const [label, kind] = describe(c.weather_code);
      const d0 = data.daily;
      const hours = data.hourly.time.map((t, i) => ({ t, temp: data.hourly.temperature_2m[i], code: data.hourly.weather_code[i], day: data.hourly.is_day[i] }))
        .filter((x) => new Date(x.t) > new Date()).slice(0, 5);
      node.replaceChildren(
        h('div', { class: 'ww-top' },
          h('div', {}, h('div', { class: 'ww-place', text: place.name }), h('div', { class: 'ww-temp', text: `${Math.round(c.temperature_2m)}°` })),
          h('div', { class: 'ww-art', html: weatherArt(kind, !!c.is_day, 58) })),
        h('div', { class: 'ww-cond', text: `${label} · H ${Math.round(d0.temperature_2m_max[0])}° L ${Math.round(d0.temperature_2m_min[0])}°` }),
        h('div', { class: 'ww-hours' }, hours.map((x) => h('div', { class: 'ww-hour' },
          h('span', { text: new Date(x.t).toLocaleTimeString([], { hour: 'numeric' }) }),
          h('span', { html: weatherArt(describe(x.code)[1], !!x.day, 22) }),
          h('b', { text: `${Math.round(x.temp)}°` })))));
    } catch (e) {
      node.replaceChildren(h('div', { class: 'muted', text: `Weather unavailable: ${e.message}` }));
    }
  };
  draw();
  const id = setInterval(draw, 15 * 60_000);
  const off = bus.on('weather:place', draw);
  cleanups.push(() => { clearInterval(id); off(); });
  clickable(node, () => openApp('weather'));
  return node;
}

/* ---------------- music ---------------- */
function musicWidget() {
  const bars = h('div', { class: 'wm-bars', 'aria-hidden': 'true' }, Array.from({ length: 5 }, (_, i) => h('span', { style: `animation-delay:${i * -0.17}s` })));
  const title = h('div', { class: 'wm-title' });
  const sub = h('div', { class: 'wm-sub' });
  const play = h('button', { class: 'wm-play', type: 'button', 'aria-label': 'Play' });
  const next = h('button', { class: 'wm-next', type: 'button', 'aria-label': 'Next mood', html: svg('next', 16) });
  const node = h('div', { class: 'widget-card', role: 'button', tabindex: '0', 'aria-label': 'Lo-Fi Radio' },
    h('div', { class: 'wm-art' }, bars),
    h('div', { class: 'wm-text' }, title, sub),
    h('div', { class: 'wm-ctrls' }, play, next));
  const ids = Object.keys(MOODS);
  const draw = () => {
    const s = lofi.state;
    node.style.setProperty('--m1', s.mood.colors[0]);
    node.style.setProperty('--m2', s.mood.colors[1]);
    node.classList.toggle('playing', s.playing);
    title.textContent = s.playing ? s.track.title : 'Lo-Fi Radio';
    sub.textContent = s.mood.name;
    play.innerHTML = svg(s.playing ? 'pause' : 'play', 18);
    play.setAttribute('aria-label', s.playing ? 'Pause' : 'Play');
  };
  play.addEventListener('click', () => lofi.toggle());
  next.addEventListener('click', () => lofi.setMood(ids[(ids.indexOf(lofi.state.mood.id) + 1) % ids.length]));
  draw();
  cleanups.push(bus.on('lofi', draw));
  clickable(node, () => openApp('music'));
  return node;
}

/* ---------------- today ---------------- */
function todayWidget() {
  const node = h('div', { class: 'widget-card' });
  const draw = () => {
    const d = new Date();
    const tasks = store.get('tasks', []).filter((t) => !t.done).length;
    const key = todayKey();
    const events = store.get('events', []).filter((e) => e.date >= key).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const ev = events[0];
    const pages = visitedToday();
    const row = (iconName, text, app) => h('button', { class: 'wt-row', type: 'button', onClick: () => openApp(app) }, h('span', { class: 'wt-ico', html: svg(iconName, 15) }), h('span', { text }));
    node.replaceChildren(
      h('div', { class: 'wt-head' },
        h('div', { class: 'wt-day', text: String(d.getDate()) }),
        h('div', {}, h('div', { class: 'wt-week', text: d.toLocaleDateString([], { weekday: 'long' }) }), h('div', { class: 'muted', text: d.toLocaleDateString([], { month: 'long', year: 'numeric' }) }))),
      row('tasks', tasks ? `${tasks} task${tasks === 1 ? '' : 's'} to do` : 'All tasks done', 'tasks'),
      row('calendar', ev ? `${ev.date === key ? 'Today' : new Date(ev.date + 'T00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}${ev.time ? ' ' + ev.time : ''} · ${ev.title}` : 'No upcoming events', 'calendar'),
      row('history', `${pages} page${pages === 1 ? '' : 's'} visited today`, 'history'));
  };
  draw();
  const offs = [store.on('tasks', draw), store.on('events', draw), bus.on('history', draw)];
  const id = setInterval(draw, 60_000);
  cleanups.push(() => { offs.forEach((f) => f()); clearInterval(id); });
  return node;
}

/* ---------------- sticky note ---------------- */
function stickyWidget() {
  const text = h('div', { class: 'ws-text', contenteditable: 'true', spellcheck: 'false', 'aria-label': 'Sticky note' });
  text.textContent = store.get('sticky', 'Drag me anywhere.\nClick to write a reminder ✍️');
  text.addEventListener('input', () => store.set('sticky', text.innerText));
  const colors = ['#ffe58a', '#ffc4d6', '#c7f0d8', '#cfe3ff', '#e5d4ff'];
  const node = h('div', { class: 'widget-card' }, h('div', { class: 'ws-grip', 'aria-hidden': 'true' }), text,
    h('div', { class: 'ws-colors' }, colors.map((c) => h('button', { type: 'button', class: 'ws-dot', style: `background:${c}`, 'aria-label': 'Note color', onClick: () => { node.style.setProperty('--note', c); store.set('stickyColor', c); } }))));
  node.style.setProperty('--note', store.get('stickyColor', colors[0]));
  return node;
}
