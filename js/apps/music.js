// Lo-Fi Radio: a spinning record, a live visualizer, and four moods of generated music.
import { h } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { bus } from '../core/bus.js';
import { lofi, MOODS } from '../core/lofi.js';
import { slider } from '../core/ui.js';
import { smooth } from '../core/smooth.js';

export default function mount(win) {
  const canvas = h('canvas', { class: 'mu-viz', 'aria-hidden': 'true' });
  const disc = h('div', { class: 'mu-disc' }, h('div', { class: 'mu-label' }, h('span', { class: 'mu-hole' })));
  const title = h('div', { class: 'mu-title' });
  const sub = h('div', { class: 'mu-sub' });
  const playBtn = h('button', { class: 'mu-play', type: 'button' });
  const nextTrack = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'New track', title: 'New track', html: svg('shuffle', 18), onClick: () => lofi.next() });
  const ids = Object.keys(MOODS);
  const nextMood = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next mood', title: 'Next mood', html: svg('next', 18), onClick: () => lofi.setMood(ids[(ids.indexOf(lofi.state.mood.id) + 1) % ids.length]) });
  const vol = slider({ min: 0, max: 100, value: Math.round(lofi.volume * 100), label: 'Volume', onInput: (v) => lofi.setVolume(v / 100) });
  const moods = h('div', { class: 'mu-moods' });
  const stage = h('div', { class: 'mu-stage' }, canvas, disc);
  const scroll = h('div', { class: 'mu' },
    stage,
    h('div', { class: 'mu-info' }, title, sub),
    h('div', { class: 'mu-ctrls' }, nextTrack, playBtn, nextMood),
    h('div', { class: 'mu-vol' }, h('span', { html: svg('volume', 16) }), vol),
    h('h3', { class: 'mu-h', text: 'Moods' }),
    moods,
    h('p', { class: 'mu-note muted', text: 'Every song is made up live by your browser, so it never repeats.' }));
  win.body.append(scroll);
  smooth(scroll);
  playBtn.addEventListener('click', () => lofi.toggle());

  function draw(s = lofi.state) {
    scroll.style.setProperty('--m1', s.mood.colors[0]);
    scroll.style.setProperty('--m2', s.mood.colors[1]);
    scroll.style.setProperty('--m3', s.mood.colors[2]);
    scroll.classList.toggle('playing', s.playing);
    title.textContent = s.track.title;
    sub.textContent = `${s.mood.name} · relay radio`;
    playBtn.innerHTML = svg(s.playing ? 'pause' : 'play', 26);
    playBtn.setAttribute('aria-label', s.playing ? 'Pause' : 'Play');
    moods.replaceChildren(...ids.map((id) => {
      const m = MOODS[id];
      return h('button', { class: 'mu-mood' + (id === s.mood.id ? ' on' : ''), type: 'button', style: `--c1:${m.colors[0]};--c2:${m.colors[1]}`, onClick: () => { lofi.setMood(id); if (!lofi.playing) lofi.play(); } },
        h('strong', { text: m.name }), h('span', { text: m.blurb }), id === s.mood.id && s.playing ? h('span', { class: 'eq' }, h('i'), h('i'), h('i'), h('i')) : null);
    }));
  }

  // Visualizer: bars arranged in a ring around the record.
  const ctx = canvas.getContext('2d');
  let raf = 0;
  const freq = new Uint8Array(128);
  function frame() {
    raf = requestAnimationFrame(frame);
    const w = stage.clientWidth;
    const hgt = stage.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    const an = lofi.analyser;
    if (an && lofi.playing) an.getByteFrequencyData(freq);
    else freq.fill(0);
    const cx = w / 2;
    const cy = hgt / 2;
    const r = Math.min(w, hgt) * 0.3;
    const n = 72;
    const [c1, c2] = lofi.state.mood.colors;
    for (let i = 0; i < n; i++) {
      // Mirror the spectrum so the ring is symmetric; low notes sit at the top.
      const k = i <= n / 2 ? i : n - i;
      const v = freq[Math.min(freq.length - 1, Math.floor(((k / (n / 2)) ** 1.4) * 56))] / 255;
      const len = 4 + v * r * 0.55;
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = i % 2 ? c1 : c2;
      ctx.globalAlpha = 0.35 + v * 0.65;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r + 8), cy + Math.sin(a) * (r + 8));
      ctx.lineTo(cx + Math.cos(a) * (r + 8 + len), cy + Math.sin(a) * (r + 8 + len));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  frame();

  const off = bus.on('lofi', draw);
  draw();
  const onKey = (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); lofi.toggle(); }
    if (e.key === 'ArrowRight') nextMood.click();
  };
  win.el.addEventListener('keydown', onKey);
  return { destroy() { cancelAnimationFrame(raf); off(); } };
}
