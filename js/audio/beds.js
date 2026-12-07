// Music beds for video: mood, exact length (or fit to clip), energy curve, seed, layers -> mix + stems.
import { rng } from '../core/state.js';
import { deg2midi } from './scales.js';
import { PRESETS, note } from './synth.js';
import { perc } from './sfx.js';
import { buildChain } from './engine.js';
import { finish } from './wav.js';

export const CURVES = { arc: 'Arc', flat: 'Flat', rise: 'Rise', fall: 'Fall', swell: 'Swell', wave: 'Wave' };
export const LAYERS = { pad: 'Pad', bass: 'Bass', melody: 'Melody', texture: 'Texture', pulse: 'Pulse' };
export const TEXTURES = { wind: 'Wind', rain: 'Rain', river: 'River', nature: 'Nature' };

export function curve(name, x) {
  x = Math.max(0, Math.min(1, x));
  switch (name) {
    case 'flat': return .65;
    case 'rise': return .2 + .8 * x;
    case 'fall': return 1 - .75 * x;
    case 'swell': return .2 + .8 * Math.pow(Math.sin(Math.PI * x), .9);
    case 'wave': return .5 + .38 * Math.sin(2 * Math.PI * 2 * x - Math.PI / 2);
    default: return Math.min(1, x * 5) * Math.min(1, (1 - x) * 4) * (.55 + .45 * Math.sin(Math.PI * x));
  }
}
const PROGS = [[0, 3, 4, 2], [0, 5, 3, 4], [0, 2, 5, 3], [0, 4, 5, 3], [0, 3, 0, 4], [5, 3, 0, 4]];
const fileCache = {};
async function fieldFile(name) {
  if (!fileCache[name]) fileCache[name] = fetch(new URL(`../../instruments/temari/${name}.mp3`, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  return fileCache[name];
}

// opts: { mood, len, curve, seed, bpm, layers:{pad,bass,melody,texture,pulse}, texture:'wind', lead:'bells', padSound:'pad' }
export async function renderBed(opts, sr = 44100) {
  const { mood = 'dawn', len = 30, seed = 1, bpm = 72 } = opts, cv = opts.curve || 'arc', L = Math.max(3, len), E = x => curve(cv, x / L);
  const beat = 60 / bpm, bar = beat * 4, chordLen = bar * 2, r = rng(seed), prog = PROGS[Math.floor(r() * PROGS.length)];
  const lead = PRESETS[opts.lead] || PRESETS[['bells', 'koto', 'glass', 'kalimba', 'epiano'][Math.floor(r() * 5)]];
  const padP = PRESETS[opts.padSound] || PRESETS[r() < .5 ? 'pad' : 'glow'];
  const total = L + 4, stems = {};
  const make = () => new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const want = opts.layers || { pad: true, bass: true, melody: true, texture: true, pulse: false };

  if (want.pad) {
    const c = make(), g = c.createGain(); g.connect(c.destination);
    for (let t = 0, i = 0; t < L; t += chordLen, i++) { const d = prog[i % prog.length]; [0, 2, 4].forEach((k, j) => note(c, g, padP, deg2midi(mood, d + k, j === 0 ? -1 : 0), t + j * .03, Math.min(chordLen + 1.2, L - t + .5), .35 + .4 * E(t))); }
    autom(g.gain, E, L, .55, .5); stems.pad = await c.startRendering();
  }
  if (want.bass) {
    const c = make(), g = c.createGain(); g.connect(c.destination);
    for (let t = 0, i = 0; t < L - .5; t += chordLen, i++) { const d = prog[i % prog.length]; note(c, g, PRESETS.bass, deg2midi(mood, d, -1), t, chordLen * .9, .6); if (E(t + bar) > .6 && t + bar < L - .5) note(c, g, PRESETS.bass, deg2midi(mood, d, -1), t + bar, bar * .8, .45); }
    autom(g.gain, E, L, .2, .8); stems.bass = await c.startRendering();
  }
  if (want.melody) {
    const c = make(), g = c.createGain(); g.connect(c.destination); let d = 2 + Math.floor(r() * 3);
    for (let t = bar * .5; t < L - 1.2; t += beat / 2) {
      const e = E(t); if (r() > .08 + .42 * e) continue;
      d += [-2, -1, -1, 1, 1, 2, 0][Math.floor(r() * 7)]; d = Math.max(-1, Math.min(9, d));
      note(c, g, lead, deg2midi(mood, d, 0), t + (r() - .5) * .02, beat * (1 + r() * 2), .3 + .5 * e);
    }
    stems.melody = await c.startRendering();
  }
  if (want.texture) {
    const c = make(), g = c.createGain(); g.connect(c.destination); const tex = opts.texture || 'wind';
    if (tex === 'wind') {
      const b = c.createBuffer(2, sr * 4, sr); for (let ch = 0; ch < 2; ch++) { const dd = b.getChannelData(ch); for (let i = 0; i < dd.length; i++) dd[i] = r() * 2 - 1; }
      const s = c.createBufferSource(), bp = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
      s.buffer = b; s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = .8; lfo.frequency.value = .07; lg.gain.value = 380;
      lfo.connect(lg); lg.connect(bp.frequency); s.connect(bp); bp.connect(g); s.start(0); lfo.start(0); autom(g.gain, E, L, .06, .18);
    } else {
      const ab = await fieldFile(tex); if (ab) { const b = await c.decodeAudioData(ab.slice(0)), s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(0, r() * b.duration * .5); autom(g.gain, E, L, .25, .35); }
    }
    stems.texture = await c.startRendering();
  }
  if (want.pulse) {
    const c = make(), g = c.createGain(); g.connect(c.destination);
    const pat = [1, 0, 0, 1, 0, 0, 1, 0], sh = [0, 1, 1, 0, 1, 1, 0, 1];
    for (let t = 0, i = 0; t < L - .3; t += beat / 2, i++) { const e = E(t); if (e < .45) continue; if (pat[i % 8] && r() < .9) perc(c, g, i % 16 === 0 ? 'kick' : 'wood', t, .35 * e); if (sh[i % 8] && r() < e) perc(c, g, 'shaker', t, .5 * e); }
    stems.pulse = await c.startRendering();
  }
  // fade every stem to the exact length, then mix through Kemari's master chain
  Object.values(stems).forEach(b => fadeTo(b, L));
  const c = new OfflineAudioContext(2, Math.ceil((L + 3) * sr), sr), ch = buildChain(c, { chorus: .2, delay: .18, reverb: .4, tape: .15, dark: 1 }, bpm, .85);
  ch.output.connect(c.destination);
  Object.values(stems).forEach(b => { const s = c.createBufferSource(); s.buffer = b; s.connect(ch.input); s.start(0); });
  let mix = await c.startRendering(); mix = trim(mix, L + 2.5); fadeTo(mix, L + 2.5, 2.5);
  finish(mix, { peak: .85 }); Object.values(stems).forEach(b => finish(b, { peak: .85 }));
  return { mix, stems, info: { mood, len: L, curve: cv, seed, bpm, lead: lead.n, pad: padP.n, prog } };
}
function autom(p, E, L, base, range) { p.setValueAtTime(base + range * E(0), 0); for (let t = .5; t <= L; t += .5) p.linearRampToValueAtTime(base + range * E(t), t); }
function fadeTo(b, L, f = 1.8) { const sr = b.sampleRate, end = Math.floor(L * sr), s = Math.floor((L - f) * sr); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = Math.max(0, s); i < d.length; i++) d[i] *= i >= end ? 0 : (end - i) / (end - s); } }
function trim(b, L) { const n = Math.min(b.length, Math.ceil(L * b.sampleRate)), o = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: b.sampleRate }); for (let c = 0; c < 2; c++) o.getChannelData(c).set(b.getChannelData(c).subarray(0, n)); return o; }
