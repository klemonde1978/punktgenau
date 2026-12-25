// Töne, alle live erzeugt. Kuckuck beim Dazukommen, Kuhglocken beim Volltreffer.
import { store } from './store.js';

let ctx = null, out = null;
export const sound = {
  on: store.get('sound', true),
  toggle() { this.on = !this.on; store.set('sound', this.on); if (this.on) { wake(); this.play('tap'); } return this.on; },
  play(name, ...a) { if (!this.on || !ctx || ctx.state !== 'running' || document.hidden) return; try { FX[name]?.(ctx.currentTime + 0.01, ...a); } catch { /* ohne Ton weiter */ } },
};

export function wake() {
  if (!sound.on) return;
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { use(new C()); } catch { return; } }
  if (ctx.state !== 'running') ctx.resume?.().catch(() => {});
}
export function use(c) { ctx = c; out = c.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; const g = c.createGain(); g.gain.value = 2; out.connect(g).connect(c.destination); }
for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener?.(e, wake, { passive: true });

function note(t, f, d, { type = 'sine', v = 0.2, to, a = 0.006, vib = 0, lp } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.6; lg.gain.value = f * vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  let n = o; if (lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; o.connect(f2); n = f2; }
  n.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
}
function noise(t, d, f, { v = 0.15, q = 1, type = 'bandpass', to } = {}) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * d), ctx.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); if (to) l.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(l).connect(g).connect(out); s.start(t);
}
const bell = (t, f, v = 0.16) => { for (const [m, w, d] of [[1, 1, 0.5], [1.51, 0.7, 0.34], [2.67, 0.34, 0.2], [3.9, 0.16, 0.11]]) note(t, f * m, d, { type: m < 2 ? 'triangle' : 'sine', v: v * w, a: 0.002 }); noise(t, 0.03, f * 4, { v: v * 0.5, q: 2 }); };
const N = (s) => 440 * 2 ** (s / 12);

const FX = {
  tap(t) { note(t, 430, 0.11, { v: 0.32, to: 700 }); },
  drop(t) { note(t, 620, 0.12, { v: 0.34, to: 300 }); noise(t + 0.03, 0.06, 500, { v: 0.3 }); },
  lock(t) { note(t, 330, 0.09, { type: 'triangle', v: 0.26, to: 520 }); note(t + 0.08, 660, 0.2, { type: 'triangle', v: 0.22 }); noise(t, 0.05, 240, { v: 0.3, q: 0.8 }); },
  other(t) { note(t, 880, 0.1, { type: 'triangle', v: 0.2, to: 990 }); },
  join(t) { note(t, N(10), 0.2, { v: 0.2, a: 0.02 }); note(t, N(22), 0.16, { v: 0.03, a: 0.02 }); note(t + 0.26, N(6), 0.34, { v: 0.2, a: 0.02 }); },
  tick(t) { note(t, 1150, 0.06, { type: 'triangle', v: 0.26 }); noise(t, 0.02, 2600, { v: 0.2 }); },
  tock(t) { note(t, 860, 0.07, { type: 'triangle', v: 0.3 }); noise(t, 0.02, 1900, { v: 0.22 }); },
  hurry(t) { note(t, 1320, 0.09, { type: 'square', v: 0.09, lp: 3200 }); note(t, 660, 0.12, { type: 'triangle', v: 0.3 }); },
  count(t) { note(t, N(3), 0.18, { type: 'triangle', v: 0.34 }); },
  go(t) { note(t, N(15), 0.42, { type: 'triangle', v: 0.24 }); note(t, N(10), 0.42, { type: 'triangle', v: 0.13 }); },
  time(t) { note(t, N(-2), 0.22, { type: 'sawtooth', v: 0.12, lp: 1200 }); note(t + 0.18, N(-9), 0.5, { type: 'sawtooth', v: 0.13, lp: 1000 }); },
  drum(t) { for (let i = 0; i < 16; i++) noise(t + i * 0.05, 0.07, 190 + i * 9, { v: 0.22 + i * 0.05, q: 1 }); },
  gong(t) { note(t, 148, 1.5, { v: 0.32, to: 140 }); note(t, 296, 1.1, { v: 0.13 }); note(t, 412, 0.8, { v: 0.08 }); noise(t, 0.12, 340, { v: 0.28, q: 0.7 }); },
  whoosh(t) { noise(t, 0.45, 500, { v: 0.5, q: 0.7, to: 2400 }); },
  bull(t) { [0, 0.13, 0.24, 0.39, 0.5, 0.66].forEach((d, i) => bell(t + d, [620, 780, 700, 930, 780, 1050][i])); [0, 4, 7, 12].forEach((s, i) => note(t + 0.1 + i * 0.09, N(s + 3), 0.4, { type: 'triangle', v: 0.13 })); },
  good(t) { [0, 4, 7].forEach((s, i) => note(t + i * 0.09, N(s + 3), 0.3, { type: 'triangle', v: 0.17 })); },
  meh(t) { note(t, N(-2), 0.2, { type: 'triangle', v: 0.17 }); note(t + 0.17, N(-3), 0.36, { type: 'triangle', v: 0.17 }); },
  far(t) { [[-2, 0.24], [-3, 0.24], [-4, 0.24], [-5, 0.7]].forEach(([s, d], i) => note(t + i * 0.25, N(s), d, { type: 'sawtooth', v: 0.11, lp: 900, vib: i === 3 ? 0.018 : 0 })); },
  slide(t) { noise(t, 0.12, 1400, { v: 0.28, q: 0.8, to: 2600 }); },
  yodel(t) { [[3, 0.16], [7, 0.16], [10, 0.16], [19, 0.3], [10, 0.13], [19, 0.24], [15, 0.13], [22, 0.62]].reduce((x, [s, d]) => { note(x, N(s), d * 1.25, { type: 'triangle', v: 0.2, vib: d > 0.5 ? 0.012 : 0.004, a: 0.012 }); note(x, N(s + 12), d * 1.1, { v: 0.035, a: 0.012 }); return x + d; }, t); [0, 0.7, 1.35].forEach((d) => { note(t + d, N(-9), 0.4, { type: 'triangle', v: 0.16 }); note(t + d, N(-2), 0.3, { type: 'triangle', v: 0.08 }); }); [1.9, 2.02, 2.2].forEach((d, i) => bell(t + d, [780, 930, 620][i], 0.1)); },
};
export const NAMES = Object.keys(FX);
