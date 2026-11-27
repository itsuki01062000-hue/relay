// Spotlight (Ctrl/⌘ K): apps, websites, math, history and quick commands.
import { h, hostOf } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { settings, setSetting, resolveInput, effectiveTheme, SEARCH_ENGINES } from '../core/settings.js';
import { evaluate, formatNumber, looksLikeMath } from '../core/expr.js';
import { getHistory, clearHistory } from '../core/history.js';
import { lofi } from '../core/lofi.js';
import { timer } from '../core/timer.js';
import { playSound } from '../core/sound.js';
import { allApps, appIcon, openApp } from './apps.js';
import { toggleDesktop } from './wm.js';
import { nextWallpaper } from './wallpaper.js';
import { toast } from './notify.js';

const COMMANDS = [
  { name: 'Toggle dark mode', icon: 'moon', k: 'theme light dark appearance', run: () => setSetting('theme', effectiveTheme() === 'dark' ? 'light' : 'dark') },
  { name: 'Next wallpaper', icon: 'image', k: 'background wallpaper change', run: nextWallpaper },
  { name: 'Show desktop', icon: 'desktop', k: 'minimize hide windows', run: toggleDesktop },
  { name: 'Lock Relay', icon: 'lock', k: 'lock screen away', run: () => bus.emit('lock') },
  { name: 'Play or pause Lo-Fi Radio', icon: 'music', k: 'lofi music radio play pause song', run: () => lofi.toggle() },
  { name: 'New browser tab', icon: 'plus', k: 'tab browser new web', run: () => openApp('browser', { newTab: true }) },
  { name: 'New note', icon: 'note', k: 'write note memo', run: () => openApp('notes', { newNote: true }) },
  { name: 'Start a 25-minute focus timer', icon: 'timer', k: 'pomodoro focus timer study', run: () => { timer.start(25 * 60_000, 'Focus'); toast('Focus timer started: 25 minutes', { icon: 'timer' }); } },
  { name: 'Start a 5-minute break timer', icon: 'timer', k: 'break timer rest', run: () => { timer.start(5 * 60_000, 'Break'); toast('Break timer started: 5 minutes', { icon: 'timer' }); } },
  { name: 'Toggle sound effects', icon: 'volume', k: 'sound effects audio mute', run: () => setSetting('sounds', !settings.sounds) },
  { name: 'Toggle battery saver', icon: 'bolt', k: 'performance battery saver fast', run: () => setSetting('performance', !settings.performance) },
  { name: 'Clear browsing history', icon: 'trash', k: 'history clear delete privacy', run: () => { clearHistory(); toast('Browsing history cleared', { icon: 'trash' }); } },
  { name: 'Open App Library', icon: 'library', k: 'apps launcher all', run: () => bus.emit('launcher:open') },
];

let root;
let input;
let list;
let items = [];
let sel = 0;
let isOpen = false;
let lastFocus = null;

export function initSpotlight() {
  input = h('input', { class: 'sp-input', type: 'text', placeholder: 'Search apps, the web, or type a command…', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'sp-list' });
  list = h('div', { class: 'sp-list', id: 'sp-list', role: 'listbox' });
  root = h('div', { id: 'spotlight', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Search' },
    h('div', { class: 'sp-box' },
      h('div', { class: 'sp-field' }, h('span', { class: 'sp-icon', html: svg('search', 20) }), input, h('kbd', { text: 'esc' })),
      list,
      h('div', { class: 'sp-foot' }, h('span', {}, h('kbd', { text: '↑' }), h('kbd', { text: '↓' }), ' to move'), h('span', {}, h('kbd', { text: '↵' }), ' to open'), h('span', { class: 'sp-foot-right', text: `Searches use ${SEARCH_ENGINES[settings.search]?.name || 'Bing'}` }))));
  document.body.append(root);
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  bus.on('spotlight:open', open);
  bus.on('spotlight:toggle', () => (isOpen ? close() : open()));
}

export function open() {
  if (isOpen) { input.select(); return; }
  isOpen = true;
  lastFocus = document.activeElement;
  input.value = '';
  sel = 0;
  render();
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('open'));
  root.querySelector('.sp-foot-right').textContent = `Searches use ${SEARCH_ENGINES[settings.search]?.name || 'Bing'}`;
  setTimeout(() => input.focus(), 10);
}

export function close() {
  if (!isOpen) return;
  isOpen = false;
  root.classList.remove('open');
  setTimeout(() => { if (!isOpen) root.hidden = true; }, 180);
  if (lastFocus?.isConnected && lastFocus.tagName !== 'IFRAME') lastFocus.focus?.();
}

function score(text, q) {
  const t = text.toLowerCase();
  if (t.startsWith(q)) return 3;
  if (t.split(/\s+/).some((w) => w.startsWith(q))) return 2;
  if (t.includes(q)) return 1;
  return 0;
}

function build(qRaw) {
  const q = qRaw.trim().toLowerCase();
  const out = [];
  const apps = allApps().filter((a) => a.id !== 'library');
  if (!q) {
    out.push({ group: 'Suggested' });
    for (const id of ['browser', 'tiktok', 'youtube', 'music', 'games']) {
      const a = apps.find((x) => x.id === id);
      if (a) out.push({ app: a, title: a.name, sub: a.desc || hostOf(a.url), run: () => openApp(a.id) });
    }
    const recent = getHistory().slice(0, 4);
    if (recent.length) {
      out.push({ group: 'Recently visited' });
      recent.forEach((x) => out.push({ icon: 'history', title: x.title, sub: hostOf(x.url), run: () => openApp('browser', { url: x.url, newTab: true }) }));
    }
    out.push({ group: 'Try' });
    COMMANDS.slice(0, 4).forEach((c) => out.push({ icon: c.icon, title: c.name, sub: 'Command', run: c.run }));
    return out;
  }

  if (looksLikeMath(qRaw)) {
    try {
      const v = formatNumber(evaluate(qRaw));
      out.push({ group: 'Calculator' });
      out.push({ icon: 'calculator', title: `= ${v}`, sub: 'Press Enter to copy', run: () => navigator.clipboard?.writeText(v.replace(/,/g, '')).then(() => toast(`Copied ${v}`, { icon: 'copy' })) });
    } catch { /* not math after all */ }
  }

  const url = resolveInput(qRaw);
  const isSearch = !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i.test(qRaw.trim()) || /\s/.test(qRaw.trim());
  out.push({ group: 'Web' });
  out.push({ icon: isSearch ? 'search' : 'globe', title: isSearch ? `Search the web for “${qRaw.trim()}”` : `Open ${qRaw.trim()}`, sub: isSearch ? SEARCH_ENGINES[settings.search]?.name : 'In a Browser tab', run: () => openApp('browser', { url, newTab: true }) });

  const appHits = apps.map((a) => [a, Math.max(score(a.name, q) * 2, score(a.category, q), a.desc ? score(a.desc, q) : 0)]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).slice(0, 7);
  if (appHits.length) {
    out.push({ group: 'Apps' });
    appHits.forEach(([a]) => out.push({ app: a, title: a.name, sub: a.url ? hostOf(a.url) : a.desc, run: () => openApp(a.id) }));
  }
  const cmdHits = COMMANDS.filter((c) => score(c.name, q) || c.k.split(' ').some((w) => w.startsWith(q))).slice(0, 5);
  if (cmdHits.length) {
    out.push({ group: 'Commands' });
    cmdHits.forEach((c) => out.push({ icon: c.icon, title: c.name, sub: 'Command', run: c.run }));
  }
  const hist = getHistory().filter((x) => x.title.toLowerCase().includes(q) || x.url.toLowerCase().includes(q)).slice(0, 5);
  if (hist.length) {
    out.push({ group: 'History' });
    hist.forEach((x) => out.push({ icon: 'history', title: x.title, sub: hostOf(x.url), run: () => openApp('browser', { url: x.url, newTab: true }) }));
  }
  // With an app match, put the best app first instead of the web search.
  if (appHits.length && appHits[0][1] >= 6) {
    const best = out.findIndex((x) => x.app === appHits[0][0]);
    sel = best;
  }
  return out;
}

function render() {
  items = build(input.value);
  const selectable = items.map((x, i) => (x.group ? -1 : i)).filter((i) => i >= 0);
  if (!selectable.includes(sel)) sel = selectable[0] ?? 0;
  list.replaceChildren(...items.map((it, i) => {
    if (it.group) return h('div', { class: 'sp-group', text: it.group });
    const row = h('div', { class: 'sp-item' + (i === sel ? ' sel' : ''), role: 'option', 'aria-selected': String(i === sel), id: `sp-${i}` },
      it.app ? appIcon(it.app, 30) : h('span', { class: 'sp-ico', html: svg(it.icon, 17) }),
      h('div', { class: 'sp-text' }, h('div', { class: 'sp-title', text: it.title }), it.sub ? h('div', { class: 'sp-sub', text: it.sub }) : null),
      i === sel ? h('kbd', { class: 'sp-enter', text: '↵' }) : null);
    row.addEventListener('pointermove', () => { if (sel !== i) { sel = i; paint(); } });
    row.addEventListener('click', () => run(i));
    return row;
  }));
  input.setAttribute('aria-activedescendant', `sp-${sel}`);
}

function paint() {
  list.querySelectorAll('.sp-item').forEach((row) => {
    const on = row.id === `sp-${sel}`;
    row.classList.toggle('sel', on);
    row.setAttribute('aria-selected', String(on));
    row.querySelector('.sp-enter')?.remove();
    if (on) row.append(h('kbd', { class: 'sp-enter', text: '↵' }));
  });
  input.setAttribute('aria-activedescendant', `sp-${sel}`);
  list.querySelector('.sp-item.sel')?.scrollIntoView({ block: 'nearest' });
}

function move(d) {
  const idx = items.map((x, i) => (x.group ? -1 : i)).filter((i) => i >= 0);
  if (!idx.length) return;
  const at = idx.indexOf(sel);
  sel = idx[(at + d + idx.length) % idx.length];
  paint();
}

function run(i) {
  const it = items[i];
  if (!it || it.group) return;
  close();
  playSound('click');
  setTimeout(() => it.run(), 60);
}
