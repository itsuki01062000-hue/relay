// Sketch: brushes, shapes, fill, undo/redo (stroke replay) and PNG export.
import { h, downloadBlob, hexToRgb } from '../core/dom.js';
import { svg } from '../core/icons.js';
import { store } from '../core/store.js';
import { slider } from '../core/ui.js';
import { toast } from '../os/notify.js';

const TOOLS = [
  ['brush', 'Brush', 'brush', 'B'], ['marker', 'Marker', 'marker', 'M'], ['eraser', 'Eraser', 'eraser', 'E'],
  ['line', 'Line', 'line', 'L'], ['rect', 'Rectangle', 'square', 'R'], ['ellipse', 'Ellipse', 'circle', 'O'], ['fill', 'Fill', 'bucket', 'F'],
];
const COLORS = ['#111318', '#ffffff', '#ff4f6d', '#ff9a3c', '#ffd23f', '#3ddc97', '#22c3ee', '#4f8cff', '#7c5cff', '#ff6ad5', '#8b5a2b', '#9aa3b5'];
const PAPER = '#ffffff';

export default function mount(win) {
  let tool = 'brush';
  let color = store.get('sketchColor', '#7c5cff');
  let size = store.get('sketchSize', 6);
  const ops = [];
  const redo = [];

  const toolBtns = {};
  const tools = h('div', { class: 'sk-group' }, TOOLS.map(([id, label, iconName, key]) => {
    toolBtns[id] = h('button', { class: 'sk-tool', type: 'button', 'aria-label': label, title: `${label} (${key})`, html: svg(iconName, 18), onClick: () => setTool(id) });
    return toolBtns[id];
  }));
  const swatches = h('div', { class: 'sk-group sk-swatches' });
  const picker = h('input', { type: 'color', class: 'sk-picker', value: color, 'aria-label': 'Custom color' });
  picker.addEventListener('input', () => setColor(picker.value));
  const sizeCtl = slider({ min: 1, max: 60, value: size, label: 'Brush size', format: (v) => `${v}`, onInput: (v) => { size = v; store.set('sketchSize', v); } });
  const undoBtn = h('button', { class: 'sk-tool', type: 'button', 'aria-label': 'Undo', title: 'Undo (Ctrl Z)', html: svg('undo', 18), onClick: undo });
  const redoBtn = h('button', { class: 'sk-tool', type: 'button', 'aria-label': 'Redo', title: 'Redo (Ctrl Shift Z)', html: svg('redo', 18), onClick: redoOp });
  const clearBtn = h('button', { class: 'sk-tool', type: 'button', 'aria-label': 'Clear', title: 'Clear canvas', html: svg('trash', 18), onClick: clearAll });
  const saveBtn = h('button', { class: 'btn accent small', type: 'button', onClick: save }, h('span', { html: svg('download', 15) }), h('span', { text: 'Save' }));
  const bar = h('div', { class: 'sk-bar' }, tools, h('span', { class: 'sk-sep' }), swatches, picker, h('span', { class: 'sk-sep' }), h('div', { class: 'sk-size' }, h('span', { class: 'sk-dot' }), sizeCtl), h('span', { class: 'spacer' }), undoBtn, redoBtn, clearBtn, saveBtn);

  const canvas = h('canvas', { class: 'sk-canvas' });
  const overlay = h('canvas', { class: 'sk-overlay' });
  const cursor = h('div', { class: 'sk-cursor', hidden: true });
  const stage = h('div', { class: 'sk-stage' }, canvas, overlay, cursor);
  win.body.append(h('div', { class: 'sk', tabindex: '-1' }, bar, stage));
  const ctx = canvas.getContext('2d');
  const octx = overlay.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  let W = 0;
  let H = 0;

  function resize() {
    const w = Math.max(W, stage.clientWidth);
    const hgt = Math.max(H, stage.clientHeight);
    if (w === W && hgt === H) return;
    W = w;
    H = hgt;
    for (const c of [canvas, overlay]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.width = W + 'px';
      c.style.height = H + 'px';
    }
    redraw();
  }
  new ResizeObserver(resize).observe(stage);

  function drawSwatches() {
    swatches.replaceChildren(...COLORS.map((c) => h('button', { class: 'sk-swatch' + (c === color ? ' on' : ''), type: 'button', style: `--c:${c}`, 'aria-label': `Color ${c}`, onClick: () => setColor(c) })));
    bar.querySelector('.sk-dot').style.background = color;
  }
  function setColor(c) { color = c; picker.value = c; store.set('sketchColor', c); drawSwatches(); if (tool === 'eraser') setTool('brush'); }
  function setTool(id) {
    tool = id;
    for (const [k, b] of Object.entries(toolBtns)) b.classList.toggle('on', k === id);
    stage.dataset.tool = id;
  }

  /* ---- rendering ---- */
  function styleFor(op, c) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = op.size;
    c.globalAlpha = op.tool === 'marker' ? 0.35 : 1;
    c.strokeStyle = op.tool === 'eraser' ? PAPER : op.color;
    c.fillStyle = op.tool === 'eraser' ? PAPER : op.color;
  }
  function drawStroke(op, c) {
    styleFor(op, c);
    const p = op.points;
    if (p.length === 1) {
      c.beginPath();
      c.arc(p[0][0], p[0][1], (op.size * (p[0][2] || 1)) / 2, 0, Math.PI * 2);
      c.fill();
    } else {
      // Variable width for pens: draw short segments.
      for (let i = 1; i < p.length; i++) {
        const [x0, y0, pr0] = p[i - 1];
        const [x1, y1, pr1] = p[i];
        c.lineWidth = op.size * (((pr0 || 1) + (pr1 || 1)) / 2);
        c.beginPath();
        if (i === 1) c.moveTo(x0, y0); else { const [xp, yp] = p[i - 2]; c.moveTo((xp + x0) / 2, (yp + y0) / 2); }
        c.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }
  function drawShape(op, c) {
    styleFor(op, c);
    const [x0, y0, x1, y1] = op.box;
    c.beginPath();
    if (op.tool === 'line') { c.moveTo(x0, y0); c.lineTo(x1, y1); }
    else if (op.tool === 'rect') c.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    else c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
    c.stroke();
  }
  function floodFill(x, y, hex) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const w = canvas.width;
    const hgt = canvas.height;
    const sx = Math.floor(x * dpr);
    const sy = Math.floor(y * dpr);
    if (sx < 0 || sy < 0 || sx >= w || sy >= hgt) return;
    const i0 = (sy * w + sx) * 4;
    const target = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
    const [r, g, b] = hexToRgb(hex);
    if (target[0] === r && target[1] === g && target[2] === b && target[3] === 255) return;
    const tol = 48;
    const match = (i) => Math.abs(d[i] - target[0]) <= tol && Math.abs(d[i + 1] - target[1]) <= tol && Math.abs(d[i + 2] - target[2]) <= tol && Math.abs(d[i + 3] - target[3]) <= tol;
    const stack = [[sx, sy]];
    const seen = new Uint8Array(w * hgt);
    while (stack.length) {
      let [cx, cy] = stack.pop();
      while (cy >= 0 && match((cy * w + cx) * 4) && !seen[cy * w + cx]) cy--;
      cy++;
      let left = false;
      let right = false;
      while (cy < hgt && match((cy * w + cx) * 4) && !seen[cy * w + cx]) {
        const i = (cy * w + cx) * 4;
        seen[cy * w + cx] = 1;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
        if (cx > 0) { const m = match(i - 4) && !seen[cy * w + cx - 1]; if (m && !left) { stack.push([cx - 1, cy]); left = true; } else if (!m) left = false; }
        if (cx < w - 1) { const m = match(i + 4) && !seen[cy * w + cx + 1]; if (m && !right) { stack.push([cx + 1, cy]); right = true; } else if (!m) right = false; }
        cy++;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  function apply(op) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (op.tool === 'fill') floodFill(op.x, op.y, op.color);
    else if (op.box) drawShape(op, ctx);
    else drawStroke(op, ctx);
  }
  function redraw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const op of ops) apply(op);
    syncButtons();
  }
  function syncButtons() {
    undoBtn.disabled = !ops.length;
    redoBtn.disabled = !redo.length;
  }

  /* ---- input ---- */
  let cur = null;
  const pt = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pointerType === 'pen' ? Math.max(0.2, e.pressure * 1.6) : 1]; };
  overlay.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    overlay.setPointerCapture(e.pointerId);
    const p = pt(e);
    redo.length = 0;
    if (tool === 'fill') { const op = { tool, color, x: p[0], y: p[1] }; ops.push(op); apply(op); syncButtons(); return; }
    if (['line', 'rect', 'ellipse'].includes(tool)) cur = { tool, color, size, box: [p[0], p[1], p[0], p[1]] };
    else { cur = { tool, color, size, points: [p] }; octx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  });
  overlay.addEventListener('pointermove', (e) => {
    const p = pt(e);
    cursor.hidden = tool === 'fill';
    cursor.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
    cursor.style.width = cursor.style.height = `${Math.max(4, size)}px`;
    if (!cur) return;
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (cur.box) {
      cur.box[2] = p[0];
      cur.box[3] = p[1];
      if (e.shiftKey && cur.tool !== 'line') { const s = Math.max(Math.abs(cur.box[2] - cur.box[0]), Math.abs(cur.box[3] - cur.box[1])); cur.box[2] = cur.box[0] + Math.sign(cur.box[2] - cur.box[0] || 1) * s; cur.box[3] = cur.box[1] + Math.sign(cur.box[3] - cur.box[1] || 1) * s; }
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, overlay.width, overlay.height);
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawShape(cur, octx);
    } else {
      for (const ev of events) cur.points.push(pt(ev));
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, overlay.width, overlay.height);
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStroke(cur, octx);
    }
  });
  const finish = () => {
    if (!cur) return;
    ops.push(cur);
    apply(cur);
    cur = null;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, overlay.width, overlay.height);
    syncButtons();
  };
  overlay.addEventListener('pointerup', finish);
  overlay.addEventListener('pointercancel', finish);
  overlay.addEventListener('pointerleave', () => { cursor.hidden = true; });

  function undo() { if (!ops.length) return; redo.push(ops.pop()); redraw(); }
  function redoOp() { if (!redo.length) return; const op = redo.pop(); ops.push(op); apply(op); syncButtons(); }
  function clearAll() {
    if (!ops.length) return;
    const old = ops.splice(0);
    redo.length = 0;
    redraw();
    toast('Canvas cleared', { icon: 'trash', action: () => { ops.push(...old); redraw(); }, actionLabel: 'Undo' });
  }
  function save() {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const d = new Date();
      downloadBlob(blob, `sketch-${d.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`);
      toast('Saved to your downloads', { icon: 'download' });
    }, 'image/png');
  }

  win.el.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redoOp() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redoOp(); return; }
    if (mod) return;
    const t = TOOLS.find((x) => x[3].toLowerCase() === e.key.toLowerCase());
    if (t) setTool(t[0]);
    if (e.key === '[') sizeCtl.set(size = Math.max(1, size - 2));
    if (e.key === ']') sizeCtl.set(size = Math.min(60, size + 2));
  });

  drawSwatches();
  setTool('brush');
  requestAnimationFrame(resize);
  return {};
}
