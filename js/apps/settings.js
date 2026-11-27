// Settings: every preference, grouped, with live preview.
import { h, downloadBlob } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { store } from '../core/store.js';
import { settings, setSetting, ACCENTS, SEARCH_ENGINES } from '../core/settings.js';
import { smooth } from '../core/smooth.js';
import { toggle, segmented, slider, row, button } from '../core/ui.js';
import { clearHistory } from '../core/history.js';
import { engine, ENGINE_NAMES, useEngine } from '../proxy/engine.js';
import { WALLPAPERS, setCustomWallpaper } from '../os/wallpaper.js';
import { WIDGETS, toggleWidget } from '../os/widgets.js';
import { places } from '../os/places.js';
import { toast, notify } from '../os/notify.js';

const SECTIONS = [
  ['profile', 'You', 'user'],
  ['appearance', 'Appearance', 'palette'],
  ['desktop', 'Desktop & Dock', 'layout'],
  ['motion', 'Motion & Sound', 'wave'],
  ['data', 'Data & Privacy', 'lock'],
];

export default function mount(win, { arg }) {
  const nav = h('nav', { class: 'set-nav', 'aria-label': 'Settings sections' });
  const main = h('div', { class: 'set-main' });
  const scroller = smooth(main);
  win.body.append(h('div', { class: 'set' }, nav, main));

  const navBtns = {};
  const sectionEls = {};
  for (const [id, label, iconName] of SECTIONS) {
    navBtns[id] = h('button', { class: 'set-nav-btn', type: 'button', onClick: () => goTo(id) }, h('span', { html: svg(iconName, 16) }), h('span', { text: label }));
    nav.append(navBtns[id]);
  }

  function section(id, title, ...children) {
    const el = h('section', { class: 'set-section', id: `set-${id}` }, h('h2', { class: 'set-h', text: title }), ...children);
    sectionEls[id] = el;
    return el;
  }
  const card = (...rows) => h('div', { class: 'set-card' }, ...rows);

  function goTo(id) {
    const el = sectionEls[id];
    if (el) scroller.scrollTo(el.offsetTop - 12);
    mark(id);
  }
  function mark(id) {
    for (const [k, b] of Object.entries(navBtns)) b.classList.toggle('on', k === id);
  }

  /* ---- profile ---- */
  const nameInput = h('input', { class: 'field', type: 'text', placeholder: 'Your name (optional)', value: settings.name, maxlength: 30, 'aria-label': 'Your name' });
  nameInput.addEventListener('change', () => { setSetting('name', nameInput.value.trim()); toast('Saved', { icon: 'check' }); });
  const profile = section('profile', 'You',
    card(row('Name', nameInput, 'Used for greetings on the lock screen and new tab page.'),
      row('Show the lock screen when Relay opens', toggle(settings.lockOnStart, (v) => setSetting('lockOnStart', v), 'Lock on start')),
      row('Reopen my apps and tabs', toggle(settings.restoreSession, (v) => setSetting('restoreSession', v), 'Restore session'), 'Picks up where you left off after a reload.')));

  /* ---- appearance ---- */
  const wallGrid = h('div', { class: 'set-walls' });
  const fileInput = h('input', { type: 'file', accept: 'image/*', hidden: true });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    try { await setCustomWallpaper(f); toast('Wallpaper updated', { icon: 'image' }); drawWalls(); }
    catch (e) { toast(e.message, { icon: 'alert' }); }
    fileInput.value = '';
  });
  function drawWalls() {
    const custom = store.get('wallpaperImage', null);
    wallGrid.replaceChildren(...WALLPAPERS.map((w) => {
      const bg = w.id === 'custom' ? (custom ? `center/cover url("${custom}")` : '') : w.preview;
      const b = h('button', { class: 'set-wall' + (settings.wallpaper === w.id ? ' on' : '') + (w.id === 'custom' && !custom ? ' empty' : ''), type: 'button', 'aria-label': w.name, style: bg ? `background:${bg}` : '' },
        w.id === 'custom' && !custom ? h('span', { class: 'set-wall-plus', html: svg('upload', 20) }) : null,
        h('span', { class: 'set-wall-name', text: w.name }));
      b.addEventListener('click', () => {
        if (w.id === 'custom' && !custom) { fileInput.click(); return; }
        setSetting('wallpaper', w.id);
        drawWalls();
      });
      return b;
    }));
  }
  drawWalls();
  const accentRow = h('div', { class: 'set-accents' });
  const drawAccents = () => {
    const picker = h('input', { type: 'color', class: 'set-color', value: settings.accent, 'aria-label': 'Custom accent color' });
    picker.addEventListener('input', () => setSetting('accent', picker.value));
    picker.addEventListener('change', drawAccents);
    accentRow.replaceChildren(...ACCENTS.map((c) => h('button', { class: 'set-accent' + (settings.accent === c ? ' on' : ''), type: 'button', style: `--c:${c}`, 'aria-label': `Accent ${c}`, onClick: () => { setSetting('accent', c); drawAccents(); } })), picker);
  };
  drawAccents();
  const appearance = section('appearance', 'Appearance',
    card(row('Theme', segmented([{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'auto', label: 'Auto' }], settings.theme, (v) => setSetting('theme', v), { label: 'Theme' })),
      row('Accent color', accentRow),
      row('Glass blur', slider({ min: 0, max: 40, value: settings.blur, label: 'Glass blur', format: (v) => `${v}px`, onInput: (v) => setSetting('blur', v) }), 'How frosted windows and panels look.')),
    h('h3', { class: 'set-sub', text: 'Wallpaper' }),
    wallGrid,
    h('div', { class: 'set-inline' }, button('Use my own photo…', () => fileInput.click(), { icon: h('span', { html: svg('upload', 15) }) }), fileInput,
      store.get('wallpaperImage', null) ? button('Remove photo', () => { store.remove('wallpaperImage'); if (settings.wallpaper === 'custom') setSetting('wallpaper', 'aurora'); drawWalls(); }, { variant: 'ghost' }) : null));

  /* ---- desktop ---- */
  const widgetToggles = WIDGETS.map((w) => row(w.name, toggle(settings.widgets[w.id], () => toggleWidget(w.id), w.name)));
  const desktop = section('desktop', 'Desktop & Dock',
    h('h3', { class: 'set-sub', text: 'Widgets' }),
    card(...widgetToggles),
    h('h3', { class: 'set-sub', text: 'Dock' }),
    card(row('Icon size', slider({ min: 38, max: 64, value: settings.dockSize, label: 'Dock icon size', format: (v) => `${v}px`, onInput: (v) => setSetting('dockSize', v) })),
      row('Magnify on hover', toggle(settings.dockMagnify, (v) => setSetting('dockMagnify', v), 'Magnify')),
      row('Web apps open in', segmented([{ value: 'window', label: 'Their own window' }, { value: 'tab', label: 'Browser tabs' }], settings.webAppMode, (v) => setSetting('webAppMode', v), { label: 'Web apps open in' }))),
    h('h3', { class: 'set-sub', text: 'Clock' }),
    card(row('24-hour time', toggle(settings.clock24, (v) => setSetting('clock24', v), '24-hour time')),
      row('Temperature', segmented([{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }], settings.tempUnit, (v) => setSetting('tempUnit', v), { label: 'Temperature unit' }))),
    h('div', { class: 'set-inline' }, button('Reset Dock and Desktop', () => { places.reset(); store.remove('widgetPos'); bus.emit('settings', { key: 'widgets' }); toast('Dock and Desktop reset', { icon: 'reload' }); }, { variant: 'ghost' })));

  /* ---- motion ---- */
  const motion = section('motion', 'Motion & Sound',
    card(row('Smooth scrolling', toggle(settings.smoothScroll, (v) => setSetting('smoothScroll', v), 'Smooth scrolling'), 'Eased scrolling in Relay’s apps, menus and lists.'),
      row('Smooth scrolling on websites', toggle(settings.siteSmooth, (v) => setSetting('siteSmooth', v), 'Smooth scrolling on websites'), 'Applies to pages you open next.'),
      row('Reduce motion', toggle(settings.reduceMotion, (v) => setSetting('reduceMotion', v), 'Reduce motion'), 'Turns off animations and the moving wallpaper.'),
      row('Battery saver', toggle(settings.performance, (v) => setSetting('performance', v), 'Battery saver'), 'Stops wallpaper animation and glass blur. Good for older laptops.'),
      row('Sound effects', toggle(settings.sounds, (v) => setSetting('sounds', v), 'Sound effects'), 'Soft clicks and chimes.')));

  /* ---- browser ---- */
  const engineStatus = h('div', { class: 'set-engines' });
  const drawEngines = () => {
    engineStatus.replaceChildren(...['scramjet', 'uv', 'lite'].map((m) => {
      const ok = m === 'lite' || engine.available[m];
      const err = engine.errors[m];
      return h('div', { class: 'set-engine' },
        h('span', { class: `eng-state ${ok ? 'ok' : err ? 'err' : 'idle'}` }),
        h('strong', { text: ENGINE_NAMES[m] }),
        h('span', { class: 'muted', text: ok ? (engine.active === m ? 'In use' : 'Ready') : err ? `Unavailable: ${err}` : 'Not started' }));
    }));
  };
  drawEngines();
  const offEngine = bus.on('engine', drawEngines);
  const engineSeg = segmented([{ value: 'auto', label: 'Auto' }, { value: 'scramjet', label: 'Scramjet' }, { value: 'uv', label: 'Ultraviolet' }, { value: 'lite', label: 'Lite' }], settings.engine, async (v) => {
    setSetting('engine', v);
    const used = await useEngine(v);
    toast(`New pages will load with ${ENGINE_NAMES[used]}`, { icon: 'shield' });
  }, { label: 'Proxy engine' });
  const searchSel = h('select', { class: 'field', 'aria-label': 'Search engine' }, Object.entries(SEARCH_ENGINES).map(([k, v]) => h('option', { value: k, text: v.name, selected: settings.search === k })));
  searchSel.addEventListener('change', () => setSetting('search', searchSel.value));
  const browserSec = section('browser', 'Browser & Engine',
    card(row('Proxy engine', engineSeg, 'Auto uses Scramjet, then Ultraviolet, then Lite.'), engineStatus),
    card(row('Search engine', searchSel)),
    h('p', { class: 'set-note', html: `${svg('info', 14)}<span>Sites load through Relay’s own server. Logins and cookies stay in this browser. Some sites block proxies or need you to sign in; if one won’t load, use <b>Reload with</b> in the ⋯ menu to try another engine.</span>` }));

  /* ---- data ---- */
  const importInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  importInput.addEventListener('change', async () => {
    const f = importInput.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== 'object' || !data.relay) throw new Error('This isn’t a Relay backup file.');
      store.importAll(data.data);
      toast('Backup restored. Reloading…', { icon: 'check' });
      setTimeout(() => location.reload(), 900);
    } catch (e) { toast(e.message || 'Could not read that file', { icon: 'alert' }); }
    importInput.value = '';
  });
  const data = section('data', 'Data & Privacy',
    card(
      row('Browsing history', button('Clear history', () => { clearHistory(); toast('Browsing history cleared', { icon: 'trash' }); }, { variant: 'ghost' })),
      row('Site data', button('Clear cookies & logins', () => clearSiteData(), { variant: 'ghost danger' }), 'Signs you out of every site opened in Relay.'),
      row('Backup', h('div', { class: 'set-inline tight' },
        button('Export', () => {
          const blob = new Blob([JSON.stringify({ relay: 2, exported: new Date().toISOString(), data: store.exportAll() }, null, 2)], { type: 'application/json' });
          downloadBlob(blob, `relay-backup-${new Date().toISOString().slice(0, 10)}.json`);
        }, { icon: h('span', { html: svg('download', 15) }) }),
        button('Import', () => importInput.click(), { icon: h('span', { html: svg('upload', 15) }) }), importInput), 'Settings, notes, tasks, shortcuts and layout.'),
      row('Start over', button('Reset Relay', () => {
        if (!confirm('Reset Relay? This removes your settings, notes, tasks, shortcuts and layout. Site logins are kept.')) return;
        store.clearAll();
        location.reload();
      }, { variant: 'ghost danger' }), 'Puts everything back to how it was the first time.')));

  main.append(profile, appearance, desktop, motion, data);

  // Highlight the section in view.
  const io = new IntersectionObserver((entries) => {
    const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (vis) mark(vis.target.id.replace('set-', ''));
  }, { root: main, rootMargin: '0px 0px -60% 0px' });
  Object.values(sectionEls).forEach((el) => io.observe(el));
  mark('profile');
  if (arg?.section) setTimeout(() => goTo(arg.section), 60);

  return {
    open(a) { if (a?.section) goTo(a.section); },
    destroy() { io.disconnect(); offEngine(); },
  };
}

async function clearSiteData() {
  if (!confirm('Clear cookies and site data for every website opened in Relay? You will be signed out of those sites. This can’t be undone.')) return;
  try {
    await fetch('/api/clear-cookies', { method: 'POST' });
    engine.controller?.cookieJar?.clear?.();
    await engine.controller?.persistCookies?.();
    for (const name of ['__scramjet_controller', '__op', '$scramjet']) indexedDB.deleteDatabase(name);
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    for (const k of Object.keys(localStorage)) if (!k.startsWith('relay2:')) localStorage.removeItem(k);
    notify({ title: 'Site data cleared', body: 'Reload Relay to finish signing out everywhere.', icon: 'lock', action: () => location.reload(), actionLabel: 'Reload now' });
  } catch (e) {
    toast(`Couldn't clear everything: ${e.message}`, { icon: 'alert' });
  }
}
