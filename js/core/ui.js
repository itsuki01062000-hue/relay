// Reusable form controls with consistent styling.
import { h } from './dom.js';
import { playSound } from './sound.js';

export function toggle(checked, onChange, label = '') {
  const input = h('input', { type: 'checkbox', class: 'switch-input', checked: !!checked, 'aria-label': label });
  input.addEventListener('change', () => { playSound('click'); onChange(input.checked); });
  return h('label', { class: 'switch' }, input, h('span', { class: 'switch-track' }, h('span', { class: 'switch-thumb' })));
}

/** options: [{ value, label }] */
export function segmented(options, value, onChange, { label = '' } = {}) {
  const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  const pill = h('span', { class: 'seg-pill', 'aria-hidden': 'true' });
  wrap.append(pill);
  const buttons = options.map((o) => {
    const b = h('button', { class: 'seg-btn', type: 'button', role: 'radio', text: o.label, dataset: { value: String(o.value) } });
    b.addEventListener('click', () => { select(o.value); playSound('click'); onChange(o.value); });
    wrap.append(b);
    return b;
  });
  function place() {
    const active = buttons.find((b) => b.getAttribute('aria-checked') === 'true');
    if (!active || !active.offsetWidth) return;
    pill.style.width = active.offsetWidth + 'px';
    pill.style.transform = `translateX(${active.offsetLeft - 3}px)`;
  }
  function select(v) {
    buttons.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === String(v))));
    requestAnimationFrame(place);
  }
  select(value);
  new ResizeObserver(place).observe(wrap);
  wrap.select = select;
  return wrap;
}

export function slider({ min = 0, max = 100, step = 1, value = 0, onInput, label = '', format }) {
  const out = h('span', { class: 'slider-val' });
  const input = h('input', { type: 'range', class: 'slider', min, max, step, value, 'aria-label': label });
  const paint = () => {
    const pct = ((input.value - min) / (max - min)) * 100;
    input.style.setProperty('--pct', pct + '%');
    out.textContent = format ? format(Number(input.value)) : '';
  };
  input.addEventListener('input', () => { paint(); onInput?.(Number(input.value)); });
  paint();
  const wrap = h('div', { class: 'slider-wrap' }, input, format ? out : null);
  wrap.input = input;
  wrap.set = (v) => { input.value = v; paint(); };
  return wrap;
}

export function row(title, control, hint = '') {
  return h('div', { class: 'set-row' },
    h('div', { class: 'set-row-text' }, h('div', { class: 'set-row-title', text: title }), hint ? h('div', { class: 'set-row-hint', text: hint }) : null),
    h('div', { class: 'set-row-control' }, control));
}

export function button(label, onClick, { variant = '', icon: iconEl = null, title } = {}) {
  return h('button', { class: `btn ${variant}`.trim(), type: 'button', title, onClick: (e) => { playSound('click'); onClick?.(e); } }, iconEl, label ? h('span', { text: label }) : null);
}

/** Adds a ripple to presses inside `el` on elements matching `selector`. */
export function ripple(el, selector = 'button') {
  el.addEventListener('pointerdown', (e) => {
    const target = e.target.closest(selector);
    if (!target || !el.contains(target) || document.documentElement.classList.contains('reduce-motion')) return;
    const r = target.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 1.6;
    const dot = h('span', { class: 'ripple', style: `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px` });
    target.append(dot);
    setTimeout(() => dot.remove(), 600);
  });
}
