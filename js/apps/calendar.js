// Calendar: month view, events with colors and times, upcoming list.
import { h, uid, todayKey, pad2 } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { smooth } from '../core/smooth.js';
import { playSound } from '../core/sound.js';

const COLORS = ['#7c5cff', '#4f8cff', '#22c3ee', '#3ddc97', '#ffb020', '#ff6b4a', '#ff4d8d'];
const keyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export default function mount(win) {
  let events = store.get('events', []);
  const today = new Date();
  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let selected = todayKey();
  let color = COLORS[0];
  const save = () => store.set('events', events);

  const title = h('h2', { class: 'cal-title' });
  const prev = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Previous month', html: svg('back', 18), onClick: () => shift(-1) });
  const next = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next month', html: svg('forward', 18), onClick: () => shift(1) });
  const todayBtn = h('button', { class: 'btn small', type: 'button', text: 'Today', onClick: () => { view = new Date(today.getFullYear(), today.getMonth(), 1); selected = todayKey(); draw(); } });
  const weekdays = h('div', { class: 'cal-weekdays' }, [0, 1, 2, 3, 4, 5, 6].map((i) => h('span', { text: new Date(2024, 0, 7 + i).toLocaleDateString([], { weekday: 'short' }) })));
  const grid = h('div', { class: 'cal-grid', role: 'grid' });
  const dayTitle = h('h3', { class: 'cal-day-title' });
  const dayList = h('div', { class: 'cal-events' });
  const evTitle = h('input', { class: 'field', type: 'text', placeholder: 'New event', maxlength: 60, 'aria-label': 'Event name' });
  const evTime = h('input', { class: 'field cal-time', type: 'time', 'aria-label': 'Time (optional)' });
  const colorRow = h('div', { class: 'cal-colors' });
  const form = h('form', { class: 'cal-form' }, evTitle, h('div', { class: 'cal-form-row' }, evTime, colorRow, h('button', { class: 'btn accent', type: 'submit', text: 'Add' })));
  const upcoming = h('div', { class: 'cal-upcoming' });
  const side = h('aside', { class: 'cal-side' }, dayTitle, dayList, form, h('h3', { class: 'cal-sub', text: 'Coming up' }), upcoming);
  win.body.append(h('div', { class: 'cal' },
    h('section', { class: 'cal-main' }, h('div', { class: 'cal-head' }, title, h('span', { class: 'spacer' }), todayBtn, prev, next), weekdays, grid),
    side));
  smooth(side);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = evTitle.value.trim();
    if (!t) { evTitle.focus(); return; }
    events.push({ id: uid('e'), date: selected, time: evTime.value, title: t, color });
    save();
    playSound('pop');
    evTitle.value = '';
    evTime.value = '';
    draw();
  });

  function shift(n) {
    view = new Date(view.getFullYear(), view.getMonth() + n, 1);
    grid.classList.remove('slide-l', 'slide-r');
    void grid.offsetWidth;
    grid.classList.add(n > 0 ? 'slide-l' : 'slide-r');
    draw();
  }

  function draw() {
    title.textContent = view.toLocaleDateString([], { month: 'long', year: 'numeric' });
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    const tk = todayKey();
    const byDay = {};
    for (const ev of events) (byDay[ev.date] ||= []).push(ev);
    grid.replaceChildren(...Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const k = keyOf(d);
      const evs = byDay[k] || [];
      const cell = h('button', {
        class: 'cal-cell' + (d.getMonth() !== view.getMonth() ? ' out' : '') + (k === tk ? ' today' : '') + (k === selected ? ' sel' : ''),
        type: 'button', role: 'gridcell', 'aria-label': d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + (evs.length ? `, ${evs.length} event${evs.length > 1 ? 's' : ''}` : ''),
      }, h('span', { class: 'cal-num', text: String(d.getDate()) }), h('span', { class: 'cal-dots' }, evs.slice(0, 3).map((ev) => h('i', { style: `background:${ev.color}` }))));
      cell.addEventListener('click', () => { selected = k; if (d.getMonth() !== view.getMonth()) view = new Date(d.getFullYear(), d.getMonth(), 1); draw(); });
      cell.addEventListener('dblclick', () => evTitle.focus());
      return cell;
    }));
    const sd = new Date(selected + 'T00:00');
    dayTitle.textContent = selected === tk ? `Today · ${sd.toLocaleDateString([], { month: 'long', day: 'numeric' })}` : sd.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const list = (byDay[selected] || []).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    dayList.replaceChildren(...(list.length ? list.map(eventRow) : [h('div', { class: 'muted', text: 'Nothing planned. Add something below.' })]));
    colorRow.replaceChildren(...COLORS.map((c) => h('button', { class: 'cal-color' + (c === color ? ' on' : ''), type: 'button', style: `--c:${c}`, 'aria-label': `Color ${c}`, onClick: () => { color = c; draw(); } })));
    const soon = events.filter((e) => e.date >= tk).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 6);
    upcoming.replaceChildren(...(soon.length ? soon.map((ev) => h('button', { class: 'cal-up', type: 'button', onClick: () => { selected = ev.date; const d = new Date(ev.date + 'T00:00'); view = new Date(d.getFullYear(), d.getMonth(), 1); draw(); } },
      h('i', { style: `background:${ev.color}` }),
      h('span', { class: 'cal-up-date', text: ev.date === tk ? 'Today' : new Date(ev.date + 'T00:00').toLocaleDateString([], { month: 'short', day: 'numeric' }) }),
      h('span', { text: `${ev.time ? ev.time + ' · ' : ''}${ev.title}` })))
      : [h('div', { class: 'muted', text: 'No upcoming events.' })]));
  }

  function eventRow(ev) {
    return h('div', { class: 'cal-event', style: `--c:${ev.color}` },
      h('span', { class: 'cal-event-time', text: ev.time || 'All day' }),
      h('span', { class: 'cal-event-title', text: ev.title }),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Delete ${ev.title}`, html: svg('trash', 14), onClick: () => { events = events.filter((x) => x !== ev); save(); draw(); } }));
  }

  win.el.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) {
      e.preventDefault();
      const d = new Date(selected + 'T00:00');
      d.setDate(d.getDate() + step);
      selected = keyOf(d);
      if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) view = new Date(d.getFullYear(), d.getMonth(), 1);
      draw();
    }
    if (e.key === 'PageUp') { e.preventDefault(); shift(-1); }
    if (e.key === 'PageDown') { e.preventDefault(); shift(1); }
  });

  draw();
  return {};
}
