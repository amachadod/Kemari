// Photo -> sound and video -> sound. No AI: the picture's brightness, colour and motion are read as numbers.
import { deg2midi, mtof } from './scales.js';
import { note } from './synth.js';
import { sfx } from './sfx.js';
import { buildChain } from './engine.js';
import { finish } from './wav.js';

export function loadImage(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; }); }
export function grid(img, cols, rows) {
  const c = document.createElement('canvas'); c.width = cols; c.height = rows; const g = c.getContext('2d', { willReadFrequently: true });
  // cover-crop to the grid's aspect
  const ar = cols / rows, iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height; let sw = iw, sh = iw / ar; if (sh > ih) { sh = ih; sw = ih * ar; }
  g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data, lum = new Float32Array(cols * rows); let R = 0, G = 0, B = 0;
  for (let i = 0; i < cols * rows; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; lum[i] = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255; R += r; G += gg; B += b; }
  const n = cols * rows; return { lum, cols, rows, avg: [R / n, G / n, B / n] };
}
// average colour -> mood (same idea as Temari's photo mode)
export function moodFromColour([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255) + 1e-6);
  let hue = 0; if (mx !== mn) { hue = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; hue = (hue * 60 + 360) % 360; }
  if (l < .22) return 'cave'; if (s < .15) return l > .7 ? 'snow' : 'mist';
  if (hue < 35 || hue > 330) return 'dawn'; if (hue < 70) return 'dusk'; if (hue < 160) return 'island'; if (hue < 250) return 'ocean'; return 'dream';
}

export async function photoToSound(img, { mode = 'notes', len = 12, mood = null, patch } = {}, sr = 44100) {
  const gq = grid(img, 64, 40), m = mood || moodFromColour(gq.avg), total = len + 4;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr), ch = buildChain(ctx, { chorus: .25, delay: .2, reverb: .45, tape: .1, dark: 1 }, 72, .85); ch.output.connect(ctx.destination);
  const at = (c, r) => gq.lum[r * 64 + c];
  if (mode === 'notes') {
    // 16 columns x 8 rows, the two brightest cells of each column become notes
    for (let c = 0; c < 16; c++) {
      const cells = []; for (let r = 0; r < 8; r++) { let s = 0; for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) s += at(c * 4 + x, r * 5 + y); cells.push([s / 20, r]); }
      cells.sort((a, b) => b[0] - a[0]); const thr = .35;
      cells.slice(0, 2).forEach(([v, r], k) => { if (v < thr && k) return; note(ctx, ch.input, patch, deg2midi(m, 7 - r + (k ? -5 : 0)), .05 + c * len / 16, len / 16 * 2, .3 + .6 * v); });
    }
  } else {
    // spectrogram: each row is a partial (in the mood's scale), brightness over time is its volume
    const rows = 40, cols = 64, oscs = [];
    for (let r = 0; r < rows; r++) {
      const f = mtof(deg2midi(m, rows - 1 - r - 12)), o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
      o.frequency.value = f; o.type = 'sine'; p.pan.value = (r % 2 ? -1 : 1) * .4; g.gain.value = 0;
      const curve = new Float32Array(cols + 2); for (let c = 0; c < cols; c++) curve[c + 1] = Math.pow(at(c, r), 2.2) * .9 / Math.sqrt(rows) * (f > 2000 ? .5 : 1);
      g.gain.setValueCurveAtTime(curve, .05, len); o.connect(g); g.connect(p); p.connect(ch.input); o.start(0); o.stop(len + .2); oscs.push(o);
    }
  }
  return { buf: finish(await ctx.startRendering(), { peak: .85, fadeOut: .5 }), mood: m, grid: gq };
}
export function wavetableFromImage(img) {
  const gq = grid(img, 48, 48), out = { re: new Array(49).fill(0), im: new Array(49).fill(0) }; let mx = 1e-9;
  for (let r = 0; r < 48; r++) { let s = 0; for (let c = 0; c < 48; c++) s += gq.lum[r * 48 + c]; out.im[r + 1] = (s / 48) / Math.sqrt(r + 1); mx = Math.max(mx, out.im[r + 1]); }
  for (let k = 1; k <= 48; k++) out.im[k] /= mx; return out;
}

// read a video: brightness, motion and cuts over time
export async function analyseVideo(file, onProgress) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = URL.createObjectURL(file);
  await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('This video format cannot be read by the browser.')); });
  const D = v.duration, N = Math.min(360, Math.max(20, Math.floor(D * 6))), cv = document.createElement('canvas'); cv.width = 32; cv.height = 18;
  const g = cv.getContext('2d', { willReadFrequently: true }), bright = [], motion = [], col = [0, 0, 0]; let prev = null;
  for (let i = 0; i < N; i++) {
    const t = (i + .5) / N * D; v.currentTime = t; await new Promise(r => { const f = () => { v.removeEventListener('seeked', f); r(); }; v.addEventListener('seeked', f); });
    g.drawImage(v, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; let s = 0, m = 0; const cur = new Float32Array(576);
    for (let k = 0; k < 576; k++) { const l = (d[k * 4] * .2126 + d[k * 4 + 1] * .7152 + d[k * 4 + 2] * .0722) / 255; cur[k] = l; s += l; col[0] += d[k * 4]; col[1] += d[k * 4 + 1]; col[2] += d[k * 4 + 2]; if (prev) m += Math.abs(l - prev[k]); }
    bright.push(s / 576); motion.push(prev ? m / 576 : 0); prev = cur; onProgress && onProgress(i / N);
  }
  URL.revokeObjectURL(v.src);
  const mean = motion.reduce((a, b) => a + b, 0) / N, sd = Math.sqrt(motion.reduce((a, b) => a + (b - mean) ** 2, 0) / N), cuts = [];
  motion.forEach((m, i) => { if (m > Math.max(.08, mean + 2.5 * sd) && (!cuts.length || (i - cuts.at(-1).i) / N * D > .6)) cuts.push({ i, t: (i + .5) / N * D }); });
  return { D, N, bright, motion, cuts, avg: col.map(c => c / (N * 576)) };
}
export async function videoToSound(a, { mood = null, hits = true, patch, padPatch, bpm = 72 } = {}, sr = 44100) {
  const m = mood || moodFromColour(a.avg), total = a.D + 3, ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const ch = buildChain(ctx, { chorus: .25, delay: .2, reverb: .45, tape: .1, dark: 1 }, bpm, .85); ch.output.connect(ctx.destination);
  const at = t => Math.min(a.N - 1, Math.max(0, Math.floor(t / a.D * a.N)));
  // pad that changes chord at every cut (or every 4 s) and opens with brightness
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .6; lp.connect(ch.input);
  lp.frequency.setValueAtTime(300 + a.bright[0] * 4000, 0); for (let i = 1; i < a.N; i++) lp.frequency.linearRampToValueAtTime(300 + a.bright[i] * 4500, (i + .5) / a.N * a.D);
  const bounds = [0, ...a.cuts.map(c => c.t)]; for (let t = 4; t < a.D; t += 4) if (!bounds.some(b => Math.abs(b - t) < 1.5)) bounds.push(t); bounds.sort((x, y) => x - y);
  const prog = [0, 3, 4, 2, 5, 3]; bounds.forEach((t0, i) => { const t1 = bounds[i + 1] ?? a.D, d = prog[i % prog.length]; [0, 2, 4].forEach((k, j) => note(ctx, lp, padPatch, deg2midi(m, d + k, j ? 0 : -1), t0, t1 - t0 + 1, .5)); });
  // motion -> airy texture
  const nb = ctx.createBuffer(2, sr * 2, sr); for (let c = 0; c < 2; c++) { const d = nb.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const ns = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); ns.buffer = nb; ns.loop = true; bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = .7; ng.gain.value = 0;
  for (let i = 0; i < a.N; i++) ng.gain.linearRampToValueAtTime(Math.min(.35, a.motion[i] * 3), (i + .5) / a.N * a.D);
  ns.connect(bp); bp.connect(ng); ng.connect(ch.input); ns.start(0); ns.stop(a.D + .5);
  // a soft melody note now and then, louder when the picture is bright
  for (let t = 1; t < a.D - 1; t += 60 / bpm) { const b = a.bright[at(t)]; if (Math.random() < .12 + b * .25) note(ctx, ch.input, patch, deg2midi(m, Math.floor(b * 8) + 2), t, 1.5, .25 + b * .4); }
  if (hits) a.cuts.forEach((c, k) => { sfx(ctx, ch.input, 'whoosh', Math.max(0, c.t - .55), { len: .6, tone: .5, size: .2, seed: k + 1 }); sfx(ctx, ch.input, 'impact', c.t, { len: 1.2, tone: .25, size: .3, seed: k + 3 }); });
  return { buf: finish(await ctx.startRendering(), { peak: .85, fadeOut: 1.5 }), mood: m };
}
