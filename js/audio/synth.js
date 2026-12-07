// Kemari synth voices. A "patch" (recipe) is plain JSON, so it can be saved, shared and later become an engine (4h).
// Modes: 'sub' (oscillators + unison + filter + envelopes + LFO), 'fm' (4 or 6 operators, DX-style algorithms), 'sample' (pitched sampler).
import { mtof } from './scales.js';

export const WAVES = { sine: 'Sine', triangle: 'Tri', square: 'Square', pulse: 'Pulse', sawtooth: 'Saw', wt: 'Table' };

export const ALG4 = [
  { n: 'Stack', e: [[3, 2], [2, 1], [1, 0]], c: [0] },
  { n: 'Two pairs', e: [[1, 0], [3, 2]], c: [0, 2] },
  { n: 'Three to one', e: [[1, 0], [2, 0], [3, 0]], c: [0] },
  { n: 'One to three', e: [[3, 0], [3, 1], [3, 2]], c: [0, 1, 2] },
  { n: 'Branch', e: [[2, 1], [1, 0], [3, 0]], c: [0] },
  { n: 'Organ', e: [], c: [0, 1, 2, 3] },
];
export const ALG6 = [
  { n: 'Three pairs', e: [[1, 0], [3, 2], [5, 4]], c: [0, 2, 4] },
  { n: 'Long stack', e: [[5, 4], [4, 3], [3, 2], [2, 1], [1, 0]], c: [0] },
  { n: 'Two stacks', e: [[2, 1], [1, 0], [5, 4], [4, 3]], c: [0, 3] },
  { n: 'Five to one', e: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]], c: [0] },
  { n: 'One to five', e: [[5, 0], [5, 1], [5, 2], [5, 3], [5, 4]], c: [0, 1, 2, 3, 4] },
  { n: 'Pair + stack', e: [[1, 0], [5, 4], [4, 3], [3, 2]], c: [0, 2] },
  { n: 'Stack + pair', e: [[3, 2], [2, 1], [1, 0], [5, 4]], c: [0, 4] },
  { n: 'Organ', e: [], c: [0, 1, 2, 3, 4, 5] },
];

const op = (r = 1, lv = 0, a = .005, d = .6, s = .3, rl = .8, det = 0) => ({ r, lv, a, d, s, rl, det });
const base = () => ({
  n: 'Init', mode: 'sub', gain: .55, oct: 0, poly: 12, glide: 0, strike: 0,
  osc: [{ w: 'sawtooth', lv: .8, oct: 0, semi: 0, fine: 0, pw: .5 }, { w: 'sine', lv: 0, oct: 0, semi: 0, fine: 0, pw: .5 }],
  sub: 0, noise: 0, uni: { n: 1, det: 12, spread: .5 },
  flt: { type: 'lowpass', cut: 2400, res: .7, env: 1500, key: .4 },
  fenv: { a: .01, d: .5, s: .3, r: 1 }, aenv: { a: .01, d: .6, s: .6, r: 1.2 },
  lfo: { rate: .4, cut: 0, pitch: 0, amp: 0 },
  fm: { ops: 4, algo: 0, op: [op(1, 1), op(2, .4), op(1, 0), op(1, 0), op(1, 0), op(1, 0)] },
  wt: null, sample: null, root: 60,
});
export const newPatch = (o = {}) => deepMerge(base(), o);
function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }

// ---------- presets: each one clearly different (attack, register, filter, strike, tail) ----------
export const PRESETS = {
  glass: newPatch({ n: 'Glass', mode: 'fm', gain: .5, fm: { ops: 4, algo: 1, op: [op(1, 1, .004, 2.2, .0, 2.6), op(3.5, .55, .002, 1.4, .05, 1.8), op(2, .45, .003, 2.6, 0, 3), op(7.02, .25, .001, .7, 0, 1)] }, flt: { type: 'lowpass', cut: 12000, res: .5, env: 0, key: 0 }, aenv: { a: .002, d: 3, s: 0, r: 3 }, oct: 1 }),
  bells: newPatch({ n: 'Bells', mode: 'fm', gain: .5, fm: { ops: 4, algo: 1, op: [op(1, 1, .003, 3.2, 0, 3.4), op(3.5, .6, .001, 2.4, 0, 2.4), op(1, .5, .003, 2.8, 0, 3), op(1.41, .35, .001, 1.6, 0, 2)] }, flt: { type: 'lowpass', cut: 10000, res: .5, env: 0, key: 0 }, aenv: { a: .002, d: 3.6, s: 0, r: 3.4 } }),
  epiano: newPatch({ n: 'E.Piano', mode: 'fm', gain: .55, fm: { ops: 4, algo: 1, op: [op(1, 1, .002, 2.4, .15, 1), op(1, .42, .001, 1.2, .08, .8), op(1, .4, .002, .8, 0, .6), op(14, .22, .001, .12, 0, .1)] }, flt: { type: 'lowpass', cut: 7000, res: .5, env: 0, key: 0 }, aenv: { a: .002, d: 2.6, s: .3, r: 1 }, lfo: { rate: 4.5, amp: .12 } }),
  mallet: newPatch({ n: 'Mallet', mode: 'fm', gain: .6, strike: .35, fm: { ops: 4, algo: 2, op: [op(1, 1, .001, .9, 0, .9), op(4, .5, .001, .25, 0, .3), op(10, .2, .001, .08, 0, .1), op(.5, .15, .001, .5, 0, .5)] }, flt: { type: 'lowpass', cut: 6000, res: .6, env: 0, key: 0 }, aenv: { a: .001, d: 1.1, s: 0, r: .9 } }),
  koto: newPatch({ n: 'Koto', mode: 'fm', gain: .55, strike: .5, fm: { ops: 4, algo: 0, op: [op(1, 1, .001, 1.6, 0, 1.4), op(3, .5, .001, .35, .0, .4), op(1, .3, .001, .2, 0, .2), op(5, .2, .001, .06, 0, .1)] }, flt: { type: 'lowpass', cut: 5200, res: 1.2, env: 2500, key: .3 }, fenv: { a: .001, d: .25, s: 0, r: .4 }, aenv: { a: .001, d: 1.7, s: 0, r: 1.4 } }),
  kalimba: newPatch({ n: 'Kalimba', mode: 'fm', gain: .6, strike: .25, fm: { ops: 4, algo: 1, op: [op(1, 1, .001, 1.1, 0, 1), op(5.9, .3, .001, .12, 0, .1), op(2, .3, .001, .6, 0, .6), op(1, .5, .001, .3, 0, .3)] }, flt: { type: 'lowpass', cut: 4200, res: .6, env: 0, key: .2 }, aenv: { a: .001, d: 1.2, s: 0, r: 1 } }),
  pad: newPatch({ n: 'Soft Pad', gain: .42, osc: [{ w: 'sawtooth', lv: .7 }, { w: 'triangle', lv: .5, oct: 1 }], uni: { n: 5, det: 18, spread: .8 }, flt: { type: 'lowpass', cut: 700, res: .6, env: 900, key: .3 }, fenv: { a: 2.2, d: 3, s: .5, r: 4 }, aenv: { a: 1.4, d: 2, s: .85, r: 4.5 }, lfo: { rate: .18, cut: .25 }, oct: -1 }),
  glow: newPatch({ n: 'Glow', gain: .38, osc: [{ w: 'sawtooth', lv: .8 }, { w: 'sawtooth', lv: 0 }], sub: .35, uni: { n: 6, det: 24, spread: 1 }, flt: { type: 'lowpass', cut: 500, res: .5, env: 2200, key: .25 }, fenv: { a: 3.2, d: 4, s: .6, r: 6 }, aenv: { a: 1.8, d: 2, s: .9, r: 6.5 }, poly: 8, oct: -1 }),
  warm: newPatch({ n: 'Warm', gain: .55, osc: [{ w: 'triangle', lv: .9 }, { w: 'pulse', lv: .25, pw: .3 }], flt: { type: 'lowpass', cut: 1400, res: .6, env: 600, key: .4 }, fenv: { a: .04, d: .8, s: .4, r: 2 }, aenv: { a: .05, d: 1.5, s: .55, r: 2.6 } }),
  reed: newPatch({ n: 'Reed', gain: .4, osc: [{ w: 'pulse', lv: .8, pw: .28 }, { w: 'sawtooth', lv: .25, fine: 7 }], flt: { type: 'lowpass', cut: 1600, res: 4, env: 900, key: .5 }, fenv: { a: .08, d: .6, s: .45, r: .8 }, aenv: { a: .06, d: .4, s: .8, r: .7 }, lfo: { rate: 5.2, pitch: 14 } }),
  bass: newPatch({ n: 'Deep Bass', gain: .7, osc: [{ w: 'sine', lv: 1 }, { w: 'sawtooth', lv: .22 }], sub: .4, flt: { type: 'lowpass', cut: 380, res: 1.4, env: 500, key: .2 }, fenv: { a: .005, d: .35, s: .2, r: .5 }, aenv: { a: .008, d: .9, s: .6, r: .6 }, oct: -2, poly: 4 }),
  flute: newPatch({ n: 'Breath Flute', gain: .55, osc: [{ w: 'sine', lv: .9 }, { w: 'triangle', lv: .2, oct: 1 }], noise: .18, flt: { type: 'lowpass', cut: 2600, res: 1, env: 400, key: .6 }, fenv: { a: .2, d: .5, s: .6, r: .6 }, aenv: { a: .18, d: .4, s: .8, r: 1.6 }, lfo: { rate: 4.8, pitch: 9, amp: .08 } }),
  air: newPatch({ n: 'Air Choir', gain: .5, osc: [{ w: 'sawtooth', lv: .25 }, { w: 'sine', lv: .0 }], noise: .9, uni: { n: 3, det: 9, spread: .9 }, flt: { type: 'bandpass', cut: 1100, res: 7, env: 300, key: 1 }, fenv: { a: 1.5, d: 2, s: .8, r: 3 }, aenv: { a: 1.6, d: 1, s: .9, r: 3.5 }, lfo: { rate: .25, cut: .4 } }),
  crystal: newPatch({ n: 'Crystal', mode: 'fm', gain: .42, fm: { ops: 6, algo: 2, op: [op(1, 1, .01, 3, .1, 3), op(2, .5, .3, 2, .2, 2), op(5, .35, .001, .6, 0, 1), op(1.003, 1, .01, 3, .1, 3), op(7, .3, .5, 2.5, .15, 2), op(13.1, .2, .001, .3, 0, .4)] }, uni: { n: 2, det: 6, spread: .7 }, flt: { type: 'lowpass', cut: 11000, res: .5, env: 0, key: 0 }, aenv: { a: .01, d: 3, s: .3, r: 3.2 } }),
  organ: newPatch({ n: 'Soft Organ', mode: 'fm', gain: .32, fm: { ops: 6, algo: 7, op: [op(.5, .7, .03, 1, 1, .4), op(1, 1, .03, 1, 1, .4), op(2, .55, .03, 1, 1, .4), op(3, .3, .03, 1, 1, .4), op(4, .25, .03, 1, 1, .4), op(6, .12, .03, 1, 1, .4)] }, flt: { type: 'lowpass', cut: 5000, res: .5, env: 0, key: 0 }, aenv: { a: .03, d: 1, s: 1, r: .5 }, lfo: { rate: 6, amp: .1 } }),
};

// ---------- per-context caches ----------
const cache = new WeakMap();
function C(ctx) { let c = cache.get(ctx); if (!c) { c = { pulse: {}, wt: new WeakMap() }; const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; c.noise = n; cache.set(ctx, c); } return c; }
function pulseWave(ctx, pw) {
  const c = C(ctx), k = Math.round(pw * 100); if (c.pulse[k]) return c.pulse[k];
  const N = 64, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) re[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * k / 100); // pulse with duty k%
  return c.pulse[k] = ctx.createPeriodicWave(re, im);
}
function tableWave(ctx, wt) { const c = C(ctx); let w = c.wt.get(wt); if (!w) { w = ctx.createPeriodicWave(new Float32Array(wt.re), new Float32Array(wt.im)); c.wt.set(wt, w); } return w; }

// ADSR on an AudioParam. Returns release(t)
function adsr(p, t, peak, a, d, s, floor = 0) {
  p.cancelScheduledValues(t); p.setValueAtTime(floor, t); p.linearRampToValueAtTime(peak, t + Math.max(.001, a));
  p.setTargetAtTime(floor + (peak - floor) * s, t + Math.max(.001, a), Math.max(.005, d) / 3);
}
function rel(p, t, r, floor = 0) { p.cancelScheduledValues(t); p.setTargetAtTime(floor, t, Math.max(.005, r) / 4); }

let sampleSource = () => null; // set by the library: id -> AudioBuffer
export function setSampleSource(fn) { sampleSource = fn; }

// ---------- one voice ----------
export function voice(ctx, dest, P, midi, t, vel = .7) {
  const f = mtof(midi + P.oct * 12), nodes = [], stoppers = [];
  const amp = ctx.createGain(); amp.gain.value = 0; amp.connect(dest);
  const flt = ctx.createBiquadFilter(); flt.type = P.flt.type; flt.Q.value = P.flt.res; flt.connect(amp);
  const kt = Math.pow(2, (midi - 60) / 12 * P.flt.key);
  const cut = Math.min(18000, P.flt.cut * kt), peakCut = Math.min(18000, cut + P.flt.env * (.4 + .6 * vel) * kt);
  flt.frequency.value = cut;
  if (P.flt.env) adsr(flt.frequency, t, peakCut, P.fenv.a, P.fenv.d, P.fenv.s, cut);
  const g = P.gain * (.35 + .65 * vel);
  const src = (n, start = true) => { nodes.push(n); if (start) { n.start(t); } return n; };
  // LFO
  let lfo = null;
  if (P.lfo && (P.lfo.cut || P.lfo.pitch || P.lfo.amp)) {
    lfo = src(ctx.createOscillator()); lfo.frequency.value = P.lfo.rate;
    if (P.lfo.cut) { const lg = ctx.createGain(); lg.gain.value = P.lfo.cut * 1800; lfo.connect(lg); lg.connect(flt.detune); }
  }
  const pitchMod = d => { if (lfo && P.lfo.pitch) { const lg = ctx.createGain(); lg.gain.value = P.lfo.pitch; lfo.connect(lg); lg.connect(d); } };
  let tremolo = null;
  if (lfo && P.lfo.amp) { tremolo = ctx.createGain(); tremolo.gain.value = 1 - P.lfo.amp / 2; const lg = ctx.createGain(); lg.gain.value = P.lfo.amp / 2; lfo.connect(lg); lg.connect(tremolo.gain); tremolo.connect(flt); }
  const into = tremolo || flt;
  const U = Math.max(1, Math.min(P.mode === 'fm' ? 3 : 9, P.uni.n | 0));

  if (P.mode === 'sample') {
    const buf = sampleSource(P.sample);
    if (buf) {
      const s = src(ctx.createBufferSource(), false); s.buffer = buf; s.playbackRate.value = Math.pow(2, (midi + P.oct * 12 - (P.root || 60)) / 12);
      if (P.loop) { s.loop = true; s.loopStart = buf.duration * .2; s.loopEnd = buf.duration * .9; }
      s.connect(into); s.start(t);
    }
  } else if (P.mode === 'fm') {
    const algs = P.fm.ops === 6 ? ALG6 : ALG4, A = algs[P.fm.algo % algs.length], nop = P.fm.ops === 6 ? 6 : 4;
    for (let u = 0; u < U; u++) {
      const spread = U > 1 ? (u / (U - 1)) * 2 - 1 : 0, pan = ctx.createStereoPanner(); pan.pan.value = spread * P.uni.spread; pan.connect(into);
      const mix = ctx.createGain(); mix.gain.value = g / Math.sqrt(A.c.length) / Math.sqrt(U); mix.connect(pan);
      const ops = [];
      for (let i = 0; i < nop; i++) {
        const o = P.fm.op[i], osc = src(ctx.createOscillator(), false), env = ctx.createGain(), lvl = ctx.createGain();
        const fo = f * o.r; osc.frequency.value = fo; osc.detune.value = (o.det || 0) + spread * P.uni.det; pitchMod(osc.detune);
        env.gain.value = 0; osc.connect(env); env.connect(lvl);
        const isCar = A.c.includes(i);
        lvl.gain.value = isCar ? o.lv : o.lv * 6 * fo * (.35 + .65 * vel);
        adsr(env.gain, t, 1, o.a, o.d, o.s);
        ops.push({ osc, env, lvl, o, isCar });
        stoppers.push(rt => rel(env.gain, rt, o.rl));
      }
      A.e.forEach(([m, c]) => ops[m].lvl.connect(ops[c].osc.frequency));
      ops.forEach(x => { if (x.isCar) x.lvl.connect(mix); x.osc.start(t); });
    }
  } else {
    P.osc.forEach(o => {
      if (!o.lv) return;
      for (let u = 0; u < U; u++) {
        const spread = U > 1 ? (u / (U - 1)) * 2 - 1 : 0, osc = ctx.createOscillator(), og = ctx.createGain(), pan = ctx.createStereoPanner();
        if (o.w === 'pulse') osc.setPeriodicWave(pulseWave(ctx, o.pw || .5));
        else if (o.w === 'wt' && P.wt) osc.setPeriodicWave(tableWave(ctx, P.wt));
        else osc.type = o.w === 'wt' ? 'sine' : o.w;
        osc.frequency.value = f * Math.pow(2, (o.oct || 0) + (o.semi || 0) / 12);
        osc.detune.value = (o.fine || 0) + spread * P.uni.det + (U > 1 ? (Math.random() - .5) * 3 : 0); pitchMod(osc.detune);
        og.gain.value = g * o.lv / Math.sqrt(U) * (o.w === 'sawtooth' || o.w === 'square' || o.w === 'pulse' ? .5 : 1);
        pan.pan.value = spread * P.uni.spread;
        osc.connect(og); og.connect(pan); pan.connect(into); src(osc);
      }
    });
    if (P.sub) { const s = src(ctx.createOscillator(), false), sg = ctx.createGain(); s.frequency.value = f / 2; sg.gain.value = g * P.sub; s.connect(sg); sg.connect(into); s.start(t); }
  }
  if (P.noise) {
    const n = src(ctx.createBufferSource(), false), ng = ctx.createGain(); n.buffer = C(ctx).noise; n.loop = true; n.loopStart = Math.random();
    ng.gain.value = g * P.noise * .5; n.connect(ng); ng.connect(into); n.start(t, Math.random());
  }
  if (P.strike) { // short noise "hit" at the start, tuned to the note
    const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), sg = ctx.createGain(); n.buffer = C(ctx).noise;
    bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 4); bp.Q.value = 2.5; sg.gain.value = 0;
    sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(P.strike * vel * .9, t + .002); sg.gain.exponentialRampToValueAtTime(.0001, t + .06);
    n.connect(bp); bp.connect(sg); sg.connect(dest); n.start(t, Math.random()); n.stop(t + .08);
  }
  adsr(amp.gain, t, 1, P.aenv.a, P.aenv.d, P.aenv.s);
  const relT = Math.max(P.aenv.r, P.mode === 'fm' ? Math.max(...P.fm.op.slice(0, P.fm.ops).map(o => o.rl)) : 0);
  let stopped = false;
  const stop = (rt = ctx.currentTime, fast = false) => {
    if (stopped) return; stopped = true;
    const r = fast ? .03 : P.aenv.r;
    rel(amp.gain, rt, r); if (P.flt.env) rel(flt.frequency, rt, P.fenv.r, cut);
    stoppers.forEach(s => s(rt));
    const end = rt + (fast ? .06 : relT * 1.3 + .1);
    nodes.forEach(n => { try { n.stop(end); } catch (e) {} });
    setTimeout(() => { try { amp.disconnect(); } catch (e) {} }, (end - ctx.currentTime) * 1000 + 300);
    return end;
  };
  // a voice whose envelope reaches zero by itself (no sustain) still needs to end
  if (!P.aenv.s && P.mode !== 'sample') { const auto = t + P.aenv.a + P.aenv.d * 2.2 + .2; nodes.forEach(n => { try { n.stop(auto + relT); } catch (e) {} }); }
  return { midi, t, stop, get stopped() { return stopped; } };
}

// ---------- polyphony ----------
export class Poly {
  constructor(ctxFn, destFn, patchFn) { this.ctxFn = ctxFn; this.destFn = destFn; this.patchFn = patchFn; this.v = []; }
  on(midi, vel = .7, t) {
    const ctx = this.ctxFn(), P = this.patchFn(); t = t ?? ctx.currentTime + .005;
    this.off(midi, t, true);
    this.v = this.v.filter(v => !v.stopped);
    while (this.v.length >= (P.poly || 12)) this.v.shift().stop(t, true);
    const v = voice(ctx, this.destFn(), P, midi, t, vel); this.v.push(v); return v;
  }
  off(midi, t, fast = false) { const ctx = this.ctxFn(); this.v.filter(v => v.midi === midi && !v.stopped).forEach(v => v.stop(t ?? ctx.currentTime, fast)); }
  allOff() { this.v.forEach(v => v.stop()); this.v = []; }
}
// play a note that ends by itself after dur seconds (sequencer, beds)
export function note(ctx, dest, P, midi, t, dur, vel = .7) { const v = voice(ctx, dest, P, midi, t, vel); v.stop(t + dur); return v; }

// wavetable from an AudioBuffer: spectral envelope of the sound -> 48 harmonics (no AI, just an FFT)
export function wavetableFrom(buf) {
  const d = buf.getChannelData(0), N = 4096; let start = 0, best = 0;
  for (let i = 0; i + N < d.length; i += 1024) { let e = 0; for (let j = 0; j < N; j += 8) e += d[i + j] * d[i + j]; if (e > best) { best = e; start = i; } }
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let i = 0; i < N; i++) re[i] = (d[start + i] || 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / N));
  fft(re, im);
  const H = 48, out = { re: new Array(H + 1).fill(0), im: new Array(H + 1).fill(0) }, maxBin = Math.floor(N * 8000 / buf.sampleRate);
  let mx = 1e-9;
  for (let k = 1; k <= H; k++) {
    const a = Math.floor((k - 1) / H * maxBin) + 1, b = Math.floor(k / H * maxBin) + 1; let m = 0;
    for (let i = a; i < b; i++) m = Math.max(m, Math.hypot(re[i], im[i]));
    out.im[k] = m / Math.sqrt(k); mx = Math.max(mx, out.im[k]);
  }
  for (let k = 1; k <= H; k++) out.im[k] /= mx;
  return out;
}
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const a = i + j, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
