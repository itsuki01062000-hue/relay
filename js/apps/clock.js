// Clock: world clocks, a stopwatch with laps, and a countdown timer.
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { bus } from '../core/bus.js';
import { settings } from '../core/settings.js';
import { segmented } from '../core/ui.js';
import { timer, fmtDuration } from '../core/timer.js';
import { smooth } from '../core/smooth.js';
import { playSound } from '../core/sound.js';

const ZONES = [
  ['Honolulu', 'Pacific/Honolulu'], ['Los Angeles', 'America/Los_Angeles'], ['Denver', 'America/Denver'], ['Chicago', 'America/Chicago'],
  ['New York', 'America/New_York'], ['São Paulo', 'America/Sao_Paulo'], ['London', 'Europe/London'], ['Paris', 'Europe/Paris'],
  ['Berlin', 'Europe/Berlin'], ['Cairo', 'Africa/Cairo'], ['Lagos', 'Africa/Lagos'], ['Moscow', 'Europe/Moscow'], ['Dubai', 'Asia/Dubai'],
  ['Mumbai', 'Asia/Kolkata'], ['Bangkok', 'Asia/Bangkok'], ['Singapore', 'Asia/Singapore'], ['Shanghai', 'Asia/Shanghai'],
  ['Seoul', 'Asia/Seoul'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney'], ['Auckland', 'Pacific/Auckland'],
];

export default function mount(win, { arg }) {
  let tab = arg?.tab || 'world';
  const seg = segmented([{ value: 'world', label: 'World' }, { value: 'stopwatch', label: 'Stopwatch' }, { value: 'timer', label: 'Timer' }], tab, (v) => show(v), { label: 'Clock mode' });
  const views = { world: worldView(), stopwatch: stopwatchView(), timer: timerView() };
  const stage = h('div', { class: 'ck-stage' }, Object.values(views).map((v) => v.el));
  win.body.append(h('div', { class: 'ck' }, h('div', { class: 'ck-top' }, seg), stage));

  function show(v) {
    tab = v;
    seg.select(v);
    for (const [k, view] of Object.entries(views)) view.el.hidden = k !== v;
  }
  show(tab);

  return {
    open(a) { if (a?.tab) show(a.tab); },
    destroy() { Object.values(views).forEach((v) => v.destroy?.()); },
  };
}

function worldView() {
  let zones = store.get('worldClocks', ['America/New_York', 'Europe/London', 'Asia/Tokyo']);
  const big = h('div', { class: 'ck-big' });
  const date = h('div', { class: 'ck-date' });
  const list = h('div', { class: 'ck-list' });
  const select = h('select', { class: 'field', 'aria-label': 'Add a city' }, h('option', { value: '', text: 'Add a city…' }), ZONES.map(([name, tz]) => h('option', { value: tz, text: name })));
  select.addEventListener('change', () => {
    if (select.value && !zones.includes(select.value)) { zones = [...zones, select.value]; store.set('worldClocks', zones); draw(); }
    select.value = '';
  });
  const el = h('div', { class: 'ck-world' }, h('div', { class: 'ck-hero' }, big, date), list, select);
  smooth(list);

  function draw() {
    const now = new Date();
    big.textContent = now.toLocaleTimeString([], { hour: settings.clock24 ? '2-digit' : 'numeric', minute: '2-digit', second: '2-digit', hour12: !settings.clock24 });
    date.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + ' · ' + Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
    const localOffset = -now.getTimezoneOffset();
    list.replaceChildren(...zones.map((tz) => {
      const name = ZONES.find((z) => z[1] === tz)?.[0] || tz.split('/').pop().replace(/_/g, ' ');
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23', minute: 'numeric', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map((p) => [p.type, p.value]));
      const there = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
      const diffH = Math.round((there - (now.getTime() + localOffset * 60_000)) / 3_600_000 * 2) / 2;
      const hour = +parts.hour;
      const night = hour < 6 || hour >= 19;
      const dayDiff = new Date(there).getUTCDate() !== new Date(now.getTime() + localOffset * 60_000).getUTCDate();
      return h('div', { class: 'ck-row' },
        h('span', { class: 'ck-dn', html: svg(night ? 'moon' : 'sun', 18) }),
        h('div', { class: 'ck-city' }, h('strong', { text: name }), h('span', { class: 'muted', text: `${diffH === 0 ? 'Same time' : (diffH > 0 ? '+' : '') + diffH + 'h'}${dayDiff ? (there > now.getTime() + localOffset * 60_000 ? ', tomorrow' : ', yesterday') : ''}` })),
        h('span', { class: 'ck-time', text: now.toLocaleTimeString([], { timeZone: tz, hour: settings.clock24 ? '2-digit' : 'numeric', minute: '2-digit', hour12: !settings.clock24 }) }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove ${name}`, html: svg('close', 14), onClick: () => { zones = zones.filter((z) => z !== tz); store.set('worldClocks', zones); draw(); } }));
    }));
  }
  draw();
  const id = setInterval(() => { if (!el.hidden) draw(); }, 1000);
  return { el, destroy: () => clearInterval(id) };
}

function stopwatchView() {
  let start = 0;
  let acc = 0;
  let running = false;
  let laps = [];
  let raf = 0;
  const display = h('div', { class: 'ck-sw' });
  const startBtn = h('button', { class: 'btn accent big', type: 'button' });
  const lapBtn = h('button', { class: 'btn big', type: 'button' });
  const lapList = h('div', { class: 'ck-laps' });
  const el = h('div', { class: 'ck-stopwatch' }, display, h('div', { class: 'ck-btns' }, lapBtn, startBtn), lapList);
  smooth(lapList);
  const elapsed = () => acc + (running ? performance.now() - start : 0);
  const tick = () => { display.textContent = fmtDuration(elapsed(), { tenths: true }); if (running) raf = requestAnimationFrame(tick); };
  function draw() {
    startBtn.textContent = running ? 'Stop' : acc ? 'Resume' : 'Start';
    startBtn.classList.toggle('danger', running);
    lapBtn.textContent = running ? 'Lap' : 'Reset';
    lapBtn.disabled = !running && !acc;
    const times = laps.map((l, i) => l - (laps[i - 1] || 0));
    const best = Math.min(...times);
    const worst = Math.max(...times);
    lapList.replaceChildren(...laps.map((l, i) => {
      const t = times[i];
      return h('div', { class: 'ck-lap' + (laps.length > 1 && t === best ? ' best' : '') + (laps.length > 1 && t === worst ? ' worst' : '') },
        h('span', { text: `Lap ${i + 1}` }), h('span', { text: fmtDuration(t, { tenths: true }) }), h('span', { class: 'muted', text: fmtDuration(l, { tenths: true }) }));
    }).reverse());
    tick();
  }
  startBtn.addEventListener('click', () => {
    playSound('click');
    if (running) { acc += performance.now() - start; running = false; cancelAnimationFrame(raf); }
    else { start = performance.now(); running = true; }
    draw();
  });
  lapBtn.addEventListener('click', () => {
    playSound('click');
    if (running) laps.push(elapsed());
    else { acc = 0; laps = []; }
    draw();
  });
  draw();
  return { el, destroy: () => cancelAnimationFrame(raf) };
}

function timerView() {
  const R = 92;
  const C = 2 * Math.PI * R;
  const ring = h('div', { class: 'ck-ring', html: `<svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="${R}" class="ck-ring-bg"/><circle cx="110" cy="110" r="${R}" class="ck-ring-fg" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>` });
  const readout = h('div', { class: 'ck-readout' });
  const labelOut = h('div', { class: 'ck-tlabel muted' });
  ring.append(h('div', { class: 'ck-ring-text' }, readout, labelOut));
  const minutes = h('input', { class: 'field ck-min', type: 'number', min: 0, max: 600, value: 5, 'aria-label': 'Minutes' });
  const seconds = h('input', { class: 'field ck-min', type: 'number', min: 0, max: 59, value: 0, 'aria-label': 'Seconds' });
  const label = h('input', { class: 'field', type: 'text', placeholder: 'Label (optional)', maxlength: 30, 'aria-label': 'Timer label' });
  const presets = h('div', { class: 'ck-presets' }, [1, 3, 5, 10, 15, 25, 45].map((m) => h('button', { class: 'chip', type: 'button', text: m === 25 ? '25 · Focus' : `${m} min`, onClick: () => { timer.start(m * 60_000, m === 25 ? 'Focus' : label.value.trim()); } })));
  const startBtn = h('button', { class: 'btn accent big', type: 'button' });
  const resetBtn = h('button', { class: 'btn big', type: 'button', text: 'Reset' });
  const setup = h('div', { class: 'ck-setup' }, h('div', { class: 'ck-inputs' }, minutes, h('span', { text: 'min' }), seconds, h('span', { text: 'sec' })), label, presets);
  const el = h('div', { class: 'ck-timer' }, ring, setup, h('div', { class: 'ck-btns' }, resetBtn, startBtn));
  const fg = ring.querySelector('.ck-ring-fg');

  function draw() {
    const s = timer.state;
    const active = s.running || s.remaining > 0;
    readout.textContent = active ? fmtDuration(s.remaining) : fmtDuration((Number(minutes.value) * 60 + Number(seconds.value)) * 1000);
    labelOut.textContent = active ? (s.label || (s.running ? 'Running' : 'Paused')) : 'Ready';
    fg.style.strokeDashoffset = active && s.total ? String(C * (1 - s.remaining / s.total)) : '0';
    ring.classList.toggle('running', s.running);
    setup.hidden = active;
    startBtn.textContent = s.running ? 'Pause' : active ? 'Resume' : 'Start';
    resetBtn.disabled = !active;
  }
  startBtn.addEventListener('click', () => {
    const s = timer.state;
    if (s.running) timer.pause();
    else if (s.remaining > 0) timer.resume();
    else {
      const ms = (Number(minutes.value) * 60 + Number(seconds.value)) * 1000;
      if (ms <= 0) { minutes.focus(); return; }
      timer.start(ms, label.value.trim());
    }
  });
  resetBtn.addEventListener('click', () => timer.reset());
  minutes.addEventListener('input', draw);
  seconds.addEventListener('input', draw);
  const off = bus.on('timer', draw);
  draw();
  return { el, destroy: off };
}
