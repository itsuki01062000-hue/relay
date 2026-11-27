// Lo-Fi Radio: endless generative music made live with Web Audio. No audio files.
import { bus } from './bus.js';
import { store } from './store.js';
import { audioContext } from './sound.js';

const NOTE = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const QUALITY = {
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14], sus2: [0, 2, 7, 12], 6: [0, 4, 7, 9],
};
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const MOODS = {
  chill: {
    id: 'chill', name: 'Chill Beats', blurb: 'Dusty keys and lazy drums', bpm: 74, swing: 0.16, barsPerChord: 1,
    progressions: [
      [['F', 'maj9'], ['E', 'm7'], ['D', 'm9'], ['C', 'maj7']],
      [['D', 'm9'], ['G', '7'], ['C', 'maj9'], ['A', 'm7']],
      [['A', 'm9'], ['F', 'maj7'], ['C', 'maj7'], ['G', 'add9']],
    ],
    drums: 'boombap', keys: true, bass: true, melody: 0.4, pad: 0, arp: false, bells: 0, drone: false,
    crackle: 0.55, rain: 0, cutoff: 2400, colors: ['#ff9a8b', '#ff6a88', '#8f6bff'],
  },
  rain: {
    id: 'rain', name: 'Rainy Window', blurb: 'Soft chords and steady rain', bpm: 62, swing: 0, barsPerChord: 2,
    progressions: [
      [['A', 'm9'], ['F', 'maj9']],
      [['C', 'maj9'], ['A', 'm9'], ['F', 'maj9'], ['G', 'sus2']],
    ],
    drums: null, keys: true, bass: true, melody: 0.2, pad: 0.5, arp: false, bells: 0, drone: false,
    crackle: 0.25, rain: 0.7, cutoff: 1700, colors: ['#5ea8ff', '#3f6bd8', '#26325c'],
  },
  focus: {
    id: 'focus', name: 'Deep Focus', blurb: 'Gentle pulse for studying', bpm: 92, swing: 0.05, barsPerChord: 2,
    progressions: [
      [['D', 'm7'], ['F', 'maj7'], ['C', 'maj7'], ['G', 'sus2']],
      [['A', 'm7'], ['F', 'maj7'], ['C', 'add9'], ['G', '6']],
    ],
    drums: 'minimal', keys: false, bass: true, melody: 0, pad: 0.45, arp: true, bells: 0, drone: false,
    crackle: 0.1, rain: 0, cutoff: 3200, colors: ['#3ddc97', '#1fa67a', '#13423a'],
  },
  space: {
    id: 'space', name: 'Starlight', blurb: 'Floating pads and twinkling bells', bpm: 66, swing: 0, barsPerChord: 2,
    progressions: [
      [['E', 'm9'], ['C', 'maj9']],
      [['A', 'm9'], ['E', 'm7'], ['F', 'maj9'], ['C', 'maj9']],
    ],
    drums: null, keys: false, bass: false, melody: 0, pad: 0.55, arp: false, bells: 0.55, drone: true,
    crackle: 0, rain: 0, cutoff: 2200, colors: ['#b28dff', '#6b5cff', '#1b1446'],
  },
};

const ADJ = ['late night', 'paper', 'velvet', 'slow', 'sleepy', 'golden', 'quiet', 'soft', 'hazy', 'distant', 'lazy', 'neon', 'warm', 'faded', 'tiny', 'blue', 'cozy', 'midnight'];
const NOUN = ['moons', 'rooftops', 'cassettes', 'windows', 'lanterns', 'clouds', 'pages', 'streetlights', 'harbors', 'postcards', 'sweaters', 'gardens', 'echoes', 'polaroids', 'orbits', 'raindrops', 'trains', 'notebooks'];

class LofiEngine {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.moodId = MOODS[store.get('lofiMood', 'chill')] ? store.get('lofiMood', 'chill') : 'chill';
    this.volume = store.get('lofiVolume', 0.7);
    this.track = this.makeTrack();
    this.timerId = 0;
    this.amb = [];
    this.drone = null;
  }

  get mood() { return MOODS[this.moodId]; }
  get state() { return { playing: this.playing, mood: this.mood, track: this.track, volume: this.volume }; }
  get analyser() { return this.analyserNode || null; }

  emit() { bus.emit('lofi', this.state); }

  makeTrack() {
    const m = this.mood;
    return { title: `${pick(ADJ)} ${pick(NOUN)}`, progression: pick(m.progressions), key: pick([-3, -2, 0, 2, 3, 5]), started: Date.now() };
  }

  setup() {
    if (this.ctx) return;
    const c = (this.ctx = audioContext());
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.bus = c.createGain();
    this.warm = c.createBiquadFilter();
    this.warm.type = 'lowpass';
    this.warm.Q.value = 0.4;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.ratio.value = 3;
    this.analyserNode = c.createAnalyser();
    this.analyserNode.fftSize = 256;
    this.analyserNode.smoothingTimeConstant = 0.82;
    this.bus.connect(this.warm).connect(this.comp).connect(this.master).connect(this.analyserNode).connect(c.destination);

    // reverb + tape delay sends
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.impulse(3, 2.6);
    this.reverbSend = c.createGain();
    this.reverbSend.gain.value = 0.32;
    this.reverbSend.connect(this.reverb).connect(this.warm);
    this.delay = c.createDelay(2);
    const fb = c.createGain();
    fb.gain.value = 0.3;
    const dlp = c.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2200;
    this.delay.connect(dlp).connect(fb).connect(this.delay);
    dlp.connect(this.warm);
    this.delaySend = c.createGain();
    this.delaySend.gain.value = 0.22;
    this.delaySend.connect(this.delay);

    // electric-piano bus with tremolo
    this.keys = c.createGain();
    this.keys.gain.value = 0.55;
    const trem = c.createOscillator();
    const tremDepth = c.createGain();
    trem.frequency.value = 4.3;
    tremDepth.gain.value = 0.1;
    trem.connect(tremDepth).connect(this.keys.gain);
    trem.start();
    this.keys.connect(this.bus);
    this.keys.connect(this.reverbSend);

    this.drums = c.createGain();
    this.drums.gain.value = 0.75;
    this.drums.connect(this.bus);

    this.noise = this.noiseBuffer(2);
  }

  noiseBuffer(seconds) {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  crackleBuffer() {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] += (Math.random() * 2 - 1) * 0.006;
      if (Math.random() < 0.00035) {
        const amp = (Math.random() * 0.5 + 0.15) * (Math.random() < 0.5 ? -1 : 1);
        for (let k = 0; k < 40 && i + k < d.length; k++) d[i + k] += amp * Math.exp(-k / 6);
      }
    }
    return buf;
  }

  impulse(seconds, decay) {
    const c = this.ctx;
    const len = c.sampleRate * seconds;
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  // ---------- transport ----------
  async play() {
    this.setup();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.playing) return;
    this.playing = true;
    this.applyMood();
    this.startAmbience();
    this.step = 0;
    this.bar = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    clearInterval(this.timerId);
    this.timerId = setInterval(() => this.schedule(), 25);
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.volume * 0.9, now + 1.2);
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.45);
    clearInterval(this.timerId);
    setTimeout(() => { if (!this.playing) this.stopAmbience(); }, 500);
    this.emit();
  }

  toggle() { return this.playing ? this.pause() : this.play(); }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    store.set('lofiVolume', this.volume);
    if (this.ctx && this.playing) this.master.gain.setTargetAtTime(this.volume * 0.9, this.ctx.currentTime, 0.05);
    this.emit();
  }

  setMood(id) {
    if (!MOODS[id] || id === this.moodId) return;
    this.moodId = id;
    store.set('lofiMood', id);
    this.track = this.makeTrack();
    if (this.playing) {
      this.stopAmbience();
      this.applyMood();
      this.startAmbience();
      this.bar = 0;
      this.step = 0;
    }
    this.emit();
  }

  next() {
    this.track = this.makeTrack();
    this.bar = 0;
    this.emit();
  }

  applyMood() {
    const m = this.mood;
    const now = this.ctx.currentTime;
    this.warm.frequency.setTargetAtTime(m.cutoff, now, 0.3);
    this.delay.delayTime.setTargetAtTime((60 / m.bpm) * 0.75, now, 0.05);
  }

  startAmbience() {
    const c = this.ctx;
    const m = this.mood;
    if (m.crackle) {
      const src = c.createBufferSource();
      src.buffer = this.crackle || (this.crackle = this.crackleBuffer());
      src.loop = true;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 900;
      const g = c.createGain();
      g.gain.value = m.crackle * 0.55;
      src.connect(hp).connect(g).connect(this.bus);
      src.start();
      this.amb.push(src);
    }
    if (m.rain) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1300;
      bp.Q.value = 0.45;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;
      const g = c.createGain();
      g.gain.value = m.rain * 0.28;
      const gust = c.createOscillator();
      const gustDepth = c.createGain();
      gust.frequency.value = 0.07;
      gustDepth.gain.value = m.rain * 0.08;
      gust.connect(gustDepth).connect(g.gain);
      src.connect(bp).connect(hp).connect(g).connect(this.comp);
      src.start();
      gust.start();
      this.amb.push(src, gust);
    }
    if (m.drone) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const sweep = c.createOscillator();
      const sweepDepth = c.createGain();
      sweep.frequency.value = 0.05;
      sweepDepth.gain.value = 350;
      sweep.connect(sweepDepth).connect(lp.frequency);
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.07, c.currentTime, 1.5);
      const oscs = [-7, 7, 0].map((detune, i) => {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = detune;
        o.frequency.value = mtof(40 + (i === 2 ? 7 : 0));
        o.connect(lp);
        o.start();
        return o;
      });
      lp.connect(g);
      g.connect(this.bus);
      g.connect(this.reverbSend);
      sweep.start();
      this.drone = oscs;
      this.amb.push(...oscs, sweep);
    }
  }

  stopAmbience() {
    const t = this.ctx ? this.ctx.currentTime + 0.05 : 0;
    for (const n of this.amb) { try { n.stop(t); } catch { /* already stopped */ } }
    this.amb = [];
    this.drone = null;
  }

  // ---------- sequencing ----------
  schedule() {
    if (!this.playing) return;
    const m = this.mood;
    const s16 = 60 / m.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      let t = this.nextTime;
      if (this.step % 2 === 1) t += m.swing * s16;
      try { this.playStep(this.step, t, s16); } catch (e) { console.warn('[lofi]', e); }
      this.nextTime += s16;
      this.step++;
      if (this.step === 16) {
        this.step = 0;
        this.bar++;
        if (this.bar % 32 === 0) { this.track = this.makeTrack(); this.emit(); }
      }
    }
  }

  rootMidi([name]) { return 48 + ((((NOTE[name] + this.track.key) % 12) + 12) % 12); }
  chordNotes(ch) { const r = this.rootMidi(ch); return QUALITY[ch[1]].map((i) => r + i); }
  scale() { const base = 60 + this.track.key; return [0, 2, 4, 7, 9, 12, 14, 16].map((i) => base + i); }

  playStep(step, t, s16) {
    const m = this.mood;
    const prog = this.track.progression;
    const ci = Math.floor(this.bar / m.barsPerChord) % prog.length;
    const chord = this.chordNotes(prog[ci]);
    const chordStart = step === 0 && this.bar % m.barsPerChord === 0;
    const chordLen = s16 * 16 * m.barsPerChord;

    if (m.keys && chordStart) chord.forEach((n, i) => this.rhodes(n, t + i * 0.014, chordLen * 0.92, 0.1 + Math.random() * 0.03));
    if (m.keys && m.drums && step === 10 && Math.random() < 0.3) chord.slice(1).forEach((n) => this.rhodes(n, t, s16 * 5, 0.06));
    if (m.pad && chordStart) chord.forEach((n) => this.pad(n, t, chordLen, m.pad));
    if (m.drone && chordStart && this.drone) {
      const r = this.rootMidi(prog[ci]) - 12;
      this.drone.forEach((o, i) => o.frequency.setTargetAtTime(mtof(r + (i === 2 ? 7 : 0)), t, 0.8));
    }
    if (m.bass) {
      const root = this.rootMidi(prog[ci]) - 12;
      if (step === 0) this.bass(root, t, s16 * 6);
      if (step === 8 && Math.random() < 0.7) this.bass(root + (Math.random() < 0.5 ? 7 : 0), t, s16 * 4);
      if (step === 14 && Math.random() < 0.25) this.bass(root + 12, t, s16 * 2);
    }
    if (m.drums === 'boombap') {
      if (step === 0 || step === 10 || (step === 7 && Math.random() < 0.25)) this.kick(t, 0.9);
      if (step === 4 || step === 12) this.snare(t);
      if (step % 2 === 0) this.hat(t, step % 4 === 0 ? 0.55 : 0.32);
      if (step === 15 && Math.random() < 0.2) this.hat(t, 0.25, true);
    } else if (m.drums === 'minimal') {
      if (step === 0 || step === 8) this.kick(t, 0.55);
      if (step % 4 === 2) this.hat(t, 0.28);
      if (step === 12) this.rim(t);
    }
    if (m.arp && step % 2 === 0) {
      const notes = chord.concat(chord.map((n) => n + 12));
      this.pluck(notes[(step / 2 + this.bar * 3) % notes.length] + 12, t, s16 * 1.8, 0.14);
    }
    if (m.melody && step % 2 === 0 && Math.random() < m.melody * 0.3) {
      this.rhodes(pick(this.scale()) + 12, t, s16 * (Math.random() < 0.5 ? 2 : 4), 0.09, true);
    }
    if (m.bells && (step === 0 || step === 6 || step === 11) && Math.random() < m.bells * 0.6) {
      this.bell(pick(chord) + 24, t);
    }
  }

  // ---------- instruments ----------
  rhodes(midi, t, dur, vel, echo = false) {
    const c = this.ctx;
    const f = mtof(midi);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.008);
    g.gain.setTargetAtTime(vel * 0.45, t + 0.01, 0.4);
    g.gain.setTargetAtTime(0, t + dur, 0.25);
    const o1 = c.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = f;
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f;
    o2.detune.value = 7;
    const bell = c.createGain();
    bell.gain.setValueAtTime(vel * 0.6, t);
    bell.gain.setTargetAtTime(0, t + 0.01, 0.09);
    const o3 = c.createOscillator();
    o3.type = 'sine';
    o3.frequency.value = f * 4.01;
    const mix = c.createGain();
    mix.gain.value = 0.5;
    o1.connect(g);
    o2.connect(mix).connect(g);
    o3.connect(bell).connect(this.keys);
    g.connect(this.keys);
    if (echo) g.connect(this.delaySend);
    const end = t + dur + 1.4;
    for (const o of [o1, o2, o3]) { o.start(t); o.stop(end); }
  }

  pad(midi, t, dur, level) {
    const c = this.ctx;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = c.createGain();
    const peak = 0.035 * level;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 1.2);
    g.gain.setValueAtTime(peak, t + Math.max(1.2, dur - 0.2));
    g.gain.linearRampToValueAtTime(0, t + dur + 1.6);
    lp.connect(g);
    g.connect(this.bus);
    g.connect(this.reverbSend);
    for (const detune of [-9, 9]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(midi);
      o.detune.value = detune;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 1.8);
    }
  }

  bass(midi, t, dur) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.012);
    g.gain.setTargetAtTime(0.2, t + 0.02, 0.2);
    g.gain.setTargetAtTime(0, t + dur, 0.08);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = mtof(midi);
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = mtof(midi);
    const m2 = c.createGain();
    m2.gain.value = 0.3;
    o.connect(lp);
    o2.connect(m2).connect(lp);
    lp.connect(g).connect(this.bus);
    for (const x of [o, o2]) { x.start(t); x.stop(t + dur + 0.6); }
  }

  kick(t, vel) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g).connect(this.drums);
    o.start(t);
    o.stop(t + 0.5);
  }

  noiseHit(t, { type, freq, q = 0.8, vel, decay, send = false }) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(f).connect(g).connect(this.drums);
    if (send) g.connect(this.reverbSend);
    src.start(t, Math.random() * 1.5);
    src.stop(t + decay + 0.05);
  }

  snare(t) {
    this.noiseHit(t, { type: 'bandpass', freq: 1800, vel: 0.32, decay: 0.22, send: true });
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = 185;
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g).connect(this.drums);
    o.start(t);
    o.stop(t + 0.12);
  }

  hat(t, vel, open = false) { this.noiseHit(t, { type: 'highpass', freq: 7600, q: 0.5, vel: vel * 0.16, decay: open ? 0.22 : 0.045 }); }
  rim(t) { this.noiseHit(t, { type: 'bandpass', freq: 2600, q: 3, vel: 0.12, decay: 0.05 }); }

  pluck(midi, t, dur, vel) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = mtof(midi);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(lp).connect(g);
    g.connect(this.bus);
    g.connect(this.delaySend);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  bell(midi, t) {
    const c = this.ctx;
    const f = mtof(midi);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 3);
    g.connect(this.reverbSend);
    g.connect(this.delaySend);
    const dry = c.createGain();
    dry.gain.value = 0.5;
    g.connect(dry).connect(this.bus);
    [[1, 1], [2.76, 0.3], [5.4, 0.1]].forEach(([ratio, level]) => {
      const o = c.createOscillator();
      const lg = c.createGain();
      o.frequency.value = f * ratio;
      lg.gain.value = level;
      o.connect(lg).connect(g);
      o.start(t);
      o.stop(t + 3.1);
    });
  }
}

export const lofi = new LofiEngine();
