// Browsing history shared by the Browser, History app, Spotlight and widgets.
import { store } from './store.js';
import { bus } from './bus.js';
import { debounce, hostOf } from './dom.js';

let list = store.get('history', []);

const persist = debounce(() => store.set('history', list), 400);
function changed() {
  persist();
  bus.emit('history', list);
}

export const getHistory = () => list;

export function addHistory(url, title) {
  if (!url || !/^https?:/i.test(url)) return;
  const now = Date.now();
  const i = list.findIndex((x) => x.url === url);
  if (i === 0 && now - list[0].t < 5 * 60_000) {
    if (title && title !== list[0].title) { list[0].title = title; changed(); }
    return;
  }
  if (i >= 0) list.splice(i, 1);
  list.unshift({ url, title: title || hostOf(url), t: now });
  if (list.length > 600) list.length = 600;
  changed();
}

export function removeHistory(url) {
  list = list.filter((x) => x.url !== url);
  changed();
}

export function clearHistory() {
  list = [];
  changed();
}

export function visitedToday() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return list.filter((x) => x.t >= start.getTime()).length;
}
