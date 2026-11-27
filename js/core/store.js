// localStorage with JSON, defaults, and change subscriptions.
const NS = 'relay2:';
const subs = new Map();
const clone = (v) => (v && typeof v === 'object' ? structuredClone(v) : v);

export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(NS + key);
      return raw == null ? clone(fallback) : JSON.parse(raw);
    } catch {
      return clone(fallback);
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(NS + key, JSON.stringify(value));
    } catch (e) {
      console.warn('[relay] could not save', key, e);
      window.dispatchEvent(new CustomEvent('relay:storage-full', { detail: key }));
    }
    subs.get(key)?.forEach((fn) => fn(value));
    return value;
  },
  update(key, fallback, fn) {
    return store.set(key, fn(store.get(key, fallback)));
  },
  remove(key) {
    localStorage.removeItem(NS + key);
    subs.get(key)?.forEach((fn) => fn(undefined));
  },
  on(key, fn) {
    if (!subs.has(key)) subs.set(key, new Set());
    subs.get(key).add(fn);
    return () => subs.get(key)?.delete(fn);
  },
  exportAll() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(NS)) {
        try { out[k.slice(NS.length)] = JSON.parse(localStorage.getItem(k)); } catch { /* skip */ }
      }
    }
    return out;
  },
  importAll(obj) {
    for (const [k, v] of Object.entries(obj || {})) localStorage.setItem(NS + k, JSON.stringify(v));
  },
  clearAll() {
    Object.keys(localStorage).filter((k) => k.startsWith(NS)).forEach((k) => localStorage.removeItem(k));
  },
};
