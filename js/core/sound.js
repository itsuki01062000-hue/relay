// Soft synthesized UI sounds (only when "Sound effects" is on).
import { settings } from './settings.js';

let ctx = null;
export function audioContext() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// [frequency Hz, duration s, wave, volume]
const SOUNDS = {
  click: [[1200, 0.025, 'sine', 0.035]],
  pop: [[700, 0.05, 'sine', 0.05], [1050, 0.06, 'sine', 0.035]],
  open: [[520, 0.06, 'sine', 0.05], [780, 0.09, 'sine', 0.045]],
  close: [[640, 0.05, 'sine', 0.045], [420, 0.08, 'sine', 0.04]],
  notify: [[880, 0.09, 'sine', 0.06], [1320, 0.14, 'sine', 0.05]],
  unlock: [[440, 0.06, 'sine', 0.05], [660, 0.06, 'sine', 0.05], [990, 0.14, 'sine', 0.05]],
  error: [[220, 0.12, 'triangle', 0.06], [180, 0.14, 'triangle', 0.05]],
  chime: [[1047, 0.5, 'sine', 0.08], [1319, 0.5, 'sine', 0.06], [1568, 0.8, 'sine', 0.05]],
};

export function playSound(name, { force = false } = {}) {
  if (!settings.sounds && !force) return;
  try {
    const c = audioContext();
    let t = c.currentTime + 0.01;
    for (const [freq, dur, type, vol] of SOUNDS[name] || []) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.1);
      t += name === 'chime' ? 0.18 : dur * 0.7;
    }
  } catch { /* audio unavailable */ }
}
