// Tiny pub/sub so modules can talk without importing each other.
const listeners = new Map();

export const bus = {
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event)?.delete(fn);
  },
  once(event, fn) {
    const off = bus.on(event, (data) => { off(); fn(data); });
    return off;
  },
  emit(event, data) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data); } catch (e) { console.error(`[relay:${event}]`, e); }
    }
  },
};
