// Arcade: four small original games plus links to game sites.
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { playSound } from '../core/sound.js';
import { smooth } from '../core/smooth.js';
import { segmented } from '../core/ui.js';
import { getApp, appIcon, openApp } from '../os/apps.js';

const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

const GAMES = [
  { id: 'orbit', name: 'Orbit', desc: 'Hop between orbits, dodge meteors, grab stars.', colors: ['#6d5cff', '#22c3ee'], fmt: (s) => `${s} pts`, run: orbit },
  { id: 'pairs', name: 'Pairs', desc: 'Flip cards and find every match.', colors: ['#ff6a88', '#ffb020'], fmt: (s) => `${s} moves`, lower: true, run: pairs },
  { id: 'reflex', name: 'Reflex', desc: 'Wait for green, then click as fast as you can.', colors: ['#2ed573', '#13906a'], fmt: (s) => `${s} ms`, lower: true, run: reflex },
  { id: 'typerush', name: 'Type Rush', desc: '30 seconds. How fast can you type?', colors: ['#ffb020', '#ff4f6d'], fmt: (s) => `${s} WPM`, run: typerush },
];
const WEB_GAMES = ['poki', 'crazygames', 'coolmath', 'chess', 'lichess', 'minecraft', 'slither', 'krunker', 'nowgg', 'geforcenow'];

const ART = {
  orbit: '<svg viewBox="0 0 120 80"><circle cx="60" cy="40" r="30" fill="none" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 5"/><circle cx="60" cy="40" r="14" fill="#fff" fill-opacity=".9"/><ellipse cx="60" cy="40" rx="22" ry="6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" transform="rotate(-20 60 40)"/><circle cx="86" cy="25" r="4.5" fill="#fff"/><path d="M20 18l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L11 25l6-1z" fill="#ffe066"/></svg>',
  pairs: '<svg viewBox="0 0 120 80"><rect x="30" y="14" width="34" height="48" rx="7" fill="#fff" fill-opacity=".35" transform="rotate(-10 47 38)"/><rect x="54" y="16" width="34" height="48" rx="7" fill="#fff" transform="rotate(8 71 40)"/><text x="71" y="48" font-size="22" text-anchor="middle" transform="rotate(8 71 40)">🦊</text></svg>',
  reflex: '<svg viewBox="0 0 120 80"><circle cx="60" cy="42" r="26" fill="#fff" fill-opacity=".9"/><path d="M60 26v16l10 7" stroke="#13906a" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M54 8h12" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M92 20l-8 14h7l-5 12 13-17h-7l5-9z" fill="#ffe066"/></svg>',
  typerush: '<svg viewBox="0 0 120 80"><rect x="16" y="22" width="88" height="40" rx="8" fill="#fff" fill-opacity=".9"/><g fill="#ff4f6d" fill-opacity=".85">' + [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${24 + i * 11}" y="30" width="8" height="8" rx="2"/>`).join('') + [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${29 + i * 11}" y="41" width="8" height="8" rx="2"/>`).join('') + '<rect x="38" y="52" width="44" height="6" rx="2"/></g></svg>',
};

export default function mount(win) {
  const root = h('div', { class: 'ar' });
  win.body.append(root);
  let bests = store.get('arcadeBest', {});
  let cleanup = null;

  function record(g, score) {
    const prev = bests[g.id];
    const better = prev == null || (g.lower ? score < prev : score > prev);
    if (better) { bests = { ...bests, [g.id]: score }; store.set('arcadeBest', bests); }
    return better;
  }

  function hub() {
    cleanup?.();
    cleanup = null;
    const cards = GAMES.map((g) => h('button', { class: 'ar-card', type: 'button', style: `--c1:${g.colors[0]};--c2:${g.colors[1]}`, onClick: () => play(g) },
      h('div', { class: 'ar-art', html: ART[g.id] }),
      h('div', { class: 'ar-info' }, h('strong', { text: g.name }), h('span', { text: g.desc }), h('span', { class: 'ar-best', text: bests[g.id] != null ? `Best: ${g.fmt(bests[g.id])}` : 'Not played yet' })),
      h('span', { class: 'ar-play', html: svg('play', 16) })));
    const web = WEB_GAMES.map(getApp).filter(Boolean).map((a) => h('button', { class: 'ar-web', type: 'button', onClick: () => openApp(a.id) }, appIcon(a, 50), h('span', { text: a.name })));
    const webRow = h('div', { class: 'ar-webrow' }, web);
    const page = h('div', { class: 'ar-hub' },
      h('div', { class: 'ar-hero' }, h('h2', { text: 'Arcade' }), h('p', { class: 'muted', text: 'Quick games made for Relay. Your best scores are saved.' })),
      h('div', { class: 'ar-grid' }, cards),
      web.length ? h('h3', { class: 'ar-h', text: 'More games on the web' }) : null,
      web.length ? webRow : null);
    root.replaceChildren(page);
    smooth(page);
    smooth(webRow, { axis: 'x' });
  }

  function play(g) {
    cleanup?.();
    const score = h('span', { class: 'ar-score' });
    const stage = h('div', { class: 'ar-stage', tabindex: '0' });
    root.replaceChildren(h('div', { class: 'ar-game' },
      h('div', { class: 'ar-bar' },
        h('button', { class: 'btn small', type: 'button', onClick: hub }, h('span', { html: svg('back', 14) }), h('span', { text: 'Arcade' })),
        h('strong', { text: g.name }), h('span', { class: 'spacer' }), score),
      stage));
    playSound('open');
    stage.focus();
    cleanup = g.run(stage, {
      setScore: (t) => { score.textContent = t; },
      record: (s) => record(g, s),
      best: () => bests[g.id],
      fmt: g.fmt,
    });
  }

  hub();
  return { destroy: () => cleanup?.() };
}

function overlayPanel(stage, title, text, button, onClick) {
  let ov = stage.querySelector('.ar-overlay');
  if (!ov) { ov = h('div', { class: 'ar-overlay' }); stage.append(ov); }
  const btn = h('button', { class: 'btn accent', type: 'button', text: button, onClick: () => { ov.hidden = true; onClick(); } });
  ov.replaceChildren(h('div', { class: 'ar-panel' }, h('h3', { text: title }), h('p', { text }), btn));
  ov.hidden = false;
  setTimeout(() => btn.focus(), 30);
  return ov;
}

/* ================= Orbit ================= */
function orbit(stage, api) {
  const canvas = h('canvas', { class: 'ar-canvas' });
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0;
  let H = 0;
  let cx = 0;
  let cy = 0;
  let R0 = 0;
  let lanes = [0, 0];
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth;
    H = stage.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2;
    cy = H / 2;
    R0 = Math.min(W, H) * 0.085;
    lanes = [R0 * 2.1, R0 * 3.3];
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();
  const sky = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + 0.3, tw: Math.random() * 6 }));

  let state = 'ready';
  let angle; let lane; let radius; let meteors; let stars; let parts; let t; let score; let got; let spawnT; let starT; let trail;
  const reset = () => { angle = -Math.PI / 2; lane = 0; radius = lanes[0]; meteors = []; stars = []; parts = []; t = 0; score = 0; got = 0; spawnT = 1.4; starT = 1.6; trail = []; };
  reset();

  const start = () => { reset(); state = 'play'; stage.focus(); };
  const flip = () => {
    if (state !== 'play') return;
    lane = 1 - lane;
    playSound('click');
  };
  overlayPanel(stage, 'Orbit', 'Click, tap or press Space to switch orbits. Dodge the meteors and collect stars.', 'Start', start);
  const onKey = (e) => {
    if (state !== 'play' || e.target.closest('button')) return;
    if (['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) { e.preventDefault(); flip(); }
  };
  stage.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', flip);

  const burst = (x, y, color, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; const s = 40 + Math.random() * 170; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color }); } };

  function update(dt) {
    t += dt;
    const speed = 1.45 + Math.min(1.7, t * 0.03);
    angle += speed * dt;
    radius += (lanes[lane] - radius) * Math.min(1, dt * 14);
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    trail.push([px, py]);
    if (trail.length > 20) trail.shift();

    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = Math.max(0.32, 1.25 - t * 0.022) * (0.7 + Math.random() * 0.6);
      const from = Math.random() * Math.PI * 2;
      const dist = Math.hypot(W, H) * 0.62;
      const sx = cx + Math.cos(from) * dist;
      const sy = cy + Math.sin(from) * dist;
      const aim = Math.random() * Math.PI * 2;
      const tx = cx + Math.cos(aim) * R0 * 1.2;
      const ty = cy + Math.sin(aim) * R0 * 1.2;
      const sp = 95 + Math.random() * 70 + t * 2.4;
      const d = Math.hypot(tx - sx, ty - sy);
      meteors.push({ x: sx, y: sy, vx: ((tx - sx) / d) * sp, vy: ((ty - sy) / d) * sp, r: 6 + Math.random() * 8, rot: Math.random() * 6, seed: Math.random() * 10 });
    }
    starT -= dt;
    if (starT <= 0 && stars.length < 3) {
      starT = 2.2 + Math.random() * 2.4;
      stars.push({ lane: Math.random() < 0.5 ? 0 : 1, a: angle + 1.3 + Math.random() * 4, life: 7 });
    }
    for (const m of meteors) { m.x += m.vx * dt; m.y += m.vy * dt; m.rot += dt * 2; }
    for (const m of meteors) {
      if (Math.hypot(m.x - px, m.y - py) < m.r + 6) { crash(px, py); return; }
      if (Math.hypot(m.x - cx, m.y - cy) < R0) { m.dead = true; burst(m.x, m.y, '#ffb020', 10); }
    }
    meteors = meteors.filter((m) => !m.dead && Math.hypot(m.x - cx, m.y - cy) < Math.hypot(W, H));
    for (const s of stars) {
      s.life -= dt;
      const sx = cx + Math.cos(s.a) * lanes[s.lane];
      const sy = cy + Math.sin(s.a) * lanes[s.lane];
      if (Math.hypot(sx - px, sy - py) < 17) { s.got = true; got++; burst(sx, sy, '#ffe066', 18); playSound('pop'); }
    }
    stars = stars.filter((s) => !s.got && s.life > 0);
    score = Math.floor(t * 2) + got * 10;
    api.setScore(`Score ${score}`);
  }

  function crash(px, py) {
    burst(px, py, '#ff4f6d', 46);
    burst(px, py, '#ffffff', 16);
    state = 'over';
    playSound('error');
    const best = api.record(score);
    setTimeout(() => overlayPanel(stage, best ? 'New best! 🎉' : 'Crashed!', `You scored ${score}. Best: ${api.fmt(api.best())}.`, 'Play again', start), 650);
  }

  function star5(x, y, r, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function render(time) {
    ctx.fillStyle = '#070816';
    ctx.fillRect(0, 0, W, H);
    for (const s of sky) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.2 + s.tw));
      ctx.fillStyle = '#dfe6ff';
      ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([4, 9]);
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 1.5;
    for (const r of lanes) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
    const g = ctx.createRadialGradient(cx - R0 * 0.4, cy - R0 * 0.4, R0 * 0.1, cx, cy, R0);
    g.addColorStop(0, '#a5ecff');
    g.addColorStop(0.55, '#5470ff');
    g.addColorStop(1, '#2b1f7d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,205,255,.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, R0 * 1.6, R0 * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    for (const s of stars) star5(cx + Math.cos(s.a) * lanes[s.lane], cy + Math.sin(s.a) * lanes[s.lane], 8 + Math.sin(time * 6) * 1.5, s.life < 1.5 ? s.life / 1.5 : 1);
    for (const m of meteors) {
      ctx.strokeStyle = 'rgba(255,160,70,.3)';
      ctx.lineWidth = m.r * 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x - m.vx * 0.1, m.y - m.vy * 0.1);
      ctx.stroke();
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      ctx.fillStyle = '#9b7b68';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = m.r * (0.78 + (Math.sin(m.seed + i * 1.7) + 1) * 0.14);
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (state !== 'over') {
      trail.forEach(([x, y], i) => { ctx.globalAlpha = (i / trail.length) * 0.5; ctx.fillStyle = '#22c3ee'; ctx.beginPath(); ctx.arc(x, y, 2 + (i / trail.length) * 4, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      ctx.shadowColor = '#22c3ee';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 3, 3); }
    ctx.globalAlpha = 1;
  }

  let last = performance.now();
  let raf = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === 'play' && !document.hidden) update(dt);
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.5; }
    parts = parts.filter((p) => p.life > 0);
    render(now / 1000);
  };
  raf = requestAnimationFrame(loop);
  api.setScore(api.best() != null ? `Best ${api.fmt(api.best())}` : '');
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}

/* ================= Pairs ================= */
const EMOJI = ['🍉', '🚀', '🎧', '🌈', '🐙', '🍩', '⚡', '🦊', '🎲', '🌵', '🍄', '🐳', '🎈', '🍕', '🪐', '🦄', '🎸', '🌻'];
function pairs(stage, api) {
  let size = store.get('pairsSize', 4);
  const wrap = h('div', { class: 'pr' });
  stage.append(wrap);
  let first = null;
  let lock = false;
  let moves = 0;
  let found = 0;
  let total = 0;
  let started = 0;
  let tick = 0;
  const secs = () => (started ? Math.floor((Date.now() - started) / 1000) : 0);
  const update = () => api.setScore(`${moves} moves · ${secs()}s`);

  function newGame() {
    clearInterval(tick);
    total = (size * size) / 2;
    moves = 0;
    found = 0;
    first = null;
    lock = false;
    started = 0;
    const picks = shuffle(EMOJI).slice(0, total);
    const deck = shuffle([...picks, ...picks]);
    const grid = h('div', { class: 'pr-grid', style: `--n:${size}` }, deck.map((e) => {
      const card = h('button', { class: 'pr-card', type: 'button', 'aria-label': 'Hidden card', dataset: { e } },
        h('span', { class: 'pr-inner' }, h('span', { class: 'pr-face pr-front' }), h('span', { class: 'pr-face pr-back', text: e })));
      card.addEventListener('click', () => flip(card));
      return card;
    }));
    const controls = h('div', { class: 'pr-controls' },
      segmented([{ value: 4, label: 'Easy 4×4' }, { value: 6, label: 'Hard 6×6' }], size, (v) => { size = v; store.set('pairsSize', v); newGame(); }, { label: 'Board size' }),
      h('button', { class: 'btn small', type: 'button', text: 'New game', onClick: newGame }));
    wrap.replaceChildren(controls, grid);
    update();
  }

  function flip(card) {
    if (lock || card.classList.contains('up')) return;
    if (!started) { started = Date.now(); tick = setInterval(update, 1000); }
    card.classList.add('up');
    card.setAttribute('aria-label', card.dataset.e);
    playSound('click');
    if (!first) { first = card; return; }
    moves++;
    if (first.dataset.e === card.dataset.e) {
      first.classList.add('done');
      card.classList.add('done');
      first = null;
      found++;
      playSound('pop');
      if (found === total) finish();
    } else {
      lock = true;
      const a = first;
      first = null;
      setTimeout(() => {
        for (const c of [a, card]) { c.classList.remove('up'); c.setAttribute('aria-label', 'Hidden card'); }
        lock = false;
      }, 760);
    }
    update();
  }

  function finish() {
    clearInterval(tick);
    playSound('chime');
    const best = size === 4 ? api.record(moves) : false;
    setTimeout(() => overlayPanel(stage, best ? 'New best! 🎉' : 'All pairs found!', `${moves} moves in ${secs()} seconds.${size === 4 && api.best() != null ? ` Best: ${api.fmt(api.best())}.` : ''}`, 'Play again', newGame), 500);
  }

  newGame();
  return () => clearInterval(tick);
}

/* ================= Reflex ================= */
function reflex(stage, api) {
  const pad = h('button', { class: 'rf-pad', type: 'button' });
  const rounds = h('div', { class: 'rf-rounds' });
  stage.append(h('div', { class: 'rf' }, pad, rounds));
  let state = 'idle';
  let timer = 0;
  let t0 = 0;
  let times = [];

  function set(s, title, sub) {
    state = s;
    pad.dataset.state = s;
    pad.replaceChildren(h('strong', { text: title }), h('span', { text: sub }));
  }
  function drawRounds() {
    rounds.replaceChildren(...Array.from({ length: 5 }, (_, i) => h('span', { class: 'rf-round' + (times[i] != null ? ' done' : ''), text: times[i] != null ? `${times[i]} ms` : `Round ${i + 1}` })));
  }
  function arm() {
    set('wait', 'Wait for green…', 'Don’t click yet');
    clearTimeout(timer);
    timer = setTimeout(() => { set('go', 'Click!', 'Now!'); t0 = performance.now(); }, 1200 + Math.random() * 2800);
  }
  function press() {
    if (state === 'idle' || state === 'result' || state === 'early') {
      if (times.length >= 5) times = [];
      drawRounds();
      arm();
    } else if (state === 'wait') {
      clearTimeout(timer);
      playSound('error');
      set('early', 'Too soon!', 'Click to try that round again');
    } else if (state === 'go') {
      const ms = Math.round(performance.now() - t0);
      times.push(ms);
      playSound('pop');
      drawRounds();
      if (times.length >= 5) {
        const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
        const best = api.record(avg);
        api.setScore(`Average ${avg} ms`);
        set('result', `${avg} ms average`, best ? 'New best! Click to play again' : `Best: ${api.fmt(api.best())}. Click to play again`);
      } else set('result', `${ms} ms`, 'Click for the next round');
    }
  }
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  stage.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); press(); } });
  set('idle', 'Reflex test', 'Click (or press Space) to start. 5 rounds.');
  drawRounds();
  api.setScore(api.best() != null ? `Best ${api.fmt(api.best())}` : '');
  return () => clearTimeout(timer);
}

/* ================= Type Rush ================= */
const WORDS = ('the of and to in is you that it was for on are as with they at be this have from or one had by word but not what all were we when your can said there use each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world high every near add food between own below country plant last school father keep tree never start city earth eye light thought head under story saw left few while along might close something seem next hard open example begin life always those both paper together got group often run important until children side feet car mile night walk white sea began grow took river four carry state once book hear stop without second later miss idea enough eat face watch far really almost let above girl sometimes mountain cut young talk soon list song being leave family music orbit planet rocket window garden summer winter').split(' ');

function typerush(stage, api) {
  const DURATION = 30;
  const bar = h('div', { class: 'tr-bar' }, h('span'));
  const words = h('div', { class: 'tr-words' });
  const input = h('input', { class: 'tr-input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', placeholder: 'Start typing to begin…', 'aria-label': 'Type the words' });
  const result = h('div', { class: 'tr-result', hidden: true });
  stage.append(h('div', { class: 'tr' }, bar, words, input, result));
  let list = [];
  let idx = 0;
  let correctChars = 0;
  let correctWords = 0;
  let typedWords = 0;
  let started = 0;
  let timer = 0;
  let done = false;

  function reset() {
    clearInterval(timer);
    list = shuffle(WORDS).concat(shuffle(WORDS)).slice(0, 220);
    idx = 0; correctChars = 0; correctWords = 0; typedWords = 0; started = 0; done = false;
    words.replaceChildren(...list.map((w) => h('span', { class: 'tr-word', text: w })));
    words.scrollTop = 0;
    words.children[0].classList.add('cur');
    bar.firstChild.style.width = '100%';
    input.value = '';
    input.disabled = false;
    result.hidden = true;
    api.setScore(api.best() != null ? `Best ${api.fmt(api.best())}` : `${DURATION}s`);
    setTimeout(() => input.focus(), 30);
  }

  function finish() {
    clearInterval(timer);
    done = true;
    input.disabled = true;
    const wpm = Math.round(correctChars / 5 / (DURATION / 60));
    const acc = typedWords ? Math.round((correctWords / typedWords) * 100) : 0;
    const best = api.record(wpm);
    playSound('chime');
    api.setScore(`${wpm} WPM`);
    result.replaceChildren(
      h('div', { class: 'tr-big', text: `${wpm} WPM` }),
      h('div', { class: 'muted', text: `${acc}% accuracy · ${correctWords} correct words${best ? ' · New best! 🎉' : api.best() != null ? ` · Best ${api.fmt(api.best())}` : ''}` }),
      h('button', { class: 'btn accent', type: 'button', text: 'Try again', onClick: reset }));
    result.hidden = false;
    result.querySelector('button').focus();
  }

  input.addEventListener('input', () => {
    if (done) return;
    if (!started) {
      started = performance.now();
      timer = setInterval(() => {
        const left = Math.max(0, DURATION - (performance.now() - started) / 1000);
        bar.firstChild.style.width = `${(left / DURATION) * 100}%`;
        api.setScore(`${Math.ceil(left)}s`);
        if (left <= 0) finish();
      }, 100);
    }
    const cur = words.children[idx];
    const v = input.value;
    if (v.endsWith(' ')) {
      const typed = v.trim();
      if (!typed) { input.value = ''; return; }
      typedWords++;
      const ok = typed === list[idx];
      if (ok) { correctWords++; correctChars += list[idx].length + 1; }
      cur.classList.remove('cur', 'bad');
      cur.classList.add(ok ? 'ok' : 'miss');
      idx++;
      input.value = '';
      const next = words.children[idx];
      if (next) {
        next.classList.add('cur');
        if (next.offsetTop - words.scrollTop > words.clientHeight - 40) words.scrollTo({ top: next.offsetTop - 10, behavior: 'smooth' });
      }
    } else cur.classList.toggle('bad', !list[idx].startsWith(v));
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') reset(); });
  reset();
  return () => clearInterval(timer);
}
