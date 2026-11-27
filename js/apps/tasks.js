// Tasks: quick to-dos with due dates, filters, drag to reorder, and a little celebration.
import { h, uid, todayKey } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { smooth } from '../core/smooth.js';
import { segmented } from '../core/ui.js';
import { playSound } from '../core/sound.js';
import { toast } from '../os/notify.js';

const SAMPLE = [
  { id: uid('t'), text: 'Try opening TikTok from the Dock', done: false, due: '' },
  { id: uid('t'), text: 'Press Ctrl+K and search for anything', done: false, due: '' },
  { id: uid('t'), text: 'Right-click the desktop to change the wallpaper', done: false, due: '' },
];

function dueLabel(due) {
  if (!due) return null;
  const today = todayKey();
  const d = new Date(due + 'T00:00');
  const t = new Date(today + 'T00:00');
  const diff = Math.round((d - t) / 86_400_000);
  if (diff === 0) return ['Today', 'today'];
  if (diff === 1) return ['Tomorrow', ''];
  if (diff < 0) return [diff === -1 ? 'Yesterday' : `${-diff} days late`, 'late'];
  return [d.toLocaleDateString([], { month: 'short', day: 'numeric' }), ''];
}

export default function mount(win) {
  let tasks = store.get('tasks', SAMPLE);
  let filter = 'all';
  const save = () => store.set('tasks', tasks);

  const input = h('input', { class: 'field tk-input', type: 'text', placeholder: 'Add a task and press Enter', 'aria-label': 'New task', maxlength: 200 });
  const due = h('input', { class: 'field tk-due', type: 'date', 'aria-label': 'Due date (optional)', title: 'Due date (optional)' });
  const addBtn = h('button', { class: 'btn accent', type: 'submit' }, h('span', { html: svg('plus', 15) }), h('span', { text: 'Add' }));
  const form = h('form', { class: 'tk-form' }, input, due, addBtn);
  const counter = h('div', { class: 'tk-count' });
  const seg = segmented([{ value: 'all', label: 'All' }, { value: 'active', label: 'To do' }, { value: 'done', label: 'Done' }], filter, (v) => { filter = v; render(); }, { label: 'Filter tasks' });
  const listEl = h('ul', { class: 'tk-list' });
  const clearBtn = h('button', { class: 'link-btn', type: 'button', text: 'Clear completed' });
  const fx = h('canvas', { class: 'tk-fx', 'aria-hidden': 'true' });
  win.body.append(h('div', { class: 'tk' },
    h('div', { class: 'tk-head' }, h('div', {}, h('h2', { text: 'Tasks' }), counter), seg),
    form,
    h('div', { class: 'tk-scroll' }, listEl),
    h('div', { class: 'tk-foot' }, clearBtn)), fx);
  smooth(listEl.parentElement);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    tasks.unshift({ id: uid('t'), text, done: false, due: due.value, created: Date.now() });
    input.value = '';
    due.value = '';
    save();
    playSound('pop');
    render();
  });
  clearBtn.addEventListener('click', () => {
    const removed = tasks.filter((t) => t.done);
    if (!removed.length) return;
    tasks = tasks.filter((t) => !t.done);
    save();
    render();
    toast(`Cleared ${removed.length} completed task${removed.length === 1 ? '' : 's'}`, { icon: 'trash', action: () => { tasks.push(...removed); save(); render(); }, actionLabel: 'Undo' });
  });

  function render() {
    const left = tasks.filter((t) => !t.done).length;
    counter.textContent = tasks.length ? (left ? `${left} to do` : 'All done 🎉') : 'Nothing here yet';
    clearBtn.hidden = !tasks.some((t) => t.done);
    const shown = tasks.filter((t) => (filter === 'all' ? true : filter === 'done' ? t.done : !t.done));
    listEl.replaceChildren(...(shown.length ? shown.map(item) : [h('li', { class: 'tk-empty' }, h('span', { html: svg('tasks', 30) }), h('span', { text: filter === 'done' ? 'Nothing finished yet.' : 'You’re all caught up.' }))]));
  }

  function item(t) {
    const check = h('button', { class: 'tk-check' + (t.done ? ' on' : ''), type: 'button', role: 'checkbox', 'aria-checked': String(t.done), 'aria-label': t.done ? 'Mark as not done' : 'Mark as done', html: svg('check', 14) });
    const text = h('span', { class: 'tk-text', text: t.text, title: 'Double-click to edit' });
    const label = dueLabel(t.due);
    const li = h('li', { class: 'tk-item' + (t.done ? ' done' : ''), dataset: { id: t.id } },
      h('span', { class: 'tk-grip', 'aria-hidden': 'true', html: svg('drag', 14) }),
      check, text,
      label ? h('span', { class: `tk-chip ${label[1]}`, text: label[0] }) : null,
      h('button', { class: 'tk-del', type: 'button', 'aria-label': 'Delete task', html: svg('close', 13) }));
    check.addEventListener('click', () => {
      t.done = !t.done;
      save();
      playSound(t.done ? 'pop' : 'click');
      li.classList.toggle('done', t.done);
      check.classList.toggle('on', t.done);
      if (t.done && tasks.every((x) => x.done)) celebrate();
      setTimeout(render, 220);
    });
    text.addEventListener('dblclick', () => {
      text.contentEditable = 'true';
      text.focus();
      document.getSelection().selectAllChildren(text);
    });
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); text.blur(); }
      if (e.key === 'Escape') { text.textContent = t.text; text.blur(); }
    });
    text.addEventListener('blur', () => {
      if (text.contentEditable !== 'true') return;
      text.contentEditable = 'false';
      const v = text.textContent.trim();
      if (v) { t.text = v; save(); } else text.textContent = t.text;
    });
    li.querySelector('.tk-del').addEventListener('click', () => {
      const i = tasks.indexOf(t);
      tasks.splice(i, 1);
      save();
      li.classList.add('leaving');
      setTimeout(render, 180);
      toast('Task deleted', { icon: 'trash', action: () => { tasks.splice(i, 0, t); save(); render(); }, actionLabel: 'Undo' });
    });
    li.querySelector('.tk-grip').addEventListener('pointerdown', (e) => dragItem(e, li, t));
    return li;
  }

  function dragItem(e, li, t) {
    e.preventDefault();
    const sy = e.clientY;
    li.classList.add('dragging');
    li.setPointerCapture(e.pointerId);
    const move = (ev) => { li.style.transform = `translateY(${ev.clientY - sy}px)`; };
    const up = (ev) => {
      li.removeEventListener('pointermove', move);
      li.removeEventListener('pointerup', up);
      li.classList.remove('dragging');
      li.style.transform = '';
      const items = [...listEl.querySelectorAll('.tk-item')].filter((x) => x !== li);
      const target = items.find((x) => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      tasks.splice(tasks.indexOf(t), 1);
      const at = target ? tasks.findIndex((x) => x.id === target.dataset.id) : tasks.length;
      tasks.splice(at < 0 ? tasks.length : at, 0, t);
      save();
      render();
    };
    li.addEventListener('pointermove', move);
    li.addEventListener('pointerup', up);
  }

  function celebrate() {
    if (document.documentElement.classList.contains('reduce-motion')) return;
    playSound('chime');
    const r = win.body.getBoundingClientRect();
    fx.width = r.width;
    fx.height = r.height;
    const c = fx.getContext('2d');
    const colors = ['#ff5f7e', '#ffb020', '#3ddc97', '#4f8cff', '#c084fc', '#22d3ee'];
    const parts = Array.from({ length: 140 }, () => ({ x: r.width / 2, y: r.height * 0.35, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -12 - 4, s: 4 + Math.random() * 5, a: Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)] }));
    let frames = 0;
    const step = () => {
      c.clearRect(0, 0, fx.width, fx.height);
      for (const p of parts) {
        p.vy += 0.35;
        p.x += p.vx;
        p.y += p.vy;
        p.a += 0.2;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.a);
        c.fillStyle = p.c;
        c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        c.restore();
      }
      if (++frames < 110) requestAnimationFrame(step);
      else c.clearRect(0, 0, fx.width, fx.height);
    };
    step();
  }

  render();
  setTimeout(() => input.focus(), 50);
  return {};
}
