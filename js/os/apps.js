// Every app Relay knows about, plus launching and app icons.
import { h, hashHue, uid } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { store } from '../core/store.js';
import { settings } from '../core/settings.js';
import { playSound } from '../core/sound.js';
import { createWindow } from './wm.js';

export const CATEGORIES = ['Social', 'Video', 'Music', 'Games', 'School', 'Tools', 'Relay'];

const B = (id, name, icon, grad, size, extra = {}) => ({ id, name, icon, grad, size, category: 'Relay', builtin: true, ...extra });

export const BUILTIN = [
  // B('browser', 'Browser', 'compass', ['#4f8cff', '#7c5cff'], [1160, 760], { desc: 'Tabbed browsing through Relay', min: [480, 320] }),
  B('library', 'App Library', 'library', ['#ff8a5b', '#ff3d81'], null, { desc: 'Every app in one place', action: () => bus.emit('launcher:open') }),
  B('music', 'Lo-Fi Radio', 'music', ['#ff6a88', '#8f6bff'], [440, 660], { desc: 'Endless generated music', min: [360, 520] }),
  B('games', 'Arcade', 'gamepad', ['#22c3ee', '#2ed573'], [900, 660], { desc: 'Quick games made for Relay', min: [520, 480] }),
  B('notes', 'Notes', 'note', ['#ffd166', '#f59e0b'], [820, 560], { desc: 'Notes with Markdown preview', min: [460, 320] }),
  B('tasks', 'Tasks', 'tasks', ['#3ddc97', '#159a6c'], [480, 620], { desc: 'To-do list', min: [340, 380] }),
  B('calculator', 'Calculator', 'calculator', ['#8b93a7', '#454c5e'], [360, 580], { desc: 'Scientific calculator', min: [300, 480] }),
  B('weather', 'Weather', 'weather', ['#5ea8ff', '#2f6fe4'], [800, 660], { desc: 'Forecasts anywhere', min: [400, 420] }),
  B('sketch', 'Sketch', 'sketch', ['#ff9a5a', '#ff4f6d'], [960, 660], { desc: 'Draw and paint', min: [480, 360] }),
  B('terminal', 'Terminal', 'terminal', ['#434956', '#16181f'], [740, 480], { desc: 'Command line for Relay', min: [420, 260] }),
  B('clock', 'Clock', 'clock', ['#ffb020', '#ff6b4a'], [540, 620], { desc: 'World clock, stopwatch, timer', min: [380, 460] }),
  B('calendar', 'Calendar', 'calendar', ['#ff5f7e', '#b44bff'], [900, 620], { desc: 'Plan your days', min: [520, 420] }),
  // B('history', 'History', 'history', ['#c084fc', '#6d5cff'], [640, 640], { desc: 'Pages you visited', min: [380, 360] }),
  B('settings', 'Settings', 'gear', ['#9aa3b5', '#555e72'], [900, 660], { desc: 'Make Relay yours', min: [520, 420] }),
  B('about', 'About Relay', 'info', ['#3ed1c3', '#2789a6'], [500, 600], { desc: 'Engines, shortcuts, credits', min: [380, 420] }),
];

const W = (id, name, url, category, color, size, iconSrc) => ({ id, name, url, category, color, size, iconSrc, web: true });
const GICON = (name) => `https://www.gstatic.com/images/branding/product/2x/${name}_96dp.png`;
const PHONE = [500, 860];

export const WEB_FULL = [
  W('tiktok', 'TikTok', 'https://www.tiktok.com/', 'Social', '#fe2c55', [1000, 780]),
  W('instagram', 'Instagram', 'https://www.instagram.com/', 'Social', '#e1306c', PHONE),
  W('snapchat', 'Snapchat', 'https://www.snapchat.com/web', 'Social', '#fffc00', [1000, 760]),
  W('youtube', 'YouTube', 'https://www.youtube.com/', 'Video', '#ff0033', [1160, 760]),
  W('discord', 'Discord', 'https://discord.com/app', 'Social', '#5865f2', [1160, 760]),
  W('reddit', 'Reddit', 'https://www.reddit.com/', 'Social', '#ff4500', [1080, 760]),
  W('x', 'X', 'https://x.com/', 'Social', '#111111', [1000, 760]),
  W('pinterest', 'Pinterest', 'https://www.pinterest.com/', 'Social', '#e60023', [1080, 760]),
  W('threads', 'Threads', 'https://www.threads.com/', 'Social', '#111111', PHONE),
  W('bluesky', 'Bluesky', 'https://bsky.app/', 'Social', '#1185fe', [1000, 760]),
  W('facebook', 'Facebook', 'https://www.facebook.com/', 'Social', '#1877f2', [1080, 760]),
  W('whatsapp', 'WhatsApp', 'https://web.whatsapp.com/', 'Social', '#25d366', [1080, 740]),
  W('telegram', 'Telegram', 'https://web.telegram.org/a/', 'Social', '#2aabee', [1080, 740]),
  W('twitch', 'Twitch', 'https://www.twitch.tv/', 'Video', '#9146ff', [1160, 760]),
  W('kick', 'Kick', 'https://kick.com/', 'Video', '#53fc18', [1160, 760]),
  W('vimeo', 'Vimeo', 'https://vimeo.com/', 'Video', '#17d5ff', [1080, 740]),
  W('spotify', 'Spotify', 'https://open.spotify.com/', 'Music', '#1ed760', [1120, 760]),
  W('soundcloud', 'SoundCloud', 'https://soundcloud.com/discover', 'Music', '#ff5500', [1080, 760]),
  W('ytmusic', 'YouTube Music', 'https://music.youtube.com/', 'Music', '#ff0033', [1120, 760]),
  W('applemusic', 'Apple Music', 'https://music.apple.com/', 'Music', '#fa2d48', [1080, 760]),
  W('poki', 'Poki', 'https://poki.com/', 'Games', '#1d8bf1', [1160, 780]),
  W('crazygames', 'CrazyGames', 'https://www.crazygames.com/', 'Games', '#6842ff', [1160, 780]),
  W('coolmath', 'Coolmath Games', 'https://www.coolmathgames.com/', 'Games', '#1a73e8', [1120, 780]),
  W('chess', 'Chess.com', 'https://www.chess.com/play/computer', 'Games', '#81b64c', [1120, 780]),
  W('lichess', 'Lichess', 'https://lichess.org/', 'Games', '#7a7a7a', [1120, 780]),
  W('minecraft', 'Minecraft Classic', 'https://classic.minecraft.net/', 'Games', '#62b47a', [1120, 760]),
  W('slither', 'Slither.io', 'https://slither.io/', 'Games', '#3cb878', [1120, 760]),
  W('krunker', 'Krunker', 'https://krunker.io/', 'Games', '#f7c52b', [1160, 780]),
  W('nowgg', 'now.gg', 'https://now.gg/', 'Games', '#2c6df6', [1160, 780]),
  W('geforcenow', 'GeForce NOW', 'https://play.geforcenow.com/', 'Games', '#76b900', [1160, 780]),
  W('google', 'Google', 'https://www.google.com/', 'Tools', '#4285f4', [1080, 760]),
  W('gmail', 'Gmail', 'https://mail.google.com/', 'Tools', '#ea4335', [1120, 760], GICON('gmail_2020q4')),
  W('maps', 'Google Maps', 'https://www.google.com/maps', 'Tools', '#34a853', [1120, 760], GICON('maps')),
  W('translate', 'Translate', 'https://translate.google.com/', 'Tools', '#4285f4', [1000, 700]),
  W('github', 'GitHub', 'https://github.com/', 'Tools', '#24292f', [1120, 760]),
  W('notion', 'Notion', 'https://www.notion.so/', 'Tools', '#191919', [1120, 760]),
  W('canva', 'Canva', 'https://www.canva.com/', 'Tools', '#00c4cc', [1160, 780]),
  W('chatgpt', 'ChatGPT', 'https://chatgpt.com/', 'School', '#10a37f', [1080, 760]),
  W('claude', 'Claude', 'https://claude.ai/', 'School', '#d97757', [1080, 760]),
  W('wikipedia', 'Wikipedia', 'https://en.wikipedia.org/wiki/Main_Page', 'School', '#636466', [1080, 760]),
  W('khan', 'Khan Academy', 'https://www.khanacademy.org/', 'School', '#14bf96', [1120, 760]),
  W('desmos', 'Desmos', 'https://www.desmos.com/calculator', 'School', '#2f7d32', [1120, 760]),
  W('quizlet', 'Quizlet', 'https://quizlet.com/', 'School', '#4255ff', [1080, 760]),
  W('duolingo', 'Duolingo', 'https://www.duolingo.com/', 'School', '#58cc02', [1080, 760]),
  W('wolfram', 'Wolfram Alpha', 'https://www.wolframalpha.com/', 'School', '#dd1100', [1080, 760]),
  W('docs', 'Google Docs', 'https://docs.google.com/', 'School', '#4285f4', [1120, 760], GICON('docs')),
];

// Demo build: websites need Relay's server, so they're left out.
export const WEB = [];
export const DEFAULT_DOCK = ['games', 'music', 'notes', 'tasks', 'calculator', 'weather', 'sketch', 'terminal', 'settings'];
export const DEFAULT_DESKTOP = ['library', 'games', 'music', 'notes', 'tasks', 'calculator', 'weather', 'sketch', 'clock', 'calendar', 'terminal', 'settings'];

/* ---------------- custom apps ---------------- */
let custom = store.get('customApps', []);
export function addCustomApp({ name, url, category = 'Tools' }) {
  const app = { id: uid('c_'), name: name.trim(), url, category, color: `hsl(${hashHue(url)} 70% 48%)`, size: [1080, 760], web: true, custom: true };
  custom = [...custom, app];
  store.set('customApps', custom);
  bus.emit('apps:catalog');
  return app;
}
export function removeCustomApp(id) {
  custom = custom.filter((a) => a.id !== id);
  store.set('customApps', custom);
  bus.emit('apps:catalog');
}

export const allApps = () => [...BUILTIN, ...WEB, ...custom];
export const getApp = (id) => allApps().find((a) => a.id === id);

/* ---------------- icons ---------------- */
const iconHost = (url) => { try { return new URL(url).hostname; } catch { return ''; } };

// Decide how to show a site's icon: small favicons and transparent logos go on a white
// plate (so a red logo never vanishes on a red tile); full-bleed app icons fill the tile.
const iconKind = new Map();
function classifyIcon(img) {
  const key = img.src;
  if (iconKind.has(key)) return iconKind.get(key);
  let kind = 'full';
  if (img.naturalWidth && img.naturalWidth < 100) kind = 'small';
  else {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 24;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 24, 24);
      const alpha = (x, y) => g.getImageData(x, y, 1, 1).data[3];
      const clearEdges = [alpha(12, 1), alpha(1, 12), alpha(22, 12), alpha(12, 22)].filter((a) => a < 160).length;
      if (clearEdges >= 2) kind = 'clear';
    } catch { /* unreadable: keep full */ }
  }
  iconKind.set(key, kind);
  return kind;
}

export function appIcon(app, size = 48) {
  const el = h('span', { class: 'app-icon', style: `--s:${size}px` });
  if (!app) return el;
  if (app.url) {
    el.classList.add('web');
    el.style.setProperty('--brand', app.color || `hsl(${hashHue(app.id)} 60% 50%)`);
    el.append(h('span', { class: 'app-letter', text: (app.name || '?').trim().charAt(0).toUpperCase() }));
    const img = h('img', { alt: '', draggable: false, decoding: 'async' });
    img.onload = () => el.classList.add(classifyIcon(img), 'loaded');
    img.onerror = () => img.remove();
    img.src = app.iconSrc ? '/p/' + app.iconSrc : '/icon/' + iconHost(app.url);
    el.append(img);
  } else {
    el.style.setProperty('--g1', app.grad[0]);
    el.style.setProperty('--g2', app.grad[1]);
    el.insertAdjacentHTML('beforeend', svg(app.icon, Math.round(size * 0.52), 2));
  }
  return el;
}

/* ---------------- running apps ---------------- */
const running = new Map(); // id -> { app, win, api, ready }
export const isRunning = (id) => running.has(id);
export const runningIds = () => [...running.keys()];
export const getRunning = (id) => running.get(id);

function persistSession() {
  store.set('session', runningIds().filter((id) => id !== 'about'));
}

/**
 * Opens (or focuses) an app. `arg` is app-specific, e.g. { url } for the Browser.
 */
export async function openApp(id, arg) {
  const app = getApp(id);
  if (!app) {
    if (id === 'browser' || id === 'history') import('./notify.js').then((m) => m.toast('Browsing is only in the full version of Relay', { icon: 'info' }));
    return null;
  }
  if (app.action) { app.action(arg); return null; }
  if (app.url && settings.webAppMode === 'tab' && !arg?.window) return openApp('browser', { url: app.url, newTab: true });

  let r = running.get(id);
  if (r) {
    if (r.win.minimized) r.win.restore();
    r.win.focus();
    await r.ready;
    r.api?.open?.(arg);
    return r;
  }

  r = { app, win: null, api: null, ready: null };
  const [w, ht] = app.size || [900, 640];
  r.win = createWindow({
    appId: id,
    title: app.name,
    iconEl: appIcon(app, 18),
    width: w,
    height: ht,
    minWidth: app.min?.[0] || 360,
    minHeight: app.min?.[1] || 260,
    className: app.url ? 'is-web' : `app-${id}`,
    onClose: () => {
      running.delete(id);
      try { r.api?.destroy?.(); } catch (e) { console.error(e); }
      bus.emit('apps:changed');
      persistSession();
    },
  });
  running.set(id, r); // only once the window exists, so nothing sees a half-made app
  playSound('open');
  bus.emit('apps:changed');
  bus.emit('app:launch', id);

  r.ready = (async () => {
    try {
      const mod = app.url ? await import('../apps/webview.js') : await import(`../apps/${id}.js`);
      r.api = (await mod.default(r.win, { app, arg })) || {};
    } catch (e) {
      console.error(`[relay] ${app.name} failed to open`, e);
      r.win.body.replaceChildren(h('div', { class: 'app-error' },
        h('strong', { text: `${app.name} couldn't start.` }),
        h('p', { text: String(e?.message || e) })));
    }
  })();
  await r.ready;
  persistSession();
  return r;
}

export function closeApp(id) {
  running.get(id)?.win.close();
}
