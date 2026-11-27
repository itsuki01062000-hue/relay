// Small DOM toolkit used everywhere in Relay.
const SVGNS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g', 'defs', 'linearGradient', 'radialGradient', 'stop', 'ellipse', 'text', 'use', 'clipPath', 'mask']);
const ATTRS = new Set(['role', 'for', 'tabindex', 'title', 'placeholder', 'type', 'name', 'autocomplete', 'spellcheck', 'draggable', 'contenteditable', 'inputmode', 'enterkeyhint', 'min', 'max', 'step', 'list', 'accept', 'maxlength', 'rows', 'colspan', 'loading', 'alt', 'width', 'height']);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * h('button', { class: 'btn', onClick: fn, 'aria-label': 'Close' }, 'Text', child)
 * Keys: class, style (string|object), dataset, html, text, ref(fn), on<Event>, aria-/data- attributes.
 */
export function h(tag, props, ...kids) {
  const isSvg = SVG_TAGS.has(tag);
  const el = isSvg ? document.createElementNS(SVGNS, tag) : document.createElement(tag);
  if (props) {
    for (const key in props) {
      const v = props[key];
      if (v == null || v === false) continue;
      if (key === 'class') el.setAttribute('class', v);
      else if (key === 'style') typeof v === 'string' ? el.setAttribute('style', v) : Object.assign(el.style, v);
      else if (key === 'dataset') Object.assign(el.dataset, v);
      else if (key === 'html') el.innerHTML = v;
      else if (key === 'text') el.textContent = v;
      else if (key === 'ref') v(el);
      else if (key.startsWith('on') && typeof v === 'function') el.addEventListener(key.slice(2).toLowerCase(), v);
      else if (isSvg || key.includes('-') || ATTRS.has(key)) el.setAttribute(key, v === true ? '' : v);
      else el[key] = v;
    }
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false || k === true) continue;
    if (Array.isArray(k)) append(el, k);
    else el.append(k instanceof Node ? k : String(k));
  }
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const uid = (p = '') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export const prefersReducedMotion = () => document.documentElement.classList.contains('reduce-motion');

export function debounce(fn, ms = 200) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function rafThrottle(fn) {
  let queued = false;
  let last;
  return (...a) => {
    last = a;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fn(...last); });
  };
}

export function hashHue(s) {
  let x = 0;
  for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x % 360;
}

export const escapeHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return String(u || ''); }
}

export function timeAgo(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr} hr ago`;
  const d = Math.round(hr / 24);
  if (d < 7) return `${d} day${d > 1 ? 's' : ''} ago`;
  return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function fmtTime(d, { h24 = false, seconds = false } = {}) {
  return d.toLocaleTimeString([], { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', second: seconds ? '2-digit' : undefined, hour12: !h24 });
}

export const isEditable = (el) => !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');

/** Calls fn when the user presses outside `el` (and outside any `also` elements). Returns an off() function. */
export function onOutside(el, fn, also = []) {
  const handler = (e) => {
    if (el.contains(e.target) || also.some((a) => a && a.contains(e.target))) return;
    fn(e);
  };
  const blur = () => fn();
  setTimeout(() => {
    document.addEventListener('pointerdown', handler, true);
    window.addEventListener('blur', blur);
  });
  return () => {
    document.removeEventListener('pointerdown', handler, true);
    window.removeEventListener('blur', blur);
  };
}

export function animate(el, keyframes, opts) {
  if (prefersReducedMotion() || !el.animate) return { finished: Promise.resolve(), cancel() {} };
  return el.animate(keyframes, { easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both', ...opts });
}

/** Lets the browser download a Blob without navigating away. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function hexToRgb(hex) {
  let x = String(hex).replace('#', '');
  if (x.length === 3) x = [...x].map((c) => c + c).join('');
  const n = parseInt(x, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
