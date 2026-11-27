// User preferences: defaults, persistence, and applying them to the page.
import { store } from './store.js';
import { bus } from './bus.js';
import { hexToRgb } from './dom.js';

export const DEFAULTS = {
  name: '',
  theme: 'dark',            // dark | light | auto
  wallpaper: 'aurora',      // aurora | nebula | lagoon | ember | paper | custom
  accent: '#7c5cff',
  blur: 26,
  reduceMotion: false,
  performance: false,
  smoothScroll: true,
  siteSmooth: true,
  sounds: false,
  clock24: false,
  lockOnStart: true,
  restoreSession: true,
  dockMagnify: true,
  dockSize: 50,
  widgets: { clock: true, weather: true, music: true, sticky: true, today: true },
  engine: 'auto',           // auto | scramjet | uv | lite
  search: 'bing',
  webAppMode: 'window',     // window | tab
  tempUnit: 'c',
};

export const SEARCH_ENGINES = {
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=' },
  google: { name: 'Google', url: 'https://www.google.com/search?q=' },
  ddg: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=' },
  startpage: { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=' },
};

export const ACCENTS = ['#7c5cff', '#4f8cff', '#22c3ee', '#2ed573', '#ffb020', '#ff6b4a', '#ff4d8d', '#c084fc'];

const saved = store.get('settings', {});
export const settings = {
  ...structuredClone(DEFAULTS),
  ...saved,
  widgets: { ...DEFAULTS.widgets, ...(saved.widgets || {}) },
};

const darkQuery = matchMedia('(prefers-color-scheme: light)');
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
darkQuery.addEventListener('change', () => { if (settings.theme === 'auto') { applySettings(); bus.emit('settings', { key: 'theme' }); } });
motionQuery.addEventListener('change', () => applySettings());

export function effectiveTheme() {
  return settings.theme === 'auto' ? (darkQuery.matches ? 'light' : 'dark') : settings.theme;
}

export function setSetting(key, value) {
  settings[key] = value;
  store.set('settings', settings);
  applySettings();
  bus.emit('settings', { key, value });
}

export function applySettings() {
  const root = document.documentElement;
  root.dataset.theme = effectiveTheme();
  root.style.setProperty('--accent', settings.accent);
  root.style.setProperty('--accent-rgb', hexToRgb(settings.accent).join(','));
  root.style.setProperty('--blur', (settings.performance ? 0 : settings.blur) + 'px');
  root.style.setProperty('--dock-size', settings.dockSize + 'px');
  root.classList.toggle('reduce-motion', settings.reduceMotion || motionQuery.matches);
  root.classList.toggle('perf', settings.performance);
}

export function searchURL(q) {
  return (SEARCH_ENGINES[settings.search] || SEARCH_ENGINES.bing).url + encodeURIComponent(q);
}

/** Turns what someone typed into a URL: a full URL, a bare domain, or a web search. */
export function resolveInput(raw) {
  const q = String(raw || '').trim();
  if (!q) return '';
  if (/^https?:\/\//i.test(q)) return q;
  if (/^(localhost|[\w-]+(\.[\w-]+)+)(:\d+)?([/?#]\S*)?$/i.test(q) && !/\s/.test(q)) return 'https://' + q;
  return searchURL(q);
}
