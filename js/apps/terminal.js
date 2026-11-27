// Terminal: a playful command line that controls Relay.
import { h, uid, hostOf } from '../core/dom.js';
import { store } from '../core/store.js';
import { settings, setSetting, resolveInput } from '../core/settings.js';
import { evaluate, formatNumber } from '../core/expr.js';
import { lofi, MOODS } from '../core/lofi.js';
import { timer, fmtDuration } from '../core/timer.js';
import { getHistory } from '../core/history.js';
import { geocode, forecast, describe } from '../core/weather.js';
import { engine, ENGINE_NAMES } from '../proxy/engine.js';
import { allApps, getApp, openApp } from '../os/apps.js';
import { WALLPAPERS, nextWallpaper } from '../os/wallpaper.js';
import { smooth } from '../core/smooth.js';

const BANNER = String.raw`
  ██████  ███████ ██       █████  ██    ██
  ██   ██ ██      ██      ██   ██  ██  ██
  ██████  █████   ██      ███████   ████
  ██   ██ ██      ██      ██   ██    ██
  ██   ██ ███████ ███████ ██   ██    ██`;

const FORTUNES = [
  'A clean desk is a sign of a full trash can.',
  'The best time to start was yesterday. The next best time is after this song.',
  'You will find a bug where you least expect it: in the code that worked yesterday.',
  'Today is a good day to drink some water.',
  'Somewhere, a semicolon is waiting for you.',
  'Small steps every day beat big plans someday.',
  'Your future self says thanks for the notes.',
];

export default function mount(win) {
  const out = h('div', { class: 'term-out', role: 'log', 'aria-live': 'polite' });
  const input = h('input', { class: 'term-input', type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Command' });
  const promptEl = h('span', { class: 'term-prompt', text: `${user()}@relay ~ %` });
  const line = h('form', { class: 'term-line' }, promptEl, input);
  const screen = h('div', { class: 'term' }, out, line);
  win.body.append(screen);
  smooth(screen);
  screen.addEventListener('click', (e) => { if (!window.getSelection().toString() && !e.target.closest('a, button')) input.focus(); });

  let past = store.get('termHistory', []);
  let pi = past.length;

  function user() { return (settings.name || 'you').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'you'; }
  function print(text, cls = '') {
    const el = h('div', { class: 'term-row ' + cls });
    if (text instanceof Node) el.append(text); else el.textContent = text;
    out.append(el);
    screen.scrollTop = screen.scrollHeight;
    return el;
  }
  const ok = (t) => print(t, 't-ok');
  const err = (t) => print(t, 't-err');
  const dim = (t) => print(t, 't-dim');

  const COMMANDS = {
    help: ['Show all commands', () => {
      print('Commands:', 't-accent');
      for (const [name, [desc]] of Object.entries(COMMANDS)) print(h('span', {}, h('span', { class: 't-cmd', text: name.padEnd(11) }), h('span', { class: 't-dim', text: desc })));
      dim('Tip: press Tab to complete, ↑/↓ for history.');
    }],
    apps: ['List app names you can open', () => {
      const list = allApps().filter((a) => a.id !== 'library');
      print(list.map((a) => a.id).join('  '));
    }],
    open: ['open <app>   e.g. open tiktok', (args) => {
      const q = args.join(' ').toLowerCase();
      if (!q) return err('Usage: open <app>   (try “apps” for names)');
      const app = getApp(q) || allApps().find((a) => a.name.toLowerCase() === q) || allApps().find((a) => a.name.toLowerCase().startsWith(q));
      if (!app) return err(`No app called “${q}”. Try “apps”.`);
      openApp(app.id);
      ok(`Opening ${app.name}…`);
    }],
    go: ['go <address>   open a website', (args) => {
      if (!args.length) return err('Usage: go <address>');
      const url = resolveInput(args.join(' '));
      openApp('browser', { url, newTab: true });
      ok(`Opening ${hostOf(url)}…`);
    }],
    search: ['search <words>   search the web', (args) => {
      if (!args.length) return err('Usage: search <words>');
      openApp('browser', { url: resolveInput(args.join(' ') + ' '), newTab: true });
      ok('Searching…');
    }],
    calc: ['calc <math>   e.g. calc 2^10 / 4', (args) => {
      try { ok(`= ${formatNumber(evaluate(args.join(' '), { deg: true }))}`); } catch (e) { err(e.message || 'Could not work that out'); }
    }],
    weather: ['weather <city>', async (args) => {
      const q = args.join(' ');
      if (!q) return err('Usage: weather <city>');
      const wait = dim(`Looking up ${q}…`);
      try {
        const [p] = await geocode(q);
        if (!p) { wait.remove(); return err(`Couldn't find “${q}”.`); }
        const data = await forecast(p);
        wait.remove();
        const [label] = describe(data.current.weather_code);
        ok(`${p.name}, ${p.region}: ${Math.round(data.current.temperature_2m)}° and ${label.toLowerCase()}. High ${Math.round(data.daily.temperature_2m_max[0])}°, low ${Math.round(data.daily.temperature_2m_min[0])}°.`);
      } catch (e) { wait.remove(); err(e.message); }
    }],
    theme: ['theme dark | light | auto', ([v]) => {
      if (!['dark', 'light', 'auto'].includes(v)) return err('Usage: theme dark | light | auto');
      setSetting('theme', v);
      ok(`Theme set to ${v}.`);
    }],
    wallpaper: ['wallpaper [name | next]', ([v]) => {
      if (!v) return print('Wallpapers: ' + WALLPAPERS.filter((w) => w.id !== 'custom').map((w) => w.id).join(', ') + '   (or “next”)');
      if (v === 'next') { nextWallpaper(); return ok('Changed wallpaper.'); }
      if (!WALLPAPERS.some((w) => w.id === v)) return err(`No wallpaper called “${v}”.`);
      setSetting('wallpaper', v);
      ok(`Wallpaper: ${v}`);
    }],
    music: ['music [play | pause | next | <mood>]', ([v]) => {
      if (!v || v === 'play') { lofi.play(); return ok(`Playing ${lofi.state.mood.name}.`); }
      if (v === 'pause' || v === 'stop') { lofi.pause(); return ok('Paused.'); }
      if (v === 'next') { lofi.next(); return ok(`Now playing “${lofi.state.track.title}”.`); }
      if (MOODS[v]) { lofi.setMood(v); lofi.play(); return ok(`Mood: ${MOODS[v].name}.`); }
      err(`Moods: ${Object.keys(MOODS).join(', ')}`);
    }],
    timer: ['timer <minutes> [label]', ([m, ...label]) => {
      if (m === 'stop') { timer.reset(); return ok('Timer stopped.'); }
      const mins = parseFloat(m);
      if (!(mins > 0)) {
        const s = timer.state;
        return s.running ? ok(`${fmtDuration(s.remaining)} left${s.label ? ` (${s.label})` : ''}.`) : err('Usage: timer <minutes> [label]   or   timer stop');
      }
      timer.start(mins * 60_000, label.join(' '));
      ok(`Timer set for ${mins} minute${mins === 1 ? '' : 's'}.`);
    }],
    todo: ['todo [add <text> | done <n> | list]', ([sub, ...rest]) => {
      const tasks = store.get('tasks', []);
      if (sub === 'add' && rest.length) {
        tasks.unshift({ id: uid('t'), text: rest.join(' '), done: false, due: '', created: Date.now() });
        store.set('tasks', tasks);
        return ok('Added.');
      }
      if (sub === 'done') {
        const n = parseInt(rest[0], 10);
        const open = tasks.filter((t) => !t.done);
        if (!open[n - 1]) return err('Usage: todo done <number from the list>');
        open[n - 1].done = true;
        store.set('tasks', tasks);
        return ok(`Done: ${open[n - 1].text}`);
      }
      const open = tasks.filter((t) => !t.done);
      if (!open.length) return ok('Nothing to do. Nice!');
      open.forEach((t, i) => print(`${String(i + 1).padStart(2)}. ${t.text}`));
    }],
    note: ['note <text>   save a quick note', (args) => {
      if (!args.length) return err('Usage: note <text>');
      const notes = store.get('notes', []);
      notes.unshift({ id: uid('n'), text: args.join(' '), pinned: false, created: Date.now(), updated: Date.now() });
      store.set('notes', notes);
      ok('Saved to Notes.');
    }],
    history: ['Recently visited sites', () => {
      const items = getHistory().slice(0, 10);
      if (!items.length) return dim('No history yet.');
      items.forEach((x) => print(`${new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).padStart(8)}  ${x.title}`));
    }],
    engine: ['Show the proxy engine status', () => {
      for (const m of ['scramjet', 'uv', 'lite']) {
        const okay = m === 'lite' || engine.available[m];
        print(`${okay ? '●' : '○'} ${ENGINE_NAMES[m].padEnd(12)} ${engine.active === m ? 'in use' : okay ? 'ready' : engine.errors[m] || 'not started'}`, okay ? 't-ok' : 't-dim');
      }
    }],
    relay: ['System info', () => neofetch()],
    neofetch: ['System info', () => neofetch()],
    date: ['Show the date and time', () => print(new Date().toString())],
    whoami: ['Who are you?', () => print(settings.name || 'you (set your name in Settings)')],
    echo: ['echo <text>', (args) => print(args.join(' '))],
    fortune: ['A random fortune', () => print(FORTUNES[Math.floor(Math.random() * FORTUNES.length)], 't-accent')],
    roll: ['roll [sides]   roll a die', ([n]) => { const s = Math.max(2, parseInt(n, 10) || 6); ok(`🎲 ${1 + Math.floor(Math.random() * s)} (d${s})`); }],
    flip: ['Flip a coin', () => ok(Math.random() < 0.5 ? '🪙 Heads' : '🪙 Tails')],
    matrix: ['Falling code (any key to stop)', () => matrix()],
    clear: ['Clear the screen', () => out.replaceChildren()],
    exit: ['Close the terminal', () => win.close()],
  };

  function neofetch() {
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const rows = [
      ['user', `${user()}@relay`],
      ['os', 'Relay 2'],
      ['engine', engine.status === 'starting' ? 'starting…' : ENGINE_NAMES[engine.active]],
      ['browser', browser],
      ['screen', `${window.screen.width}×${window.screen.height}`],
      ['theme', `${settings.theme} · ${settings.wallpaper}`],
      ['apps', String(allApps().length)],
      ['uptime', fmtDuration(performance.now())],
    ];
    const box = h('div', { class: 'term-neo' },
      h('pre', { class: 'term-logo', text: '   ▄▄▄▄▄\n ▄█▀   ▀█▄\n █  ◉ ◉  █\n ▀█▄ ▔ ▄█▀\n   ▀▀▀▀▀' }),
      h('div', {}, rows.map(([k, v]) => h('div', {}, h('span', { class: 't-accent', text: k.padEnd(9) }), h('span', { text: v }))),
        h('div', { class: 'term-colors' }, ['#ff4f6d', '#ffb020', '#3ddc97', '#22c3ee', '#4f8cff', '#7c5cff', '#ff6ad5', '#ffffff'].map((c) => h('span', { style: `background:${c}` })))));
    print(box);
  }

  function matrix() {
    const c = h('canvas', { class: 'term-matrix' });
    win.body.append(c);
    const r = win.body.getBoundingClientRect();
    c.width = r.width;
    c.height = r.height;
    const g = c.getContext('2d');
    const cols = Math.floor(c.width / 14);
    const drops = Array.from({ length: cols }, () => Math.random() * -50);
    const chars = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789RELAY';
    let raf = 0;
    const draw = () => {
      g.fillStyle = 'rgba(8,10,14,0.12)';
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = settings.accent;
      g.font = '14px monospace';
      drops.forEach((y, i) => {
        g.fillText(chars[Math.floor(Math.random() * chars.length)], i * 14, y * 16);
        drops[i] = y * 16 > c.height && Math.random() > 0.975 ? 0 : y + 1;
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    const stop = () => { cancelAnimationFrame(raf); c.remove(); win.el.removeEventListener('keydown', stop); c.removeEventListener('click', stop); input.focus(); };
    setTimeout(() => { win.el.addEventListener('keydown', stop); c.addEventListener('click', stop); }, 200);
    setTimeout(stop, 12000);
  }

  async function run(raw) {
    const text = raw.trim();
    print(h('span', {}, h('span', { class: 'term-prompt', text: `${user()}@relay ~ %` }), ' ', text));
    if (!text) return;
    past = [...past.filter((x) => x !== text), text].slice(-80);
    store.set('termHistory', past);
    pi = past.length;
    const [cmd, ...args] = text.split(/\s+/);
    const entry = COMMANDS[cmd.toLowerCase()];
    if (!entry) {
      if (getApp(cmd.toLowerCase())) return COMMANDS.open[1]([cmd]);
      if (/^[\d(.]/.test(text)) return COMMANDS.calc[1]([text]);
      return err(`command not found: ${cmd}   (type “help”)`);
    }
    try { await entry[1](args); } catch (e) { err(e.message || String(e)); }
  }

  line.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; run(v); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); if (pi > 0) { pi--; input.value = past[pi]; } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (pi < past.length - 1) { pi++; input.value = past[pi]; } else { pi = past.length; input.value = ''; } }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = input.value.split(/\s+/);
      const last = parts[parts.length - 1].toLowerCase();
      const pool = parts.length === 1 ? Object.keys(COMMANDS) : parts[0] === 'open' ? allApps().map((a) => a.id) : parts[0] === 'music' ? ['play', 'pause', 'next', ...Object.keys(MOODS)] : parts[0] === 'wallpaper' ? WALLPAPERS.map((w) => w.id) : [];
      const hits = pool.filter((x) => x.startsWith(last));
      if (hits.length === 1) { parts[parts.length - 1] = hits[0]; input.value = parts.join(' ') + ' '; }
      else if (hits.length > 1) dim(hits.join('  '));
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.replaceChildren(); }
  });

  print(h('pre', { class: 'term-banner', text: BANNER }));
  print('Welcome to the Relay terminal. Type “help” to see what it can do.', 't-dim');
  setTimeout(() => input.focus(), 40);
  return {};
}
