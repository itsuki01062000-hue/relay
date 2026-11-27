// Live wallpapers drawn on a canvas. Each reacts to the pointer; all pause when hidden or covered.
import { settings, setSetting, effectiveTheme } from '../core/settings.js';
import { bus } from '../core/bus.js';
import { store } from '../core/store.js';
import { hexToRgb, prefersReducedMotion } from '../core/dom.js';

export const WALLPAPERS = [
  { id: 'aurora', name: 'Aurora', preview: 'radial-gradient(circle at 25% 30%,#7c5cff,transparent 55%),radial-gradient(circle at 75% 35%,#ff5fa2,transparent 55%),radial-gradient(circle at 50% 85%,#ffb35c,transparent 60%),#120d26' },
  { id: 'nebula', name: 'Nebula', preview: 'radial-gradient(circle at 70% 30%,#5b3df0 0,transparent 45%),radial-gradient(circle at 25% 70%,#1d6fd8 0,transparent 45%),#05040e' },
  { id: 'lagoon', name: 'Lagoon', preview: 'repeating-linear-gradient(170deg,rgba(94,234,212,.25) 0 2px,transparent 2px 14px),linear-gradient(160deg,#0f6e7a,#172f72 60%,#0a1129)' },
  { id: 'ember', name: 'Ember', preview: 'radial-gradient(circle at 50% 110%,#ff7a3d,#7a1f3d 50%,#14070d)' },
  { id: 'paper', name: 'Paper', preview: 'radial-gradient(circle at 20% 20%,#ffd6e0,transparent 55%),radial-gradient(circle at 80% 30%,#cfe3ff,transparent 55%),radial-gradient(circle at 50% 90%,#d9f5e5,transparent 60%),#f7f5fb' },
  { id: 'custom', name: 'Your photo', preview: '' },
];

let canvas;
let ctx;
let W = 0;
let H = 0;
let scene = null;
let raf = 0;
let last = 0;
let image = null;
const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const accent = () => hexToRgb(settings.accent);
const dark = () => effectiveTheme() === 'dark';

const scenes = {
  aurora: {
    res: 0.3,
    draw(t, m) {
      const cols = [accent(), [255, 95, 162], [255, 179, 92], [62, 209, 195], [79, 140, 255]];
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = dark() ? '#0e0b1f' : '#efeaff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = dark() ? 'lighter' : 'source-over';
      cols.forEach((c, i) => {
        const x = W * (0.5 + 0.4 * Math.sin(t * 0.05 * (i + 1) + i * 1.7)) + (m.x - 0.5) * 120 * (i % 2 ? 1 : -1);
        const y = H * (0.5 + 0.36 * Math.cos(t * 0.045 * (i + 1.3) + i)) + (m.y - 0.5) * 90 * (i % 2 ? -1 : 1);
        const r = Math.max(W, H) * (0.38 + 0.08 * Math.sin(t * 0.09 + i));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(c, dark() ? 0.5 : 0.42));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  nebula: {
    res: 1,
    maxDpr: 1.25,
    init() {
      this.stars = [];
      const area = W * H;
      [[7000, 0.6, 0.15], [14000, 1.1, 0.35], [36000, 1.8, 0.7]].forEach(([per, size, depth], layer) => {
        for (let i = 0; i < area / per; i++) {
          this.stars.push({ x: Math.random() * W, y: Math.random() * H, r: size * (0.6 + Math.random() * 0.7), depth, layer, phase: Math.random() * 6.28, speed: 0.6 + Math.random() * 1.8 });
        }
      });
      this.shooting = [];
    },
    draw(t, m, dt) {
      const a = accent();
      ctx.fillStyle = '#05040e';
      ctx.fillRect(0, 0, W, H);
      const clouds = [[a, 0.7, 0.3, 0.55], [[29, 111, 216], 0.25, 0.72, 0.5], [[255, 95, 162], 0.55, 0.85, 0.35]];
      for (const [c, cx, cy, s] of clouds) {
        const x = W * cx + (m.x - 0.5) * 40 + Math.sin(t * 0.03 + cx * 9) * 30;
        const y = H * cy + (m.y - 0.5) * 30;
        const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * s);
        g.addColorStop(0, rgba(c, 0.32));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      for (const s of this.stars) {
        s.x -= dt * 4 * s.depth;
        if (s.x < -4) { s.x = W + 4; s.y = Math.random() * H; }
        const px = s.x + (m.x - 0.5) * -60 * s.depth;
        const py = s.y + (m.y - 0.5) * -40 * s.depth;
        const alpha = 0.45 + 0.55 * Math.abs(Math.sin(t * s.speed + s.phase));
        ctx.fillStyle = `rgba(235,240,255,${alpha})`;
        if (s.r > 1.6) {
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(px, py, s.r, s.r);
      }
      if (Math.random() < dt * 0.25 && this.shooting.length < 2) {
        this.shooting.push({ x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.4, life: 0 });
      }
      this.shooting = this.shooting.filter((s) => s.life < 1);
      for (const s of this.shooting) {
        s.life += dt * 1.1;
        const len = 160;
        const x = s.x - s.life * 500;
        const y = s.y + s.life * 220;
        const g = ctx.createLinearGradient(x, y, x + len, y - len * 0.44);
        g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - s.life)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y - len * 0.44);
        ctx.stroke();
      }
    },
  },

  lagoon: {
    res: 1,
    maxDpr: 1.25,
    draw(t, m) {
      const a = accent();
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0b4e5c');
      bg.addColorStop(0.55, '#16296a');
      bg.addColorStop(1, '#0a0f27');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const lines = 34;
      const mx = m.x * W;
      for (let i = 0; i < lines; i++) {
        const k = i / lines;
        const base = H * (0.18 + k * 0.72);
        const g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, rgba([94, 234, 212], 0.05 + 0.25 * k));
        g.addColorStop(1, rgba(a, 0.08 + 0.3 * (1 - k)));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 14) {
          const bump = Math.exp(-((x - mx) ** 2) / (2 * 140 ** 2)) * (m.y - 0.5) * 120 * (1 - Math.abs(k - m.y));
          const y = base
            + Math.sin(x * 0.004 + t * 0.35 + i * 0.22) * 34
            + Math.sin(x * 0.011 - t * 0.5 + i * 0.4) * 12
            + bump;
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
  },

  ember: {
    res: 1,
    maxDpr: 1,
    init() {
      const n = Math.round((W * H) / 9000);
      this.p = Array.from({ length: n }, () => this.spawn(true));
    },
    spawn(anywhere) {
      return { x: Math.random() * W, y: anywhere ? Math.random() * H : H + 20, vx: 0, vy: -(10 + Math.random() * 28), r: 1.5 + Math.random() * 3.5, sway: Math.random() * 6.28, hue: 14 + Math.random() * 30, a: 0.4 + Math.random() * 0.6 };
    },
    draw(t, m, dt) {
      const bg = ctx.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, Math.max(W, H) * 1.1);
      bg.addColorStop(0, '#ff7a3d');
      bg.addColorStop(0.32, '#8a2346');
      bg.addColorStop(1, '#12060c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const mx = m.x * W;
      const my = m.y * H;
      for (let i = 0; i < this.p.length; i++) {
        const p = this.p[i];
        const dx = p.x - mx;
        const dy = p.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < 130 * 130) { const f = (1 - Math.sqrt(d2) / 130) * 140; const d = Math.sqrt(d2) || 1; p.vx += (dx / d) * f * dt; p.y += (dy / d) * f * dt * 0.4; }
        p.vx *= 0.96;
        p.x += (p.vx + Math.sin(t + p.sway) * 8) * dt;
        p.y += p.vy * dt;
        if (p.y < -30) this.p[i] = this.spawn(false);
        const fade = Math.min(1, p.y / (H * 0.9));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `hsla(${p.hue},100%,70%,${p.a * fade})`);
        g.addColorStop(1, `hsla(${p.hue},100%,50%,0)`);
        ctx.fillStyle = g;
        ctx.fillRect(p.x - p.r * 4, p.y - p.r * 4, p.r * 8, p.r * 8);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  paper: {
    res: 0.3,
    draw(t, m) {
      ctx.fillStyle = '#f6f4fb';
      ctx.fillRect(0, 0, W, H);
      const cols = [[255, 196, 214], [196, 222, 255], [206, 244, 224], [255, 232, 196], hexToRgb(settings.accent)];
      cols.forEach((c, i) => {
        const x = W * (0.5 + 0.38 * Math.sin(t * 0.04 * (i + 1) + i * 2.1)) + (m.x - 0.5) * 80;
        const y = H * (0.5 + 0.34 * Math.cos(t * 0.035 * (i + 1) + i)) + (m.y - 0.5) * 60;
        const r = Math.max(W, H) * 0.42;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(c, i === 4 ? 0.28 : 0.75));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
    },
  },

  custom: {
    res: 1,
    maxDpr: 1.5,
    draw(t, m) {
      if (!image?.complete || !image.naturalWidth) { scenes.aurora.draw(t, m); return; }
      const s = Math.max(W / image.naturalWidth, H / image.naturalHeight) * 1.06;
      const w = image.naturalWidth * s;
      const h = image.naturalHeight * s;
      ctx.drawImage(image, (W - w) / 2 + (0.5 - m.x) * 30, (H - h) / 2 + (0.5 - m.y) * 22, w, h);
    },
  },
};

function resize() {
  if (!scene) return;
  const dpr = Math.min(devicePixelRatio || 1, scene.maxDpr || 2) * (scene.res || 1);
  W = innerWidth;
  H = innerHeight;
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.init?.();
  draw(performance.now(), 0);
}

function setScene() {
  let id = settings.wallpaper;
  if (id === 'custom') {
    const src = store.get('wallpaperImage', null);
    if (!src) id = 'aurora';
    else if (!image || image.src !== src) { image = new Image(); image.onload = () => draw(performance.now(), 0); image.src = src; }
  }
  scene = scenes[id] || scenes.aurora;
  document.documentElement.dataset.wallpaper = id;
  resize();
  kick();
}

// A maximized window hides the wallpaper, so there's no need to animate it.
const covered = () => !!document.querySelector('.win.maximized:not(.min)');

function draw(t, dt) {
  mouse.x += (mouse.tx - mouse.x) * 0.06;
  mouse.y += (mouse.ty - mouse.y) * 0.06;
  try { scene.draw(t / 1000, mouse, dt); } catch (e) { console.warn('[wallpaper]', e); }
}

function loop(t) {
  raf = 0;
  if (document.hidden) return;
  const animate = !settings.performance && !prefersReducedMotion();
  if (!animate) { draw(t, 0); return; }
  if (t - last >= 33) {
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!covered()) draw(t, dt);
  }
  raf = requestAnimationFrame(loop);
}

function kick() { if (!raf) raf = requestAnimationFrame(loop); }

export function initWallpaper() {
  canvas = document.getElementById('wallpaper');
  ctx = canvas.getContext('2d', { alpha: false });
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { mouse.tx = e.clientX / innerWidth; mouse.ty = e.clientY / innerHeight; }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); kick(); } });
  bus.on('settings', ({ key }) => {
    if (['wallpaper', 'accent', 'theme'].includes(key)) setScene();
    if (['performance', 'reduceMotion'].includes(key)) kick();
  });
  setScene();
}

export function nextWallpaper() {
  const ids = WALLPAPERS.map((w) => w.id).filter((id) => id !== 'custom' || store.get('wallpaperImage', null));
  setSetting('wallpaper', ids[(ids.indexOf(settings.wallpaper) + 1) % ids.length]);
}

/** Saves a picture (File) as the custom wallpaper, scaled down to fit in storage. */
export async function setCustomWallpaper(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("That file isn't a picture Relay can read.")); i.src = url; });
    const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let q = 0.86;
    let data = c.toDataURL('image/jpeg', q);
    while (data.length > 3_500_000 && q > 0.4) { q -= 0.12; data = c.toDataURL('image/jpeg', q); }
    store.set('wallpaperImage', data);
    image = null;
    if (settings.wallpaper === 'custom') setScene(); else setSetting('wallpaper', 'custom');
  } finally {
    URL.revokeObjectURL(url);
  }
}
