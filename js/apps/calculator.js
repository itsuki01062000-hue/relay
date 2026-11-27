// Calculator: standard + scientific keys, live result, history, full keyboard support.
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { evaluate, formatNumber } from '../core/expr.js';
import { ripple } from '../core/ui.js';
import { playSound } from '../core/sound.js';
import { smooth } from '../core/smooth.js';

const BASIC = [
  ['AC', 'clear', 'fn'], ['( )', 'paren', 'fn'], ['%', '%', 'fn'], ['÷', '÷', 'op'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'op'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'op'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'op'],
  ['±', 'neg', 'fn'], ['0', '0'], ['.', '.'], ['=', 'equals', 'is-eq'],
];
const SCI = [
  ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['ln', 'ln('], ['log', 'log('],
  ['√', 'sqrt('], ['x²', '^2'], ['xʸ', '^'], ['π', 'π'], ['e', 'e'],
  ['(', '('], [')', ')'], ['n!', '!'], ['1/x', 'inv'], ['⌫', 'back'],
];

export default function mount(win) {
  let expr = '';
  let justEvaluated = false;
  let deg = store.get('calcDeg', true);
  let sci = store.get('calcSci', false);
  let history = store.get('calcHistory', []);

  const exprEl = h('div', { class: 'calc-expr', 'aria-live': 'polite' });
  const resultEl = h('div', { class: 'calc-result' });
  const modeBtn = h('button', { class: 'calc-chip', type: 'button' });
  const sciBtn = h('button', { class: 'calc-chip', type: 'button' });
  const histBtn = h('button', { class: 'calc-chip', type: 'button', 'aria-label': 'History', html: svg('history', 14) });
  const display = h('div', { class: 'calc-display' }, h('div', { class: 'calc-chips' }, sciBtn, modeBtn, h('span', { class: 'spacer' }), histBtn), exprEl, resultEl);
  const sciPad = h('div', { class: 'calc-sci' }, SCI.map(([label, key]) => h('button', { class: 'calc-key sci', type: 'button', dataset: { key }, text: label })));
  const pad = h('div', { class: 'calc-pad' }, BASIC.map(([label, key, kind]) => h('button', { class: `calc-key ${kind || 'num'}`, type: 'button', dataset: { key }, text: label })));
  const histList = h('div', { class: 'calc-hist-list' });
  const histPanel = h('div', { class: 'calc-hist', hidden: true },
    h('div', { class: 'calc-hist-head' }, h('strong', { text: 'History' }), h('button', { class: 'link-btn', type: 'button', text: 'Clear', onClick: () => { history = []; store.set('calcHistory', history); drawHist(); } })), histList);
  const root = h('div', { class: 'calc', tabindex: '-1' }, display, sciPad, pad, histPanel);
  win.body.append(root);
  ripple(root, '.calc-key');
  smooth(histList);

  function drawChips() {
    modeBtn.textContent = deg ? 'DEG' : 'RAD';
    modeBtn.title = deg ? 'Angles in degrees (click for radians)' : 'Angles in radians (click for degrees)';
    sciBtn.textContent = sci ? 'Scientific' : 'Basic';
    sciPad.hidden = !sci;
    root.classList.toggle('is-sci', sci);
  }

  function preview() {
    exprEl.textContent = expr || '0';
    exprEl.scrollLeft = exprEl.scrollWidth;
    if (!expr || justEvaluated) { resultEl.textContent = justEvaluated ? '' : ''; return; }
    try {
      const v = evaluate(expr, { deg });
      resultEl.textContent = Number.isFinite(v) || Number.isNaN(v) ? '= ' + formatNumber(v) : '= ' + formatNumber(v);
    } catch { resultEl.textContent = ''; }
  }

  function drawHist() {
    histList.replaceChildren(...(history.length ? history.map((x) => h('button', { class: 'calc-hist-item', type: 'button', onClick: () => { expr = x.r.replace(/,/g, ''); justEvaluated = true; preview(); } },
      h('span', { class: 'muted', text: x.e }), h('strong', { text: x.r }))) : [h('div', { class: 'muted', text: 'Calculations show up here.' })]));
  }

  const isOp = (c) => '+−×÷^%'.includes(c);
  function press(key) {
    playSound('click');
    if (key === 'clear') { expr = ''; justEvaluated = false; }
    else if (key === 'back') { expr = justEvaluated ? '' : expr.replace(/(sin\(|cos\(|tan\(|ln\(|log\(|sqrt\(|.)$/, ''); justEvaluated = false; }
    else if (key === 'equals') {
      if (!expr) return;
      try {
        let e = expr;
        const opens = (e.match(/\(/g) || []).length - (e.match(/\)/g) || []).length;
        if (opens > 0) e += ')'.repeat(opens);
        const v = evaluate(e, { deg });
        const r = formatNumber(v);
        history.unshift({ e, r });
        history = history.slice(0, 40);
        store.set('calcHistory', history);
        drawHist();
        exprEl.textContent = e + ' =';
        resultEl.textContent = r;
        resultEl.classList.remove('pop');
        void resultEl.offsetWidth;
        resultEl.classList.add('pop');
        expr = Number.isFinite(v) ? String(Math.round(v * 1e12) / 1e12) : '';
        justEvaluated = true;
        return;
      } catch {
        root.classList.remove('shake');
        void root.offsetWidth;
        root.classList.add('shake');
        playSound('error');
        resultEl.textContent = 'Check the expression';
        return;
      }
    } else if (key === 'neg') {
      if (!expr) expr = '−';
      else if (/^−\(.*\)$/.test(expr)) expr = expr.slice(2, -1);
      else expr = `−(${expr})`;
      justEvaluated = false;
    } else if (key === 'paren') {
      const opens = (expr.match(/\(/g) || []).length - (expr.match(/\)/g) || []).length;
      const last = expr.slice(-1);
      expr += opens > 0 && last && (/[\d)πe!%]/.test(last)) ? ')' : '(';
      justEvaluated = false;
    } else if (key === 'inv') {
      expr = expr ? `1/(${expr})` : '1/';
      justEvaluated = false;
    } else {
      if (justEvaluated && !isOp(key[0]) && key !== '^2' && key !== '!') expr = '';
      justEvaluated = false;
      if (isOp(key) && isOp(expr.slice(-1)) && key !== '−') expr = expr.slice(0, -1);
      expr += key;
    }
    preview();
  }

  root.addEventListener('click', (e) => {
    const k = e.target.closest('.calc-key');
    if (k) press(k.dataset.key);
  });
  modeBtn.addEventListener('click', () => { deg = !deg; store.set('calcDeg', deg); drawChips(); preview(); });
  sciBtn.addEventListener('click', () => { sci = !sci; store.set('calcSci', sci); drawChips(); });
  histBtn.addEventListener('click', () => { histPanel.hidden = !histPanel.hidden; histBtn.classList.toggle('on', !histPanel.hidden); });

  const KEYMAP = { '*': '×', x: '×', '/': '÷', '-': '−', '+': '+', '^': '^', '%': '%', '(': '(', ')': ')', '.': '.', ',': '.', '!': '!', Enter: 'equals', '=': 'equals', Backspace: 'back', Escape: 'clear', Delete: 'clear', p: 'π' };
  win.el.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea')) return;
    const key = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
    if (!key) return;
    e.preventDefault();
    const btn = root.querySelector(`.calc-key[data-key="${CSS.escape(key)}"]`);
    if (btn) { btn.classList.add('pressed'); setTimeout(() => btn.classList.remove('pressed'), 120); }
    press(key);
  });

  drawChips();
  drawHist();
  preview();
  setTimeout(() => root.focus(), 30);
  return {};
}
