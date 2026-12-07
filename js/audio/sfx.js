// SFX Lab generators + soft percussion for the sequencer. All synthesised in code, seeded (same seed = same sound).
import { rng } from '../core/state.js';
import { deg2midi, mtof } from './scales.js';
import { plateIR } from './engine.js';
import { finish } from './wav.js';

export const SFX = {
  whoosh: 'Whoosh', riser: 'Riser', down: 'Downlifter', impact: 'Impact', glitch: 'Glitch',
  click: 'UI Click', chime: 'Chime', swell: 'Swell', trans: 'Transition', sparkle: 'Sparkle',
};
export const SFX_DEFAULT = { whoosh: .9, riser: 3, down: 2.5, impact: 2.2, glitch: .8, click: .08, chime: 2.4, swell: 4, trans: 1.6, sparkle: 1.8 };

function noise(ctx, r) { const b = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; } return b; }
function nsrc(ctx, r, t, dur) { const s = ctx.createBufferSource(); s.buffer = noise(ctx, r); s.loop = true; s.start(t); s.stop(t + dur + .05); return s; }
function env(p, pts) { p.setValueAtTime(pts[0][1], pts[0][0]); for (let i = 1; i < pts.length; i++) { const [t, v, k] = pts[i]; k === 'e' ? p.exponentialRampToValueAtTime(Math.max(1e-4, v), t) : p.linearRampToValueAtTime(v, t); } }
function osc(ctx, type, f, t, dur) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(t + dur + .05); return o; }
function gain(ctx, v = 1) { const g = ctx.createGain(); g.gain.value = v; return g; }
function crush(ctx, steps) { const w = ctx.createWaveShaper(), c = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1; c[i] = Math.round(x * steps) / steps; } w.curve = c; return w; }

// p: { len, tone 0..1, size 0..1, pitch -12..12, grit 0..1, seed, mood }
export function sfx(ctx, dest, type, t, p) {
  const r = rng(p.seed || 1), L = p.len, tone = p.tone ?? .5, pf = Math.pow(2, (p.pitch || 0) / 12), grit = p.grit || 0;
  const out = gain(ctx, 1), wetG = gain(ctx, (p.size || 0) * .9), dry = gain(ctx, 1 - (p.size || 0) * .3);
  out.connect(dry); dry.connect(dest);
  if (p.size > .02) { const cv = ctx.createConvolver(); cv.buffer = plateIR(ctx, .8 + p.size * 3.5); out.connect(cv); cv.connect(wetG); wetG.connect(dest); }
  let pre = out;
  if (grit > .02) { const sh = ctx.createWaveShaper(), c = new Float32Array(1024), k = 1 + grit * 18; for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } sh.curve = c; sh.connect(out); pre = sh; }
  const bright = 300 + tone * 9000;
  const pan = (from, to) => { const pn = ctx.createStereoPanner(); pn.pan.setValueAtTime(from, t); pn.pan.linearRampToValueAtTime(to, t + L); pn.connect(pre); return pn; };

  if (type === 'whoosh' || type === 'trans') {
    const wl = type === 'trans' ? L * .7 : L, n = nsrc(ctx, r, t, wl), bp = ctx.createBiquadFilter(), g = gain(ctx, 0), dir = r() < .5 ? -1 : 1, pn = pan(-.8 * dir, .8 * dir);
    bp.type = 'bandpass'; bp.Q.value = 1.2 + tone * 2;
    env(bp.frequency, [[t, 250 * pf], [t + wl * .6, bright * pf, 'e'], [t + wl, 400 * pf, 'e']]);
    env(g.gain, [[t, 0], [t + wl * .55, .9], [t + wl, 0]]);
    n.connect(bp); bp.connect(g); g.connect(pn);
    // a soft tonal air layer
    const o = osc(ctx, 'sine', 180 * pf, t, wl), og = gain(ctx, 0); env(o.frequency, [[t, 120 * pf], [t + wl * .6, 420 * pf * (.6 + tone), 'e'], [t + wl, 160 * pf, 'e']]);
    env(og.gain, [[t, 0], [t + wl * .55, .12], [t + wl, 0]]); o.connect(og); og.connect(pn);
    if (type === 'trans') sfx(ctx, dest, 'impact', t + wl * .62, { ...p, len: L * .8, seed: (p.seed || 1) + 7 });
  }
  else if (type === 'riser' || type === 'down') {
    const up = type === 'riser', n = nsrc(ctx, r, t, L), hp = ctx.createBiquadFilter(), g = gain(ctx, 0), pn = pan(up ? -.3 : .3, up ? .3 : -.3);
    hp.type = up ? 'highpass' : 'lowpass'; hp.Q.value = 3 + tone * 6;
    env(hp.frequency, up ? [[t, 200], [t + L, bright * 1.2, 'e']] : [[t, bright * 1.2], [t + L, 150, 'e']]);
    env(g.gain, up ? [[t, 0], [t + L * .95, .7, 'l'], [t + L, 0]] : [[t, 0], [t + .02, .7], [t + L, 0]]);
    n.connect(hp); hp.connect(g); g.connect(pn);
    const f0 = 110 * pf, f1 = f0 * (2 + tone * 6);
    for (let i = 0; i < 3; i++) {
      const o = osc(ctx, i ? 'sawtooth' : 'sine', f0, t, L), og = gain(ctx, 0), lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      o.detune.value = (i - 1) * 9; env(o.frequency, up ? [[t, f0], [t + L, f1, 'e']] : [[t, f1], [t + L, f0 * .5, 'e']]);
      env(lp.frequency, up ? [[t, 300], [t + L, bright, 'e']] : [[t, bright], [t + L, 200, 'e']]);
      env(og.gain, up ? [[t, 0], [t + L * .97, .1], [t + L, 0]] : [[t, 0], [t + .03, .1], [t + L, 0]]);
      o.connect(lp); lp.connect(og); og.connect(pn);
    }
  }
  else if (type === 'impact') {
    const sub = osc(ctx, 'sine', 120 * pf, t, L), sg = gain(ctx, 0);
    env(sub.frequency, [[t, 140 * pf], [t + .25, 42 * pf, 'e']]); env(sg.gain, [[t, 0], [t + .004, 1], [t + L, .0001, 'e']]);
    sub.connect(sg); sg.connect(pre);
    const n = nsrc(ctx, r, t, .5), lp = ctx.createBiquadFilter(), ng = gain(ctx, 0); lp.type = 'lowpass'; env(lp.frequency, [[t, bright], [t + .4, 200, 'e']]);
    env(ng.gain, [[t, 0], [t + .002, .8], [t + .45, .0001, 'e']]); n.connect(lp); lp.connect(ng); ng.connect(pre);
    if (tone > .35) { // metallic ring
      const c = osc(ctx, 'sine', 220 * pf, t, L), m = osc(ctx, 'sine', 220 * pf * 2.76, t, L), mg = gain(ctx, 0), cg = gain(ctx, 0);
      env(mg.gain, [[t, 0], [t + .002, 600 * tone], [t + L * .5, 1, 'e']]); env(cg.gain, [[t, 0], [t + .002, .25 * tone], [t + L, .0001, 'e']]);
      m.connect(mg); mg.connect(c.frequency); c.connect(cg); cg.connect(pre);
    }
  }
  else if (type === 'glitch') {
    const n = Math.round(6 + r() * 12); let tt = t;
    for (let i = 0; i < n && tt < t + L; i++) {
      const d = .01 + r() * .07, kind = r(), pn = ctx.createStereoPanner(); pn.pan.value = r() * 2 - 1; pn.connect(pre);
      const g = gain(ctx, 0); env(g.gain, [[tt, 0], [tt + .001, .5], [tt + d, 0]]); g.connect(pn);
      if (kind < .45) { const o = osc(ctx, 'square', (200 + r() * 2400) * pf * (.4 + tone), tt, d), cr = crush(ctx, 3 + Math.floor(r() * 6)); o.connect(cr); cr.connect(g); }
      else if (kind < .8) { const s = nsrc(ctx, r, tt, d), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500 + r() * bright; bp.Q.value = 4; s.connect(bp); bp.connect(g); }
      else { const o = osc(ctx, 'sawtooth', 60 + r() * 300, tt, d); env(o.frequency, [[tt, 900 * pf], [tt + d, 40, 'e']]); o.connect(g); }
      tt += d + (r() < .3 ? r() * .06 : 0);
    }
  }
  else if (type === 'click') {
    const f = (1400 + tone * 3200) * pf, o = osc(ctx, 'sine', f, t, L), g = gain(ctx, 0);
    env(o.frequency, [[t, f * 1.3], [t + L, f * .8, 'e']]); env(g.gain, [[t, 0], [t + .001, .7], [t + L, .0001, 'e']]); o.connect(g); g.connect(pre);
    const s = nsrc(ctx, r, t, .012), hp = ctx.createBiquadFilter(), sg = gain(ctx, 0); hp.type = 'highpass'; hp.frequency.value = 3000;
    env(sg.gain, [[t, 0], [t + .0005, .3], [t + .01, .0001, 'e']]); s.connect(hp); hp.connect(sg); sg.connect(pre);
  }
  else if (type === 'chime' || type === 'sparkle') {
    const mood = p.mood || 'dawn', k = type === 'chime' ? 3 + Math.floor(r() * 2) : 8 + Math.floor(r() * 6), step = type === 'chime' ? .12 + r() * .1 : .04 + r() * .05;
    let d = Math.floor(r() * 4);
    for (let i = 0; i < k; i++) {
      const tt = t + i * step, f = mtof(deg2midi(mood, d, type === 'sparkle' ? 2 : 1)) * pf, c = osc(ctx, 'sine', f, tt, L), m = osc(ctx, 'sine', f * 3.5, tt, L), mg = gain(ctx, 0), cg = gain(ctx, 0), pn = ctx.createStereoPanner();
      pn.pan.value = (r() * 2 - 1) * .7; env(mg.gain, [[tt, 0], [tt + .002, f * (1 + tone * 2)], [tt + L * .4, 1, 'e']]);
      env(cg.gain, [[tt, 0], [tt + .002, type === 'sparkle' ? .12 : .22], [tt + L - i * step * .5, .0001, 'e']]);
      m.connect(mg); mg.connect(c.frequency); c.connect(cg); cg.connect(pn); pn.connect(pre);
      d += type === 'chime' ? 1 + Math.floor(r() * 2) : (r() < .5 ? 1 : -1) * (1 + Math.floor(r() * 2));
    }
  }
  else if (type === 'swell') {
    const mood = p.mood || 'dawn', notes = [0, 2, 4, 7].map(x => mtof(deg2midi(mood, x, -1)) * pf);
    const lp = ctx.createBiquadFilter(), g = gain(ctx, 0); lp.type = 'lowpass'; env(lp.frequency, [[t, 200], [t + L * .8, 900 + tone * 5000, 'e'], [t + L, 300, 'e']]);
    env(g.gain, [[t, 0], [t + L * .82, .3, 'l'], [t + L, 0]]); lp.connect(g); g.connect(pre);
    notes.forEach((f, i) => [-8, 8].forEach(dt => { const o = osc(ctx, 'sawtooth', f, t, L), og = gain(ctx, .2); o.detune.value = dt + i * 2; o.connect(og); og.connect(lp); }));
  }
  return out;
}
export async function renderSfx(type, p, sr = 48000) {
  const tail = .4 + (p.size || 0) * 4, ctx = new OfflineAudioContext(2, Math.ceil((p.len + tail) * sr), sr);
  sfx(ctx, ctx.destination, type, 0.005, p);
  return finish(await ctx.startRendering());
}

// ---------- soft percussion (sequencer) ----------
export const PERC = { kick: 'Soft Kick', tick: 'Tick', shaker: 'Shaker', wood: 'Wood', drop: 'Drop', rim: 'Rim' };
const nb = new WeakMap();
function nbuf(ctx) { let b = nb.get(ctx); if (!b) { b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; nb.set(ctx, b); } return b; }
export function perc(ctx, dest, kind, t, vel = .7, pitch = 0) {
  const g = gain(ctx, 0), pf = Math.pow(2, pitch / 12); g.connect(dest);
  const ns = (d, type, f, q) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(); s.buffer = nbuf(ctx); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl); fl.connect(g); s.start(t, Math.random() * .5); s.stop(t + d); };
  if (kind === 'kick') { const o = osc(ctx, 'sine', 90, t, .6); env(o.frequency, [[t, 120 * pf], [t + .12, 45 * pf, 'e']]); env(g.gain, [[t, 0], [t + .003, vel * .9], [t + .5, .0001, 'e']]); o.connect(g); }
  else if (kind === 'tick') { ns(.03, 'highpass', 6000, 1); env(g.gain, [[t, 0], [t + .001, vel * .5], [t + .025, .0001, 'e']]); }
  else if (kind === 'shaker') { ns(.12, 'bandpass', 7000 * pf, 1.5); env(g.gain, [[t, 0], [t + .02, vel * .35], [t + .1, .0001, 'e']]); }
  else if (kind === 'wood') { const o = osc(ctx, 'sine', 820 * pf, t, .15), o2 = osc(ctx, 'sine', 1340 * pf, t, .1); o.connect(g); o2.connect(g); env(g.gain, [[t, 0], [t + .001, vel * .45], [t + .09, .0001, 'e']]); }
  else if (kind === 'drop') { const o = osc(ctx, 'sine', 600, t, .2); env(o.frequency, [[t, 500 * pf], [t + .07, 1500 * pf, 'e']]); o.connect(g); env(g.gain, [[t, 0], [t + .002, vel * .4], [t + .12, .0001, 'e']]); }
  else if (kind === 'rim') { const o = osc(ctx, 'triangle', 1700 * pf, t, .05); o.connect(g); ns(.03, 'bandpass', 3000, 3); env(g.gain, [[t, 0], [t + .001, vel * .4], [t + .04, .0001, 'e']]); }
}
