// Notifications (kept in the Notification Center) and quick toasts.
import { h, uid } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { bus } from '../core/bus.js';
import { playSound } from '../core/sound.js';

let list = store.get('notifications', []);
let focusMode = store.get('focusMode', false);

export const notifications = {
  get list() { return list; },
  get focusMode() { return focusMode; },
  setFocusMode(v) {
    focusMode = !!v;
    store.set('focusMode', focusMode);
    bus.emit('focusMode', focusMode);
  },
  remove(id) { list = list.filter((n) => n.id !== id); save(); },
  clear() { list = []; save(); },
  markRead() { let changed = false; list.forEach((n) => { if (!n.read) { n.read = true; changed = true; } }); if (changed) save(); },
  get unread() { return list.filter((n) => !n.read).length; },
};

function save() {
  store.set('notifications', list);
  bus.emit('notifications', list);
}

function stack() {
  let el = document.getElementById('toasts');
  if (!el) { el = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.append(el); }
  return el;
}

/** notify({ title, body, icon, action, actionLabel, timeout, keep }) */
export function notify({ title, body = '', icon = 'bell', action, actionLabel, timeout = 5200, keep = true }) {
  if (keep) {
    list.unshift({ id: uid('n'), title, body, icon, t: Date.now(), read: false });
    list = list.slice(0, 40);
    save();
  }
  if (focusMode) return;
  playSound('notify');
  show({ title, body, icon, action, actionLabel, timeout });
}

export function toast(title, { icon = 'info', timeout = 2400, action, actionLabel } = {}) {
  show({ title, icon, timeout, compact: true, action, actionLabel });
}

function show({ title, body, icon, action, actionLabel, timeout, compact }) {
  const host = stack();
  const close = () => {
    clearTimeout(timer);
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 260);
  };
  const el = h('div', { class: 'toast' + (compact ? ' compact' : ''), role: 'status' },
    h('span', { class: 'toast-ico', html: svg(icon, 18) }),
    h('div', { class: 'toast-text' }, h('div', { class: 'toast-title', text: title }), body ? h('div', { class: 'toast-body', text: body }) : null),
    action ? h('button', { class: 'toast-action', type: 'button', text: actionLabel || 'Open', onClick: () => { close(); action(); } }) : null,
    h('button', { class: 'toast-close', type: 'button', 'aria-label': 'Dismiss', html: svg('close', 14), onClick: close }));
  host.prepend(el);
  while (host.children.length > 4) host.lastChild.remove();
  let timer = setTimeout(close, timeout);
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', () => { timer = setTimeout(close, 1600); });
}
