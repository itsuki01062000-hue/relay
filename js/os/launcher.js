// App Library: every app, searchable and grouped, plus "Add a website".
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { smooth } from '../core/smooth.js';
import { playSound } from '../core/sound.js';
import { resolveInput } from '../core/settings.js';
import { allApps, appIcon, openApp, CATEGORIES, addCustomApp, removeCustomApp } from './apps.js';
import { openMenu } from './menu.js';
import { places } from './places.js';
import { toast } from './notify.js';

let root;
let input;
let content;
let chipsEl;
let scroller;
let category = 'All';
let isOpen = false;
let lastFocus = null;

const CATEGORY_ICONS = { All: 'grid', Social: 'user', Video: 'play', Music: 'music', Games: 'gamepad', School: 'note', Tools: 'gear', Relay: 'orb' };

export function initLauncher() {
  input = h('input', { class: 'lx-input', type: 'search', placeholder: 'Search apps, or type a website', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Search apps' });
  chipsEl = h('div', { class: 'lx-chips', role: 'tablist' });
  content = h('div', { class: 'lx-content' });
  const scrollEl = h('div', { class: 'lx-scroll' }, content);
  scroller = smooth(scrollEl);
  root = h('div', { id: 'launcher', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'App Library' },
    h('div', { class: 'lx-backdrop', onClick: hide }),
    h('div', { class: 'lx-panel' },
      h('div', { class: 'lx-head' },
        h('label', { class: 'lx-search' }, h('span', { html: svg('search', 18) }), input),
        h('button', { class: 'lx-close', type: 'button', 'aria-label': 'Close App Library', html: svg('close', 18), onClick: hide })),
      chipsEl,
      scrollEl));
  document.body.append(root);

  input.addEventListener('input', () => render());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); content.querySelector('.lx-tile')?.focus(); }
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = content.querySelector('.lx-tile');
      if (first) first.click();
    }
  });
  // Escape closes the library wherever focus is (but closes the add form first if it's open).
  document.addEventListener('keydown', (e) => {
    if (!isOpen || e.key !== 'Escape') return;
    e.preventDefault();
    const form = root.querySelector('.lx-form-wrap');
    if (form) form.remove();
    else hide();
  });
  root.addEventListener('keydown', (e) => {
    if (e.target.classList?.contains('lx-tile') && e.key.startsWith('Arrow')) { e.preventDefault(); moveFocus(e.target, e.key); }
    else if (e.target.classList?.contains('lx-tile') && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { input.focus(); }
  });

  bus.on('launcher:open', show);
  bus.on('launcher:toggle', () => (isOpen ? hide() : show()));
  bus.on('apps:catalog', () => { if (isOpen) render(); });
}

export function show() {
  if (isOpen) { input.focus(); return; }
  isOpen = true;
  lastFocus = document.activeElement;
  category = 'All';
  input.value = '';
  render();
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('open'));
  playSound('open');
  setTimeout(() => input.focus(), 40);
}

export function hide() {
  if (!isOpen) return;
  isOpen = false;
  root.classList.remove('open');
  setTimeout(() => { if (!isOpen) root.hidden = true; }, 240);
  if (lastFocus?.isConnected) lastFocus.focus?.();
}

function renderChips() {
  chipsEl.replaceChildren(...['All', ...CATEGORIES].map((c) => h('button', {
    class: 'lx-chip' + (c === category ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(c === category),
    onClick: () => { category = c; input.value = ''; playSound('click'); render(); scroller.scrollTo(0); },
  }, h('span', { html: svg(CATEGORY_ICONS[c], 14) }), h('span', { text: c === 'Relay' ? 'Built-in' : c }))));
}

function render() {
  renderChips();
  const q = input.value.trim().toLowerCase();
  const apps = allApps().filter((a) => a.id !== 'library');
  let i = 0;
  const sections = [];

  if (q) {
    const score = (a) => {
      const n = a.name.toLowerCase();
      if (n.startsWith(q)) return 3;
      if (n.includes(q)) return 2;
      if ((a.desc || '').toLowerCase().includes(q) || (a.url || '').includes(q) || a.category.toLowerCase().includes(q)) return 1;
      return 0;
    };
    const hits = apps.map((a) => [a, score(a)]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).map(([a]) => a);
    const web = h('button', { class: 'lx-tile lx-web', type: 'button', style: `--i:${i++}`, onClick: () => { hide(); openApp('browser', { url: resolveInput(input.value), newTab: true }); } },
      h('span', { class: 'app-icon glyph accent', style: '--s:64px', html: svg('globe', 30) }),
      h('span', { class: 'lx-name', text: /\s/.test(q) || !q.includes('.') ? `Search “${input.value.trim()}”` : `Open ${input.value.trim()}` }));
    sections.push(h('div', { class: 'lx-grid' }, hits.map((a) => tile(a, i++)), web));
    if (!hits.length) sections.unshift(h('p', { class: 'lx-empty', text: 'No apps match, but you can open it on the web:' }));
  } else if (category === 'All') {
    for (const c of CATEGORIES) {
      const list = apps.filter((a) => a.category === c);
      if (!list.length) continue;
      sections.push(h('section', { class: 'lx-section' },
        h('h3', { class: 'lx-title' }, h('span', { html: svg(CATEGORY_ICONS[c], 15) }), h('span', { text: c === 'Relay' ? 'Built-in apps' : c })),
        h('div', { class: 'lx-grid' }, list.map((a) => tile(a, i++)), c === 'Tools' ? addTile(i++) : null)));
    }
  } else {
    const list = apps.filter((a) => a.category === category);
    sections.push(h('div', { class: 'lx-grid' }, list.map((a) => tile(a, i++)), category !== 'Relay' ? addTile(i++) : null));
  }
  content.replaceChildren(...sections);
}

function tile(app, i) {
  const b = h('button', { class: 'lx-tile', type: 'button', style: `--i:${Math.min(i, 40)}`, dataset: { app: app.id }, title: app.desc || app.url || app.name },
    appIcon(app, 64), h('span', { class: 'lx-name', text: app.name }));
  b.addEventListener('click', () => { hide(); openApp(app.id); });
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); tileMenu(app, e.clientX, e.clientY); });
  b.addEventListener('pointermove', (e) => {
    const r = b.getBoundingClientRect();
    b.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -14}deg`);
    b.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 14}deg`);
  });
  b.addEventListener('pointerleave', () => { b.style.removeProperty('--rx'); b.style.removeProperty('--ry'); });
  return b;
}

function addTile(i) {
  const b = h('button', { class: 'lx-tile lx-add', type: 'button', style: `--i:${Math.min(i, 40)}` },
    h('span', { class: 'app-icon glyph dashed', style: '--s:64px', html: svg('plus', 28) }), h('span', { class: 'lx-name', text: 'Add a website' }));
  b.addEventListener('click', () => addForm());
  return b;
}

function tileMenu(app, x, y) {
  openMenu(x, y, [
    { header: app.name },
    { label: 'Open', icon: 'external', action: () => { hide(); openApp(app.id); } },
    app.url ? { label: 'Open in a Browser tab', icon: 'compass', action: () => { hide(); openApp('browser', { url: app.url, newTab: true }); } } : null,
    '-',
    places.isPinned(app.id) ? { label: 'Remove from Dock', icon: 'pin', action: () => places.unpin(app.id) } : { label: 'Keep in Dock', icon: 'pin', action: () => { places.pin(app.id); toast(`${app.name} added to the Dock`, { icon: 'pin' }); } },
    places.onDesktop(app.id) ? { label: 'Remove from Desktop', icon: 'desktop', action: () => places.removeFromDesktop(app.id) } : { label: 'Add to Desktop', icon: 'desktop', action: () => { places.addToDesktop(app.id); toast(`${app.name} added to the Desktop`, { icon: 'desktop' }); } },
    app.custom ? '-' : null,
    app.custom ? { label: 'Delete app', icon: 'trash', danger: true, action: () => { places.unpin(app.id); places.removeFromDesktop(app.id); removeCustomApp(app.id); } } : null,
  ]);
}

function addForm() {
  const name = h('input', { class: 'field', placeholder: 'Name, e.g. My Blog', maxlength: 40, required: true, 'aria-label': 'App name' });
  const url = h('input', { class: 'field', placeholder: 'Address, e.g. example.com', required: true, 'aria-label': 'Website address' });
  const cat = h('select', { class: 'field', 'aria-label': 'Category' }, CATEGORIES.filter((c) => c !== 'Relay').map((c) => h('option', { value: c, text: c, selected: c === 'Tools' })));
  const err = h('div', { class: 'form-error', 'aria-live': 'polite' });
  const close = () => overlay.remove();
  const form = h('form', { class: 'lx-form', onSubmit: (e) => {
    e.preventDefault();
    let v = url.value.trim();
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    let parsed;
    try { parsed = new URL(v); } catch { /* invalid */ }
    if (!parsed || !parsed.hostname.includes('.')) { err.textContent = "That address doesn't look right. Try something like example.com"; url.focus(); return; }
    const app = addCustomApp({ name: name.value.trim() || parsed.hostname.replace(/^www\./, ''), url: parsed.href, category: cat.value });
    places.addToDesktop(app.id);
    close();
    category = 'All';
    render();
    toast(`${app.name} added to your apps and Desktop`, { icon: 'plus' });
  } },
  h('h3', { text: 'Add a website as an app' }),
  h('p', { class: 'muted', text: 'It gets its own icon and opens in its own window.' }),
  name, url, cat, err,
  h('div', { class: 'form-actions' },
    h('button', { class: 'btn', type: 'button', text: 'Cancel', onClick: close }),
    h('button', { class: 'btn accent', type: 'submit', text: 'Add app' })));
  const overlay = h('div', { class: 'lx-form-wrap', onClick: (e) => { if (e.target === overlay) close(); } }, form);
  root.append(overlay);
  name.focus();
}

function moveFocus(from, key) {
  const tiles = [...content.querySelectorAll('.lx-tile')];
  const r0 = from.getBoundingClientRect();
  const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
  let best = null;
  let bestScore = Infinity;
  for (const t of tiles) {
    if (t === from) continue;
    const r = t.getBoundingClientRect();
    const dx = r.left + r.width / 2 - c0.x;
    const dy = r.top + r.height / 2 - c0.y;
    const ok = key === 'ArrowRight' ? dx > 4 && Math.abs(dy) < r0.height / 2
      : key === 'ArrowLeft' ? dx < -4 && Math.abs(dy) < r0.height / 2
        : key === 'ArrowDown' ? dy > 4 : dy < -4;
    if (!ok) continue;
    const score = key === 'ArrowDown' || key === 'ArrowUp' ? Math.abs(dy) * 3 + Math.abs(dx) : Math.abs(dx);
    if (score < bestScore) { bestScore = score; best = t; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  else if (key === 'ArrowUp') input.focus();
}
