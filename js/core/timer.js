// One shared countdown timer, so the top bar and Clock app stay in sync even with Clock closed.
import { bus } from './bus.js';
import { store } from './store.js';

const state = store.get('timer', { total: 0, endsAt: 0, remaining: 0, running: false, label: '' });
let tick = 0;

function save() { store.set('timer', state); }
function emit() { bus.emit('timer', { ...state, remaining: remaining() }); }

export function remaining() {
  return state.running ? Math.max(0, state.endsAt - Date.now()) : state.remaining;
}

export const timer = {
  get state() { return { ...state, remaining: remaining() }; },
  start(ms, label = '') {
    state.total = ms;
    state.remaining = ms;
    state.label = label;
    state.endsAt = Date.now() + ms;
    state.running = true;
    save(); loop(); emit();
  },
  pause() {
    if (!state.running) return;
    state.remaining = remaining();
    state.running = false;
    save(); emit();
  },
  resume() {
    if (state.running || state.remaining <= 0) return;
    state.endsAt = Date.now() + state.remaining;
    state.running = true;
    save(); loop(); emit();
  },
  reset() {
    Object.assign(state, { total: 0, endsAt: 0, remaining: 0, running: false, label: '' });
    save(); emit();
  },
};

function loop() {
  clearInterval(tick);
  tick = setInterval(() => {
    if (!state.running) { clearInterval(tick); return; }
    if (remaining() <= 0) {
      state.running = false;
      state.remaining = 0;
      clearInterval(tick);
      save();
      emit();
      bus.emit('timer:done', { label: state.label });
      return;
    }
    emit();
  }, 250);
}

export function fmtDuration(ms, { tenths = false } = {}) {
  const totalS = Math.max(0, ms) / 1000;
  const h = Math.floor(totalS / 3600);
  const m = Math.floor((totalS % 3600) / 60);
  const s = Math.floor(totalS % 60);
  const base = (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
  return tenths ? `${base}.${Math.floor((totalS * 100) % 100).toString().padStart(2, '0')}` : base;
}

// Resume a timer that was running before a reload.
if (state.running) {
  if (remaining() > 0) loop();
  else { state.running = false; state.remaining = 0; save(); }
}
