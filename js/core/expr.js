// A safe math expression evaluator (no eval). Supports + - * / ^ % !, parentheses,
// implicit multiplication (2pi, 3(4)), constants and common functions.
const CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };

function factorial(n) {
  if (n < 0 || !Number.isInteger(n)) throw new Error('Factorial needs a whole number');
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function tokenize(src) {
  const s = String(src)
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/,/g, '');
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d*\.?\d+|\d+\.)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) throw new Error('Bad number');
      tokens.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[a-z]/i.test(c)) {
      const m = /^[a-z][a-z0-9]*/i.exec(s.slice(i));
      tokens.push({ t: 'id', v: m[0].toLowerCase() });
      i += m[0].length;
      continue;
    }
    if ('+-*/^%()!'.includes(c)) { tokens.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`Unexpected “${c}”`);
  }
  return tokens;
}

export function evaluate(src, { deg = false } = {}) {
  const tokens = tokenize(src);
  if (!tokens.length) throw new Error('Empty');
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const isOp = (v) => peek()?.t === 'op' && peek().v === v;
  const toRad = (x) => (deg ? (x * Math.PI) / 180 : x);
  const fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
  const FUNCS = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
    ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp,
    sin: (x) => Math.sin(toRad(x)), cos: (x) => Math.cos(toRad(x)), tan: (x) => Math.tan(toRad(x)),
    asin: (x) => fromRad(Math.asin(x)), acos: (x) => fromRad(Math.acos(x)), atan: (x) => fromRad(Math.atan(x)),
  };
  const startsOperand = (tk) => tk && (tk.t === 'num' || tk.t === 'id' || (tk.t === 'op' && tk.v === '('));

  function expr() {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = next().v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (isOp('*')) { next(); v *= unary(); }
      else if (isOp('/')) { next(); v /= unary(); }
      else if (isOp('%') && startsOperand(tokens[pos + 1])) { next(); v %= unary(); }
      else if (startsOperand(peek())) v *= unary(); // implicit multiplication
      else return v;
    }
  }
  function unary() {
    if (isOp('-')) { next(); return -unary(); }
    if (isOp('+')) { next(); return unary(); }
    return power();
  }
  function power() {
    const b = postfix();
    if (isOp('^')) { next(); return b ** unary(); }
    return b;
  }
  function postfix() {
    let v = primary();
    for (;;) {
      if (isOp('!')) { next(); v = factorial(v); }
      else if (isOp('%') && !startsOperand(tokens[pos + 1])) { next(); v /= 100; }
      else return v;
    }
  }
  function primary() {
    const tk = next();
    if (!tk) throw new Error('Incomplete');
    if (tk.t === 'num') return tk.v;
    if (tk.t === 'op' && tk.v === '(') {
      const v = expr();
      if (isOp(')')) next();
      return v;
    }
    if (tk.t === 'id') {
      if (tk.v in CONSTS) return CONSTS[tk.v];
      const fn = FUNCS[tk.v];
      if (!fn) throw new Error(`Unknown “${tk.v}”`);
      if (isOp('(')) { next(); const v = expr(); if (isOp(')')) next(); return fn(v); }
      return fn(unary());
    }
    throw new Error('Unexpected symbol');
  }

  const result = expr();
  if (pos < tokens.length) throw new Error('Unexpected symbol');
  return result;
}

export function formatNumber(n) {
  if (Number.isNaN(n)) return 'Not a number';
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '−∞';
  const r = Math.round(n * 1e12) / 1e12;
  if (r !== 0 && (Math.abs(r) >= 1e15 || Math.abs(r) < 1e-9)) return r.toExponential(8).replace(/\.?0+e/, 'e');
  return r.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/** True if text is worth evaluating as math (used by Spotlight). */
export function looksLikeMath(s) {
  return /\d/.test(s) && /^[\d\s.+\-*/^%()!×÷−πa-z,]+$/i.test(s) && /[+\-*/^%!(×÷]|sqrt|sin|cos|tan|log|ln/.test(s);
}
