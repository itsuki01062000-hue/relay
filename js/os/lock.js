// Lock / welcome screen: drag up, click, or press any key to enter.
import { h, fmtTime } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { settings } from '../core/settings.js';
import { playSound } from '../core/sound.js';
import { getPlace, forecast, describe, weatherArt } from '../core/weather.js';

let root;
let inner;
let timeEl;
let dateEl;
let greetEl;
let weatherEl;
let tick = 0;
let locked = false;

function greeting() {
  const hr = new Date().getHours();
  const part = hr < 5 ? 'Up late' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  return settings.name ? `${part}, ${settings.name}` : part;
}

export function initLock() {
  timeEl = h('div', { class: 'lock-time' });
  dateEl = h('div', { class: 'lock-date' });
  greetEl = h('div', { class: 'lock-greet' });
  weatherEl = h('div', { class: 'lock-weather' });
  inner = h('div', { class: 'lock-inner' }, dateEl, timeEl, greetEl, weatherEl);
  root = h('section', { id: 'lock', class: 'lock', hidden: true, 'aria-label': 'Lock screen', tabindex: '-1' },
    inner,
    h('div', { class: 'lock-foot' },
      h('div', { class: 'lock-chevron', html: svg('up', 22) }),
      h('button', { class: 'lock-enter', type: 'button', text: 'Click, press any key, or swipe up', onClick: unlock })));
  document.body.append(root);

  let start = null;
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    start = { y: e.clientY, t: performance.now(), moved: false };
    root.setPointerCapture(e.pointerId);
    inner.style.transition = 'none';
  });
  root.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dy = Math.min(0, e.clientY - start.y);
    if (dy < -4) start.moved = true;
    inner.style.transform = `translateY(${dy * 0.55}px)`;
    inner.style.opacity = String(1 + dy / 600);
  });
  root.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dy = e.clientY - start.y;
    const v = dy / (performance.now() - start.t);
    const moved = start.moved;
    start = null;
    inner.style.transition = '';
    if (!moved || dy < -110 || v < -0.6) unlock();
    else { inner.style.transform = ''; inner.style.opacity = ''; }
  });
  addEventListener('keydown', (e) => {
    if (!locked || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
    e.preventDefault();
    unlock();
  }, true);
  bus.on('lock', lock);
}

function update() {
  const d = new Date();
  timeEl.textContent = fmtTime(d, { h24: settings.clock24 }).replace(/\s?[AP]M$/i, '');
  dateEl.textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  greetEl.textContent = greeting();
}

async function loadWeather() {
  const place = getPlace();
  if (!place) { weatherEl.replaceChildren(); return; }
  try {
    const data = await forecast(place);
    const [label, kind] = describe(data.current.weather_code);
    weatherEl.replaceChildren(h('span', { html: weatherArt(kind, !!data.current.is_day, 30) }), h('span', { text: `${Math.round(data.current.temperature_2m)}° · ${label} in ${place.name}` }));
  } catch { weatherEl.replaceChildren(); }
}

export function lock() {
  if (locked) return;
  locked = true;
  update();
  loadWeather();
  clearInterval(tick);
  tick = setInterval(update, 1000);
  inner.style.transform = '';
  inner.style.opacity = '';
  root.hidden = false;
  root.classList.remove('unlocking');
  requestAnimationFrame(() => root.classList.add('shown'));
  document.documentElement.classList.add('is-locked');
  setTimeout(() => root.focus(), 50);
}

export function unlock() {
  if (!locked) return;
  locked = false;
  clearInterval(tick);
  playSound('unlock');
  root.classList.add('unlocking');
  root.classList.remove('shown');
  document.documentElement.classList.remove('is-locked');
  sessionStorage.setItem('relay:unlocked', '1');
  setTimeout(() => { root.hidden = true; root.classList.remove('unlocking'); }, 650);
  bus.emit('unlocked');
}

export const isLocked = () => locked;
